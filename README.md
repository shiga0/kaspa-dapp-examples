# Kaspa DApp Examples

Learn how Kaspa L1 transfers and covenants work by tracing real local Devnet screens, transactions, and source code.

[日本語](README.ja.md) · [Documentation index](docs/README.md)

![The Kaspa DApp Examples catalog running on local Devnet](docs/review/images/home-1280.png)

The running app starts with Wallet, Transfer, and Counter, and also includes conditional spending, asset exchange, and developer workspaces.

## What you can learn

See how Kaspa validates transaction inputs and outputs by comparing what happens in the browser with what the code does. This is an unofficial Kaspa community project for education and research on local Devnet only.

| Learn about | Start with |
|---|---|
| Sending KAS and checking acceptance | [Transfer](docs/learning-guide/transfer.md) traces input UTXOs, change, and fees |
| Covenant state transitions | [Counter](docs/learning-guide/counter.md) shows how one output is consumed and the next state is created |
| Approval by multiple parties | [Escrow](docs/learning-guide/escrow.md) compares authorization and spending conditions |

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

## Quick start

1. Install Docker with Compose v2. Follow the [Kaspa Dev Lab setup](docs/getting-started.md#1-kaspa-dev-lab-を準備する) to start the node and history services. If they are already running, start with the connection checks.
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
