# Phase 3 Voting Level 1 検証記録

検証日 2026-12-06（日本時間）。Apple Silicon 上の Docker Compose と既存 kaspa-dev-lab の kaspad 2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer を使用しました。Phase 0〜2 の検証記録を確認し、Phase 1 の通常 Transfer が Chrome で検証済みであることも確認しました。

## 実 Devnet の結果

Chrome でウォレットを生成し、既存 Faucet から 5 KAS を取得しました。初期化時の Silverscript は 180 バイト。Governance の Voting 画面で初期化し、YES、NO、YES の順で投票しました。

| 状態 | 承認された TXID（状態出力は `:0`） | ロック額 (KAS) | 手数料 (KAS) |
|---|---|---:|---:|
| YES 0 / NO 0 | `d79b60eb2e2633b0a389c5a6ea8196bcac927829ab32c3cbcd2c57c257fcf8a5` | 1 | 0.042026 |
| YES 1 / NO 0 | `5bf82dfb57ae0a951e56367616e9c72ace366cac8b9f7f74cb5186a58edea976` | 0.997677 | 0.002323 |
| YES 1 / NO 1 | `add03613c4c59f3f983e10ff72b68bd4d20f2336b7408320b49d6f45723b47b2` | 0.995354 | 0.002323 |
| YES 2 / NO 1 | `d1d7671108203474e336978c05a880475258b0fe28ea3ec8f8b62aa4d62de0c3` | 0.993031 | 0.002323 |

Covenant ID は全状態で `570502fa1a59549768a38fd4947d5d45d1bf20c10ec7d924ced469c347978bdb` でした。各回で REST の取引出力の Covenant ID と金額を照合し、承認ブロックが wRPC 上の仮想チェーンにあることを確認しました。wRPC で旧 outpoint の消費と、後続 outpoint の存在を確認しました。履歴は初期化を含む四つの承認ブロックを表示しました。

## 異常系と再現手順

| ケース | 結果 |
|---|---|
| 2 票以上増加、両方を増加、減少、無変更、反対側を増加 | 公式 SDK のローカル検証で拒否。ブラウザの **Test Invalid Vote** でも両方を増やす案の拒否を確認 |
| 不正な投票先、Covenant ID 変更、整数上限超過 | ローカルの契約検証で拒否。API でも不正な選択を HTTP 400 で拒否 |
| 使用済み outpoint の再使用 | 各投票後に直前の outpoint で要求し HTTP 409 |
| 同じ outpoint への同時投票 | 同一ブラウザセッションから並行要求を送り、処理中の片方を HTTP 409 で拒否。別の検証投票ではアプリのロックを介さず、同一 UTXO への YES と NO を Borsh wRPC で並行送信。一方だけが承認され、もう一方は mempool で既に消費済みとしてノードが拒否 |
| 未入金・ウォレットなし | 初期化を HTTP 409 で拒否 |
| 手数料不足 | 初期化の釣り銭と投票の後続出力が正になることを単体テストで検証。不足した取引の実送信は行わずローカルで拒否 |
| Devnet 以外 | Simnet 設定の一時アプリが Voting API を HTTP 403 で拒否。Mainnet 設定はプロセス起動を拒否 |

```sh
docker compose config --quiet
docker compose up -d --build
for test in examples/01-basics/tests/*.test.mjs examples/05-governance/voting/tests/*.test.mjs; do
  docker compose exec -T node-connection node --input-type=module < "$test"
done
```

ノード側の競合テストは、新しい検証セッションに Faucet から 3 KAS を配布して実取引を送信します。競合した入力は `b5d3a17adc83d2ab089308f24a38f97ca69f934f3ec061cda150c09f61a565b6:0`、承認された TXID は `6cecde7774e69b425fb25af915d244cfb814ccb622be65fbcf818220a79fd365`、拒否された TXID は `ec69ae7bb4356a05d4a448ba9d46945fd7aee5be936519e94eecd21e2264b354` でした。

```sh
docker compose exec -T node-connection node --input-type=module < examples/05-governance/voting/tests/live-race.mjs
```

[操作・設計手順](../examples/05-governance/voting/README.ja.md)

## 既存サンプルの回帰

- 既存の Counter と Devnet wallet／送金のテストを再実行し、全件成功しました。
- Chrome で Node Connection の応答、Wallet 生成、Faucet 入金、Balance と UTXO Management の表示、Transfer のプレビュー・署名・送信・承認を確認しました。100 KAS を受け取った送信者から 10 KAS を送り、釣り銭は 89.997964 KAS でした。
- Chrome で Counter の作成、`0 → 1`、Covenant ID 継続、承認、ローカル異常系を再確認しました。
