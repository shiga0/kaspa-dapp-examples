# Phase 1 検証記録

検証日 2026-12-06（日本時間）。既存の `kaspa-dev-lab` と同じ Devnet を使用しました。

## 既存インフラ

- kaspad 2.1.0 の Borsh wRPC は `host.docker.internal:17310` で応答し、UTXO Index は有効。Miner の起動後、DAA score の増加を確認。
- Miner は `kaspanet/cpuminer` の既存イメージ、内部 gRPC の 16310 番、1 スレッド、`--mine-when-not-synced` で稼働。報酬先は既存コンテナの `--mining-address` で固定され、Wallet で生成したアドレスとは異なる。
- REST の `/info/health` は、採掘停止時にはノード・database ともに未同期、起動後にはいずれも `isSynced: true` を返した。観測した `blueScoreDiff` は起動後 10。
- `/openapi.json` でローカルの API スキーマを確認。 `GET /addresses/{kaspaAddress}/balance` と `GET /addresses/{kaspaAddress}/utxos` は公開照会用、`GET /transactions/{transaction_id}` は取引検索用。 `POST /transactions/acceptance` は `{ "transactionIds": [...] }` を受け取り、各 ID の `accepted`、`acceptingBlockHash`、`acceptingBlueScore`、`acceptingTimestamp` を返す。
- Covenant については、wRPC の UTXO モデルにある `covenantId` を取得するよう実装。REST OpenAPI の取引モデルには `covenant_id` と `covenant_authorizing_input`、ブロックの出力モデルには `covenant` がある。実 Covenant UTXO の値は未検証。

## テスト

```sh
docker compose config --quiet
docker compose up --build -d
docker compose exec -T node-connection node --input-type=module < examples/01-basics/tests/devnet.test.mjs
```

| ケース | 結果 |
|---|---|
| Chrome でトップページ、Node Connection、Wallet、Balance、UTXO Management、Transfer に移動 | 確認。Node Connection に実ノードの情報を表示 |
| Chrome でウォレット生成と初期照会 | 成功。公開 Devnet アドレス、0 KAS、0 UTXO を表示 |
| 既存 Miner の公開アドレスを照会 | 成熟済み・未成熟 coinbase を取得。鍵・シードへのアクセスなし |
| 実 REST の承認照会 | 既存 coinbase の承認と、未知の ID の未確認を区別。承認ブロックの wRPC 照合に成功 |
| 合成 UTXO を使う公式 SDK テスト | 成熟境界、UTXO のページ取得、入力指定、金額・手数料・釣り銭が一致する生成、検証付き署名に成功 |
| 異常系 | Mainnet アドレス、精度超過、残高不足、未成熟入力、署名前送信、消費済み入力、異なる Origin、無効なページを拒否 |

## Faucet を含む実 Devnet テスト

初回は承認を得て元の Miner を一時停止し、同じイメージを Faucet の新規公開アドレス宛てに実行しました。報酬の DAA score 差が 1,000 に達するまでは成熟額 0。DAA 98,989 で成熟額 1,056 KAS を確認し、一時 Miner を終了して元の Miner を再開しました。既存鍵ファイルと Compose 設定は参照先の調査対象外とし、既存ノードとデータはそのまま使いました。

Chrome で空の Alice・Bob ウォレットを生成し、Faucet の既定額 100 KAS を Alice に配布。承認後に Alice の残高 100 KAS と 1 UTXO を確認しました。続いて Alice から Bob へ 10 KAS をプレビュー、署名、送信し、承認を確認しました。

| 観測点 | Alice | Bob |
|---|---:|---:|
| 開始時 | 0 KAS / 0 UTXO | 0 KAS / 0 UTXO |
| Faucet 承認後 | 100 KAS / 1 UTXO | 0 KAS / 0 UTXO |
| Alice → Bob 承認後 | 89.997964 KAS / 1 UTXO | 10 KAS / 1 UTXO |

- Faucet → Alice の TXID は `150d103c03c438bb9c39a9f0b1fc8bce6c5ea0f4ec571e256ccce34033660746`。出力 `:0` は次の送金に消費されました。
- Alice → Bob の TXID は `fef1fa7ec3cdc3f59f406c46321add5e2db2cb75fe2ce53db78869172b38d00c`、手数料は 0.002036 KAS。出力 `:0` は Bob、`:1` は Alice の釣り銭です。
- REST の取引照会で承認済みを確認し、REST と wRPC の両アドレスの残高および outpoint は一致しました。
- Faucet の 0 KAS、上限超過、Mainnet 形式の宛先、異なる Origin を拒否。Faucet 画面で設定された既定額を確認し、別の検証では 5 KAS への入力変更で入金しました。
- Faucet の専用鍵ファイルは UID 1000・権限 0600。アプリ再作成後も Faucet アドレスと残高を保持しました。HTTP 公開は `127.0.0.1:8787`、異なる Host の Faucet API 要求と Mainnet の起動設定は拒否しました。
