# Verification Framework

[Phase 11](phase-11-ticket-verification.md) separates browser session state, submission intent and verifiable public results. The browser and server retain temporary credentials. The reusable [session helper](../examples/03-assets/shared/verification/session.py) stores public fields in an atomically replaced journal and retries read-only observations with a deadline.

```mermaid
flowchart LR
    Intent["Record intent"] --> Submit["Submit once"]
    Submit --> Journal["Record TXID or mark pending"]
    Journal --> Rest["REST accepting block"]
    Rest --> Rpc["wRPC chain and live UTXO"]
    Rpc --> Next["Record result and continue"]
    Journal -.->|No TXID| Lookup["Reconcile with app history or ledger"]
    Lookup --> Rest
```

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
docker ps --format '{{.Names}} {{.Ports}}'
# 末尾の引数を、検証対象の現行アプリのコンテナ名に置き換える
sh scripts/release-regression.sh kaspa-final-readiness-node-connection-1
```

このコマンドは既存の JavaScript と Python／VM／共通セッションのテストを実行します。Speedrun の Starter テストは [Speedrun の手順](speedrun-kaspa/getting-started.md) に沿って別に実行します。未完成 Starter の失敗は想定内です。

HTTP checks use GET only. To test a non-Devnet setting without connecting to another network, start a temporary isolated app with an unreachable loopback RPC endpoint and check for HTTP 403 on Devnet-only routes. Browser scripts require `websockets`, a local Chrome CDP port, and the matching app port from the report. See the environment variables and setup in [Getting Started](getting-started.md).

Candidate consolidation is limited to a shared CDP navigation and status-poll utility, a regression entry point, and a uniform journal schema. Shared CDP code would affect Ticket, Swap, Orderbook, AMM, DAO and PQ browser scripts; a common journal schema must preserve existing checkpoints and prevent resubmission on migration. Keep per-contract security cases and expected outputs in each sample. No test harness or runtime refactoring was needed for this review.

## ブラウザと稼働環境の分離

- アプリのポートを変えても、同じホストの Cookie は分離されない。実資金のある開発セッションを維持するため、検証ごとに専用 Chrome プロファイルを作り、アプリの URL、Chrome プロファイル、公開ジャーナル、公開ロールアドレスを対応付ける。他のプロファイルを流用しない。
- Wallet を生成する前に対象アプリと検証プロファイルを照合する。再開時は既存の公開ロールとアウトポイントが公開ジャーナルと一致することを確認する。鍵、Cookie、Salt、未開示の乱数はジャーナルに書かない。Phase 29 の Cookie 上書きで通常 UTXO 12 KAS が未回収。認証を迂回した回収は行わない。
- 実行前と長時間の検証中は既存ノード、Miner、Indexer、REST の状態、Docker メモリ、OOMKilled、wRPC の応答を読み取り専用で確認する。Phase 29 のノード停止では Docker が OOMKilled を記録した。メモリ圧迫の詳細原因は特定していない。
- ノード切断後は TXID・承認・ライブ UTXO を再確認する。送信結果不明の取引や Faucet 入金は自動再送しない。ノードや Docker の設定変更には既存のユーザー確認ルールを使う。検証終了前にすべての Covenant を戻し、通常 UTXO を Faucet に返す。[Phase 29 の記録](phase-29-privacy-verification.md) · [Phase 30 の記録](phase-30-games-verification.md)
