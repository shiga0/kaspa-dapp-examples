# 00 Hello Kaspa

前提は Docker とローカル Devnet への接続です。BlockDAG ノードはブロックや取引を検証し、wRPC がノードのバージョンと同期状態を返します。REST は Indexer が整理した検索用データを提供します。

`hello.mjs` の `describeNode(snapshot)` から `network`、`version`、`synced`、`indexer` を返します。ヒントは、まず wRPC と REST の取得先を区別し、次に `snapshot.node` と `snapshot.indexed` を読み、最後に同期の真偽と indexed 状態をそのまま対応付けることです。

ローカルテストでは未同期や Indexer 保留を確認し、ブラウザでは実際の Devnet と一致させます。鍵や資金の準備は不要です。[完成済みリファレンス](../../../examples/01-basics/node-connection/USAGE.md)
