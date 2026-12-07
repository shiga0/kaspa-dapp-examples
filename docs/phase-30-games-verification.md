# Phase 30 Native Games 検証

## 既存 Devnet とセッション分離

既存 kaspa-dev-lab、Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、Faucet と WASM／Python SDK v2.1.0 を使用した。開始前は Node、Miner、Indexer、REST が稼働し、4コンテナの OOMKilled は false、メモリ使用量は順に 354.3 MiB、628 KiB、20.45 MiB、345.4 MiB（Docker 総量 11.67 GiB）。RPC に応答があった。ノードと Docker の設定は変更していない。Phase 29 初回試行の通常 UTXO 12 KAS は既知の未回収として扱い、既存セッションの認証に介入していない。

| 検証スコープ | 実際のアプリ | ブラウザ | 公開ジャーナル |
|---|---|---|---|
| Tic-Tac-Toe | 127.0.0.1:8846 | 専用 Chrome、DevTools 9260 | `/tmp/kaspa-phase30-public.json` |
| Dice と Lottery | 127.0.0.1:8847 | 別の専用 Chrome、DevTools 9261 | `/tmp/kaspa-phase30-draw-public.json` |
| Prediction Market | 127.0.0.1:8848 | 別の専用 Chrome、DevTools 9262 | `/tmp/kaspa-phase30-market-public.json` |

