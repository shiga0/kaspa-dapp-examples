# Phase 33 Speedrun Kaspa 検証

2026-12-07 のローカル Devnet v2.1.0 を使用。既存 kaspa-dev-lab、Miner、Borsh wRPC、REST、Simply Kaspa Indexer、Faucet、WASM/Python SDK v2.1.0 を再利用しました。テスト用 Chrome DevTools をループバックで起動し、既存ユーザーの Wallet や Cookie は使用していません。

## 再現

[Getting Started](speedrun-kaspa/getting-started.md) に沿って新規ディレクトリに Starter を展開します。最初の `test` は失敗する状態です。TODO だけを編集して再試験し、空いているポートに deploy します。

```sh
sh speedrun/devtool.sh setup
sh speedrun/devtool.sh start /tmp/new-learner
sh speedrun/devtool.sh test /tmp/new-learner
# TODO を実装し、もう一度 test してから deploy
SPEEDRUN_PORT=8855 SPEEDRUN_CONTAINER=kaspa-speedrun-final sh speedrun/devtool.sh deploy /tmp/new-learner
SPEEDRUN_PORT=8855 sh speedrun/devtool.sh verify
# 専用 Chrome DevTools ポートと、websockets を利用できる Python を用意
PYTHONDONTWRITEBYTECODE=1 python3 examples/speedrun/tests/live.py 9268 /tmp/kaspa-phase33-final-public.json 8855
# Phase 32 ABI 表示版の再試験
PYTHONDONTWRITEBYTECODE=1 python3 examples/scaffold/tests/live.py 9267 /tmp/kaspa-phase33-baseline-public.json 8852
```

再実行時は未使用のコンテナ名・ポート・ジャーナルパスを指定します。上記の UI は 8854 で初回検証し、参照リンクとテスト済み表示の追加後に 8855 で再試験しました。

## 既存基盤と課題テスト

- 既存回帰は JavaScript 29件、Python／Script VM／共通セッション 61件の計90件に合格。Python のうち共通セッション3件はホストで実行し、他は Speedrun と同じアプリイメージを使用しました。
- 元の Starter では JavaScript 3件と Counter VM の正常例が意図どおり失敗。TODO 編集後は JavaScript 3件と Counter Script VM 9例が成功しました。
- ネットワークを切った隔離コンテナで Simnet 設定を与え、Speedrun API が HTTP 403 を返すことを確認。Cookie なしの照会には進捗判定の対象となる Wallet、Transfer、Counter が含まれませんでした。
- 00 は同期済み Node 2.1.0 と REST Indexer の結果を照合。01 は通常の Preview／Sign／Submit API をブラウザセッションで実行し、1 KAS の受取出力、3.997964 KAS の釣銭、旧 UTXO の消費を確認。無効アドレスを 400、資金不足と古い入力を 409 で拒否しました。
- 02 は ABI の entrypoint を確認し、Counter の count 0 → 1、3 KAS の維持、同じ Covenant ID の後継を確認。改変した後継は Devnet ノードが拒否し、正当な Close が承認されました。
- 00〜02 の Completed をブラウザで確認。02 はローカル進捗に保存されました。ブラウザ自動化と同じ UI が呼ぶ API を組み合わせた試験です。初学者による手動ユーザビリティ試験は未実施です。

## 初回の公開証跡

初回は94秒。通常送金の手数料は 0.002036 KAS。Counter の承認は Indexer の承認行と wRPC のチェーンブロックを照合し、受け継がれた UTXO を確認しました。Covenant ID は `d2ffb3aa907f5b99fc5b70eae724d489a8eb5e3b467ec03b812a60014515162c` です。

| 操作 | 公開 TXID | Fee KAS | SDK mass |
|---|---|---:|---:|
| Transfer | `48963f440f16887ebbbb1d5572d6ddcd3f6547b51a40367bd397962dea46b36a` | 0.00203600 | — |
| Counter Genesis | `d8bcef1d166d6c29a81fbc7f6515e0dc369ad4f5db27e1054f0139936b7f490b` | 0.01811600 | 14416 |
| Counter Increment | `b50e76a8086983493fc07295adc75e6d635d43516f85e4d9e8f7bd97bd1625fc` | 0.00966200 | 2962 |
| Counter Close | `bd4d681d153008c3f6071f55c934936b259482b64c74755429689852d9a7658a` | 0.00833500 | 1635 |
| 改変後継、ノード拒否 | `e108ef436eef6e85bdcd38d909ac98d061715de2e870cfe97b595cf4678dae54` | — | — |

初回の Faucet 払い出しは 12 KAS。教材の 1 KAS 送金と Sweep 3件で計 11.956979 KAS を Faucet に戻しました。差分 0.043021 KAS はウォレットの手数料です。通常残高と未回収 Covenant はゼロです。公開ジャーナルは試験機の `/tmp/kaspa-phase33-public.json` にあります。

## 8855 での再試験

新しい Wallet で 96 秒。3課題が Completed になり、Counter Increment `95e8f299a4588a29fec4a3d11529bf0adf6e85d34c8e75026c817f6cf221e5c7` と Close を承認、改変後継を拒否しました。12 KAS 払い出しのうち 11.95697900 KAS を Faucet に返し、残高と未回収 Covenant はゼロです。ジャーナルは `/tmp/kaspa-phase33-final-public.json` にあります。同期表示追加後の最終プレビュー 8856 ではページ、参照先、接続状態を確認しました。

## Phase 32 ABI 表示版の再確認

別の専用 Chrome プロファイルとアプリ 8852 を使用。74秒で Counter の Genesis、Increment、Close と Relative Timelock の Genesis、期限後 Close が承認されました。Counter Increment の TXID は `20d44385f537ae5f1cf1e819f0580e7ba7148d1dc8195916635f9b5a0a6246be` です。9 KAS の払い出しに対し 8.930617 KAS を返却し、残高と未回収 Covenant はゼロでした。公開ジャーナルは `/tmp/kaspa-phase33-baseline-public.json` にあります。[Phase 32](phase-32-scaffold-verification.md)
