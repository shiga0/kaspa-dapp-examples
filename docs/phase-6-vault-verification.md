# Phase 6 Basic Vault 検証記録

検証日 2026-12-06（日本時間）。既存 kaspa-dev-lab の Devnet kaspad 2.1.0、Miner、Borsh wRPC、REST、Simply Kaspa Indexer を使用しました。

## 再現方法

```sh
docker compose config --quiet
docker compose up -d --build
for suite in examples/01-basics/tests/*.test.mjs examples/05-governance/voting/tests/*.test.mjs examples/06-security/*/tests/*.test.mjs; do
  docker compose exec -T node-connection node --input-type=module < "$suite"
done
```

ブラウザの **Security → Vault** で、別々の一時ウォレットを使って通常出金と緊急回収を実行します。各 Vault に 10 KAS を入れ、別入力で手数料を供給します。 [画面操作手順](../examples/06-security/vault/USAGE.md) · [設計と公式仕様](../examples/06-security/vault/README.md)

## 検証方法の区別

- ローカル Script 検証は公式 Python SDK の合成取引で実施しました。短すぎる sequence、回収先変更、元本減額、Vaulted からの直接回収を拒否しました。
- 手数料入力の不足と相対 DAA 境界はローカルの単体テストで確認します。
- 実 Devnet は、正規に構築・署名した取引と、明示的に条件を破る試験取引を区別して記録します。承認は REST の承認ブロックと wRPC、消費と着金は wRPC UTXO Index で照合します。

## 初回検証で残ったテスト出力

初回の Chrome 検証では、承認の読み取りと Deposit が重なった際に検証スクリプトが終了し、検証セッションを再開できませんでした。修正版では取得開始時点の履歴を返し、承認未取得の表示も処理します。初回の取引は REST で承認済みと確認しました。10 KAS の Vaulted 出力 `3f4e968534d6e3ece0e9b3d51f659edb592364c848a12135dd9d6eb39b42c21d:0` と、同じ取引の釣り銭 `:1` の 2.990726 KAS は、その検証用鍵を失ったため返却できませんでした。

## Chrome と実 Devnet の結果

二つの独立した一時ウォレットに Faucet から各 13 KAS を入金し、それぞれ 10 KAS の Vault を作成しました。各取引の REST 承認と wRPC の仮想チェーンを照合しました。旧 outpoint の消費と新出力の存在を wRPC で確認しました。

| 経路 | 状態 | 承認済み TXID（元本は出力 0） | 元本 | 手数料 |
|---|---|---|---:|---:|
| 通常出金 | Vaulted | `82b2c579beb062060c523e5a50baa61d6f0ee8daf723113237e5cce9017ec84e` | 10 KAS | 0.009274 KAS |
| 通常出金 | Pending | `10381c1f706ad5111cc7fee43208fbf204b098bd3bb38e110356da7cf67173aa` | 10 KAS | 0.006425 KAS |
| 通常出金 | Withdrawn | `93efddd06cacd612e85357b5ffd8544a4c1047cbb2b02551c1ee86eb910f5e95` | 10 KAS | 0.006414 KAS |
| 緊急回収 | Vaulted | `8b65c6537dd194b54eb7da9152e7a57667231f9aa9590cdf6beb33d9dff4f55b` | 10 KAS | 0.009274 KAS |
| 緊急回収 | Pending | `684e172c4cc031156c085350a19259a24be2807f1ea6977ce34fcb54ff4e0f1c` | 10 KAS | 0.006425 KAS |
| 緊急回収 | Recovered | `eda9c16ea0bf5f862779b922ba234d296356bbe147691817d811604af64e94f3` | 10 KAS | 0.006414 KAS |

両経路とも Vaulted、Pending、終端出力で 10 KAS を維持しました。Vaulted と Pending の Covenant ID は各経路内で一致し、終端では設定済みの通常受取先または Cold の通常 P2PK 出力に着金しました。遷移手数料は元本とは別の入力が負担しました。

- 通常出金の Covenant ID は `0af6c2b6958dd89526efde72432b7bff8b6751c90036adb0d8aa64be0bb070aa`。残り 420 DAA 単位の時点で早期出金の拒否を確認し、既存 Miner による成熟後に正常出金しました。残余の **12.971107 KAS** を 2 取引で Faucet に返却し、資金元と Cold の残高はともに 0 KAS になりました。
- 緊急回収の Covenant ID は `454ae2b959ee1bb9f79bb78ab5ef8da110023e6cd0f6d93c27fa2a1df903c531`。残り 762 DAA 単位を観測した直後に回収を送信し、Cold の着金を確認しました。残余の **12.971107 KAS** を 2 取引で Faucet に返却し、資金元と Cold の残高はともに 0 KAS になりました。

| 異常系 | 確認した層と結果 |
|---|---|
| Hot Key による直接送金、別の Pending Script、短縮した遅延 | 実ノードが署名スクリプトの検証で拒否 |
| 早期通常出金 | 通常 API は HTTP 409。入力 sequence 0 の試験取引を実ノードが CSV 下限不足で拒否。単体テストでも短い sequence を拒否 |
| 回収先の変更、未登録の回収鍵、破損署名 | 実ノードが拒否。回収先変更はローカル Script でも拒否 |
| 元本の減額、5 KAS を費用へ回す試験 | 実ノードが拒否。ローカル Script でも元本減額を拒否 |
| 通常出金先の変更 | ローカル Script が拒否。実ノードへの異常取引の送信なし |
| 使用済み outpoint の再使用 | アプリが HTTP 409 で拒否し、wRPC で消費済みを確認 |
| 残高不足、手数料不足 | 未入金での Deposit を HTTP 409 で拒否。費用を払えない入力は単体テストで拒否 |
| Devnet 以外 | Simnet 設定の一時アプリで Vault API が HTTP 403。実ノードへの送信なし |

Vault と既存サンプルの単体テスト **15 件**が成功しました。

両シナリオの返却後、承認いただいたアプリ更新を実施しました。ポート 8787 で Vault の画面・状態 API、Node Connection の Devnet 応答、既存サンプルの画面を確認しました。
