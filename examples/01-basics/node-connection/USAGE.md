# Node Connection の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/node-connection)

Node Connection は、アプリから既存の Kaspa ノードに情報を取りにいけるか確かめる画面です。ウォレットやテスト KAS は不要です。

## 操作手順

1. [共通の起動手順](../../../docs/getting-started.md)に従ってアプリを起動します。
2. **Refresh** を押します。
3. **Connected** が表示され、**Network** が `devnet`、**Node version** が既存ノードの `2.1.0` と一致することを確認します。
4. 後続サンプルを使う場合は **UTXO index** が **Enabled** であることも確認します。

## 表示の読み方

| 項目 | 見るポイント |
|---|---|
| Sync status | ノードが報告する同期状態です。RPC の接続状態とは別です。 |
| Virtual DAA score | チェーンの進行の目安です。Miner の稼働中に値が進むことを確認できます。 |
| DAG block count / header count | ノードが把握するブロックとヘッダーの件数です。 |
| Sink hash / DAG tip hashes | DAG の選択ブロックと先端のハッシュです。 |

接続エラーが出た場合は、既存ノードが起動しているか、アプリが設定する wRPC のポート、エンコード方式、ネットワークが一致するかを確認します。接続できても送金の承認が進まない場合は、別途 Miner と REST Indexer の稼働を確認します。
