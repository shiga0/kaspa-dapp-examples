# Native Lending の設計と制約

| 方式 | 資産・債務と原子性 | 回収・清算と信頼 | Mass と競合 |
|---|---|---|---|
| A. Bilateral | 貸し手の Token と借り手の通常 KAS を同じ成立取引で署名。債務と宛先は固定 | 借り手の返済と期限後の貸し手請求。双方が成立内容を確認する | Offer は署名前の提示、成立時に2入力 |
| B. Independent Loan UTXO | 各融資の独立 genesis と実担保額を使用 | 他の融資に依存せず返済・期限後処分 | 同一 Loan の支出は競合。異なる Loan も同じ Token や手数料 UTXO を選ぶと競合 |
| C. Collateral/Debt Separation | 互いの正規 ID と追跡可能な債務量を検証する必要がある | 独立した債務ポジションや部分返済には追加の相互検証が必要 | 別入力と後継出力、登記・存続条件が増える |
| D. Unified Loan | 担保の実 KAS と不変の返済 Script・条件を同一 Loan に保持 | 一度の支出で返済と担保回収。手数料は独立 KAS | 担保追加で同じ Loan を消費し再生成 |
| E. Oracle-assisted | 正規 Oracle の ID・Script・価格・ラウンドと Loan 担保を同一取引で照合 | 模擬価格の担保評価。厳密な鮮度と市場清算は未達 | Feed と Loan を共に消費するため Feed 更新や他の評価と競合 |
| F. Shared Pool | 総債務、利用可能流動性、金利、LP 持分の保存と認証が必要 | 流動性不足時の回収・出金順序が別問題。任意参加型は固定 LP と要件が異なる | Pool 状態が集中しやすい。Phase 23 の固定 LP は融資債務を管理しない |

採用は A・B・D と、E の担保評価。Lender の提示はオフチェーンで未ロック。Accept が Lender の KUSD-DEMO 入力、Borrower の KAS 入力、Borrower Token 出力、担保を拘束した Loan genesis、KAS 釣り銭を同時に署名・送信する。取消は未署名の提示を閉じる操作なのでオンチェーン費用はない。一時アプリが独立の役割鍵を保持する学習用シミュレーションで、署名を別マシンで交換する機能は未実装。

## 資産と返済

KUSD-DEMO は専用の 1,000 整数単位を一度だけ発行する。同名の別 genesis は別 ID。各 Token UTXO は 1 KAS の carrier を持つ。所有者署名付きで移転・分割・結合でき、検証終了後は所有者がロットを焼却して carrier を回収できる。アプリは有効な Loan がある間の焼却を拒否する。価格計算では1単位を模擬1セントとして扱う。償還と価格の安定性は提供しない。

Phase 19 の ExampleToken は legacy の signer と同じ系譜を保つ一方、Token 以外の入力と出力を各一つに制限する。返済では Loan 入力、独立 fee 入力、担保返却、fee 釣り銭が必要。専用 Token が署名・数量・認証出力を検査しながらこれらの追加スロットを許す。Asset ID の維持は専用 genesis の内部で行う。[共通資産の検証](../phase-19-asset-composability-verification.md)

返済は Token 入力・出力の Asset ID、Lender の公開鍵と正確な債務数量を含む返済先 P2SH、Borrower の署名と本人向け全担保返却を検査する。Loan は消費して終了。担保追加は Borrower の署名を要求し、同じ ID・同じ Script の後継で実担保額のみを増やす。返済数量、利息、期限は変わらない。手数料は別 KAS 入力が払い、貸付・返済額と担保を減らさない。管理者による任意支出経路はない。

## 期限後処分と価格評価

