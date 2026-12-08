# Node Connection

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/node-connection) · [画面操作の完全な手順](../../examples/01-basics/node-connection/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Refresh に入力欄はありません。接続先とネットワークはアプリの起動設定です。 |
| 実行できる状態 | アプリから設定済みの wRPC へ到達でき、ノードが同じネットワークを報告すること。未同期でも照会できます。 |
| 操作後の結果 | ノード版、ネットワーク、同期・UTXO Index の有無、DAG 情報を更新します。 |
| 主な拒否・エラー | 接続拒否、タイムアウト、設定と実ノードのネットワーク不一致で取得エラーになります。 |

## 01–05｜何を学ぶか

ノードが使えるかを最初に調べる接続診断。DApp が入出金に進む前にバージョン、同期、UTXO Index を調べる。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Node Connection の初期画面](images/node-connection/01-initial.png)

初期状態から手順を追うときは、Refresh 後に Network と Synced を別々に読む。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Refresh** | ノード情報と DAG 情報を再取得し、接続状態、同期状態、UTXO Index、DAA Score を更新します。 |

### 表示項目の意味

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

資金を伴う続きの画面は、上の操作手順と公開検証記録を併用してください。[撮影範囲](screenshots.md)

## 08–12｜画面操作から実装へ

~~~mermaid
flowchart LR
  UI["画面"] --> API["Node.js HTTP API"] --> SDK["WASM SDK"] --> Node["Devnet ノード"]
  Node --> API
  API --> UI
~~~

[HTML と入力項目](../../examples/01-basics/node-connection/index.html) → [画面 JavaScript](../../examples/01-basics/node-connection/browser.js) → [HTTP の入口](../../examples/01-basics/node-connection/server.mjs)

GET `/api/node` は引数なし。queryNode が `getServerInfo` と `getBlockDagInfo` を利用し、connected、network、synced、utxoIndexed、daaScore を返します。接続や指定ネットワークが合わなければエラーを表示します。

[該当箇所](../../examples/01-basics/node-connection/server.mjs#L139)

~~~js
const dag = await rpc.getBlockDagInfo();
~~~

withNode が先に getServerInfo でネットワークを照合します。queryNode はその接続を受け取って DAG 情報を読み、JSON に使える形に整形します。タイムアウト時も接続を解放します。

## 13–16｜取引・UTXO・契約

取引なし。この操作で消費される入力と生成される出力はありません。

この手順に専用の Silverscript はありません。ここで扱う処理の範囲は上の API と画面フローで確認できます。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

ノードの応答とチェーンの同期は別。同期済み表示がなくても RPC は応答できる。

**検証区分 Verified**。ノード v2.1.0 の応答・DAG 読み取り。接続不良や不一致時は実行に進めません。

テストソース　[devnet.test.mjs](../../examples/01-basics/tests/devnet.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 0 の検証記録](../phase-0-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum にも JSON-RPC と Indexer があります。ETH 残高は Account の状態を取得し、Kaspa のように outpoint の集合を列挙して合計する操作とは異なります。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　Refresh の応答から synced と utxoIndexed を区別し、片方だけ false の場合に何を追加確認するか考えます。

[処理のソース](../../examples/01-basics/node-connection/browser.js)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　同期が true でも UTXO 索引は別の能力です。接続先が応答することだけでは、入力を列挙できるとは限りません。

### 解答例

ノードの応答とチェーンの同期は別。同期済み表示がなくても RPC は応答できる。追跡する状態の例は「取引なし」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](wallet.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
