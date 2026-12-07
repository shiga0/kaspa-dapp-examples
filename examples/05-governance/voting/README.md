# Simple Voting

[画面操作ガイド（日本語）](USAGE.md)

A Level 1 Kaspa L1 example on local Devnet. The contract counts public yes and no votes. Anyone can vote repeatedly. There is no voter register, ballot secrecy, election deadline, or result finalization.

## Run it

1. Follow the [startup guide](../../../docs/getting-started.md) and open [Voting on port 8860](http://127.0.0.1:8860/voting).
2. Generate a Wallet and request test KAS from Faucet. Voting genesis locks 1 KAS and needs a single mature wallet input large enough to also cover fees and change.
3. Open **Governance → Voting**. **Compile** shows the initial bytecode and P2SH address. Use **Create Voting**, then **Refresh** until the initial output is accepted and unspent.
4. Vote **Yes**, **No**, then **Yes**, refreshing to confirm each update. Inspect the consumed input, successor, fee, Covenant ID, and recorded state. **Test Invalid Vote** asks the local Silverscript engine to increase both tallies and reports its rejection without broadcasting.

The authorization covenant binds one input and one successor. It permits a choice of 0 or 1 and checks that each prior tally is nonnegative and can absorb the corresponding increment without exceeding 2,147,483,647. The selected tally increases by exactly one. The genesis transaction is signed by the funding wallet. A subsequent vote satisfies the public covenant without a wallet signature. The vote fee is subtracted from locked KAS, so the state eventually needs a different fee-funding design or reaches its spend limit. [Silverscript declarations](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/DECL.md) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)

The server retains the session history and recompiles the expected tally's P2SH script. The tally is shown as current only when the REST-reported accepting block is on the wRPC virtual chain and the wRPC UTXO matches the outpoint, amount, script and Covenant ID. Missing or inconsistent data leaves the vote unconfirmed or the recorded output unavailable. The sample neither recovers sessions after restart nor follows a successor posted outside the app. Tabs sharing the session work on the same state; stale outpoints are rejected. Independent actors can still contend for the on-chain UTXO, and only one spend can win.

## Ethereum comparison

| Topic | Typical Solidity voting on Ethereum | This Kaspa sample |
|---|---|---|
| Language and state | Solidity runs on the EVM; tallies can live in contract account storage. | Silverscript compiles to Kaspa Script; each tally pair commits to a distinct state output. |
| Construction | The sender signs a transaction carrying a contract address and calldata. | Genesis signs a funding input. Each vote references the current outpoint, provides a covenant call and creates one bound successor. |
| Concurrent votes | Successful calls execute in chain order against contract storage; account nonces also order calls from one sender. | Concurrent builders can target the same outpoint. A losing request must read the accepted successor and build a new vote. |
| Fees | The sender pays gas in ETH. | Genesis pays from the funding input; updates deduct a KAS fee from the state output. |
| Security and limits | Eligibility and replay controls can use caller identity, mappings and account rules. EVM-specific risks depend on contract logic. | Declared covenant constraints preserve tally increments and ID continuity. Eligibility requires an additional design; UTXO contention, changing fees and session recovery constrain this example. |

[Ethereum accounts](https://ethereum.org/en/developers/docs/accounts/) · [Transactions](https://ethereum.org/en/developers/docs/transactions/) · [Gas](https://ethereum.org/en/developers/docs/gas/)

## Future designs

- **Level 2, Voting Rights** — issue a right bound to a proposal and a registered issuer. Verify the issuer's covenant lineage or authenticated issuance commitment, the exact proposal ID and the owner's signature. Consume the right in the same transaction as the tally update. An outpoint alone proves uniqueness of consumption, so the issuance and binding checks are essential. Cross-input authentication and the exact issuer proof are open design work.
- **Level 3, Lifecycle** — model creation, open voting and finalization with separate transitions. Investigate which consensus-verified time or DAA constraints can enforce opening, closing and refusal after the deadline. A caller-chosen lock time by itself does not prove that a transaction was submitted before a deadline; late-vote rejection and finalization ordering require explicit validation.

[Japanese README](README.ja.md) · [Verification record](../../../docs/phase-3-voting-verification.md)
