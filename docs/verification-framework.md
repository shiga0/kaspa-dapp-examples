# Verification Framework

[Phase 11](phase-11-ticket-verification.md) separates browser session state, submission intent and verifiable public results. The browser and server retain temporary credentials. The reusable [session helper](../examples/03-assets/shared/verification/session.py) stores public fields in an atomically replaced journal and retries read-only observations with a deadline.

1. Keep the same app process and Chrome profile while keys are in use. Record participant public addresses and check that they match on resume.
2. Record Faucet and mutation intent before the request, then save the TXID. A pending journal entry with no TXID requires reconciliation with public app history or the ledger. Do not blindly resend it.
3. Poll REST for the accepting block and ask wRPC whether the block is on the virtual chain. Poll the UTXO index for the old input's disappearance and the current output's amount, Script and Covenant ID.
4. A disconnected node or indexer lag remains an unknown observation. Log explicit transaction rejections separately. To retry after a confirmed conflict, rebuild from the current outpoint and obtain new signatures.
5. With the original session still active, verify each normal wallet balance and return recoverable KAS when the specific trial calls for it. Record contract-held balances as public outpoints and amounts. Keep bearer cookies and keys out of the journal and console.

| Samples | Normal and negative methodology | When to run |
|---|---|---|
| Node Connection, Wallet, Balance, UTXO Management, Transfer, Faucet | GET routes, Node synthetic UTXOs and maturity, historical browser funding and transfer | Read-only and local tests first. Run funding only as part of an approved live scenario |
| Counter, Voting | Node/Python local state checks, historical browser chain. Voting has a funded separate race runner | Local suites first. Voting `live-race.mjs` spends test funds |
| Timelock, Multisig, Vault | Node tests with SDK/Script and historical Devnet spend/rejection | Synthetic tests have no funded dependency |
| Escrow and Crowdfunding | Python local policy; historical browser deposit, settlement, refund and rejection | Keep original sessions through asset recovery |
| Native Token and Native NFT | Local `policy.py` and historical browser mint and transfer | Local suites first |
| Ticket, Marketplace | Local policy for each. Ticket has resumable live runner. Marketplace verification includes prior browser and Devnet records | Live actions require distinct planned funding and confirmation |
| Atomic Swap, Orderbook, AMM, DAO | Public-journal CDP live drivers for scenarios and wRPC races. Policy tests for Swap, Orderbook, AMM | Use the phase report's separate port, Chrome debugger and journal path |
| Post-Quantum Vault | Node lab test, local Script probe, and browser UI/reload | No faucet payout or L1 mutation |

## Read-only and synthetic regression

Use the running app container with the repo's current image, or a separate localhost app when the existing container contains sessions that must survive. The Node suite reads its module from stdin in `/app`; this resolves the intentionally container-relative imports. Python tests get the container source path from `__file__`.

```sh
app=kaspa-pq-verification
for test in $(find examples -name '*.test.mjs'); do
  docker exec -i -w /app "$app" node --input-type=module - < "$test" || break
done
for test in $(find examples \( -name policy.py -o -name escrow_test.py -o -name script_probe.py \)); do
  docker exec -i "$app" python3 -I -c "__file__='/app/${test#examples/}'; import sys; exec(sys.stdin.read())" < "$test" || break
done
python3 -B examples/03-assets/shared/verification/test_session.py
```

HTTP checks use GET only. To test a non-Devnet setting without connecting to another network, start a temporary isolated app with an unreachable loopback RPC endpoint and check for HTTP 403 on Devnet-only routes. Browser scripts require `websockets`, a local Chrome CDP port, and the matching app port from the report. See the environment variables and setup in [Getting Started](getting-started.md).

Candidate consolidation is limited to a shared CDP navigation and status-poll utility, a regression entry point, and a uniform journal schema. Shared CDP code would affect Ticket, Swap, Orderbook, AMM, DAO and PQ browser scripts; a common journal schema must preserve existing checkpoints and prevent resubmission on migration. Keep per-contract security cases and expected outputs in each sample. No test harness or runtime refactoring was needed for this review.
