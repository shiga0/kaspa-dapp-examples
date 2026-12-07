# Roadmap

| フェーズ | 対象 |
|---|---|
| 0 | 既存ノードへの読み取り専用接続、Docker Compose、基本ドキュメント |
| 1 | Wallet、Balance、UTXO Management、Transfer、ローカル Faucet。Devnet 実送金と承認を [検証済み](docs/phase-1-verification.md) |
| 2 | Silverscript のコンパイルと Counter の Devnet 状態遷移を [検証済み](docs/phase-2-counter-verification.md) |
| 3 | Voting Level 1 を [Devnet で検証済み](docs/phase-3-voting-verification.md)。固定メンバーによる Voting Rights は Phase 16。期限を含む Lifecycle は設計候補 |
| 4 | Timelock Level 1。絶対 DAA と所有者署名を使ったロック・回収を [Devnet で検証済み](docs/phase-4-timelock-verification.md) |
| 5 | Multisig Level 1。2-of-3 の全3ペアと UTXO の支出を [Devnet で検証済み](docs/phase-5-multisig-verification.md) |
| 6 | Basic Vault。相対 DAA による正常出金と Cold 回収を [Devnet で検証済み](docs/phase-6-vault-verification.md) |
| 7 | Basic Escrow。4つの決済経路と [Devnet 検証記録](docs/phase-7-escrow-verification.md) |
| 8 | Basic Crowdfunding。受取・個別返金を Devnet で検証済み。契約での厳密な拠出期限上限は [未達](docs/phase-8-crowdfunding-verification.md) |
| 9 | Native Fixed Supply Token。 [検証記録](docs/phase-9-token-verification.md) |
| 10 | Native NFT。単一資産の発行・移転・検証。 [検証記録](docs/phase-10-nft-verification.md) |
| 11 | Native Ticket。 [検証記録](docs/phase-11-ticket-verification.md) |
| 12 | Native Fixed Price NFT Marketplace。 [検証記録](docs/phase-12-marketplace-verification.md) |
| 13 | Native Atomic Swap。 [検証記録](docs/phase-13-atomic-swap-verification.md) |
| 14 | Native Orderbook。売り注文と部分約定を検証済み。買い注文・交差マッチング・価格時間優先のコンセンサス保証は未実装。 [検証記録](docs/phase-14-orderbook-verification.md) |
| 15 | Native AMM Level 1。手数料なしの単一プール。Level 2 の 0.3% 手数料、Level 3 の LP 出し入れ、Level 4 の LP Token は未実装。 [検証記録](docs/phase-15-amm-verification.md) |
| 16 | Native DAO。固定メンバー投票と提案。Level 3 Treasury と Level 4 Proposal Execution は未達。 [検証記録](docs/phase-16-dao-verification.md) |
| 17 | Post-Quantum Vault。Level 1 の暗号ラボを実装。Level 2 の実ノード認証、Level 3 Vault、Level 4 Hybrid は未達。 [検証記録](docs/phase-17-post-quantum-vault-verification.md) |
| 18 | Architecture Review。Phase 0〜17 を棚卸しし、安全な回帰テストを再実行。 [レビュー](docs/phase-18-architecture-review.md) |
| 19 | Native Asset Composability Level 1〜3。既存 Token 契約で通常移転と双方署名による交換を検証。Level 4〜6 の Orderbook、AMM、Marketplace 直接連携は未達。 [検証記録](docs/phase-19-asset-composability-verification.md) |
| 20 | Native Payment Suite Level 1〜3。Invoice、Tipping、Micropayment。Level 4 Batch と Level 5 Native Token Payment は未実装。 [検証記録](docs/phase-20-payment-suite-verification.md) |
| 21 | Native Subscription。手動更新、事前払い、相対 DAA の Covenant 支払い、固定先への解約返金。 [検証記録](docs/phase-21-subscription-verification.md) |
| 22 | Advanced Native Orderbook。Phase 14 売り契約を維持し、売りを指定した全量 Buy、取消、同一価格の原子的マッチを検証。汎用 Buy・部分 Buy・価格改善・共通資産は未達。 [検証記録](docs/phase-22-advanced-orderbook-verification.md) |
| 23 | Advanced Native AMM。0.3% Swap 手数料と固定 2 LP の比例入金・部分回収・全回収。移転可能な LP、任意参加型 LP、共通 Token は未達。 [検証記録](docs/phase-23-advanced-amm-verification.md) |
| 24 | Native Oracle。署名付き価格、定足数承認、別 Covenant の価格条件付き支払い。厳密なオンチェーン鮮度と高度な Oracle は未達。 [検証記録](docs/phase-24-oracle-verification.md) |
| 25 | Native Lending。固定条件の原子的な成立・返済、担保追加、期限後処分。認証 Oracle の担保評価を検証。市場清算・共通 Token・Pool は未達。 [検証記録](docs/phase-25-lending-verification.md) |
| 26 | Native Stablecoin KUSD-LAB。制御付き発行、独立担保、供給・債務の焼却、Oracle 評価。市場清算、厳密な鮮度、一般償還、価格安定は未達。 [検証記録](docs/phase-26-stablecoin-verification.md) |
| 27 | DAO Treasury。正規 Proposal の承認、相対 DAA 待機、非メンバー執行、全額終了。任意参加・多資産・予算分割は未達。 [検証記録](docs/phase-27-treasury-verification.md) |
| 28 | Native Social Recovery。通常支払い、2-of-3 Guardian 承認、相対 DAA 回復と取消。Guardian 変更は研究範囲。 [検証記録](docs/phase-28-recovery-verification.md) |
| 29 | Native Privacy。SHA-256 Commit-Reveal と固定3人の秘密投票。ZK Voting・Authentication は研究。 [検証記録](docs/phase-29-privacy-verification.md) |
| 30 | Native Games。盤面・勝敗、Commit-Reveal 抽選、Mock Oracle による予測結果の確定。 [検証記録](docs/phase-30-games-verification.md) |
| 31 | Advanced Cryptography。SHA-256・Merkle 認可と回収、Lamport／PQ Lab。Native ZK と PQ Vault は研究段階。 [検証記録](docs/phase-31-cryptography-verification.md) |
| 32 | Scaffold Kaspa。Counter／Relative Timelock、Preview・署名・Inspector・回収を共通化。 [検証記録](docs/phase-32-scaffold-verification.md) |
| 将来 | Mintable Token、NFT Collection、Auctions、Orderbook、AMM、Lending、DAO Treasury・Execution、Post-Quantum Vault、ZK Applications |

