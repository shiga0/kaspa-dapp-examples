# Kaspa DApp Examples

[日本語](README.ja.md) · [Japanese usage guides](README.ja.md#各サンプルの使い方) · [Japanese learning guide with screenshots](docs/learning-guide/README.md)

Learn how to build DApps on Kaspa L1 with UTXOs, covenants, and Silverscript. This unofficial community project is for education and research on local Devnet only. Use test funds. The project is unsuitable for production assets and has received no external security audit.

> [Open the app currently running on this Mac](docs/getting-started.md#この-mac-で今すぐ開く)

## Quick start

```mermaid
flowchart LR
    Lab["kaspa-dev-lab"] --> App["Start the sample app"]
    App --> Wallet["Wallet → Faucet → Transfer"]
    App --> Scaffold["Develop with Scaffold"]
    App --> Speedrun["Solve Speedrun challenges"]
```

### 1. Check kaspa-dev-lab

You need Docker Desktop, Compose v2 and a running **kaspa-dev-lab**. From the kaspa-dev-lab directory, check the Devnet v2.1.0 node, Indexer and REST service.

```sh
docker compose ps
curl -fsS http://127.0.0.1:8000/info/health
```

The app defaults to host port `17310` for Borsh wRPC and `8000` for REST. Docker Desktop containers reach the host via `host.docker.internal`. [Connection troubleshooting](docs/getting-started.md)

### 2. Start kaspa-dapp-examples

Switch to the **kaspa-dapp-examples repository root**, where this README and `compose.yaml` live. On first launch, run:

```sh
cp -n .env.example .env
docker compose config --quiet
APP_PORT=8860 docker compose -p kaspa-dapp-examples up --build -d
curl -fsS http://127.0.0.1:8860/api/node
```

[Open the sample hub](http://127.0.0.1:8860/). If the app is already running with a funded temporary wallet, open the URL directly. Replacing its container with `up --build` can destroy the temporary keys.

### 3. Make your first transfer

1. Open [Node Connection](http://127.0.0.1:8860/node-connection), click **Refresh**, and check the Devnet connection and sync status.
2. Open [Wallet](http://127.0.0.1:8860/wallet) and click **Generate wallet → Copy address**. To create a second development address, open Wallet in a separate browser profile.
3. In [Faucet](http://127.0.0.1:8860/faucet), paste the sender's development address, enter a test amount such as 5 KAS and click **Request KAS → Check acceptance**. If the Faucet is empty, see the [Devnet funding instructions](examples/01-basics/faucet/README.md).
4. In the sender's browser profile, open [Transfer](http://127.0.0.1:8860/transfer) and enter the other development address and an amount such as 1 KAS. Click **Preview transfer → Sign → Broadcast on Devnet → Check acceptance**. Use [Balance](http://127.0.0.1:8860/balance) and [UTXO Management](http://127.0.0.1:8860/utxo-management) to compare the state before and after.

### 4. Choose what to try next

One `kaspa-dapp-examples` container serves the finished samples, Scaffold, and the Speedrun catalog. Use another instance to deploy an edited Speedrun starter or isolate a verification session.

- **Try the finished DApps.** Open [Counter](http://127.0.0.1:8860/counter) or [Escrow](http://127.0.0.1:8860/escrow) and follow its guide in the [sample list](#sample-guides).
- **Use Scaffold Kaspa as a development workspace.** [Open Scaffold on port 8860](http://127.0.0.1:8860/scaffold). [Counter walkthrough and dedicated startup](docs/scaffold-kaspa/getting-started.md)
- **Write code with Speedrun Kaspa.** [Browse the challenges](http://127.0.0.1:8860/speedrun). To start the exercises, run the following from the repository root. You can replace `/tmp/kaspa-learning` with any new working directory.

  ```sh
  sh speedrun/devtool.sh setup
  sh speedrun/devtool.sh start /tmp/kaspa-learning
  sh speedrun/devtool.sh test /tmp/kaspa-learning
  # Implement the starter TODOs and run the tests again
  sh speedrun/devtool.sh test /tmp/kaspa-learning
  sh speedrun/devtool.sh deploy /tmp/kaspa-learning
  ```

  The first test run is expected to fail. After deploying the completed code, use a fresh browser profile to open [Speedrun on port 8854](http://127.0.0.1:8854/speedrun). [Challenge and recovery instructions](docs/speedrun-kaspa/getting-started.md)

- [Getting started and troubleshooting](docs/getting-started.md)
- [Architecture and technology choices](docs/architecture.md)
- [Security](docs/security.md)
- [Roadmap](ROADMAP.md)
For a separate test instance, use the [verification app commands](docs/getting-started.md#検証用アプリの起動と停止). New test instances share the Docker Desktop group `kaspa-dapp-verification`. [Scaffold and Speedrun separation](docs/architecture/README.md#scaffold-と-speedrun-の分離範囲)

## Sample guides

Screen links use port 8860. Category numbers organize the catalog. Start with the sample you want and follow its own prerequisites. ✅ means verified for the stated scope, 🟡 partial, 🔬 experimental, and 📖 research. MVP applies to the listed challenges or templates. [Verification summary](docs/release/verification-summary.md) · [Usage guide recheck](docs/usage-verification.md)

[01. Basics](#01-basics) · [02. Payments](#02-payments) · [03. Assets](#03-assets) · [04. DeFi](#04-defi) · [05. Governance](#05-governance) · [06. Security](#06-security) · [07. Privacy](#07-privacy) · [08. Games](#08-games) · [09. Advanced Cryptography](#09-advanced-cryptography) · [10. Developer Tools](#10-developer-tools)

### 01. Basics

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Node Connection](http://127.0.0.1:8860/node-connection) | ✅ | [Check the connection and sync](examples/01-basics/node-connection/USAGE.md) |
| [Wallet](http://127.0.0.1:8860/wallet) | ✅ | [Create a development address](examples/01-basics/wallet/USAGE.md) |
| [Balance](http://127.0.0.1:8860/balance) | ✅ | [Check a balance](examples/01-basics/balance/USAGE.md) |
| [UTXO Management](http://127.0.0.1:8860/utxo-management) | ✅ | [Inspect UTXOs and select an input](examples/01-basics/utxo-management/USAGE.md) |
| [Transfer](http://127.0.0.1:8860/transfer) | ✅ | [Preview, sign, and verify a transfer](examples/01-basics/transfer/USAGE.md) |
| [Faucet](http://127.0.0.1:8860/faucet) | ✅ | [Request test KAS](examples/01-basics/faucet/USAGE.md) |
| [Counter](http://127.0.0.1:8860/counter) | ✅ | [Create a counter and increment it from 0 to 1](examples/01-basics/counter/USAGE.md) |

### 02. Payments

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Payment](http://127.0.0.1:8860/payment) | ✅ | [Invoices, QR codes, and reconciliation](examples/02-payments/payment/USAGE.md) |
| [Tipping](http://127.0.0.1:8860/tipping) | ✅ | [Send a tip](examples/02-payments/tipping/USAGE.md) |
| [Micropayment](http://127.0.0.1:8860/micropayment) | ✅ | [Measure small payments](examples/02-payments/micropayment/USAGE.md) |
| [Subscription](http://127.0.0.1:8860/subscription) | ✅ | [Renew, prepay, and cancel](examples/02-payments/subscription/USAGE.md) |
| [Escrow](http://127.0.0.1:8860/escrow) | ✅ | [Release, refund, and arbitrate](examples/02-payments/escrow/USAGE.md) |
| [Crowdfunding](http://127.0.0.1:8860/crowdfunding) | 🟡 | [Contribute or refund. Strict contribution deadline pending](examples/02-payments/crowdfunding/USAGE.md) |

### 03. Assets

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Token](http://127.0.0.1:8860/token) | ✅ | [Issue, transfer, split, and merge fixed-supply tokens](examples/03-assets/token/USAGE.md) |
| [NFT](http://127.0.0.1:8860/nft) | ✅ | [Issue, transfer, and verify metadata](examples/03-assets/nft/USAGE.md) |
| [Ticket](http://127.0.0.1:8860/ticket) | ✅ | [Issue, transfer, and redeem](examples/03-assets/ticket/USAGE.md) |
| [Marketplace](http://127.0.0.1:8860/marketplace) | ✅ | [List, buy, and cancel](examples/03-assets/marketplace/USAGE.md) |
| [Asset Composability](http://127.0.0.1:8860/asset-composability) | 🟡 | [Transfer and swap the same asset](examples/03-assets/composability/USAGE.md) |

### 04. DeFi

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Atomic Swap](http://127.0.0.1:8860/atomic-swap) | ✅ | [Swap KET/KAS and KET/KEU](examples/04-defi/atomic-swap/USAGE.md) |
| [Orderbook](http://127.0.0.1:8860/orderbook) | 🟡 | [Sell, partially fill, and bid on a specific order](examples/04-defi/orderbook/USAGE.md) |
| [AMM](http://127.0.0.1:8860/amm) · [Advanced AMM](http://127.0.0.1:8860/advanced-amm) | 🟡 | [Swap in a constant-product pool and recover liquidity in Advanced AMM](examples/04-defi/amm/USAGE.md) |
| [Oracle](http://127.0.0.1:8860/oracle) | 🟡 | [Publish simulated prices and settle conditionally](examples/04-defi/oracle/USAGE.md) |
| [Lending](http://127.0.0.1:8860/lending) | 🟡 | [Open and repay collateral-backed loans](examples/04-defi/lending/USAGE.md) |
| [Stablecoin](http://127.0.0.1:8860/stablecoin) | 🟡 | [Mint, burn, and recover collateral](examples/04-defi/stablecoin/USAGE.md) |

### 05. Governance

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Voting Level 1](http://127.0.0.1:8860/voting) | ✅ | [Update yes and no counts](examples/05-governance/voting/USAGE.md) |
| [Voting Level 2](http://127.0.0.1:8860/dao) | ✅ | [Use the DAO screen to cast one vote per registered member](examples/05-governance/dao/USAGE.md) |
| [Proposal](http://127.0.0.1:8860/dao) | ✅ | [Create and close a proposal in the DAO screen](examples/05-governance/dao/USAGE.md) |
| [Treasury](http://127.0.0.1:8860/treasury) | 🟡 | [Verify approved spending with fixed members. Open membership and multiple assets pending](examples/05-governance/treasury/USAGE.md) |
| [DAO](http://127.0.0.1:8860/dao) | 🟡 | [Verify fixed-member proposals and voting. General execution pending](examples/05-governance/dao/USAGE.md) |

### 06. Security

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Timelock](http://127.0.0.1:8860/timelock) | ✅ | [Lock KAS until a DAA target and recover it](examples/06-security/timelock/USAGE.md) |
| [Multisig](http://127.0.0.1:8860/multisig) | ✅ | [Spend with two distinct signers](examples/06-security/multisig/USAGE.md) |
| [Vault](http://127.0.0.1:8860/vault) | ✅ | [Try delayed withdrawal and cold-wallet recovery](examples/06-security/vault/USAGE.md) |
| [Recovery](http://127.0.0.1:8860/recovery) | ✅ | [Recover with a delay and two of three guardians](examples/06-security/recovery/USAGE.md) |
| [Post-Quantum Vault](http://127.0.0.1:8860/post-quantum-vault) | 🔬 | [Compare off-chain post-quantum signatures](examples/06-security/post-quantum-vault/USAGE.md) |

### 07. Privacy

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Commit-Reveal](http://127.0.0.1:8860/commit-reveal) | ✅ | [Commit, reveal, and recover funds](examples/07-privacy/commit-reveal/USAGE.md) |
| [Secret Voting](http://127.0.0.1:8860/secret-voting) | 🟡 | [Vote with three fixed members. Anonymity after reveal is outside scope](examples/07-privacy/secret-voting/USAGE.md) |
| ZK Voting | 📖 | [Read the design](docs/research/privacy-design.md) |
| ZK Authentication | 📖 | [Read the feasibility study](docs/research/zk-verification-feasibility.md) |

### 08. Games

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Dice](http://127.0.0.1:8860/dice) | ✅ | [Combine two commitments to determine a roll](examples/08-games/dice/USAGE.md) |
| [Lottery](http://127.0.0.1:8860/lottery) | ✅ | [Register tickets and verify the draw](examples/08-games/lottery/USAGE.md) |
| [Tic-Tac-Toe](http://127.0.0.1:8860/tic-tac-toe) | ✅ | [Play a 3×3 board and verify the outcome](examples/08-games/tic-tac-toe/USAGE.md) |
| [Prediction Market](http://127.0.0.1:8860/prediction-market) | ✅ | [Resolve a no-stake prediction using the mock Oracle](examples/08-games/prediction-market/USAGE.md) |

### 09. Advanced Cryptography

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Hash](http://127.0.0.1:8860/cryptography) | ✅ | [Try hashing and review Script VM tests](examples/09-cryptography/hash/README.md) |
| [Merkle Proof](http://127.0.0.1:8860/hash-authorization) | ✅ | [Verify a depth-two proof in Hash Authorization](examples/09-cryptography/hash-authorization/USAGE.md) |
| [Hash Authorization](http://127.0.0.1:8860/hash-authorization) | ✅ | [Spend with a proof and preimage, or recover after the delay](examples/09-cryptography/hash-authorization/USAGE.md) |
| [Lamport Signature](http://127.0.0.1:8860/cryptography) | 🔬 | [Browser signatures and a reduced-size Script VM experiment](examples/09-cryptography/hash/README.md) |
| [ML-DSA](http://127.0.0.1:8860/post-quantum-vault) | 🔬 | [Off-chain signature lab](examples/06-security/post-quantum-vault/USAGE.md) |
| [SLH-DSA](http://127.0.0.1:8860/post-quantum-vault) | 🔬 | [Off-chain signature lab](examples/06-security/post-quantum-vault/USAGE.md) |
| Native ZK | 📖 | [Read the on-chain verification research](docs/research/native-zk-verification.md) |

### 10. Developer Tools

| Sample or screen | Status | Guide |
|---|:---:|---|
| [Scaffold Kaspa](http://127.0.0.1:8860/scaffold) | ✅ MVP | [Counter and Relative Timelock development workspace](docs/scaffold-kaspa/getting-started.md) |
| [Speedrun Kaspa](http://127.0.0.1:8860/speedrun) | ✅ MVP | [Edit and verify starters for challenges 00–02](docs/speedrun-kaspa/getting-started.md) |

## Reference and verification

The supported sample environment is local Kaspa Devnet v2.1.0 with Docker Compose, the existing kaspa-dev-lab, Borsh wRPC, REST/Simply Kaspa Indexer, and the official WASM and Python SDKs v2.1.0.

The Phase 18 baseline (Phase 0–17) contains 18 phases and 22 browser samples. At the sample level, 17 are Verified on Devnet, 4 are Partial, and 1 is Experimental. Planned work is tracked separately. [Sample inventory](docs/sample-inventory.md) · [Phase 18 review](docs/phase-18-architecture-review.md)

- [Common architecture](docs/architecture/README.md) · [Capability matrix](docs/capability-matrix.md) · [Design patterns](docs/design-patterns/README.md)
- [Asset composability](docs/asset-composability.md) · [Security model](docs/security/README.md) · [Mass and fees](docs/performance/README.md) · [UTXO concurrency](docs/utxo-concurrency.md)
- [Verification framework](docs/verification-framework.md) · [Known limitations](docs/known-limitations.md) · [Research backlog](docs/research/backlog.md) · [Mastering Kaspa map](docs/mastering-kaspa-map.md)

### Contributing

For a sample change, document the supported version, inputs and outputs, security invariants, steps and verification layer. Start with synthetic tests. Keep keys and session credentials out of reports and preserve existing live sessions. [Sample template](docs/design-patterns/dapp-template.md) · [Repository guidance](AGENTS.md)

## Release candidate and contribution

The [sample inventory](docs/sample-inventory.md) and [release verification summary](docs/release/verification-summary.md) distinguish local Devnet verification, partial implementations, experiments and research. See the [architecture](docs/architecture.md), [known limitations](docs/release/known-limitations.md), and [reproducibility report](docs/release/reproducibility.md).

A fresh Faucet volume needs funding. Keep funded sessions active and use a dedicated browser profile for each additional instance.

This project has received no external security audit. Use test funds and keep the app on loopback. [Security policy](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

The source and teaching content license awaits maintainer approval. [Release candidate](docs/release/v0.1.0-release-candidate.md)
