# Kaspa DApp Examples

Learn how Kaspa L1 transfers and covenants work by tracing real local Devnet screens, transactions, and source code.

[日本語](README.ja.md) · [Documentation index](docs/README.md)

![The Kaspa DApp Examples catalog running on local Devnet](docs/learning-guide/images/home/01-initial.png)

The running app starts with Wallet, Transfer, and Counter, and also includes conditional spending, asset exchange, and developer workspaces.

## What you can learn

See how Kaspa validates transaction inputs and outputs by comparing what happens in the browser with what the code does. This is an unofficial Kaspa community project for education and research on local Devnet only.

## Featured DApps

| [Transfer](docs/learning-guide/transfer.md) | [Counter](docs/learning-guide/counter.md) | [Escrow](docs/learning-guide/escrow.md) |
|---|---|---|
| [![Transfer](docs/learning-guide/images/transfer/01-initial.png)](docs/learning-guide/transfer.md) | [![Counter](docs/learning-guide/images/counter/01-initial.png)](docs/learning-guide/counter.md) | [![Escrow](docs/learning-guide/images/escrow/01-initial.png)](docs/learning-guide/escrow.md) |
| Trace how input UTXOs, change, and fees are determined. | Follow a spent output and its successor under the same Covenant ID. | Study approval by multiple parties and the conditions that restrict where funds go. |

## Choose your path

- **Use the app** · Find screens and instructions in the [example catalog](docs/example-catalog.md).
- **Understand the implementation** · Follow the [learning roadmap](docs/learning-guide/learning-roadmap.md) from fundamentals to code.
- **Build something** · Use [Scaffold Kaspa](docs/scaffold-kaspa/getting-started.md) to assemble a transaction, or solve a [Speedrun Kaspa](docs/speedrun-kaspa/getting-started.md) challenge.

## Architecture

~~~mermaid
flowchart LR
    Browser["Browser"] -->|"localhost:8860"| App["DApp Examples"]
    App -->|"Borsh wRPC"| Node["Kaspa Devnet node"]
    App -->|"REST"| Indexer["Dev Lab history and acceptance lookups"]
~~~

The DApp container serves the UI, Wallet, and transaction builder. It submits transactions and queries UTXOs over wRPC, and checks acceptance by comparing REST and wRPC results. [Architecture and trust boundaries](docs/learning-guide/architecture.md)

## Technology stack

| Category | Technologies |
|---|---|
| Languages and runtimes | JavaScript, HTML/CSS, Node.js 24.11.1, Python 3.13.11, Silverscript |
| SDKs | Kaspa WASM SDK 2.1.0 and Python SDK 2.1.0 |
| App and communication | Browser APIs, Node.js HTTP server, Borsh wRPC, Indexer REST |
| Infrastructure and data | Docker Compose, Kaspa Devnet node v2.1.0, Simply Kaspa Indexer, PostgreSQL 17 |
| Verification | Node.js test runner, Python unittest, Script VM, Chrome DevTools Protocol, live Devnet |

[Dependencies, pins, and test tooling](docs/technology-stack.md) · [Related projects and their roles](docs/related-projects.md)

## Quick start

1. Install Docker with Compose v2. The upstream kaspa-dev-lab repository is private. You need access or an existing compatible Devnet. Follow the [Kaspa Dev Lab setup](docs/getting-started.md#1-kaspa-dev-lab-を準備する) to start the node and history services. If they are already running, start with the connection checks.
2. For a first setup, run the following from your workspace. If the repository is already cloned, enter its root and start at cp.

   ~~~sh
   git clone https://github.com/shiga0/kaspa-dapp-examples.git
   cd kaspa-dapp-examples
   cp -n .env.example .env
   APP_PORT=8860 docker compose -p kaspa-dapp-examples up --build -d
   curl -fsS http://127.0.0.1:8860/api/node
   ~~~

3. Check that the response reports `devnet`, a synced node, and an enabled UTXO index. After starting the app locally, open the [catalog on port 8860](http://127.0.0.1:8860/) and follow [Wallet](examples/01-basics/wallet/USAGE.md) → [Faucet](examples/01-basics/faucet/USAGE.md) → [Transfer](examples/01-basics/transfer/USAGE.md).

Use the running instance if it contains funded temporary wallets. Rebuilding may replace the container and discard those keys. [Startup and troubleshooting](docs/getting-started.md)

## Learning guides

Usage guides explain inputs and controls. Learning guides trace the screen, API, transaction, and acceptance against the implementation. [Japanese learning guides](docs/learning-guide/README.md) · [Fundamentals](docs/learning-guide/foundations.md)

## Sample guides

The [example catalog](docs/example-catalog.md) lists browser screens, verification status, and usage guides with screenshots by category. It distinguishes implementations, partial work, experiments, and research.

## Scaffold Kaspa

Work through compilation, preview, signing, submission, and acceptance with the supplied contract templates. [Scaffold quick start](docs/scaffold-kaspa/getting-started.md)

## Speedrun Kaspa

Edit starter code and run challenge tests. Challenges 00–02 are available for execution. [Challenges and setup](docs/speedrun-kaspa/getting-started.md)

## Verification and limitations

The [verification summary](docs/release/verification-summary.md) separates live Devnet evidence, local VM results, and experiments. [Known limitations](docs/release/known-limitations.md) · [Roadmap](ROADMAP.md)

## Security

Do not use production assets. The project has received no external security audit. [Security and reporting](SECURITY.md)

## Contributing

Document the affected behavior and reproduction steps. Keep local test results separate from live-node results. [Contribution guide](CONTRIBUTING.md) · [Repository guidance](AGENTS.md)

## License

A repository-wide license is pending approval. [Third-party notices](THIRD_PARTY_NOTICES.md) · [Release readiness](docs/release/final-release-readiness.md)
