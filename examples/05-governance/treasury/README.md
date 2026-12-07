# DAO Treasury

This local Devnet example uses a separate Governance lineage and KAS Treasury. A registered member creates a Proposal from the Governance registry. Two of three members approve it, with one vote per member. A non-member executor can co-spend the approved Proposal and Treasury after the relative DAA delay. The Treasury verifies the governance ID, template, target, recipient and amount on-chain.

A normal payment recreates the exact remaining Treasury. A full-balance payment closes it only through an approved Close Proposal. The approved Proposal UTXO is consumed in the payment, and its carrier returns to the Founder. The independent sponsor input pays the fee. The app uses temporary keys for separate roles in one session. Keep the session alive until the Treasury, proposal carriers and ordinary test funds are recovered.

[操作手順](USAGE.md) · [設計](../../../docs/research/treasury-design.md) · [Devnet 検証](../../../docs/phase-27-treasury-verification.md)
