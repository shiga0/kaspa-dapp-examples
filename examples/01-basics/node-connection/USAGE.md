# Node Connection の使い方

[画面を開く（8860）](http://127.0.0.1:8860/node-connection) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/node-connection.md)

Node Connection は、アプリから既存の Kaspa ノードに情報を取りにいけるか確かめる画面です。ウォレットやテスト KAS は不要です。

## 操作手順

1. [共通の起動手順](../../../docs/getting-started.md)に従ってアプリを起動します。
2. **Refresh** を押します。
3. **Connected** が表示され、**Network** が `devnet`、**Node version** が既存ノードの `2.1.0` と一致することを確認します。
4. 後続サンプルを使う場合は **UTXO index** が **Enabled** であることも確認します。

## どこに接続しているか

```mermaid
flowchart LR
    browser["ブラウザ：Node Connection"]
    subgraph compose["DApp コンテナ"]
        api["Node.js：GET /api/node"]
    end
    subgraph lab["既存の kaspa-dev-lab"]
        node["Kaspa ノード：ノード情報と DAG 情報"]
    end
    browser -->|"HTTP：表示する情報を要求"| api
    api -->|"wRPC：ノードに照会"| node

    classDef client fill:#dbeafe,stroke:#2563eb,color:#172554,stroke-width:2px;
    classDef service fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    class browser client;
    class api,node service;
```

ブラウザの接続先は DApp の HTTP サーバーです。Kaspa ノードへの wRPC 接続はサーバーが担当します。照会先はアプリの起動設定で決まります。[接続設定](../../../docs/getting-started.md)

## Refresh を押すと何が起きるか

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as ブラウザ
    participant A as DApp サーバー
    participant N as Kaspa ノード

    U->>B: Refresh
    B->>B: Connecting… を表示し、ボタンを一時無効化
    B->>A: GET /api/node
    A->>N: wRPC 接続と getServerInfo
    alt 接続でき、ネットワークが設定と一致
        N-->>A: バージョン・同期状態・UTXO Index の有無
        A->>N: getBlockDagInfo
        alt DAG 情報を取得できた
            N-->>A: DAA Score・ブロック情報
            A-->>B: ノード情報の JSON
            B->>B: Connected と詳細を表示
        else DAG 情報を取得できない
            A-->>B: HTTP 502 と理由
            B->>B: Connection failed を表示
        end
    else 接続失敗・タイムアウト・ネットワーク不一致
        A-->>B: HTTP 502 と理由
        B->>B: Connection failed を表示
    end
    B->>B: Refresh を再び有効化
```

最初に画面を開いたときも同じ照会が走ります。取得中は前回の詳細を隠し、取得に成功したときに今回の値を表示します。[ブラウザの表示処理](browser.js) · [ノードへの照会](server.mjs#L102)

**Connected** は、設定先からノード情報と DAG 情報を取得できたことを示します。**Synced** はノードが報告する同期状態、**UTXO index: Enabled** はアドレスごとの未使用出力を照会する索引の有無です。Connected が出ていても、残りの2項目は別に確認してください。

## 表示の読み方

| 項目 | 見るポイント |
|---|---|
| Sync status | ノードが報告する同期状態です。RPC の接続状態とは別です。 |
| Virtual DAA score | チェーンの進行の目安です。Miner の稼働中に値が進むことを確認できます。 |
| DAG block count / header count | ノードが把握するブロックとヘッダーの件数です。 |
| Sink hash / DAG tip hashes | DAG の選択ブロックと先端のハッシュです。 |

**Connection failed** が出た場合は、既存ノードの稼働状態と、アプリの wRPC ポート、エンコード方式、ネットワーク設定を確認します。この画面では Miner や REST Indexer を直接検査していません。ブロックが進まない場合は Miner を、送金後の承認表示が遅れている場合は REST Indexer を確認します。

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