起動時に未作成状態を確認した。Cookie はポートごとに分離されないので Chrome のユーザーデータディレクトリを分けた。未開示の乱数、Salt、秘密鍵と Cookie は公開ジャーナルに保存していない。現在の画面は4つとも 8848 のアプリで利用できる。 [共通検証基盤](verification-framework.md)

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8848:8787 --name kaspa-games-verification node-connection
# Python websockets と、各ポートで別々の Chrome プロファイルを使用
PYTHONDONTWRITEBYTECODE=1 python3 examples/08-games/tic-tac-toe/tests/live.py 9260 /tmp/games-ttt.json 8848
PYTHONDONTWRITEBYTECODE=1 python3 examples/08-games/dice/tests/live.py 9261 /tmp/games-draw.json 8848
PYTHONDONTWRITEBYTECODE=1 python3 examples/08-games/prediction-market/tests/live.py 9262 /tmp/games-market.json 8848
```

## 到達結果

| Level | 実 Devnet |
|---|---|
| 1 Dice | 2人の Commitment、Reveal、決定論的な結果、Owner への全額回収 |
| 2 Lottery | 固定3枚の Ticket、重複拒否、登録締切、3人の Commit-Reveal、Winner 確定と元本回収 |
| 3 Tic-Tac-Toe | X・O の勝利、Draw、途中 Cancel、Timeout、終端 Close。全ケースで Owner が元本を回収 |
| 4 Prediction Market | YES と NO の登録、先行 Round で締切、Phase 24 Feed の正規 Round 2 で YES 確定。Market、Feed、別 Genesis の検証用 Feed を全額回収 |

各取引の受け入れを REST と wRPC の承認ブロックで照合し、旧 outpoint が消費されたこと、新規 outpoint と金額・Covenant ID が一致することを wRPC で確認した。ゲームの結果は非換金で、賞金や賭け金は発生しない。 [Games 設計](research/games-design.md) · [乱数の範囲](research/randomness-security.md)

## 異常系と競合

- **実 Devnet ノード**で Tic-Tac-Toe の手番違反、未登録署名、範囲外セル、占有セル、複数セル改変、盤面巻き戻し、手数改変、勝者・Game ID・Covenant ID 改変、後継欠落、元本減額、勝利後の Move、片方の署名だけの Cancel を拒否。正しい Sequence の期限前 Timeout はノードの Sequence lock が拒否し、Sequence 0・disabled bit は Script が拒否した。同じ正当 TXID は成熟後に承認された。
- **実 Devnet ノード**で抽選の Share・Salt・署名者・結果改変、チケット ID 改変と重複登録を拒否。Prediction の早すぎる Round、同一テンプレートの別 Oracle Genesis、結果改変も拒否した。
- **アプリ**で古い outpoint、Draw 後の追加 Move、二重 Commit／Reveal／Finalize、登録締切後の Lottery 参加や Prediction、Oracle の締切前 Publish を拒否。隔離 Simnet 設定の4ゲームでは HTTP 403。
- **公式 Script VM**で Tic-Tac-Toe の勝敗計算を本番ソースから抜き出し、両マークの全8ライン、Draw、Active と誤勝者を確認した。Prediction は Phase 24 の Feed と合成取引で YES／NO、価格、Round、Publisher テンプレート、identity・Genesis ID、Scale、終端の二重解決、元本の改変を検証した。
- **競合**は独立 Borsh wRPC 接続・手数料入力で、Move／Move、Move／Timeout、Cancel／Move、Dice の Reveal／Reveal、Lottery の Register／Register を実行し、各組で一方だけが受け入れられた。Prediction の登録と解決は同じ状態で有効になる段階がない。Resolve 同士と独立した複数 Game UTXO の明示的な同時投入は未計測。
- 最大 mass・過大な手数料の境界、実ノードでの Pair・Scale の差し替え、Lottery・Dice の Refund の実ノード試験は未実測。Prediction の Pair は Phase 24 の固定 KAS/USD プロファイルで、任意の Pair を L1 の Feed 状態から検出しない。署名だけが違う取引は同じ TXID になりうるため、拒否は各ノード応答で判定した。

## 取引計測

表の SDK mass は構築時の値。入力ごとの compute budget は30。3 KAS のゲーム元本と Prediction の 1 KAS Oracle 元本は手数料から分離した。Tic-Tac-Toe の初期 Script は 1,232 bytes。状態と固定値により実サイズは変動する。勝敗の計算は Move witness の一部であり、独立した Winner 取引はない。

| 操作 | TXID | 入力 / 出力 | SDK mass | 手数料 KAS |
|---|---|---:|---:|---:|
| Tic-Tac-Toe Genesis | `e507a1c84d9536fa656cca8060b5ee98d08027a0463be0d7994882eb518b8e09` | 1 / 2 | 14090 | 0.01779000 |
| Tic-Tac-Toe Move | `d77f97769efe89cc0c78579fff072577fc26d7894dee42c03332725cf2a7cc6d` | 2 / 2 | 2984 | 0.00968400 |
| Tic-Tac-Toe winning move | `c511af490a03dee73d8a61dedb4b276e56bbdaae11a30c6a2d85834a611aa437` | 2 / 2 | 2936 | 0.00963600 |
| Tic-Tac-Toe Draw | `35c651dff5ccf341b343662eaebd26b2780bd7b6c0750a2c849ceeea1087eb92` | 2 / 2 | 2738 | 0.00943800 |
| Tic-Tac-Toe Close | `62bba93fc09eb0e37024a3aad242a0873381f945c44a15b90ecf11011f5b3326` | 2 / 2 | 2526 | 0.00922600 |
| Tic-Tac-Toe Cancel | `e00b1bb3bb1bfe72479d8998f41c254eb19d879f95e50517b043c6a8860f65f5` | 2 / 2 | 2592 | 0.00929200 |
| Tic-Tac-Toe Timeout | `e96b526431a330b9926e2729b1675a2ba87d283ec49fbdfebfd0de9a395b4085` | 2 / 2 | 2526 | 0.00922600 |
| Dice Genesis | `51461e80c43cb8429629aa99207288cf228e59ddf2af9f76ef924c6b0dcc1442` | 1 / 2 | 13613 | 0.01731300 |
| Dice Commit | `295189caf4000e74cb2b9ed99dd5864df51d7b37ac82270a67e1fdaf5532fd21` | 2 / 2 | 3799 | 0.01049900 |
| Dice Open | `4dc05ee0ecfe60c74ef1f34c1b184a06756bc0db703862ef7e2f8d6a00e6c041` | 2 / 2 | 3699 | 0.01039900 |
| Dice Reveal | `ce514f1eb07be4d81cac2c2fd3348931916f0858d1b2441559a67d0858d24ba1` | 2 / 2 | 3800 | 0.01050000 |
| Dice Finalize | `3ef72a7b20299401b1e38410a3c8392e4995ff46d615be0a418de760c805f0ef` | 2 / 2 | 3699 | 0.01039900 |
| Dice Close | `edf2c9f982d370ec7ac029eb93df8cf7eaf30876e6cf5e99f248691d2106ae3d` | 2 / 2 | 3754 | 0.01045400 |
| Lottery Register | `6b36919e0debd87a748f0ae70cd07a1ea9d207c494fe72a2fd5485afff57b5cb` | 2 / 2 | 3767 | 0.01046700 |
| Lottery registration close | `13659fb410c30f17934326c2926603774ab1e42f3b3be4203d7a8d27bb3091e7` | 2 / 2 | 3765 | 0.01046500 |
| Lottery Finalize | `06b1d2aa8ad18bab73a121b9859cf0a972a66b3e2393df30454aba4a74b6dfa8` | 2 / 2 | 3699 | 0.01039900 |
| Prediction Feed genesis | `15b0b37a52e2de7f6b3e024beccf290d2c8297e02424b05b443ef3467021abb4` | 1 / 2 | 40079 | 0.04377900 |
| Prediction Genesis | `6ae50c657f829b79d4b80bd0b11b0041bef9264f6834509694acbd60455ee0f3` | 1 / 2 | 13680 | 0.01738000 |
| Prediction registration | `ad9ae28096a60ad1c646aea0df46d1ad4f3657c1c479181e6728aeec6aac0f88` | 2 / 2 | 3141 | 0.00984100 |
| Prediction Seal | `99ab9c469c6dddfce0c5b160fe2a2f6521cbb8dc2837f92e802fea0c6e6d0f24` | 3 / 3 | 24542 | 0.03424200 |
| Prediction Publish | `69e672f01dfee38f87bd408c631e547b68e484ce72108b53740a39633dcb39a2` | 2 / 2 | 31197 | 0.03789700 |
| Prediction Resolve | `1eb4f42935b54c1b2a006a1394238647e3af6fd97a207997691c2f54e08a923c` | 3 / 3 | 24429 | 0.03412900 |
| Prediction recovery | `8041d972d2b3c2c8d65718973365488464adc8fb6e70c4c00ed5cb5a95139baa` | 2 / 2 | 3128 | 0.00982800 |

実際の Genesis Script は Dice 2460 bytes、Lottery 2460 bytes、Prediction Market 1834 bytes。Dice の出目は 4、Lottery の当選は Ticket 3。

| 完了経路 | 取引数 | 合計手数料 KAS |
|---|---:|---:|
| Tic-Tac-Toe X 勝利と Close | 7 | 0.07531600 |
| Tic-Tac-Toe O 勝利と Close | 8 | 0.08684500 |
| Tic-Tac-Toe Draw と Close | 11 | 0.11167300 |
| Dice | 8 | 0.09056300 |
| Lottery | 14 | 0.15371100 |
| Prediction、模擬 Feed と検証クローンの終了まで | 11 | 0.25827200 |

## 検証資金と回帰

- Tic-Tac-Toeは 39 KAS を払い出し、12 取引で 38.55514800 KAS を Faucet へ返却。検証ロール残高はすべてゼロ、未回収の Covenant UTXO はゼロ。差分は取引手数料。
- Dice・Lotteryは 24 KAS を払い出し、7 取引で 23.74435800 KAS を Faucet へ返却。検証ロール残高はすべてゼロ、未回収の Covenant UTXO はゼロ。差分は取引手数料。
- Predictionは 16 KAS を払い出し、5 取引で 15.73360800 KAS を Faucet へ返却。検証ロール残高はすべてゼロ、未回収の Covenant UTXO はゼロ。差分は取引手数料。
- Tic-Tac-Toe の3試合目では各 3 KAS の回収出力と残額が複数に分かれ、手数料込みの単独入力を選べなかった。取引送信前の HTTP 409 を確認し、同一セッションの Owner に追加入金して再開した。
- 既存の JavaScript 27 件と Python／共通セッション 52 件は Games 中間ビルドで通過。新規の勝敗・Oracle 用公式 VM は4件が通過。最終イメージでの既存一括回帰の再実行は自動承認レビューの利用上限で実行されなかった。最終イメージでは4 API の非 Devnet 拒否と Prediction の実取引を確認した。
