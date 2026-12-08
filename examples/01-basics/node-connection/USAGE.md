# Node Connection の使い方

[画面を開く（8860）](http://127.0.0.1:8860/node-connection) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/node-connection.md)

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

## 画面・仕様・ボタン

![Node Connection の初期画面](../../../docs/learning-guide/images/node-connection/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Refresh に入力欄はありません。接続先とネットワークはアプリの起動設定です。 |
| 実行できる状態 | アプリから設定済みの wRPC へ到達でき、ノードが同じネットワークを報告すること。未同期でも照会できます。 |
| 操作後の結果 | ノード版、ネットワーク、同期・UTXO Index の有無、DAG 情報を更新します。 |
| 主な拒否・エラー | 接続拒否、タイムアウト、設定と実ノードのネットワーク不一致で取得エラーになります。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Refresh** | ノード情報と DAG 情報を再取得し、接続状態、同期状態、UTXO Index、DAA Score を更新します。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Node version** | 接続先ノードのバージョンです。 |
| **Network** | ノードが報告したネットワークです。この教材では Devnet を確認します。 |
| **Sync status** | ノードが同期済みかを示します。RPC に接続できたかとは別に確認します。 |
| **UTXO index** | ノードのアドレス別 UTXO 索引が有効かを示します。 |
| **Virtual DAA score** | ノードが現在見ている仮想状態の DAA Score。時間条件や Coinbase 成熟度を比較する基準です。 |
| **DAG block count** | ノードが報告した DAG のブロック数です。 |
| **DAG header count** | ノードが報告した DAG のヘッダー数です。 |
| **Sink hash** | ノードが報告する現在の sink ブロックのハッシュです。 |
| **DAG tip hashes** | ノードが認識している DAG の先端ブロックのハッシュです。 |
