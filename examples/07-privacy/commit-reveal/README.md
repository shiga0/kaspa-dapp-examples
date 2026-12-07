# Native Commit-Reveal

Commit a one-byte value using SHA-256 and a 32-byte browser-generated salt. The Commit API accepts the digest. A Devnet P2SH covenant commits the owner, context, digest and relative DAA delay. A valid Reveal checks the opening and owner signature, consumes the UTXO once and returns all 3 KAS to the registered owner. Cancel returns the principal without an opening. A separate wallet pays the fee.

The message and salt are private to the browser before Reveal. The owner, timing, principal and transaction graph remain observable. The Reveal witness publishes the message and salt. This demonstrates temporary hiding and binding under the hash assumption. See the [usage guide](USAGE.md), [format and threat model](../../../docs/research/privacy-design.md), and [Devnet record](../../../docs/phase-29-privacy-verification.md).
