# Phase 25 Native Lending 検証

## 構成と実行手順

既存 kaspa-dev-lab のローカル Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、Faucet を使用。WASM SDK v2.1.0 が署名・取引組み立て・mass 計算、Python SDK v2.1.0 が Silverscript のコンパイルを担当する。別ポートでアプリを起動し、独立した一時ウォレットと専用 Token genesis を用いた。[設計と一次資料](research/lending-design.md) · [UI 操作](../examples/04-defi/lending/USAGE.md)

    docker compose build node-connection
    docker compose run -d --rm --no-deps -p 127.0.0.1:8830:8787 --name kaspa-lending-verification node-connection
    PYTHONDONTWRITEBYTECODE=1 python3 examples/04-defi/lending/tests/live.py 9248 /tmp/kaspa-lending-public.json 8830

専用 Chrome プロファイルを DevTools ポート9248で起動する。Python websockets を使用する。競合専用の実行は別のポート8831とブラウザ9249で、末尾に --race-only を指定する。Wallet、Faucet、参加者生成をブラウザで操作し、同じセッションの HTTP API で各取引を検証する。公開ジャーナルに払い出しや書き込み前の状態を記録し、TXID が不明なときは履歴を照合してから再開する。承認は REST の承認ブロックと wRPC のチェーンブロックを照合する。実 UTXO の金額、Covenant ID、outpoint と旧入力の消費を検査する。

## 到達レベル

| Level | 結果 |
|---|---|
| 1 Fixed-term Lending | 貸し手の未署名提示と取消。双方が署名した単一取引で100単位を貸し付け10 KASを拘束。単一の返済取引で110単位を貸し手に、12 KASの担保を借り手に支払い、Loan を終了 |
| 2 Collateral Management | 2 KASの追加時に債務110単位と Covenant ID を維持。別の少額 Loan の期限経過後、登録貸し手が1 KASを取得 |
| 3 Oracle-based Lending | 価格 0.15 USD、12 KAS、債務110単位で比率の認証評価を承認。0.10 USDへの更新後に評価を拒否。同一 Script の別 Genesis を拒否。Oracle 終了後に返済した。価格を条件とする融資成立は未実装 |
| 4 Liquidation | 時価を用いた担保移転は未実装。Phase 24 の厳密な期限上限が未達であり、期限後処分は固定条件に限定 |
| 5 Lending Pool | 未実装。独立した Loan と専用 Token の確定量を対象とした |
| 6 Advanced Lending | 部分返済、動的金利、移転可能な債務、Flash Loan、共通 Token 接続は研究範囲 |

## 異常系と競合

- 実ノードは同名・同一 Script の別 Token genesis による返済、109単位での過少返済、担保返却先の変更、担保返却額の減額、未登録 Borrower 署名、担保追加時の債務改変・担保減額・Loan ID 置換、期限条件なしの処分、未登録 Lender 署名、別 Oracle genesis、125%未満の評価を拒否した。
- アプリは取り消した提示、成立済み提示、使用済み Loan、期限前処分、比率未達を拒否。価格評価の125%等号と1 sompi不足、価格上限、ゼロを整数テストで確認した。
- 二つの Borsh wRPC 接続、別の KAS スポンサーで返済対返済、返済対期限後処分を送信。各組み合わせで片方のみ成立。期限後も返済取引を構築できるが、承認済み支出の Loan は再使用できない。
- 担保減額の最初の送信は HTTP 502 で結果不明だった。Loan が未使用であることを照合し、同じ検証セッションで実ノードの Script 拒否を確認した。HTTP 502 は拒否件数に含めない。
- 市場清算を伴う競合、独立 Loan の並列実行、最大手数料と mass の限界実測、期限上限と厳密な Oracle 鮮度は未検証または未実装。承認済み後継を再取得してから次を構築する。

## 実測

発行した正式 KUSD-DEMO の Asset ID は `6f00f0b1740710b8652667c42e260c7dad78e0084dbef362e47191a99d70856d`。本試験の Script は Token 707 bytes、Loan 1113 bytes。Offer の提示と取消にはオンチェーンの mass や fee は発生しない。
標準融資の Loan ID は `58c08f2e94eb69a9e82b18bb1409f559`、Loan Covenant ID は `83584b67646875e8c15d37c4c65daf323fc4cedc94111ef521b7d2531def0446`、Oracle ID は `104410c9415a1962aabe75baa2f401f0b211f41862bbe52aab4f796995099b23`、Oracle Covenant ID は `17d6832901514330726d8c24d8f7049f1693f23720f17c4bd9691dc932267105`。期限 DAA は 767097。

