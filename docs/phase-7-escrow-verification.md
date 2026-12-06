# Phase 7 Basic Escrow 検証記録

## 環境と再現手順

既存 kaspa-dev-lab の Kaspa Devnet v2.1.0、Borsh wRPC、REST、Indexer、CPU Miner を使用した。Escrow は同じアプリイメージで動作する。コンパイルと ABI 生成は Python SDK 2.1.0、取引構築、署名、送信は WASM SDK 2.1.0 を使う。

既存アプリの一時鍵を維持する場合は、別ポートで検証用アプリを起動する。Faucet ボリュームは既存アプリと共有するため、検証中は同時に Faucet から払い出さない。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8788:8787 --name kaspa-escrow-verification node-connection
```

`http://127.0.0.1:8788/escrow` で [操作手順](../examples/02-payments/escrow/USAGE.md) に沿って実行する。入金と決済の承認を画面で確認する。REST の `GET /transactions/{txid}` の `is_accepted`、アプリの承認照会による wRPC の仮想チェーン所属と突き合わせる。決済前に Escrow にあった outpoint が消え、受取先に決済 TXID の出力0として10 KASが見えることを `GET /api/devnet/account?address=...` で確認する。

```sh
for test in $(find examples -name '*.test.mjs' | sort); do
  docker exec -i kaspa-escrow-verification node --input-type=module < "$test" || break
done
docker exec -i kaspa-escrow-verification python3 -I -c '__file__ = "/app/02-payments/escrow/tests/escrow_test.py"; import sys; exec(sys.stdin.read())' < examples/02-payments/escrow/tests/escrow_test.py
```

## 設計と制約

固定の元本・受取先は4経路すべてで Silverscript が検証する。手数料は入力1から供給する。預託 UTXO の Covenant ID を照合し、決済後は通常の P2PK UTXO として確認する。商品説明、提案、署名進捗はセッションに記録する。期限や相対 DAA を使う返金経路は将来の検討対象とする。

[Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Rusty Kaspa WASM 署名 API](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/wallet/core/src/wasm/signer.rs)

## 実 Devnet の正常系

Chrome から3役のウォレットを用意し、Faucet の45 KASで検証した。4経路で独立した預託 UTXO を作成した。すべての入金と決済で REST の `is_accepted` と wRPC の仮想チェーンを照合し、旧 UTXO の消費と受取先の10 KAS出力を確認した。

| 経路 | 預託 outpoint | 決済 outpoint | 決済手数料 KAS |
|---|---|---|---:|
| 正常支払い | `efccecea316333b99b07f5da783bdd9767af54995f285e4c78fe6f9ddc893f64:0` | `1fb7af7f867900584cb633fa0929442c8a9c26389251695eeccaaa68d1f5a907:0` | 0.00747200 |
| 合意返金 | `0197f340898781235d7112dedf8f8b5e784eb5ed85b7d52a7eac801c9aa735f5:0` | `458862bd39245f1c382598b0e4b07c8e6bc16f36102786f6ce76ae05265686a6:0` | 0.00753800 |
| Seller への仲裁 | `2567b20caef1000fd1c1cb6d85da52ddf015f3a6a2cc0ee45a70600c6b0bb095:0` | `36532c94d621c2e3d3f5a26628bbf0a425cd2506d3ad95b3fbf182840e9c7189:0` | 0.00753800 |
| Buyer への仲裁 | `eca4b06e24791ae9a70bb1634f325b3dc84c35a7cb0397c8cf052aa384bb89ac:0` | `cc32f5dc17f624a9ff230907117a84134aa407eaf1676dfead46474dcb4f1db4:0` | 0.00753800 |

預託 UTXO の Covenant ID は表の順に次のとおり。

- `d1cc6f5cf63c63e66216f30e5282a0a51c7c4aaab1349dabb6ef4d651c5163da`
- `40605aca41d7f3cc58ebdce103bd2e1ad642cded46a31fd72d0eeb3b394abd49`
- `46e6d754306e05d68a742a64706a08a4246af412cee7570ebb3f85b6adef7f62`
- `19e155d884a103f8b43aec6686bf2d226ca259217631b7b173e7372d2f421ba8`

## 異常系と回帰テスト

| 検証層 | 観測結果 |
|---|---|
| アプリ | 必要署名前の送信、重複署名、対象外の役割、使用済み outpoint、未入金での預託を HTTP 409 で拒否。同じ決済の同時送信では一方を受理し、他方を処理中として HTTP 409 で拒否。Testnet 設定では HTTP 403。 |
| ローカル Script | 4経路で誤った宛先、元本減額、元本の半額を手数料に回す形、別入力の欠落を拒否する箇所をトレースした。合成署名のため妥当な出力では署名検証まで進むことを確認した。 |
| Devnet ノード | Buyer単独返金、Seller単独支出、Arbiter単独支出、重複署名、未登録鍵、破損署名を拒否。支払い先と返金先の差し替え、元本1 sompi減額、過大な手数料、署名後の金額変更も拒否。 |

既存6ファイルの回帰テスト計15件と Escrow のローカル Script テストが成功した。既存サンプルの画面13ルートと Node Connection API の HTTP 応答も確認した。競合は同一セッションから送信し、アプリの直列化で確認した。独立クライアントが競合取引を同時に直接送信する実ノード試験は未実施。

## テスト資金の返却

4経路の通し検証を2回実施し、各回45 KASのうち手数料を除く44.924366 KASを、5取引で Faucet へ返却して承認を確認した。両回とも Buyer・Seller・Arbiter の検証後残高は0 KAS。Escrow に未回収の預託 UTXO は残っていない。初回は検証スクリプトが承認応答を先に参照して一時停止したため、同じブラウザプロファイルを再開し決済と返却を完了した。

追加検証では、10.0001 KAS の資金入力で預託すると、お釣りを含む取引の mass が SDK の許容範囲を超え、HTTP 422 で送信前に拒否された。資金不足時の拒否を確認したが、見積り後の手数料差し引きだけで失敗する経路は単独で再現していない。正常決済に相当する異常系リクエスト3種類は HTTP 400 で拒否し、署名後に送金先を変更した取引は Devnet ノードが拒否した。

追加検証の最初のブラウザは、想定していた HTTP 409 と実際の HTTP 422 の違いで検証スクリプトが中断した。同じプロファイルを再起動したが一時ウォレットを復元できず、Faucet から入金した10.0001 KASが Buyer の通常 UTXO に残った。wRPC で outpoint `67f1d4ca19caab712950796ae1b719eeee2e7aea80f0bb9dc69680b361cc7997:0` を確認した。
再試行は一つのブラウザセッションで完了した。手数料を除く22.97318400 KASを3取引で Faucet へ返却し、3役すべての残高が0 KASになった。