固定期限は絶対 DAA。CLTV の下限を越えた期限後処分では、登録 Lender の署名で全担保が Lender に着金する。Borrower の返済には期限上限がないため、期限後は返済と担保処分が同じ Loan を競合して消費する。CSV は個々の UTXO に相対する下限で、担保追加時に元の期限を維持する方式には本例の絶対 DAA を採用した。DAA は時刻に換算しない。[v2.1.0 の CLTV / CSV 実装](https://raw.githubusercontent.com/kaspanet/rusty-kaspa/v2.1.0/crypto/txscript/src/opcodes/mod.rs)

認証評価は対象 Loan が固定した Phase 24 の論理 Oracle ID、正規 genesis の KIP-20 ID、P2SH テンプレート、最低ラウンドを照合する。KAS/USD と価格スケール 10⁸ は当該 Feed 型の固定仕様。1 KAS の Feed 元本、Script、価格、ラウンドをそのまま後継に再生成し、Loan の担保と債務も保存する。評価は承認取引として残る。価格下落による担保移転権限は付与しない。Offer 作成時に現在の Feed を選択できるが、評価は独立取引で、融資成立の価格前提にはしない。返済と期限処分は Oracle が停止しても可能。

10⁸ sompi/KAS、価格の 10⁸ scale、100 demo units/USD を用いる。125% 以上という判定は、担保 sompi × 整数価格 ≥ 債務単位 × 125,000,000,000,000。等号は合格。担保上限 100 KAS、価格上限 1 USD、債務上限 1,000 単位なので、左辺上限 10¹⁸、右辺上限 1.25×10¹⁷ は符号付き64-bit内。表示の LTV と比率は BigInt で bp 単位に切り捨てる。最低ラウンドと署名は価格の観測時刻や正確性を保証しない。[Phase 24 Oracle](../phase-24-oracle-verification.md)

## 市場清算の候補

| 方法 | 条件と残る課題 |
|---|---|
| 固定担保処分 | 合意済みの期限後に本人へ移転する Phase 25 の経路。貸し手は回収 KAS の時価を負担する |
| 第三者清算 | 正規債務を原子的に支払う証明と、清算報酬上限・残余担保の返却規則が必要 |
| 競売 | 時間と入札者支払い、余剰返金、入札なし・競売終了時の回収が必要 |
| 部分清算 | 部分返済量と担保移転量、残存債務、丸め、最小ポジションを後継出力で保証する必要がある |

Aave は Health Factor、Compound III は absorb と担保売却、MakerDAO/Sky は Vault の債務・担保とオークションを扱う。本例は UTXO ごとの bilateral 契約で、アカウント型の市場・内部債務会計・コールバックを移植していない。[Aave](https://aave.com/docs/aave-v3/markets/health-factor) · [Compound III](https://docs.compound.finance/liquidation/) · [MakerDAO/Sky の清算](https://developers.skyeco.com/protocol/vaults/collateral-liquidation/) · [Sky の Vat](https://developers.skyeco.com/protocol/core/vat/)

担保評価 2 USD に対して債務 3 模擬 USD の場合、費用控除前でも不足額は1 USD相当。更新停止、流動性不足、報酬・競売費用、連続下落や MEV で不足が拡大する。保険基金を採用するなら拠出、保証上限、不足時処理を決める。資産保存と経済的な返済可能性は別であり、本例に保険や本番市場清算は含めない。

Phase 26 では、既発行単位の貸付から、担保ポジションに対する新規 Mint、返済時の Burn、債務供給と元本の照合へ設計が変わる。担保比率・Oracle 鮮度・清算・不足債務・償還・ペッグ安定は独立の課題。Flash Loan を設計する場合も EVM コールバックの代用は前提にせず、一つの UTXO 取引の資産保存と全入出力拘束を検証する。

Kaspa の一次資料は [Rusty Kaspa / WASM SDK v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0)、[Python SDK](https://github.com/kaspanet/kaspa-python-sdk)、[Silverscript](https://github.com/kaspanet/silverscript)、[KIP-17](https://github.com/kaspanet/kips/blob/master/kip-0017.md)、[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)。
