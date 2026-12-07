# Kaspa DApp Examples

[English](README.md)

Kaspa L1 の UTXO、Covenant、Silverscript を学ぶ開発者向けの非公式コミュニティプロジェクトです。ローカル Devnet で送金、状態遷移、契約の検証を試せます。

## クイックスタート

Docker Desktop と Compose v2、および稼働中の kaspa-dev-lab を用意します。Rusty Kaspa Devnet v2.1.0、Borsh wRPC、REST、同期済み Indexer が前提です。次のコマンドは初回起動用です。

```sh
cp -n .env.example .env
docker compose up --build -d
```

http://127.0.0.1:8787 を開きます。初期設定は、Borsh wRPC をポート 17310 で公開するローカル Devnet ノード向けです。Docker Desktop では `host.docker.internal` がホストを指します。DApp サンプルと検証はローカル Devnet で実行してください。Node Connection は Mainnet とネットワーク不一致を拒否します。

- [起動手順とトラブルシューティング](docs/getting-started.md)
- [構成と技術選定](docs/architecture.md)
- [セキュリティ](docs/security.md)
- [ロードマップ](ROADMAP.md)

## Speedrun Kaspa

Starter の TODO を編集し、Hello Kaspa、Wallet & Transfer、Counter の達成条件をローカル Devnet で検証します。[はじめての手順](docs/speedrun-kaspa/getting-started.md) · [カリキュラム](docs/speedrun-kaspa/curriculum.md) · [検証記録](docs/phase-33-speedrun-verification.md)

## 各サンプルの使い方

初めて操作するときは **Node Connection → Wallet → Faucet** の順に進みます。入金を確認したら、残高照会・送金・Counter・Voting を試せます。

| 画面 | 日本語の操作ガイド |
|---|---|
| Node Connection | [既存ノードとの接続を確認](examples/01-basics/node-connection/USAGE.md) |
| Wallet | [Devnet ウォレットを作る](examples/01-basics/wallet/USAGE.md) |
| Faucet | [テスト KAS を受け取る](examples/01-basics/faucet/USAGE.md) |
| Balance | [アドレスの残高を確認](examples/01-basics/balance/USAGE.md) |
| UTXO Management | [UTXO を照会し、送金入力を選ぶ](examples/01-basics/utxo-management/USAGE.md) |
| Transfer | [送金を作成・署名して承認を確認](examples/01-basics/transfer/USAGE.md) |
| Counter | [カウンターを作成して 0 → 1 に更新](examples/01-basics/counter/USAGE.md) |
| Governance · Voting | [投票を作成し、Vote Yes / Vote No で投票](examples/05-governance/voting/USAGE.md) |
| Governance · Native DAO | [固定メンバーの提案作成と投票](examples/05-governance/dao/USAGE.md) |
| Payments · Subscription | [手動更新・事前払い・Covenant 支払いと解約](examples/02-payments/subscription/USAGE.md) |
| Payments · Payment | [請求書、QR と決済照合](examples/02-payments/payment/USAGE.md) |
| Payments · Tipping | [クリエイターへの投げ銭](examples/02-payments/tipping/USAGE.md) |
| Payments · Micropayment | [少額決済のプレビューと測定](examples/02-payments/micropayment/USAGE.md) |
| Payments · Crowdfunding | [拠出、目標達成、個別返金を Devnet で検証。契約による拠出期限上限は未達](examples/02-payments/crowdfunding/USAGE.md) |
| Assets · Asset Composability | [同じ KCT を通常送金と原子的交換で使用](examples/03-assets/composability/USAGE.md) |
| Assets · Native Token | [固定供給トークンの発行、移転、分割、結合](examples/03-assets/token/USAGE.md) |
| Assets · Native NFT | [NFT の発行、所有権移転、メタデータ検証](examples/03-assets/nft/USAGE.md) |
| DeFi · Native Atomic Swap | [KET/KAS と KET/KEU を交換](examples/04-defi/atomic-swap/USAGE.md) |
| DeFi · Native Orderbook | [売り注文と部分約定・対象指定の買い注文](examples/04-defi/orderbook/USAGE.md) |
| Privacy · Commit-Reveal | [Commit と開示、資金回収](examples/07-privacy/commit-reveal/USAGE.md) |
| Privacy · Secret Voting | [固定3名の秘密投票](examples/07-privacy/secret-voting/USAGE.md) |
| Games · Native Games | [Tic-Tac-Toe](examples/08-games/tic-tac-toe/USAGE.md) · [Dice](examples/08-games/dice/USAGE.md) · [Lottery](examples/08-games/lottery/USAGE.md) · [Prediction Market](examples/08-games/prediction-market/USAGE.md) |
| Developer Tools · Scaffold Kaspa | [開発基盤とスターターの起動](docs/scaffold-kaspa/README.md) |
| Cryptography | [Hash・Lamport Lab](examples/09-cryptography/hash/README.md) · [Native Merkle 認可](examples/09-cryptography/hash-authorization/USAGE.md) |
| Security · Native Social Recovery | [2-of-3 Guardian による遅延付き鍵回復](examples/06-security/recovery/USAGE.md) |
| Governance · DAO Treasury | [固定メンバーの投票と承認支出](examples/05-governance/treasury/USAGE.md) |
| DeFi · Native Stablecoin | [担保付き発行・焼却・担保回収](examples/04-defi/stablecoin/USAGE.md) |
| DeFi · Native Lending | [担保付き融資と原子的な返済・担保回収](examples/04-defi/lending/USAGE.md) |
| DeFi · Native Oracle | [模擬価格の発行と価格条件付き決済](examples/04-defi/oracle/USAGE.md) |
| DeFi · Native AMM | [定積プールで KET と KAS を交換・Advanced AMM で流動性を回収](examples/04-defi/amm/USAGE.md) |
| Assets · Native Ticket | [発行、移転、受付での利用](examples/03-assets/ticket/USAGE.md) |
| Assets · NFT Marketplace | [出品、購入、取消](examples/03-assets/marketplace/USAGE.md) |
| Payments · Escrow | [条件付き決済、返金、仲裁](examples/02-payments/escrow/USAGE.md) |
| Security · Timelock | [指定した DAA まで KAS をロック・回収](examples/06-security/timelock/USAGE.md) |
| Security · Multisig | [異なる二人の署名で 10 KAS のロックを支出](examples/06-security/multisig/USAGE.md) |
| Security · Vault | [待機付き出金と Cold 回収](examples/06-security/vault/USAGE.md) |
| Security · Post-Quantum Vault | [暗号ラボで耐量子署名を検証](examples/06-security/post-quantum-vault/USAGE.md) |

