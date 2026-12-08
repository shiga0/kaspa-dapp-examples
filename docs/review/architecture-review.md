# アーキテクチャレビュー

[既存の C4 Context／Container／Component](../learning-guide/architecture.md) は、利用者、アプリ、Dev Lab、Scaffold、Speedrun の責務を概ね実装と対応付けています。現行の GitHub 閲覧、ローカルのプロセス配置、受理と承認のデータ流を分けると、どの境界で操作が止まったか分かりやすくなります。

## Deployment と信頼境界

~~~mermaid
flowchart LR
  GH["GitHub：教材とソース"] -. clone .-> H
  subgraph local["開発者の端末"]
    H["ブラウザ：セッション Cookie"]
    subgraph da["Docker：kaspa-dapp-examples"]
      A["Node HTTP・WASM SDK"]
      P["Python SDK・Silverscript / VM"]
      F[("Faucet ボリューム")]
      A --> P
      A --> F
    end
    subgraph lab["Docker：kaspa-dev-lab"]
      N["Kaspa Node"]
      R["REST＋Indexer"]
      D[("PostgreSQL")]
      M["Miner"]
      M --> N
      R --> N
      R --> D
    end
    H -->|"loopback 8860"| A
    A -->|"wRPC 17310"| N
    A -->|"REST 8000"| R
  end
~~~

一時鍵は API サーバー側のセッション、Faucet 鍵は専用ボリューム、受理の判断はノード側にあります。REST が承認情報を返しても wRPC で accepting block を照合する経路があります。Indexer の遅れを UI 操作の失敗と混同しない図にできます。[Compose](../../compose.yaml) · [API と鍵管理](../../examples/01-basics/wallet/devnet.mjs) · [承認の実装](../../examples/scaffold/lib/client.mjs)

## 取引の処理と依存

~~~mermaid
sequenceDiagram
  participant B as Browser
  participant A as Devnet API
  participant W as SDK / Builder
  participant N as Kaspa Node
  participant I as REST Indexer
  B->>A: Preview（入力・額・宛先）
  A->>N: UTXO 照会
  A->>W: 取引候補を構築
  W-->>B: API 経由で下書きを表示
  B->>A: Sign / Submit
  A->>N: 入力の再確認と提出
  B->>A: 照会
  A->>I: TXID の承認候補
  A->>N: 承認ブロック照合
  A-->>B: 状態を表示
~~~

このシーケンスは Transfer を例にしています。専用 DApp は action をまとめて構築・署名する場合があり、Cryptography Lab はブラウザ内で完結します。依存整理の基準は static route → page JS → HTTP dispatcher → handler → 専用 builder／共有 SDK・VM → Node／REST です。Python SDK への呼び出しは契約依存であり、標準送金には必須ではありません。[ソースレビュー](source-code-review.md)