Phase 0〜17 の18フェーズは Verified 13、Partial 4、Experimental 1です。Phase 1 の5サンプルを分けた結果と分類の根拠は [棚卸し](docs/sample-inventory.md)、未達と研究候補は [Known Limitations](docs/known-limitations.md) と [Research Backlog](docs/research/backlog.md) に記載しています。

学習テーマは Basics、Payments、Assets、DeFi、Governance、Security、Privacy、Games を予定しています。各サンプルの着手時に、ネットワーク上の機能、必要な依存、検証方法、制約を確認します。

- L1 UTXO を使う Wallet、送金、支払いから進めます。Counter や Vault では後続 UTXO の制約を検証します。
- 資産、投票、DEX は状態更新、認証、競合処理、インデックスの要件を個別に調べます。Argent は Silverscript を生成する実験的な選択肢です。[公式 Argent ガイド](https://github.com/kaspanet/docs/blob/main/content/docs/toccata/argent.mdx)
- ZK、L2、vProgs、耐量子署名、ゲームの乱数・オラクルは個別に前提を調べます。対応ネットワークや実用性を確認したものからサンプル化します。[vProgs リポジトリ](https://github.com/kaspanet/vprogs)

## Phase 33 — Speedrun Kaspa

教材は 00〜02 を実装し、03〜17 は設計案を整理しました。[教材](docs/speedrun-kaspa/README.md) · [検証](docs/phase-33-speedrun-verification.md) · [最終レビュー](docs/speedrun-kaspa/final-review.md)

## v0.1.0 Release Candidate

Phase 0〜33 の成果、回帰、資金台帳、再現性、公開前の判断事項を整理しました。[リリース候補](docs/release/v0.1.0-release-candidate.md)
