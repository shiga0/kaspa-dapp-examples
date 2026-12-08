# テストファイル台帳

Git 追跡済みの tests ディレクトリ配下の実行・補助コードと共通セッションテスト。ファイル数とアサーション件数は別です。

| パス | 種別の手掛かり |
|---|---|
| [examples/01-basics/tests/counter.test.mjs](../../examples/01-basics/tests/counter.test.mjs) | JS テスト |
| [examples/01-basics/tests/devnet.test.mjs](../../examples/01-basics/tests/devnet.test.mjs) | JS テスト |
| [examples/02-payments/crowdfunding/tests/policy.py](../../examples/02-payments/crowdfunding/tests/policy.py) | VM・単体・補助 |
| [examples/02-payments/escrow/tests/escrow_test.py](../../examples/02-payments/escrow/tests/escrow_test.py) | VM・単体・補助 |
| [examples/02-payments/payment/tests/live.py](../../examples/02-payments/payment/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/02-payments/payment/tests/payment.test.mjs](../../examples/02-payments/payment/tests/payment.test.mjs) | JS テスト |
| [examples/02-payments/subscription/tests/live.py](../../examples/02-payments/subscription/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/02-payments/subscription/tests/policy.py](../../examples/02-payments/subscription/tests/policy.py) | VM・単体・補助 |
| [examples/03-assets/composability/tests/live.py](../../examples/03-assets/composability/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/03-assets/marketplace/tests/policy.py](../../examples/03-assets/marketplace/tests/policy.py) | VM・単体・補助 |
| [examples/03-assets/nft/tests/policy.py](../../examples/03-assets/nft/tests/policy.py) | VM・単体・補助 |
| [examples/03-assets/shared/verification/test_session.py](../../examples/03-assets/shared/verification/test_session.py) | VM・単体・補助 |
| [examples/03-assets/ticket/tests/live.py](../../examples/03-assets/ticket/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/03-assets/ticket/tests/policy.py](../../examples/03-assets/ticket/tests/policy.py) | VM・単体・補助 |
| [examples/03-assets/token/tests/policy.py](../../examples/03-assets/token/tests/policy.py) | VM・単体・補助 |
| [examples/04-defi/amm/tests/advanced_policy.py](../../examples/04-defi/amm/tests/advanced_policy.py) | VM・単体・補助 |
| [examples/04-defi/amm/tests/live.py](../../examples/04-defi/amm/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/04-defi/amm/tests/policy.py](../../examples/04-defi/amm/tests/policy.py) | VM・単体・補助 |
| [examples/04-defi/atomic-swap/tests/live.py](../../examples/04-defi/atomic-swap/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/04-defi/atomic-swap/tests/policy.py](../../examples/04-defi/atomic-swap/tests/policy.py) | VM・単体・補助 |
| [examples/04-defi/lending/tests/live.py](../../examples/04-defi/lending/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/04-defi/lending/tests/valuation.test.mjs](../../examples/04-defi/lending/tests/valuation.test.mjs) | JS テスト |
| [examples/04-defi/oracle/tests/live.py](../../examples/04-defi/oracle/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/04-defi/oracle/tests/messages.test.mjs](../../examples/04-defi/oracle/tests/messages.test.mjs) | JS テスト |
| [examples/04-defi/orderbook/tests/advanced.py](../../examples/04-defi/orderbook/tests/advanced.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/04-defi/orderbook/tests/live.py](../../examples/04-defi/orderbook/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/04-defi/orderbook/tests/policy.py](../../examples/04-defi/orderbook/tests/policy.py) | VM・単体・補助 |
| [examples/04-defi/stablecoin/tests/live.py](../../examples/04-defi/stablecoin/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/04-defi/stablecoin/tests/ratio.test.mjs](../../examples/04-defi/stablecoin/tests/ratio.test.mjs) | JS テスト |
| [examples/05-governance/dao/tests/live.py](../../examples/05-governance/dao/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/05-governance/treasury/tests/live.py](../../examples/05-governance/treasury/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/05-governance/treasury/tests/policy.py](../../examples/05-governance/treasury/tests/policy.py) | VM・単体・補助 |
| [examples/05-governance/voting/tests/live-race.mjs](../../examples/05-governance/voting/tests/live-race.mjs) | 実 Devnet／ブラウザ経路を含む |
| [examples/05-governance/voting/tests/voting.test.mjs](../../examples/05-governance/voting/tests/voting.test.mjs) | JS テスト |
| [examples/06-security/multisig/tests/multisig.test.mjs](../../examples/06-security/multisig/tests/multisig.test.mjs) | JS テスト |
| [examples/06-security/post-quantum-vault/tests/browser.py](../../examples/06-security/post-quantum-vault/tests/browser.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/06-security/post-quantum-vault/tests/lab.test.mjs](../../examples/06-security/post-quantum-vault/tests/lab.test.mjs) | JS テスト |
| [examples/06-security/post-quantum-vault/tests/script_probe.py](../../examples/06-security/post-quantum-vault/tests/script_probe.py) | VM・単体・補助 |
| [examples/06-security/recovery/tests/live.py](../../examples/06-security/recovery/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/06-security/recovery/tests/policy.py](../../examples/06-security/recovery/tests/policy.py) | VM・単体・補助 |
| [examples/06-security/timelock/tests/timelock.test.mjs](../../examples/06-security/timelock/tests/timelock.test.mjs) | JS テスト |
| [examples/06-security/vault/tests/vault.test.mjs](../../examples/06-security/vault/tests/vault.test.mjs) | JS テスト |
| [examples/07-privacy/commit-reveal/tests/inspect.mjs](../../examples/07-privacy/commit-reveal/tests/inspect.mjs) | 実 Devnet／ブラウザ経路を含む |
| [examples/07-privacy/commit-reveal/tests/live.py](../../examples/07-privacy/commit-reveal/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/07-privacy/commit-reveal/tests/policy.py](../../examples/07-privacy/commit-reveal/tests/policy.py) | VM・単体・補助 |
| [examples/08-games/dice/tests/live.py](../../examples/08-games/dice/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/08-games/prediction-market/tests/live.py](../../examples/08-games/prediction-market/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/08-games/prediction-market/tests/policy.py](../../examples/08-games/prediction-market/tests/policy.py) | VM・単体・補助 |
| [examples/08-games/tic-tac-toe/tests/live.py](../../examples/08-games/tic-tac-toe/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/08-games/tic-tac-toe/tests/winner.py](../../examples/08-games/tic-tac-toe/tests/winner.py) | VM・単体・補助 |
| [examples/09-cryptography/hash-authorization/tests/live.py](../../examples/09-cryptography/hash-authorization/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/09-cryptography/hash-authorization/tests/policy.py](../../examples/09-cryptography/hash-authorization/tests/policy.py) | VM・単体・補助 |
| [examples/09-cryptography/hash-authorization/tests/pq-benchmark.mjs](../../examples/09-cryptography/hash-authorization/tests/pq-benchmark.mjs) | VM・単体・補助 |
| [examples/scaffold/tests/client.test.mjs](../../examples/scaffold/tests/client.test.mjs) | JS テスト |
| [examples/scaffold/tests/live.py](../../examples/scaffold/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/scaffold/tests/policy.py](../../examples/scaffold/tests/policy.py) | VM・単体・補助 |
| [examples/speedrun/tests/counter.py](../../examples/speedrun/tests/counter.py) | VM・単体・補助 |
| [examples/speedrun/tests/live.py](../../examples/speedrun/tests/live.py) | 実 Devnet／ブラウザ経路を含む |
| [examples/speedrun/tests/starter.test.mjs](../../examples/speedrun/tests/starter.test.mjs) | JS テスト |