## 技術リファレンスと検証状況

対象環境はローカル Kaspa Devnet v2.1.0、Docker Compose、既存の kaspa-dev-lab、Borsh wRPC、REST／Simply Kaspa Indexer、公式 WASM・Python SDK v2.1.0 です。画面は Basics、Payments、Assets、DeFi、Governance、Security に分類しています。

Phase 18 の棚卸し対象（Phase 0〜17）は18フェーズ、22サンプルです。サンプル単位では Verified 17、Partial 4、Experimental 1。Planned は将来の項目として管理しています。[棚卸し](docs/sample-inventory.md) · [Phase 18 レビュー](docs/phase-18-architecture-review.md)

- [共通アーキテクチャ](docs/architecture/README.md) · [Capability Matrix](docs/capability-matrix.md) · [設計パターン](docs/design-patterns/README.md)
- [資産互換性](docs/asset-composability.md) · [セキュリティモデル](docs/security/README.md) · [Mass と手数料](docs/performance/README.md) · [UTXO の並列性](docs/utxo-concurrency.md)
- [検証基盤](docs/verification-framework.md) · [既知の制約](docs/known-limitations.md) · [研究課題](docs/research/backlog.md) · [Mastering Kaspa 対応表](docs/mastering-kaspa-map.md)

### コントリビューション

サンプルを変更するときは対応バージョン、入出力、支出条件、再現手順、検証レイヤーを記録してください。合成 UTXO の試験から始め、既存のライブセッションを維持します。秘密鍵とブラウザ認証情報は報告に含めません。[サンプル雛形](docs/design-patterns/dapp-template.md) · [リポジトリ方針](AGENTS.md)

## リリース候補とコントリビューション

[サンプル棚卸し](docs/sample-inventory.md) と [検証結果の一覧](docs/release/verification-summary.md) から、実 Devnet で確認した機能、部分実装、実験、研究を確認できます。[構成](docs/architecture.md) · [既知の制約](docs/release/known-limitations.md) · [再現手順](docs/release/reproducibility.md)

[Scaffold Kaspa](docs/scaffold-kaspa/README.md) は DApp 開発用ワークスペースです。[Speedrun Kaspa](docs/speedrun-kaspa/README.md) では3課題の Starter を編集し、テストとブラウザで達成条件を確認できます。新規 Faucet ボリュームには原資が必要です。資金入りの既存セッションを維持し、別インスタンスは専用ブラウザプロファイルで操作してください。

外部のセキュリティ監査は受けていません。テスト資金を使用し、ループバックで起動してください。[セキュリティ](SECURITY.md) · [コントリビューション](CONTRIBUTING.md) · [第三者ライセンス](THIRD_PARTY_NOTICES.md)

プロジェクトのコードと教材のライセンスは権利者の承認待ちです。[リリース候補](docs/release/v0.1.0-release-candidate.md)
