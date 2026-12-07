# Phase 26 Native Stablecoin 検証

## 構成と再現

既存 kaspa-dev-lab のローカル Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、Faucet、WASM/Python SDK v2.1.0 を使用した。Stablecoin 用の Oracle は Phase 24 ABI の派生テンプレートと別 genesis を使用。KUSD-LAB は模擬 KAS/USD 価格で動き、Phase 25 KUSD-DEMO や外部 kUSD の系譜を使用しない。[設計と出典](research/stablecoin-design.md) · [操作手順](../examples/04-defi/stablecoin/USAGE.md)

    docker compose build node-connection
    docker compose run -d --rm --no-deps -p 127.0.0.1:8835:8787 --name kaspa-stablecoin-verification node-connection
    PYTHONDONTWRITEBYTECODE=1 python3 examples/04-defi/stablecoin/tests/live.py 9252 /tmp/kaspa-stablecoin-final-public.json 8835

Chrome はローカル DevTools 9252 で専用プロファイルを使う。競合試験は別セッションを 8836 と9253で開始し、末尾に --race-only を指定する。ブラウザで Wallet、参加者、Faucet を操作し、同じセッションの公開 API で取引を検証。公開ジャーナルを使って事前に記録し、TXID 不明時は公開履歴を照合する。REST の accepting block を wRPC のチェーンブロックと照合し、wRPC 上の新旧 UTXO・金額・Covenant ID を検査する。

初期試験では1 KAS carrier の発行取引を SDK の mass 制約が拒否した。Authority と Token の carrier を3 KASに変更し、別 genesis を使用した。別の試運転で見つかった取引ビルダーのスコープ参照も修正した。いずれもアプリまたは SDK の失敗であり、実ノードによる不正支出拒否に含めない。元の試験用セッションを維持し、発行前の元本は個別に返却した。

## 到達レベル

| Level | 状況 |
|---|---|
| 1 Controlled Supply | ゼロ供給から同一 Asset ID で増減。通常の移転、分割、結合と焼却。発行に Issuer 署名を要求 |
| 2 Collateral-backed Mint | 150% の等号で発行し、1 sompi 不足を拒否。Alice と Bob の独立 Position と同一系譜の Token。担保追加で債務を維持。既存 Position への追加発行は未実装 |
| 3 Repayment and Recovery | 部分焼却で同額の担保を維持、全額焼却で担保を全額返却。Authority の累計、実 Token 残高、Position 債務の一致を照合 |
| 4 Oracle Integration | 同時消費した正規 Oracle の ID・テンプレート・論理 ID・最低ラウンド・価格・元本を検査。Oracle を閉じた後も返済できる。厳密な Freshness は未達 |
| 5 Liquidation | 125% 境界を整数テストで評価。市場清算、余剰分配、清算報酬は未実装 |
| 6 Stablecoin Economics | 1 USD は会計目標。一般償還、外部市場・価格安定・保険基金は研究範囲 |

## 異常系

- **実ノード** — Issuer 以外の発行承認、債務または供給累計を伴わない発行、過剰 Token、150%未達、偽 Oracle、担保減額、不正な移転数量、Asset ID 置換、同一 Script の別 Token genesis による焼却、焼却累計を増やさない返済、債務残存時の担保回収、不正所有者署名・不正返却先を拒否。
- **アプリ・SDK** — 古い Authority、供給上限を超える入力、担保最小値未満、債務残存時の Authority 終了、隔離した非 Devnet 設定を拒否。整数判定で 150%等号、1 sompi不足、125%等号と下回る場合、ゼロ債務、価格上限を検査。
- **競合** — 異なる Borsh wRPC 接続から同じ Authority を消費する取引を送信。結果は下記。別 Position でも発行と焼却は同じ Authority 入力を共有する。Oracle 更新対発行、異なる Position の並列処理、市場清算との競合、最大費用とコンセンサス mass 境界の実ノード投入は未実施。

## 実測と資金回収

主 Asset ID は `9e66f764c499119299e02840f12679a807ff0daf01ae1650d50c49d4a28a2407`。Genesis outpoint は `1885580e86d9581589b927d5567c77dff9fa957ea66e053f83168cc138e6ddfd:0`。Stablecoin Script は 3597 bytes、互換 Oracle Script は 799 bytes。
論理 Oracle ID は `4dca4013122edb259f820201415db1bed6f4bb597c92208ee0cfd0fabb27cce6`、Oracle Covenant ID は `737c4f5480f9ea1a55dd998bbb149b7f324f0e4f704412928543fc97c8a9956e`。同一 Script のテスト用別 Asset ID は `f1b4a384c0f02c17d575c2d7e360f776f52fc9fbcf7e493a71276b1ee84e3dcc`。

