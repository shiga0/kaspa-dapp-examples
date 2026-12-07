# Common Architecture

## System Context

```mermaid
flowchart LR
  D[開発者] -->|ブラウザ操作| A[Kaspa DApp Examples]
  A -->|Borsh wRPC と REST| K[kaspa-dev-lab]
  V[検証オペレータ] -->|Chrome と公開ジャーナル| A
```

## Containers

```mermaid
flowchart LR
  B[Browser] -->|localhost HTTP| A[Node.js Compose service]
  A -->|wRPC 17310| N[kaspad v2.1.0]
  A -->|HTTP 8000| R[REST]
  I[Indexer] --> N
  I --> P[(PostgreSQL)]
  R --> P
  M[Miner] -->|内部 gRPC| N
  A --> F[(Faucet の専用ボリューム)]
```

アプリと Dev Lab は独立した Compose プロジェクトです。アプリから公開される HTTP は localhost です。Dev Lab のノード、Indexer、DB、Miner は既存サービスを再利用します。

## Components

```mermaid
flowchart TD
  UI[静的 UI] --> HTTP[HTTP route]
  HTTP --> WAL[Wallet session]
  HTTP --> DAPP[Sample policy]
  DAPP --> BUILD[Builder と WASM signing]
  DAPP --> PY[Python SDK compiler]
  PY -->|bytecode と ABI witness| BUILD
  BUILD --> RPC[Borsh wRPC]
  HTTP --> ACC[Acceptance lookup]
  ACC --> REST[REST index]
  ACC --> RPC
  TEST[Chrome CDP と PublicJournal] --> UI
```

| コンポーネント | 責務と境界 |
|---|---|
| [Browser UI](../../examples/01-basics/basics.js) | 公開状態と操作入力を表示。Same-origin cookie でアプリを利用 |
| [HTTP server](../../examples/01-basics/node-connection/server.mjs) / [Application](../../examples/01-basics/wallet/devnet.mjs) | 静的ファイル、固定ルート、ローカル制約、ネットワーク照合、入力検証、セッションごとの書き込み制御 |
| Wallet Session / Signing | 一時鍵を Node.js メモリに保持し、WASM SDK が対象入力を署名。送信後の受理照会は別操作 |
| [Transaction Builder](../../examples/03-assets/shared/transactions.mjs) | 資産サンプル用の UTXO 選定、出力、genesis、mass、送信記録。各 DApp が独自ポリシーを持つ |
| Covenant Compiler / ABI | 固定ソースと公開引数を短時間 Python 子プロセスへ渡す。ABI に従った公開 witness 形状を Node.js が署名と組み立てる。WASM と Python SDK は v2.1.0 |
| Borsh wRPC / Kaspa Node | ネットワーク、UTXO、手数料見積り、送信、仮想チェーンを照会。支出制約の強制はノードのコンセンサス |
| REST / Indexer | 受理ブロックや取引検索の読み取りモデル。時差があり、現在の UTXO とチェーン所属は wRPC を照合 |
| [Faucet](../../examples/01-basics/faucet/key.mjs) | 別の開発鍵でテスト資金を送金。永続ボリュームは Faucet 鍵の信頼境界 |
| [Verification Framework](../verification-framework.md) | 公開 TXID・入力と期待状態の記録、再照会、再開。ブラウザ認証情報と鍵は記録対象外 |

## Transaction Lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Node.js application
  participant W as wRPC
  participant R as REST
  B->>A: 操作と対象 outpoint
  A->>W: UTXO と費用見積り
  W-->>A: 現行入力
  A->>A: ポリシー検査、構築、署名
  A->>W: 送信
  W-->>A: TXID または拒否
  B->>A: 承認を再照会
  A->>R: TXID の accepting block
  A->>W: チェーン所属と UTXO
  A-->>B: 承認状態と現行出力
```

送信の応答は最終的な承認ではありません。通信障害で結果が不明な場合は既知 TXID と outpoint を照合し、送信を自動再実行しません。

## Covenant State Lifecycle

```mermaid
flowchart LR
  G[正規 genesis] --> S[承認済み状態 UTXO]
  S --> T[現行 outpoint を入力に取引を構築]
  T --> C[Script とコンセンサス検証]
  C -->|許可された遷移| O[後継 UTXO または終端支払]
  O -->|後継を照合| S
  C -->|競合または条件違反| E[拒否]
  E -->|競合なら再照会| S
```

Covenant ID と状態 Script、元本額、現在の outpoint を照合します。UI と REST の履歴は探索と表示に使われます。どの genesis を正規と認識するかはサンプルごとの公開識別子と作成経路を確認してください。[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0)

## Scaffold と Speedrun の分離範囲

普段は `kaspa-dapp-examples` の1コンテナが、完成済みサンプル、Scaffold のワークスペース、Speedrun の課題一覧を提供します。Devnet 基盤は別の `kaspa-dev-lab` を共有します。

| 対象 | いま分けられる単位 | 現在の依存 |
|---|---|---|
| [Scaffold](../../scaffold/README.md) | `scaffold/` に CLI、`examples/scaffold/` に画面・ワークスペース・契約テンプレート。専用コンテナで同じアプリを起動できる | 共通の HTTP サーバー、Devnet API、Wallet、Faucet、SDK と承認照会 |
| [Speedrun](../../speedrun/README.md) | `speedrun/` に教材と CLI、`examples/speedrun/` に画面・Starter・テスト・達成判定。編集したコードを別の学習者コンテナで実行できる | 共通アプリのイメージを土台にし、Counter の課題は Scaffold ワークスペースを再利用する |

現在分けられるのは、コードの責務、ブラウザセッション、起動するコンテナです。両者を別リポジトリとして単独で公開するには、共通ランタイムのバージョン付き配布と、Wallet・Faucet・承認結果を扱う API の契約が必要です。Speedrun は Scaffold に依存するため、分離するなら先に Scaffold のワークスペース API とテンプレートの互換条件を固定し、次に Speedrun をその利用側へ移します。

将来分離しても、Kaspa ノード、Indexer、REST、Miner を重複起動する必要はありません。運用上の分離は [検証アプリの起動と停止](../getting-started.md#検証用アプリの起動と停止)を参照してください。
