# Native Social Recovery

Recover a KAS covenant wallet with two of three fixed guardians and a relative DAA delay on local Kaspa Devnet v2.1.0. A guardian-approved request preserves principal and commits a replacement owner. The current owner can cancel while the Pending UTXO remains unspent. After the delay, an independent executor can finalize by paying the fee. The replacement owner then controls ordinary payments and closure.

The sample uses independently generated keys held in one development session. Operational independence requires people or devices to hold their own keys. This sample has no external signing protocol, guardian rotation, threshold update or production recovery service.

| Operation | Authority | Covenant balance |
|---|---|---|
| Create or deposit | Development funding input | Initialize or increase |
| Pay | Current owner | Exact remainder, at least 1 KAS |
| Request | Two distinct guardians and replacement key proof | Unchanged |
| Cancel | Current owner | Unchanged |
| Finalize | Any fee sponsor after the relative DAA lower bound | Unchanged |
| Close | Current owner | Entire balance to current owner's address |

The fixed guardian keys, threshold, wallet tag and delay are part of the script commitment. An approved request consumes a precise outpoint and creates one bound successor. The guardian and candidate Schnorr signatures commit the actual request transaction under SIGHASH_ALL. Cancel and finalize advance the nonce. New transactions must collect signatures over their own input and outputs.

Multisig in Phase 5 requires a quorum for every protected spend. Vault in Phase 6 delays withdrawal and routes emergency recovery to a fixed cold address. Social Recovery authorizes a change of owner while keeping the funds in the wallet covenant. Phase 27 Treasury gates a payment with a separate proposal UTXO. Safe uses a module and persistent smart-account storage for signer changes. ERC-4337 defines the smart-account operation pipeline and allows account-specific validation. This Kaspa sample consumes and replaces a state UTXO and funds fees with another KAS input. [Safe RecoveryHub](https://help.safe.global/articles/9622260218-account-recovery-with-saferecoveryhub) · [ERC-4337](https://eips.ethereum.org/EIPS/eip-4337)

See the [browser guide](USAGE.md), [design notes](../../../docs/research/recovery-design.md) and [verification record](../../../docs/phase-28-recovery-verification.md).
