# Contributing

Use the existing local Kaspa Devnet v2.1.0 and the pinned SDKs. Start with the [development guide](docs/getting-started.md) and [verification guide](docs/release/reproducibility.md). Keep the change scoped to the relevant example and preserve existing node settings and funded sessions.

1. Document the feature or failure and identify its sample, network, SDK versions and verification layer.
2. Run the applicable synthetic and VM tests before any local Devnet transaction. Fund only a dedicated development wallet, keep its session open through recovery, and document any unrecovered amount.
3. Include reproduction commands, acceptance and UTXO evidence where applicable, and outstanding limitations. Never include cookies, wallet keys, seeds or a complete browser profile.
4. Use the issue and pull request templates after a public repository and reporting channels are approved. Use the [security policy](SECURITY.md) for sensitive findings.

The project license is pending maintainer approval. Third-party components retain their own terms. See [Third-party notices](THIRD_PARTY_NOTICES.md).
