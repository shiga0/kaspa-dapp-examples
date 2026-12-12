# Stage 1｜アーキテクチャ

Rails の Controller → Service → DB と同じように、画面の入口と資金を動かす処理を分けて読みます。このアプリで資金の状態を変えるのは、Kaspa ノードが検証した取引です。

## C4 Level 1｜Context

~~~mermaid
flowchart LR
  L["学習者"] --> B["Mastering Kaspa：理論"]
  L --> E["Kaspa DApp Examples：実例"]
  E --> D["kaspa-dev-lab：既存 Devnet"]
  E --> S["Scaffold Kaspa：開発の土台"]
  E --> R["Speedrun Kaspa：課題と Starter"]
  R --> S
~~~

## C4 Level 2｜Container

~~~mermaid
flowchart LR
  Browser["ブラウザ"] -->|"HTTP 8787"| App["Node.js アプリ"]
  subgraph Lab["kaspa-dev-lab"]
    Miner["CPU Miner"] -->|採掘| Node["Kaspa Node v2.1.0"]
    Indexer["Simply Kaspa Indexer"] -->|ブロック照会| Node
    Indexer -->|索引を書き込む| DB[("PostgreSQL")]
    REST["Kaspa REST API"] -->|履歴照会| DB
  end
  App -->|"Borsh wRPC 17310"| Node
  App -->|"HTTP 8000"| REST
~~~

| 要素 | 責務・実行場所 | 保存・停止時の影響 |
|---|---|---|
| ブラウザ | 端末の HTML/JS がフォームを操作し HTTP を発行 | DOM と Cookie。閉じてもチェーンの UTXO は残る |
| Node.js | アプリコンテナで静的ファイル、入力検証、ウォレット、下書きを管理 | 一時鍵と下書きはメモリ。再起動で失う |
| Docker | 依存を再現できる形でアプリをビルドし、既存ノードへ接続 | ボリュームに永続データを保持。一時鍵とは寿命が違う |
| ノード | コンセンサス検証、現在の UTXO、DAA Score、送信窓口 | チェーンを保存。停止中は最新状態と送信を扱えない |
| Miner | ノードにブロックを供給し、Coinbase 報酬を生成 | 報酬はチェーンに残る。採掘停止中は新規承認と成熟が進まない |
| Indexer | ノードから取引を取り込み、検索できるよう整形 | PostgreSQL に索引を保存。遅れは REST に反映される |
| PostgreSQL | 検索用 DB | 索引が欠けると検索が欠ける。コンセンサスはノードが決める |
| REST | Indexer が保存した履歴や承認の HTTP 照会 | 停止時は REST に依存する承認更新が滞る |
| Borsh wRPC | アプリからノードを操作する WebSocket のプロトコル | 保存はノードが担当。エンコードとバージョンを合わせる |

## C4 Level 3｜Component

~~~mermaid
flowchart LR
  UI["画面 JS"] --> H["server.mjs"]
  H --> A["wallet/devnet.mjs：セッションと入力検証"]
  A --> W["WASM SDK：鍵・取引・wRPC"]
  A --> P["Python SDK：取引・ABI・コンパイル・VM"]
  A --> R["Scaffold Read Client"]
  W --> N["Kaspa Node"]
  R --> N
  R --> I["Indexer REST"]
~~~

Compiler は Silverscript を実行可能な Script に変換します。ABI は引数と解錠データの対応を決めます。ローカル VM は具体的な UTXO と取引で支出条件を評価し、ノードは受け取った取引をネットワークの条件と合わせて検証します。

[HTTP の入口](../../examples/01-basics/node-connection/server.mjs) · [Devnet API](../../examples/01-basics/wallet/devnet.mjs) · [Read Client](../../examples/scaffold/lib/client.mjs) · [Compiler](../../examples/scaffold/lib/compile.py) · [Mastering Kaspa 対応表](../mastering-kaspa-map.md)
