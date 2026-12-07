# Native Stablecoin の設計

| 方式 | 発行・消却と会計 | 担保回収と信頼 | 競合と Mass |
|---|---|---|---|
| A. Controlled Mint Authority | 署名と発行条件を要求し、後継の累計を記録する | 発行側の可用性と鍵管理に依存。回収は別権限にできる | 署名と権限 UTXO が必要 |
| B. Global Supply Covenant | 全発行・焼却を一つの残高遷移で数える | 供給集計をノードが強制する。紛失すると新規発行と消却が止まる | 異なる Position でも発行・焼却は同じ UTXO を消費する |
| C. Independent Positions | 個別の債務と担保を表現する。同じ Asset ID の発行を許すには正当な発行元の照合が必要 | 別 Position の所有者に依存せず回収できる | 独立した担保追加を並列化しやすい |
| D. Collateral and Token Separation | 双方の ID・テンプレート・送金先と mint/burn の相互照合が必要 | 各契約の変更と資産相互運用は設計しやすくなる | 追加入力やテンプレート検証に cost がかかる |
| E. Unified Debt and Supply | Authority、Position、Token を同一テンプレートと系譜で型分けする | Script と正規 genesis の双方を認証し、回収先を固定する | 相互状態を直接読める。供給更新は直列化する |
| F. Decentralized Mint and Burn | 所有者と担保だけで認可し、管理者の発行署名を省ける設計候補 | 新規発行を停止する権限、Oracle 障害対応と鍵喪失時の選択肢が必要 | 異なる Position の権限分割と発行量上限の両立が課題 |

Phase 26 は A・B・C・E を組み合わせる。同一の KIP-20 genesis から Authority を1出力、初期供給と債務を0で始める。発行取引は Authority と正規 Oracle を同時消費し、同じ ID の Authority、Position、Token を認証出力として作る。前回の Authority outpoint の TXID は割り当てる Position ID の素材。新規発行は Issuer の署名、担保側の通常 KAS 入力の署名、150%以上の担保条件を求める。供給上限は1,000単位。累積発行上限は10億単位。Issuer の鍵は既存 Position や保有 Token の引き出しに使えない。

Authority が供給累計を保つ。発行で Position の債務・Token 数量・Total Minted を同じだけ増やす。移転、分割、結合は数量を保存する。焼却は正規 Token を再出力せず、債務と実供給を減らし、Total Burned を増やす。初期供給・利息・発行手数料・市場清算がない範囲では、この遷移の帰納で Total Minted − Total Burned ＝ Circulating Supply ＝ Total Outstanding Debt。画面の Position 合計と公開ジャーナルはこの恒等式の観測にも使う。アプリの集計で検証規則を書き換えることはできない。

部分返済では同額の担保を後継に引き継ぐ。全額返済では Position を終了し、担保と Token carrier を登録所有者へ返す。Position と Token の入力でそれぞれ所有者の署名を確認し、返済と回収に Issuer や Oracle の署名を要求しない。担保追加では同じ ID・Script と債務を保持する。Authority と Token は3 KAS、Oracle は1 KASの元本を持つ。Authority は供給ゼロのときのみ閉じ、Token carrier 単独の回収は行わない。手数料は別入力が払う。

## Oracle と整数

Phase 24 の quorum、論理 Oracle ID、オフチェーンの署名レポートと ABI を再利用した。Stablecoin が要求する5出力の取引構成 に対応する attestMint 経路を持つ別テンプレートと別 genesis を利用する。発行側は信頼済み Covenant ID と正規テンプレートを検査し、固定 KAS/USD レイアウトから価格・最低ラウンド・論理 ID を検査する。Oracle の Script、価格、元本をそのまま後継へ移す。旧 Phase 24 Feed の実体に直接支出をかけない。

KAS を sompi、価格を 10⁸ scale、債務を1 USDあたり100整数単位で扱う。発行判定は担保 sompi × 整数価格 ≥ 債務単位 × 150,000,000,000,000。125%の参考判定は係数125,000,000,000,000で、下回った場合を境界未達とする。後者から実際の担保移転権限は生じない。担保最大100 KAS、価格最大1 USD、債務最大1,000単位なので最大積は10¹⁸、右辺最大1.5×10¹⁷で符号付き64-bit に収まる。最大発行量は整数商の切り捨て。

最低ラウンドは期限を保証しない。新規更新との同時発行や Publisher の取引署名は古い状態の利用余地を検討する候補だが、観測時刻自体の正しさには別途信頼が必要。現在の実装では発行を行わないこと、あるいは Oracle を閉じることで新規発行が止まる。オフラインでも返済と全担保回収は可能。

## 資産の互換性と出典

KUSD-LAB と Phase 25 の KUSD-DEMO は異なる genesis・Script・供給方式を持つ。今回の直接互換は同一 KUSD-LAB Asset ID の移転・分割・結合・返済。通常 Payment、Atomic Swap、Orderbook、AMM、Lending への接続には、各アプリの認証された受取・支出経路と正規 Asset ID の検証が必要。各専用 Token への置き換えは互換性の検証に含めない。

一次資料は [Rusty Kaspa / WASM SDK v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0)、[Python SDK v2.1.0](https://kaspanet.github.io/kaspa-python-sdk/2.1.0/CHANGELOG/)、[Silverscript](https://docs.kaspa.org/programmability/silverscript)、[KIP-17](https://github.com/kaspanet/kips/blob/master/kip-0017.md)、[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)、[Sky Vat](https://developers.skyeco.com/protocol/core/vat/)、[Liquity V2](https://github.com/liquity/bold)。

公開 kUSD 実装の一例は、Oracle、Vault、Peg Stability Module の個別 Covenant と testnet-10 の genesis 検証を公開している。KUSD-LAB は独自の Devnet genesis と明示的な供給 Authority を採用した。外部プロジェクトのコード・資産系譜・稼働実績は今回の検証に含めない。[kUSD 公開仕様と検証記録](https://www.kaspa-402.org/kusd)
