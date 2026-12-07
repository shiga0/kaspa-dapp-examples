# アーキテクチャ

## C4 System Context

```mermaid
flowchart LR
  Dev["開発者"] --> S["Scaffold Kaspa<br/>コンパイル・取引・検証"]
  S --> Lab["既存 kaspa-dev-lab<br/>Node / Miner / Indexer / REST"]
  Dev --> M["Mastering Kaspa<br/>仕様と理論"]
  Dev --> SR["Speedrun Kaspa<br/>実践課題"]
  E["DApp Examples<br/>既存事例・検証"] --> S
```

## C4 Container

```mermaid
flowchart LR
  Browser["Browser<br/>Dashboard, Workspace, Inspector"] -->|"same-origin HTTP"| App["Node.js アプリ<br/>一時WalletとDraft"]
  App -->|"標準入出力、公開引数のみ"| Py["Python SDK 2.1.0<br/>Silverscript コンパイル"]
  App -->|"WASM SDK 2.1.0 / Borsh wRPC"| Node["既存 Devnet Node"]
  App -->|"HTTP"| Rest["既存 REST / Indexer"]
  Node <--> Rest
  Tests["専用Chromeと公開ジャーナル"] --> Browser
```

## C4 Component

```mermaid
flowchart TD
  UI["Presentation<br/>browser.js"] --> Route["Devnet API<br/>Cookie / 同一オリジン / ロック"]
  Route --> Work["Application<br/>workspace.mjs"]
  Route --> Wallet["既存 Wallet / Faucet"]
  Work --> Template["Domain<br/>Counter / Relative Timelock"]
  Work --> Compiler["Silverscript Toolchain<br/>compile.py"]
  Work --> Tx["SDK Adapter<br/>transactions.mjs"]
  Work --> Read["Infrastructure Adapter<br/>client.mjs / withNode"]
  Work --> Wallet
```

ブラウザに秘密鍵を渡さない。プレビュー、署名、送信はサーバー内の同一 Draft を参照する。単一アプリの同一 Wallet はロックにより変更を直列化する。ネットワーク上の二重使用はノードが解決する。

## Transaction Lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Workspace
  participant N as Node
  participant R as REST indexer
  B->>W: Preview
  W->>N: Check current input, select fee input
  W-->>B: Unsigned TXID, inputs, outputs, fee, digest
  B->>W: Sign preview ID + TXID
  W->>N: Recheck UTXOs
  W-->>B: Signed, same TXID and digest
  B->>W: Submit the same draft
  W->>N: Recheck and submit
  B->>W: Refresh
  W->>R: Acceptance query
  W->>N: Verify accepting chain block
  W-->>B: Acceptance and live state
```

## Covenant Lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as Compiler
  participant N as Devnet
  B->>C: Allowlisted constructor
  C-->>B: Script artifact and template identity
  B->>N: Genesis binds a new Covenant ID
  N-->>B: Accepted genesis outpoint
  B->>N: Counter spends current UTXO
  N-->>B: Successor retains Covenant ID and principal
  B->>N: Close with required signature / Sequence
  N-->>B: Principal in the fixed Owner output
```

Timelock は Genesis から終端へ進む。Counter はアプリが作った既知の状態を、承認と live script／outpoint／金額／Covenant ID で照合する。任意の外部状態を ABI なしに解析しない。 [C4 モデル](https://c4model.com/) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)