| 操作 | TXID | 主系譜の Minted / Burned / Supply | 入力 / 出力 | SDK mass | Network fee KAS |
|---|---|---:|---:|---:|---:|
| genesis | `1885580e86d9581589b927d5567c77dff9fa957ea66e053f83168cc138e6ddfd` | 0 / 0 / 0 | 1 / 2 | 13,502 | 0.01720200 |
| alice | `184a624bd7acd5b31aff3d6cfdf02f1a535645d436dbbb5e0981c91fb1697546` | 300 / 0 / 300 | 3 / 5 | 63,886 | 0.07358600 |
| bob | `16f539b79d3e4900097187b11fccb9a13d8dd2d555c1a13d4366e56a7c7cecf4` | 500 / 0 / 500 | 3 / 5 | 62,226 | 0.07192600 |
| add | `41fea373ecd4c2745e8f36c6bc26d8b3d4485aae38ada47711125c725d2e981e` | — | 2 / 2 | 4,902 | 0.01160200 |
| split | `a657f98d3d456e6e80e2eda1f491ee8653e6c13f27ea65fb94db0e353392a0e2` | — | 2 / 3 | 21,460 | 0.02816000 |
| transfer | `fe7303c396e30e39b3206db00c371e50cd70e24ee35a37105d8c73dd91bddb9e` | — | 2 / 2 | 6,326 | 0.01302600 |
| merge | `405fa0c66ed3a9c3a419dd8af9833c154287e60a3f32cb3141d2c507b014826f` | — | 3 / 3 | 9,103 | 0.01880300 |
| split-for-repayment | `416c9993d476760ea1368e8b47f1c0af986a654821b0ff03b91732c73a971f1d` | — | 2 / 3 | 20,441 | 0.02714100 |
| price-update | `345204397451b75636bc74398ba71a7bc37c8ccfd8e2deb01ed85fbe92587958` | — | 2 / 2 | 13,374 | 0.02007400 |
| partial-burn | `ff4bb7cac8adb8f3889a4d5ea8f2641e9870d27b24a8bd8da7d26e801c8ded8d` | 500 / 100 / 400 | 4 / 4 | 13,249 | 0.02594900 |
| alice-close | `44070c382cbeab6b01272fefbc059ee8368c9991dc6af023c4016133108e8917` | 500 / 300 / 200 | 4 / 4 | 13,238 | 0.02593800 |
| bob-close | `865a20bc2d0360fd612f3cfe4d41883a45e6237a6cb80d5587b505b32c2d980a` | 500 / 500 / 0 | 4 / 4 | 13,238 | 0.02593800 |
| cloned-recovery | `b0f3c66b0d3e5a3a7b2c9165fbe5dbcaea8e436fd28637b3b6b747cc4ae72cf0` | — | 4 / 4 | 13,238 | 0.02593800 |
| close-cloned-authority | `dde989708150455fa855eea439d7b91f7b965229bb8f00d502141c0e06732ad3` | — | 2 / 2 | 4,891 | 0.01159100 |
| close-authority | `595ccf5d9e885368524fbcfbe53ad9f2aafcf88bc99bd81d5148780aa598acea` | — | 2 / 2 | 4,891 | 0.01159100 |

Alice の5 KAS と300単位は模擬0.90 USDで150%ちょうど。Bob は4 KAS と200単位で180%。Alice は1 KAS追加して6 KASになり、Carol との移転・分割・結合後も全体供給は500単位を維持した。発行・焼却の各承認後に、同一系譜の Token 実残高合計、Position 債務合計、Authority の累計差を照合した。Alice の100単位焼却では6 KASを維持。残り200単位の焼却で6 KASを、Bob の200単位の焼却で4 KASを返却した。

| 競合 | 勝者 | SDK mass | Fee KAS | 拒否された取引 |
|---|---|---:|---:|---|
| mintmint | mint `f104248f35f2a15f1850e6615de85cac6ab6bd901d00845c40b112d76192da63` | 72,486 | 0.08218600 | mint `4de6d948d9f41742c9a3e62a818d0e4d52c16fb0b6193116f770a74dadb2c21e` |
| burnburn | repay `e334cce20f30c700e42f35cb6315b1f37c7fa246a92777ab08b9c786fcbb0528` | 13,238 | 0.02593800 | repay `10e68612dc92059cc1193f16308add0bde4ddb48303be13c9772d2418199a07a` |
| mintburn | mint `49cd59118f705bed6b252164182497f6f914cade1fb8622727b3f20f6fe4fd24` | 69,209 | 0.07890900 | repay `ba96e05344889dc63fdf8808292b6af058787435c1bfba354ca3d97e3c673f39` |

両候補の KAS スポンサーを分け、競合対象の Authority は共通にした。各ケースで一方が承認され、残る債務を同じセッションで返済した。

## 資金返却と回帰

- 1 KAS carrier の予備試験は 28.00000000 KAS を払い出し、5 件で 27.86982500 KAS を返却した。全役割の通常残高はゼロ。未回収の Authority、Oracle、Position、Token UTXO はゼロ。
- 競合ビルダーの予備試験は 18.00000000 KAS を払い出し、4 件で 17.92959600 KAS を返却した。全役割の通常残高はゼロ。未回収の Authority、Oracle、Position、Token UTXO はゼロ。
- 本試験は 43.00000000 KAS を払い出し、15 件で 42.32111600 KAS を返却した。全役割の通常残高はゼロ。未回収の Authority、Oracle、Position、Token UTXO はゼロ。
- 競合試験は 32.00000000 KAS を払い出し、11 件で 31.54820900 KAS を返却した。全役割の通常残高はゼロ。未回収の Authority、Oracle、Position、Token UTXO はゼロ。

最新版の画面から 0.17021700 KAS を別途払い出し、SDK の小口経路で 0.16859300 KAS を返却した。返却 TXID は `4e811bc38789fcd7c25a95c5ec530559ee89797cfc57abac2085fde4dc31ad95`、SDK mass 1,624、手数料 0.00162400 KAS、通常残高ゼロ。

既存回帰65件と追加の境界テスト2件が通過した。Phase 24 の Oracle と Stablecoin Oracle は個別の API からそれぞれのテンプレートを返した。
