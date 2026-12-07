# Native Oracle

The local Devnet example publishes simulated KAS/USD prices. The WASM SDK signs canonical reports, and the Python SDK compiles the feed and payment covenants. A feed update requires signatures from two distinct registered publishers. The separate payment covenant authenticates the co-spent feed and enforces the threshold, round, beneficiary and exact amount.

The app holds distinct temporary development keys for Publishers A, B and C, Consumer and Attacker. The initial wallet is the Aggregator and recovery wallet. Three independent reports are verified off-chain before calculating a median. The on-chain quorum signs a selected transaction price. The feed and each payment lock 1 KAS. A separate sponsor input pays fees.

The payment recreates the Oracle UTXO with the same state. The minimum round is enforced on-chain. Strict expiry and objective price correctness remain outside the sample. Keep the session alive until settlement or refund, feed closure and KAS return are complete.

[操作手順](USAGE.md) · [設計とメッセージ仕様](../../../docs/research/oracle-design.md) · [Devnet 検証](../../../docs/phase-24-oracle-verification.md)