| 操作 | TXID | 入力 / 出力 | SDK mass | Network fee KAS | 担保 / 債務または出力 |
|---|---|---:|---:|---:|---|
| mint | `7787dae5dc5512316b82aa202bae89e91101236d3237fd062f989db18965846f` | 1 / 2 | 40,190 | 0.04389000 | 1,000単位、carrier 1 KAS |
| lender-lot | `4700302e881be04ded3a548bd321e0d633bd6d3f4b634787e04fa968935fc173` | 2 / 3 | 70,340 | 0.07704000 | 貸し手に100単位 |
| origination | `9ace5e6b5df8adfdc4eb08a93d7909633fb4c58d36406c7c59f7546d81ed3554` | 2 / 3 | 40,529 | 0.04722900 | 10 KAS / 110単位 |
| add | `6b750a5fbd704f83ca363398ca734140f72af45aa5753b5f1d66a66b968d3010` | 2 / 2 | 2,418 | 0.00911800 | 12 KAS / 110単位 |
| certify | `c26c88ba208b2b463d84750feea17a1fae73b904d41ef56996fc1daf0c041381` | 3 / 3 | 31,099 | 0.04079900 | 12 KAS / 110単位、0.15 USD |
| repay-with-oracle-offline | `6e4ab7a850b6aec7e90ff81523ae29abf1aabaa4744f3c24ad8a7a75b0d523bc` | 3 / 3 | 30,522 | 0.04022200 | 借り手に12 KAS、貸し手に110単位 |
| default-loan | `b6690e628fca52108bf49e7699ea5a3d78c858bd7ebe34027b8c7c0c11a33e8a` | 2 / 3 | 73,994 | 0.08069400 | 1 KAS / 110単位 |
| default | `81acca4f35b14e8ac9bb241ce960133a6c95cc7ae838e710842bd8b358fd1ff7` | 2 / 2 | 2,373 | 0.00907300 | 貸し手に1 KAS、Loan 終了 |
| two-repayments | `8388c317e6dad6824f2fe86e0a8e360467d0ed1c67db5da99f8746e8878f8f65` | 3 / 3 | 3,730 | 0.01343000 | 勝者 repay |
| two-repayments 敗者 | `1e5150aa519f49dd4248d1d4c74a1182788333b8644f8a45b63cbeebe1e10c2b` | 3 / 3 | — | — | repay をノードが拒否 |
| repayment-and-default | `4c29a17bbda8371864d678a41f65a2bfb9d868a3dd95436cd09f61f6a5c1584e` | 2 / 2 | 2,373 | 0.00907300 | 勝者 default |
| repayment-and-default 敗者 | `de6cf95ca7ffd12acb7296835a6e0761c4659886ab822ec556b4506a9f48db18` | 3 / 3 | — | — | repay をノードが拒否 |

期限後処分用 Loan の期限は DAA 749501。消費した担保は全額 Lender に着金した。期限後処分では KUSD-DEMO の債務支払いを伴わない。
0.15 USD で12 KASの担保評価額は1.80 USD、債務1.10 USD、比率は約163.63%。0.10 USD への更新後は1.20 USD、約109.09%。後者の評価を実ノードが拒否した。Oracle と別 Genesis の両方を閉じた後の返済も承認された。

## 資金返却と回帰

- 本試験は 23.00000000 KAS を払い出し、Token 4ロットの carrier を回収。12 件で 22.12683200 KAS を返却した。全役割の通常残高はゼロ、未回収 Loan・Oracle・Token UTXO はゼロ。
- 競合試験は 10.00000000 KAS を払い出し、Token 3ロットの carrier を回収。7 件で 9.58937700 KAS を返却した。全役割の通常残高はゼロ、未回収 Loan・Oracle・Token UTXO はゼロ。
- UI から 0.17021700 KAS を別途払い出し、SDK 経路で 0.16859300 KAS を返却した。TXID は `3a9b3b333cf15d3c072c5065865c759e24958ad0732fb46c124c2ae8d6097fcc`、mass 1,624、fee 0.00162400 KAS、通常残高ゼロ。

既存回帰63件と追加の境界テスト2件が通過した。隔離した Simnet 設定の Lending API は HTTP 403 を返した。最新版の Lending ページと Devnet status は HTTP 200 を返した。
