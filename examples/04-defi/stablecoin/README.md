# Native Stablecoin

KUSD-LAB is a local Devnet collateral-backed token with a USD accounting unit. The zero-supply genesis issues one authority UTXO. Each mint needs the Issuer's approval and an authenticated Oracle input and checks a 150% minimum collateral ratio on-chain. The authority, debt positions and tokens share a KIP-20 lineage.

Token owners can transfer, split and merge lots. A position owner can burn an exact lot to repay all or part of the debt. Partial repayment keeps the collateral locked. Full repayment returns every sompi and closes the position. The authority and each token lot carry 3 KAS. Burning returns a token carrier and final authority closure returns its reserve. Separate KAS inputs pay network fees.

The app manages individual temporary role keys in one session. The embedded Oracle uses a separate Phase 24-compatible feed. Strict freshness, collateral liquidation, token-holder redemption and market peg mechanisms are outside the verified scope.

[操作手順](USAGE.md) · [設計](../../../docs/research/stablecoin-design.md) · [価格安定性の研究](../../../docs/research/stablecoin-economics.md) · [検証記録](../../../docs/phase-26-stablecoin-verification.md)
