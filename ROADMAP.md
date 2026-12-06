# Roadmap

| フェーズ | 対象 |
|---|---|
| 0 | 既存ノードへの読み取り専用接続、Docker Compose、基本ドキュメント |
| 1 | Wallet、Balance、UTXO Management、Transfer、ローカル Faucet。Devnet 実送金と承認を [検証済み](docs/phase-1-verification.md) |
| 2 | Silverscript のコンパイルと Counter の Devnet 状態遷移を [検証済み](docs/phase-2-counter-verification.md) |
| 3 | Voting Level 1 を [Devnet で検証済み](docs/phase-3-voting-verification.md)。Voting Rights・Lifecycle は設計候補。Payment、Escrow、Crowdfunding は今後の対象 |
| 4 | Timelock Level 1。絶対 DAA と所有者署名を使ったロック・回収を [Devnet で検証済み](docs/phase-4-timelock-verification.md) |
| 5 | Multisig Level 1。2-of-3 の全3ペアと UTXO の支出を [Devnet で検証済み](docs/phase-5-multisig-verification.md) |
| 6 | Basic Vault。相対 DAA による正常出金と Cold 回収を [Devnet で検証済み](docs/phase-6-vault-verification.md) |
| 7 | Basic Escrow。4つの決済経路と [Devnet 検証記録](docs/phase-7-escrow-verification.md) |
| 8 | Basic Crowdfunding。単一状態 UTXO の試作と [期限上限の制約](docs/phase-8-crowdfunding-verification.md) |
| 将来 | Token、NFT、Marketplace、Orderbook、AMM、Lending、DAO、Post-Quantum Vault、ZK Applications |

学習テーマは Basics、Payments、Assets、DeFi、Governance、Security、Privacy、Games を予定しています。各サンプルの着手時に、ネットワーク上の機能、必要な依存、検証方法、制約を確認します。

- L1 UTXO を使う Wallet、送金、支払いから進めます。Counter や Vault では後続 UTXO の制約を検証します。
- 資産、投票、DEX は状態更新、認証、競合処理、インデックスの要件を個別に調べます。Argent は Silverscript を生成する実験的な選択肢です。[公式 Argent ガイド](https://github.com/kaspanet/docs/blob/main/content/docs/toccata/argent.mdx)
- ZK、L2、vProgs、耐量子署名、ゲームの乱数・オラクルは個別に前提を調べます。対応ネットワークや実用性を確認したものからサンプル化します。[vProgs リポジトリ](https://github.com/kaspanet/vprogs)
