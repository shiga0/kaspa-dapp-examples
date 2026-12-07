# Kaspa DApp Examples

[日本語](README.ja.md) · [Japanese usage guides](README.ja.md#各サンプルの使い方)

Learn how to build DApps on Kaspa L1 with UTXOs, covenants, and Silverscript. The browser hub includes Node Connection and Devnet Wallet, Balance, UTXO Management, Transfer, and Faucet.

```sh
cp -n .env.example .env
docker compose up --build -d
```

Open http://127.0.0.1:8787. The defaults target a local Devnet node exposing Borsh wRPC on port 17310. Docker Desktop resolves the host as `host.docker.internal`. For Simnet or Testnet, set the endpoint, encoding, and expected network in `.env`. Node Connection rejects Mainnet and network mismatches. Wallet and transfer features require Devnet.

- [Getting started and troubleshooting](docs/getting-started.md)
- [Architecture and technology choices](docs/architecture.md)
- [Security](docs/security.md)
- [Roadmap](ROADMAP.md)
- [Node connection sample](examples/01-basics/node-connection/README.md)

- [Wallet](examples/01-basics/wallet/README.md) · [Balance](examples/01-basics/balance/README.md) · [UTXO Management](examples/01-basics/utxo-management/README.md) · [Transfer](examples/01-basics/transfer/README.md) · [Faucet](examples/01-basics/faucet/README.md) · [Counter](examples/01-basics/counter/README.md)
- [Governance · Voting](examples/05-governance/voting/README.md)
- [Governance · Native DAO](examples/05-governance/dao/USAGE.md)
- [Payments · Crowdfunding](examples/02-payments/crowdfunding/USAGE.md) — Devnet claim and refund verified. The covenant does not enforce the upper contribution deadline.
- [Assets · Native Token](examples/03-assets/token/USAGE.md)
- [Assets · Native NFT](examples/03-assets/nft/USAGE.md)
- [Assets · Native Ticket](examples/03-assets/ticket/USAGE.md)
- [Assets · NFT Marketplace](examples/03-assets/marketplace/USAGE.md)
- [DeFi · Native Atomic Swap](examples/04-defi/atomic-swap/USAGE.md)
- [DeFi · Native Orderbook](examples/04-defi/orderbook/USAGE.md)
- [DeFi · Native AMM](examples/04-defi/amm/USAGE.md)
- [Payments · Escrow](examples/02-payments/escrow/USAGE.md)
- [Security · Timelock](examples/06-security/timelock/USAGE.md)
- [Security · Multisig](examples/06-security/multisig/README.md)
- [Security · Vault](examples/06-security/vault/USAGE.md)
- [Security · Post-Quantum Vault laboratory](examples/06-security/post-quantum-vault/USAGE.md)
