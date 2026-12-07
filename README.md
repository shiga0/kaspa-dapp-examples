# Kaspa DApp Examples

[日本語](README.ja.md) · [Japanese usage guides](README.ja.md#各サンプルの使い方)

Learn how to build DApps on Kaspa L1 with UTXOs, covenants, and Silverscript. This unofficial community project is for developers learning local Devnet transactions, state transitions, and contract verification.

## Quick start

Install Docker Desktop and Compose v2 and prepare a running kaspa-dev-lab with Rusty Kaspa Devnet v2.1.0, Borsh wRPC, REST and a synced Indexer. These commands assume a first-time app setup.

```sh
cp -n .env.example .env
docker compose up --build -d
```

Open http://127.0.0.1:8787. The defaults target a local Devnet node exposing Borsh wRPC on port 17310. Docker Desktop resolves the host as `host.docker.internal`. Use a local Devnet for the DApp samples and verification. Node Connection rejects Mainnet and network mismatches.

- [Getting started and troubleshooting](docs/getting-started.md)
- [Architecture and technology choices](docs/architecture.md)
- [Security](docs/security.md)
- [Roadmap](ROADMAP.md)
- [Node connection sample](examples/01-basics/node-connection/README.md)

- [Wallet](examples/01-basics/wallet/README.md) · [Balance](examples/01-basics/balance/README.md) · [UTXO Management](examples/01-basics/utxo-management/README.md) · [Transfer](examples/01-basics/transfer/README.md) · [Faucet](examples/01-basics/faucet/README.md) · [Counter](examples/01-basics/counter/README.md)
- [Governance · Voting](examples/05-governance/voting/README.md)
- [Governance · Native DAO](examples/05-governance/dao/USAGE.md)
- [Payments · Subscription](examples/02-payments/subscription/USAGE.md)
- [Payments · Payment](examples/02-payments/payment/USAGE.md) · [Tipping](examples/02-payments/tipping/USAGE.md) · [Micropayment](examples/02-payments/micropayment/USAGE.md)
- [Payments · Crowdfunding](examples/02-payments/crowdfunding/USAGE.md) — Devnet claim and refund verified. The covenant does not enforce the upper contribution deadline.
- [Assets · Asset Composability](examples/03-assets/composability/USAGE.md)
- [Assets · Native Token](examples/03-assets/token/USAGE.md)
- [Assets · Native NFT](examples/03-assets/nft/USAGE.md)
- [Assets · Native Ticket](examples/03-assets/ticket/USAGE.md)
- [Assets · NFT Marketplace](examples/03-assets/marketplace/USAGE.md)
- [DeFi · Native Atomic Swap](examples/04-defi/atomic-swap/USAGE.md)
- [DeFi · Native Orderbook and targeted bids](examples/04-defi/orderbook/USAGE.md)
- [DeFi · Native AMM and Advanced AMM liquidity](examples/04-defi/amm/USAGE.md)
- [DeFi · Native Oracle and conditional payment](examples/04-defi/oracle/USAGE.md)
- [DeFi · Native Lending and collateral recovery](examples/04-defi/lending/USAGE.md)
- [DeFi · Native Stablecoin mint, burn and recovery](examples/04-defi/stablecoin/USAGE.md)
- [Privacy · Native Commit-Reveal](examples/07-privacy/commit-reveal/USAGE.md)
- [Privacy · Secret Voting](examples/07-privacy/secret-voting/USAGE.md)
- [Games · Tic-Tac-Toe](examples/08-games/tic-tac-toe/USAGE.md) · [Dice](examples/08-games/dice/USAGE.md) · [Lottery](examples/08-games/lottery/USAGE.md) · [Prediction Market](examples/08-games/prediction-market/USAGE.md)
- [Scaffold Kaspa · Devnet starter workspace](docs/scaffold-kaspa/README.md)
- [Cryptography · Hash and Lamport Lab](examples/09-cryptography/hash/README.md) · [Native Merkle Authorization](examples/09-cryptography/hash-authorization/USAGE.md)
- [Security · Native Social Recovery](examples/06-security/recovery/USAGE.md)
- [Governance · DAO Treasury and approved spending](examples/05-governance/treasury/USAGE.md)
- [Payments · Escrow](examples/02-payments/escrow/USAGE.md)
- [Security · Timelock](examples/06-security/timelock/USAGE.md)
- [Security · Multisig](examples/06-security/multisig/README.md)
- [Security · Vault](examples/06-security/vault/USAGE.md)
- [Security · Post-Quantum Vault laboratory](examples/06-security/post-quantum-vault/USAGE.md)

## Speedrun Kaspa

Edit starter code, run the challenge tests and verify Hello Kaspa, Wallet & Transfer, and Counter against local Devnet. [Getting started](docs/speedrun-kaspa/getting-started.md) · [Verification](docs/phase-33-speedrun-verification.md)

## Reference and verification

The supported sample environment is local Kaspa Devnet v2.1.0 with Docker Compose, the existing kaspa-dev-lab, Borsh wRPC, REST/Simply Kaspa Indexer, and the official WASM and Python SDKs v2.1.0. The browser groups the samples into Basics, Payments, Assets, DeFi, Governance and Security.

The Phase 18 baseline (Phase 0–17) contains 18 phases and 22 browser samples. At the sample level, 17 are Verified on Devnet, 4 are Partial, and 1 is Experimental. Planned work is tracked separately. [Sample inventory](docs/sample-inventory.md) · [Phase 18 review](docs/phase-18-architecture-review.md)

- [Common architecture](docs/architecture/README.md) · [Capability matrix](docs/capability-matrix.md) · [Design patterns](docs/design-patterns/README.md)
- [Asset composability](docs/asset-composability.md) · [Security model](docs/security/README.md) · [Mass and fees](docs/performance/README.md) · [UTXO concurrency](docs/utxo-concurrency.md)
- [Verification framework](docs/verification-framework.md) · [Known limitations](docs/known-limitations.md) · [Research backlog](docs/research/backlog.md) · [Mastering Kaspa map](docs/mastering-kaspa-map.md)

### Contributing

For a sample change, document the supported version, inputs and outputs, security invariants, steps and verification layer. Start with synthetic tests. Keep keys and session credentials out of reports and preserve existing live sessions. [Sample template](docs/design-patterns/dapp-template.md) · [Repository guidance](AGENTS.md)

## Release candidate and contribution

The [sample inventory](docs/sample-inventory.md) and [release verification summary](docs/release/verification-summary.md) distinguish local Devnet verification, partial implementations, experiments and research. See the [architecture](docs/architecture.md), [known limitations](docs/release/known-limitations.md), and [reproducibility report](docs/release/reproducibility.md).

[Scaffold Kaspa](docs/scaffold-kaspa/README.md) provides the development workspace. [Speedrun Kaspa](docs/speedrun-kaspa/README.md) adds editable starters and browser verification for three challenges. A fresh Faucet volume needs funding. Keep existing funded browser sessions active and use a dedicated browser profile for each additional local instance.

This project has received no external security audit. Use test funds and keep the app on loopback. [Security policy](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

The source and teaching content license awaits maintainer approval. [Release candidate](docs/release/v0.1.0-release-candidate.md)
