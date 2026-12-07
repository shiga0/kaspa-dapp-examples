# Phase 23 Advanced Native AMM 検証

## 構成

ローカル Kaspa Devnet v2.1.0、既存 kaspa-dev-lab、Borsh wRPC、REST、Simply Kaspa Indexer、既存 Faucet、WASM/Python SDK v2.1.0 を使った。検証用の HTTP アプリを別ポートで起動した。Advanced は `/advanced-amm` と `/api/devnet/advancedamm/`、Phase 15 は `/amm` と `/api/devnet/amm/`。旧プールの UTXO をテスト入力に使わず、別の KET genesis で実施した。[設計比較と一次資料](research/amm-liquidity.md)

## 再現

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8823:8787 --name kaspa-advanced-amm-final node-connection
python3 examples/04-defi/amm/tests/live.py 9245 /tmp/kaspa-advanced-amm-public.json --advanced 8823 --full
```

検証スクリプトは Chrome DevTools のローカルポート 9245 と Python `websockets` を使用する。Chrome は専用の一時プロファイルで起動する。ブラウザで Wallet と Faucet を操作し、同一セッションから AMM の HTTP API を実行する。ジャーナルには公開取引情報を記録する。承認待ちの読み取りは再試行する。書き込み結果が不明な場合は TXID と公開履歴を照合してから再開する。鍵と取引履歴が生存している同じアプリおよびブラウザセッションを使う。[ブラウザでの操作手順](../examples/04-defi/amm/USAGE.md) · [共通検証基盤](verification-framework.md)

## 到達レベル

| Level | 結果 |
|---|---|
| 1 既存 Swap 回帰 | Phase 15 の公式 Script VM テスト3件と独立 HTTP ルートを確認。旧プールを再作成する Devnet スクリプトは実行せず、最終版の新 genesis で双方向 Swap、最小受取、旧 UTXO の拒否、数量保存を実証 |
| 2 Trading Fee | 997/1000 を両方向で適用し、取引入力の全額が Reserve 増加に使われることを確認。手数料回避の買いを実ノードで拒否 |
| 3 LP 出入り | 10 KAS / 1,000 KET で初期化、5 KAS / 500 KET を追加、比例回収、最後の回収と Pool 終了 |
| 4 複数 LP | Alice と Bob の固定鍵。Carol と Dave がそれぞれ売買。Alice が一部、Bob が全持分、最後に Alice が残りを回収 |
| 5 移転可能 LP | 未達。正規の発行・移転・焼却の供給を Pool に拘束する別 LP Covenant が必要 |
| 6 共通資産 | 未達。Phase 19 Token の現在の所有者承認を保ったまま permissionless な両方向 Swap に必要な委任経路は未実証 |

## Security model

- 追加・売却には正規の Pool と同じ Covenant ID の入力を要求する。Script は認証出力の索引、後継テンプレート、金額、状態の数量を検証する。名前や銘柄ラベルを資産認証に使わない。
- 買いも売りも実額と最小受取を検査し、取引手数料は Reserve に残る。比例追加は厳密一致を要求する。比例回収は切り捨て、残りの端数は最後の LP が回収する。
- LP の回収は登録鍵の Schnorr 署名と本人の P2PK 受取先を必須とする。後継 Pool と KET・KAS の回収出力を特定する。トークン出力用 1 KAS とネットワーク手数料は標準 KAS 入力で賄う。最後に残る LP が鍵を失うと、その持分の回収経路も失われる。
- 入力 Reserve は最大 100,000,000,000 sompi、数量と LP 総数の上限は 10,000。売りの最大乗算は 997,000,000,000,000,000 未満または同値で、符号付き 64-bit に収まる。入金と回収の乗算は最大 1,000,000,000,000,000。入力範囲を Script とアプリで制約する。各 LP の全持分回収が 1 KET・1 KAS を下回る後継状態を拒否する。
- Pool outpoint は共有物で、価格提示と署名後に別取引が先に成立する場合がある。敗者は最新状態で再見積もりが必要。スリッページ、価格操作、先回り、MEV、価格比変動時の impermanent loss は残る。Spot price を外部価格オラクルとして使わない。
- REST の承認記録を wRPC の同一 Devnet、REST sink、承認ブロックで照合する。実 UTXO は wRPC の outpoint、Script、ID、金額で照合する。Indexer 遅延時は書き込みを進めない。保管・回収条件は Script とノードが強制する。Storage mass、手数料レート、利用可能な fee UTXO は別の制約。

## 異常系と競合

| 検証層 | 結果 |
|---|---|
| 実ノード | トークンの増量・減量、実 KAS Reserve の改変、偽 Covenant ID、最低受取違反、取引手数料回避、不正な LP 増加、別人の回収署名、送金先改変、回収額改変を拒否 |
| 二つの Borsh wRPC 接続 | 同一 Pool の Swap 対 Swap は片方だけ承認。勝者の後継 Pool から売却を構築して承認。消費済み outpoint に対する別の Swap と回収をアプリで拒否 |
| 公式 Script VM | 取引手数料整数境界、負数・ゼロ・契約上限を超える 64-bit 整数、別 genesis のトークン、入金比率改変、持分の改変・回収可能額を失う Swap を拒否 |
| HTTP アプリ | 残高不足、スポンサーが手数料と carrier を支払えない場合、持分超過、登録外 LP、持分ゼロ、上限超過、最低受取不足、古い状態を拒否。Simnet 設定では 403 |

未実施の組み合わせは Swap 対 Add、Swap 対 Remove、Remove 同士、別プールの並列送信。独立した転送可能 LP の偽造・別 Pool 混入ケースは未実装。Mass 上限超過の実ノード投入と最大手数料に対する限界測定は行っていない。正しい取引と誤った署名の負例が同じ TXID を持つ場合があるため、署名負例には submit の拒否結果を用いた。

## Devnet 実測

SDK の mass は集約値。取引手数料欄は入力に対する価格計算上の 0.3% で、KET の端数を別 UTXO に発行しない。ロック額は Pool の実 KAS。LP 持分の発行・焼却は、初期化・追加・回収と同じ取引なので独立した mass はない。

Advanced Covenant ID は `b46c3155946358acd974339c93c08141e3dc1a7a524f806ed2b31b70141795ad`。各承認後に全体の 10,000 KET を照合した。旧 Covenant UTXO の消費、後継の金額・Script・outpoint、REST と wRPC の承認を確認した。

| 操作 | TXID | Pool KET / KAS | Alice / Bob | Inputs / Outputs | Script bytes（各支出） | SDK mass | Network fee KAS | Trading fee（入力換算） |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| mint | `f19a87a1417afbe2077577093df44fac2681ddab8abacce6dbd9318f05fa222a` | — | — | 1 / 2 | — | 41,783 | 0.04548300 | — |
| initialize | `6ba9109cb250f3664d299a988b599c7c514587587269d0e36566281aff35f1ca` | 1000 / 10.00000000 | 1000 / 0 | 2 / 3 | 3304 | 42,204 | 0.04890400 | — |
| allocate | `8a10ca0f91831d7a954b72051c522b32fe9a3e9a1a5f71b977c7b888b759fcf7` | — | — | 2 / 3 | 3304 | 60,814 | 0.06751400 | — |
| add | `f3084efbd2bd46a2eb942fdf5eb70e66daa5ba03a60a01712a8ad13a6d72dcf3` | 1500 / 15.00000000 | 1000 / 500 | 3 / 3 | 3304 + 3304 | 8,451 | 0.01815100 | — |
| buy | `2b988acb3ce114d90d3a0dcbf187547cf2faea637e156dff6b4ac98260ce2453` | 1407 / 16.00000000 | 1000 / 500 | 2 / 3 | 3304 | 40,746 | 0.04744600 | 300000.000 sompi |
| sell | `48a34275ccf7b40fa16b39c1dda15cb36dd63ba50b1d2ff9fab1a51fdffa6aef` | 1500 / 15.01079201 | 1000 / 500 | 3 / 3 | 3304 + 3304 | 8,452 | 0.01815200 | 0.279 KET |
| dave-buy | `09b81e84470c96d8792e7b4620dc012d37757c382c82a237ee4517d48f3a7bc5` | 1407 / 16.01079201 | 1000 / 500 | 2 / 3 | 3304 | 41,388 | 0.04808800 | 300000.000 sompi |
| dave-sell | `9bf0aa349572e968c943887f8e15942db5b1151e0dd469ced768a808b9aaf5c8` | 1500 / 15.02091680 | 1000 / 500 | 3 / 3 | 3304 + 3304 | 8,452 | 0.01815200 | 0.279 KET |
| race-buy | `c98e496f47cafbfda4e8d1aa4c02fbb99685a8f294b8eace43ee7c72cfa5e717` | 1407 / 16.02091680 | 1000 / 500 | 2 / 3 | 3304 | 43,056 | 0.04975600 | 300000.000 sompi |
| race-sell | `aedbdbbf51dbf0654151192acc54d5abd380ee5a54c2369fc54dd900fb2da76c` | 1500 / 15.03041562 | 1000 / 500 | 3 / 3 | 3304 + 3304 | 8,452 | 0.01815200 | 0.279 KET |
| alice-partial | `4279e8204d1a5fe291cee8f0ac7d6ad090869156f766471e283a55b0bfa3cb65` | 1300 / 13.02636021 | 800 / 500 | 2 / 4 | 3304 | 53,991 | 0.06069100 | — |
| bob-exit | `cd3e2056b1a783f665543119c16f129cc1ce5768af6aa1d6563c1198df3ebf3b` | 800 / 8.01622167 | 800 / 0 | 2 / 4 | 3304 | 46,547 | 0.05324700 | — |
| alice-exit | `ea1311c707d5bac8aad6901cb98d01514fd36dcad9465d7a2f019567b4328bb8` | 0 / 0 | 0 / 0 | 2 / 3 | 3304 | 42,743 | 0.04944300 | — |

競合した Swap の敗者は `53c637c1ac1a21dae9c559a0cb3cc61488bd160ac8a72679c601a5509ff92d71`。勝者は Carol の注文。競合後の売却が承認され、回収前の Reserve は 1,500 KET / 15.03041562 KAS。

- Alice が 200 持分を焼却。200 KET と 2.00405541 KAS を回収。KAS 出力は `4279e8204d1a5fe291cee8f0ac7d6ad090869156f766471e283a55b0bfa3cb65:2`。
- Bob が 500 持分を焼却。500 KET と 5.01013854 KAS を回収。KAS 出力は `cd3e2056b1a783f665543119c16f129cc1ce5768af6aa1d6563c1198df3ebf3b:2`。
- Alice が残り 800 持分を焼却。800 KET と 8.01622167 KAS を回収。KAS 出力は `ea1311c707d5bac8aad6901cb98d01514fd36dcad9465d7a2f019567b4328bb8:1`。

Phase 15 の実測は初期化 42,204、買い 40,540、売り 4,172。Phase 23 は初期化 42,204、Carol の最初の買い 40,746、売り 8,452。Reserve、トークン数量、入出力金額が異なる条件の記録。[Phase 15 実測](phase-15-amm-verification.md)

## 資金返却と残る UTXO

- 最小回収条件の追加前の予備検証。Faucet から 30.00000000 KAS を取得し、10 件で 25.54809000 KAS を返却。通常 KAS は全役割で残高 0。Pool Reserve は 0。専用 KET 出力 4 件に 4.00000000 KAS の carrier が残る。
- 最終版。Faucet から 34.00000000 KAS を取得し、12 件で 29.40414100 KAS を返却。通常 KAS は全役割で残高 0。Pool Reserve は 0。専用 KET 出力 4 件に 4.00000000 KAS の carrier が残る。

最終版で残る専用 KET の内訳。通常 KAS 返却とは別の出力で、セッションと鍵に依存する。

| 所有者 | KET | Carrier KAS | Outpoint |
|---|---:|---:|---|
| issuer | 8500 | 1.00000000 | `8a10ca0f91831d7a954b72051c522b32fe9a3e9a1a5f71b977c7b888b759fcf7:1` |
| alice | 200 | 1.00000000 | `4279e8204d1a5fe291cee8f0ac7d6ad090869156f766471e283a55b0bfa3cb65:1` |
| bob | 500 | 1.00000000 | `cd3e2056b1a783f665543119c16f129cc1ce5768af6aa1d6563c1198df3ebf3b:1` |
| alice | 800 | 1.00000000 | `ea1311c707d5bac8aad6901cb98d01514fd36dcad9465d7a2f019567b4328bb8:0` |

### SDK 小口返却

最新版の別セッションで、ブラウザの **Generate Participants**、**Fund dave**、**Return Selected Wallet KAS** を使った。0.17021700 KAS を払い出し、SDK の小口経路で 0.16859300 KAS を返却した。Mass 1,624、ネットワーク手数料 0.00162400 KAS。REST と wRPC で承認を照合し、Dave の通常残高は 0 になった。この払い出しと返却は上の本試験の集計外。

- 払い出し TXID `35652d4dcfeb75eea76b33e16e5eb27bd0054dd0fc2a84cf8d50d52f612fffe9`
- 返却 TXID `5ed28be02e7764984b6bf9cb232ef53d6bc359f2dd5190facc28b228d1b67b07`

## 回帰

既存 JavaScript テスト 20 件、既存 Python の Policy/Silverscript テスト 34 件、共通ジャーナル 3 件が通過。Advanced AMM の追加 Script VM テスト 3 件が通過。旧・新の HTTP ルートがそれぞれ異なる契約を返すことと、Simnet 設定時の HTTP 403 を確認した。
