# Secret Voting

A fixed three-member proposal has one state UTXO, a committed bitmap, a revealed bitmap, three commitment hashes, and two tally counters. Alice, Bob and Carol each sign one Commit. Any fee sponsor can open Reveal after all three commits. Each registered voter signs an opening that matches their proposal-bound commitment. Only Reveal increases the tally. Finalize requires all three valid openings. The owner can recover principal from Finalized, or abandon an incomplete proposal after the current state has aged by the configured refund delay.

The three wallets are independent keys in one local teaching session. Ballots remain hidden before Reveal. Voter signatures, keys, timing and the transaction graph are public, and opened ballots are attributable. Any voter can stall finalization. Refunding terminates the proposal and yields no finalized outcome. This result does not authorize Phase 27 Treasury spending.

[Browser usage](USAGE.md) · [Threat model](../../../docs/research/privacy-design.md) · [Verification](../../../docs/phase-29-privacy-verification.md)
