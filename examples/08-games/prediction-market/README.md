# Prediction Market

Two participants select YES or NO for whether the local mock KAS/USD feed reaches 0.05 at round 2. Registration is sealed while the canonical feed is still at an earlier round. Two of three Phase 24 mock publishers authorize each price update. Resolution co-spends that exact feed and market UTXO, preserving the carrier of both. The fixed threshold and quote determine one state transition. There are no wagers, winning payouts or redeemable points.

The authenticated quote is a publisher statement. The contract cannot validate an external market price or prevent a participant from knowing the mock quote in advance. Pair and scale follow the fixed Phase 24 feed profile. Generic pair discovery and price-market fairness are outside this sample.

[Usage](USAGE.md) · [Design](../../../docs/research/games-design.md) · [Verification](../../../docs/phase-30-games-verification.md)
