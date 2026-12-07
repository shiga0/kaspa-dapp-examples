# Native Lending

A local Devnet example of a bilateral loan. Accepting an offer moves the Lender's KUSD-DEMO and locks the Borrower's KAS in one transaction. Full repayment sends the prescribed token lot to the Lender and releases every sompi of collateral to the Borrower in the same transaction. Collateral additions preserve the contract and the debt.

KUSD-DEMO has a dedicated genesis with a fixed issuance of 1,000 integer units and a 1 KAS carrier per lot. It has no USD redemption. The app models independent role keys in one temporary session. Closing a loan or retiring tokens requires the designated role's signature. Keep the app and wallet active until the loan and test funds are recovered.

The Lender can claim collateral after the agreed DAA deadline. Repayment remains possible until someone consumes the Loan UTXO. The optional Phase 24 Oracle certification checks an authenticated KAS/USD round and a collateral ratio of at least 125%. Certification recreates the same Loan and Oracle state. The feed has no strict on-chain expiry, and the example does not include market-based liquidation.

[操作手順](USAGE.md) · [設計比較と信頼モデル](../../../docs/research/lending-design.md) · [Devnet 検証](../../../docs/phase-25-lending-verification.md)
