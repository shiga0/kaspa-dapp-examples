# Kaspa DApp Examples

[English](README.md) · [画面とソースで学ぶ日本語ガイド](docs/learning-guide/README.md)

Kaspa L1 の UTXO、Covenant、Silverscript を学ぶ教育・研究用の非公式コミュニティプロジェクトです。ローカル Devnet 専用です。送金や契約の検証にはテスト資金を使用し、本番資産は使用しないでください。外部セキュリティ監査は受けていません。

> [この Mac で稼働中のアプリを開く](docs/getting-started.md#この-mac-で今すぐ開く)

## クイックスタート

```mermaid
flowchart LR
    Lab["kaspa-dev-lab"] --> App["サンプルを起動"]
    App --> Wallet["Wallet → Faucet → Transfer"]
    App --> Scaffold["Scaffold で開発"]
    App --> Speedrun["Speedrun で課題を実装"]
```

### 1. kaspa-dev-lab の稼働を確認する

Docker Desktop と Compose v2、および別プロジェクトの **kaspa-dev-lab** が必要です。kaspa-dev-lab のディレクトリで次を実行し、Devnet v2.1.0 のノード、Indexer、REST が稼働していることを確認します。

```sh
docker compose ps
curl -fsS http://127.0.0.1:8000/info/health
```

既定の接続先は Borsh wRPC がホストのポート `17310`、REST が `8000` です。Docker Desktop のコンテナからは `host.docker.internal` を経由します。[接続できないとき](docs/getting-started.md)

### 2. kaspa-dapp-examples を起動する

ターミナルで **kaspa-dapp-examples のルート**（この README と `compose.yaml` がある場所）へ移動し、初回は次を実行します。

```sh
cp -n .env.example .env
docker compose config --quiet
APP_PORT=8860 docker compose -p kaspa-dapp-examples up --build -d
curl -fsS http://127.0.0.1:8860/api/node
```

[サンプル一覧を開く](http://127.0.0.1:8860/)。すでにアプリが動いていて資金入りの一時ウォレットがある場合は、URL を直接開いてください。`up --build` でコンテナが置き換わると、一時ウォレットの鍵を失います。

### 3. ブラウザで最初の送金を試す

1. [Node Connection](http://127.0.0.1:8860/node-connection) で **Refresh** を押し、Devnet に接続できていることと同期状態を確認します。
2. [Wallet](http://127.0.0.1:8860/wallet) で **Generate wallet → Copy address**。受取用に別の開発用アドレスが必要なら、別のブラウザプロファイルで Wallet を作ります。
3. [Faucet](http://127.0.0.1:8860/faucet) に送金元の開発用アドレスを貼り付け、テスト額（例 5 KAS）を入力して **Request KAS → Check acceptance**。Faucet が空なら [Devnet 資金の供給手順](examples/01-basics/faucet/README.md) を参照します。
4. 送金元のブラウザで [Transfer](http://127.0.0.1:8860/transfer) を開き、別の開発用アドレスと金額（例 1 KAS）を入力します。**Preview transfer → Sign → Broadcast on Devnet → Check acceptance** の順です。[Balance](http://127.0.0.1:8860/balance) と [UTXO Management](http://127.0.0.1:8860/utxo-management) で送金前後を照合できます。

### 4. 次に試すものを選ぶ

普段は `kaspa-dapp-examples` の1コンテナで、完成済みサンプル、Scaffold、Speedrun の課題一覧を開けます。別のコンテナが必要なのは、編集した Speedrun の Starter をデプロイするときや、検証セッションを分けたいときです。

- **完成済み DApp を触る**。[Counter の画面](http://127.0.0.1:8860/counter) や [Escrow の画面](http://127.0.0.1:8860/escrow) を開き、[各サンプルの使い方](#各サンプルの使い方) に沿って操作します。
- **Scaffold Kaspa で DApp 開発の土台を使う**。[Scaffold（8860）を開く](http://127.0.0.1:8860/scaffold)。[Counter の操作と専用起動](docs/scaffold-kaspa/getting-started.md)
- **Speedrun Kaspa で自分でコードを書く**。まず [課題一覧](http://127.0.0.1:8860/speedrun) を開けます。課題を進めるには、同じルートで次を実行します。`/tmp/kaspa-learning` は未作成の作業ディレクトリに置き換えられます。

  ```sh
  sh speedrun/devtool.sh setup
  sh speedrun/devtool.sh start /tmp/kaspa-learning
  sh speedrun/devtool.sh test /tmp/kaspa-learning
  # Starter の TODO を編集して、テストを再実行
  sh speedrun/devtool.sh test /tmp/kaspa-learning
  sh speedrun/devtool.sh deploy /tmp/kaspa-learning
  ```

  初回のテスト失敗は想定どおりです。完成版を起動したら、新しいブラウザプロファイルで [ポート 8854 の学習画面](http://127.0.0.1:8854/speedrun) を開きます。[課題の進め方と返却手順](docs/speedrun-kaspa/getting-started.md)

- [起動手順とトラブルシューティング](docs/getting-started.md)
- [構成と技術選定](docs/architecture.md)
- [セキュリティ](docs/security.md)
- [ロードマップ](ROADMAP.md)

別インスタンスが必要なときは [検証アプリの起動と停止](docs/getting-started.md#検証用アプリの起動と停止) を使います。新規の検証用アプリは Docker Desktop の `kaspa-dapp-verification` にまとまります。[Scaffold と Speedrun の分離範囲](docs/architecture/README.md#scaffold-と-speedrun-の分離範囲)

## 各サンプルの使い方

表の「操作ガイド」を開くと、手順に加えて「画面・仕様・ボタン」から実画面のスクショ、実行条件、入力欄と各ボタンの意味を確認できます。📖 の項目は研究資料です。

画面リンクはポート 8860 を使います。カテゴリ番号は一覧の分類です。目的の画面から始め、各ガイドの準備手順を確認してください。✅ は記載した範囲を検証済み、🟡 は部分実装、🔬 は実験、📖 は研究資料です。MVP は記載の課題やテンプレートに限定します。[検証記録](docs/release/verification-summary.md) · [操作ガイドの再検証](docs/usage-verification.md)

[01. Basics](#01-basics) · [02. Payments](#02-payments) · [03. Assets](#03-assets) · [04. DeFi](#04-defi) · [05. Governance](#05-governance) · [06. Security](#06-security) · [07. Privacy](#07-privacy) · [08. Games](#08-games) · [09. Advanced Cryptography](#09-advanced-cryptography) · [10. Developer Tools](#10-developer-tools)

### 01. Basics

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Node Connection](http://127.0.0.1:8860/node-connection) | ✅ | [接続と同期を確認](examples/01-basics/node-connection/USAGE.md) |
| [Wallet](http://127.0.0.1:8860/wallet) | ✅ | [開発用アドレスを作る](examples/01-basics/wallet/USAGE.md) |
| [Balance](http://127.0.0.1:8860/balance) | ✅ | [残高を確認する](examples/01-basics/balance/USAGE.md) |
| [UTXO Management](http://127.0.0.1:8860/utxo-management) | ✅ | [UTXO を確認し、入力を選ぶ](examples/01-basics/utxo-management/USAGE.md) |
| [Transfer](http://127.0.0.1:8860/transfer) | ✅ | [送金を作成・署名し、承認を確認](examples/01-basics/transfer/USAGE.md) |
| [Faucet](http://127.0.0.1:8860/faucet) | ✅ | [テスト KAS を受け取る](examples/01-basics/faucet/USAGE.md) |
| [Counter](http://127.0.0.1:8860/counter) | ✅ | [カウンターを作成し 0 → 1 に更新](examples/01-basics/counter/USAGE.md) |

### 02. Payments

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Payment](http://127.0.0.1:8860/payment) | ✅ | [請求書、QR と決済照合](examples/02-payments/payment/USAGE.md) |
| [Tipping](http://127.0.0.1:8860/tipping) | ✅ | [投げ銭を送る](examples/02-payments/tipping/USAGE.md) |
| [Micropayment](http://127.0.0.1:8860/micropayment) | ✅ | [少額決済を測る](examples/02-payments/micropayment/USAGE.md) |
| [Subscription](http://127.0.0.1:8860/subscription) | ✅ | [支払の更新、事前払い、解約](examples/02-payments/subscription/USAGE.md) |
| [Escrow](http://127.0.0.1:8860/escrow) | ✅ | [条件付き決済、返金、仲裁](examples/02-payments/escrow/USAGE.md) |
| [Crowdfunding](http://127.0.0.1:8860/crowdfunding) | 🟡 | [拠出・個別返金。拠出期限の上限は未達](examples/02-payments/crowdfunding/USAGE.md) |

### 03. Assets

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Token](http://127.0.0.1:8860/token) | ✅ | [固定供給トークンの発行、移転、分割、結合](examples/03-assets/token/USAGE.md) |
| [NFT](http://127.0.0.1:8860/nft) | ✅ | [発行、移転、メタデータ検証](examples/03-assets/nft/USAGE.md) |
| [Ticket](http://127.0.0.1:8860/ticket) | ✅ | [発行、移転、引換](examples/03-assets/ticket/USAGE.md) |
| [Marketplace](http://127.0.0.1:8860/marketplace) | ✅ | [出品、購入、取消](examples/03-assets/marketplace/USAGE.md) |
| [Asset Composability](http://127.0.0.1:8860/asset-composability) | 🟡 | [同じ資産の移転と原子的交換](examples/03-assets/composability/USAGE.md) |

### 04. DeFi

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Atomic Swap](http://127.0.0.1:8860/atomic-swap) | ✅ | [KET/KAS と KET/KEU の交換](examples/04-defi/atomic-swap/USAGE.md) |
| [Orderbook](http://127.0.0.1:8860/orderbook) | 🟡 | [売り注文、部分約定、対象指定の買い注文](examples/04-defi/orderbook/USAGE.md) |
| [AMM](http://127.0.0.1:8860/amm) · [Advanced AMM](http://127.0.0.1:8860/advanced-amm) | 🟡 | [定積プールで交換し、Advanced AMM で流動性を回収](examples/04-defi/amm/USAGE.md) |
| [Oracle](http://127.0.0.1:8860/oracle) | 🟡 | [模擬価格の発行と価格条件付き決済](examples/04-defi/oracle/USAGE.md) |
| [Lending](http://127.0.0.1:8860/lending) | 🟡 | [担保付き融資と原子的な返済・担保回収](examples/04-defi/lending/USAGE.md) |
| [Stablecoin](http://127.0.0.1:8860/stablecoin) | 🟡 | [担保付き発行、焼却、担保回収](examples/04-defi/stablecoin/USAGE.md) |

### 05. Governance

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Voting Level 1](http://127.0.0.1:8860/voting) | ✅ | [賛成・反対の票数を更新する](examples/05-governance/voting/USAGE.md) |
| [Voting Level 2](http://127.0.0.1:8860/dao) | ✅ | [DAO 画面で固定メンバーの一人一票を試す](examples/05-governance/dao/USAGE.md) |
| [Proposal](http://127.0.0.1:8860/dao) | ✅ | [DAO 画面で提案を作成し、可決・否決を確認](examples/05-governance/dao/USAGE.md) |
| [Treasury](http://127.0.0.1:8860/treasury) | 🟡 | [固定メンバーの承認支出を検証。任意参加と多資産は未達](examples/05-governance/treasury/USAGE.md) |
| [DAO](http://127.0.0.1:8860/dao) | 🟡 | [固定メンバーの提案・投票を検証。汎用実行は未達](examples/05-governance/dao/USAGE.md) |

### 06. Security

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Timelock](http://127.0.0.1:8860/timelock) | ✅ | [指定 DAA まで KAS をロックして回収](examples/06-security/timelock/USAGE.md) |
| [Multisig](http://127.0.0.1:8860/multisig) | ✅ | [異なる二人の署名で支出](examples/06-security/multisig/USAGE.md) |
| [Vault](http://127.0.0.1:8860/vault) | ✅ | [待機付き出金と Cold 回収](examples/06-security/vault/USAGE.md) |
| [Recovery](http://127.0.0.1:8860/recovery) | ✅ | [2-of-3 Guardian による遅延付き回復](examples/06-security/recovery/USAGE.md) |
| [Post-Quantum Vault](http://127.0.0.1:8860/post-quantum-vault) | 🔬 | [オフチェーンで耐量子署名を比較](examples/06-security/post-quantum-vault/USAGE.md) |

### 07. Privacy

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Commit-Reveal](http://127.0.0.1:8860/commit-reveal) | ✅ | [コミット、開示、資金回収](examples/07-privacy/commit-reveal/USAGE.md) |
| [Secret Voting](http://127.0.0.1:8860/secret-voting) | 🟡 | [固定3名で投票。開示後の匿名性は未達](examples/07-privacy/secret-voting/USAGE.md) |
| ZK Voting | 📖 | [設計を読む](docs/research/privacy-design.md) |
| ZK Authentication | 📖 | [実現可能性を読む](docs/research/zk-verification-feasibility.md) |

### 08. Games

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Dice](http://127.0.0.1:8860/dice) | ✅ | [2人の乱数コミットから出目を決める](examples/08-games/dice/USAGE.md) |
| [Lottery](http://127.0.0.1:8860/lottery) | ✅ | [チケット登録と抽選を試す](examples/08-games/lottery/USAGE.md) |
| [Tic-Tac-Toe](http://127.0.0.1:8860/tic-tac-toe) | ✅ | [3×3 の盤面を更新し勝敗を確定](examples/08-games/tic-tac-toe/USAGE.md) |
| [Prediction Market](http://127.0.0.1:8860/prediction-market) | ✅ | [模擬 Oracle で賭け金なしの結果を確定](examples/08-games/prediction-market/USAGE.md) |

### 09. Advanced Cryptography

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Hash](http://127.0.0.1:8860/cryptography) | ✅ | [ブラウザのハッシュ計算と VM の検証例](examples/09-cryptography/hash/README.md) |
| [Merkle Proof](http://127.0.0.1:8860/hash-authorization) | ✅ | [Hash Authorization 画面で深度2の証明を検証](examples/09-cryptography/hash-authorization/USAGE.md) |
| [Hash Authorization](http://127.0.0.1:8860/hash-authorization) | ✅ | [証明と Preimage による支出、期限後回収](examples/09-cryptography/hash-authorization/USAGE.md) |
| [Lamport Signature](http://127.0.0.1:8860/cryptography) | 🔬 | [ブラウザ署名と縮小版 VM 実験](examples/09-cryptography/hash/README.md) |
| [ML-DSA](http://127.0.0.1:8860/post-quantum-vault) | 🔬 | [オフチェーンの署名ラボ](examples/06-security/post-quantum-vault/USAGE.md) |
| [SLH-DSA](http://127.0.0.1:8860/post-quantum-vault) | 🔬 | [オフチェーンの署名ラボ](examples/06-security/post-quantum-vault/USAGE.md) |
| Native ZK | 📖 | [実ノード検証の研究を読む](docs/research/native-zk-verification.md) |

### 10. Developer Tools

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Scaffold Kaspa](http://127.0.0.1:8860/scaffold) | ✅ MVP | [Counter・Relative Timelock の開発ワークスペース](docs/scaffold-kaspa/getting-started.md) |
| [Speedrun Kaspa](http://127.0.0.1:8860/speedrun) | ✅ MVP | [課題 00〜02 の Starter を編集して検証](docs/speedrun-kaspa/getting-started.md) |

## 技術リファレンスと検証状況

対象環境はローカル Kaspa Devnet v2.1.0、Docker Compose、既存の kaspa-dev-lab、Borsh wRPC、REST／Simply Kaspa Indexer、公式 WASM・Python SDK v2.1.0 です。

Phase 18 の棚卸し対象（Phase 0〜17）は18フェーズ、22サンプルです。サンプル単位では Verified 17、Partial 4、Experimental 1。Planned は将来の項目として管理しています。[棚卸し](docs/sample-inventory.md) · [Phase 18 レビュー](docs/phase-18-architecture-review.md)

- [共通アーキテクチャ](docs/architecture/README.md) · [Capability Matrix](docs/capability-matrix.md) · [設計パターン](docs/design-patterns/README.md)
- [資産互換性](docs/asset-composability.md) · [セキュリティモデル](docs/security/README.md) · [Mass と手数料](docs/performance/README.md) · [UTXO の並列性](docs/utxo-concurrency.md)
- [検証基盤](docs/verification-framework.md) · [既知の制約](docs/known-limitations.md) · [研究課題](docs/research/backlog.md) · [Mastering Kaspa 対応表](docs/mastering-kaspa-map.md)

### コントリビューション

サンプルを変更するときは対応バージョン、入出力、支出条件、再現手順、検証レイヤーを記録してください。合成 UTXO の試験から始め、既存のライブセッションを維持します。秘密鍵とブラウザ認証情報は報告に含めません。[サンプル雛形](docs/design-patterns/dapp-template.md) · [リポジトリ方針](AGENTS.md)

## リリース候補とコントリビューション

[サンプル棚卸し](docs/sample-inventory.md) と [検証結果の一覧](docs/release/verification-summary.md) から、実 Devnet で確認した機能、部分実装、実験、研究を確認できます。[構成](docs/architecture.md) · [既知の制約](docs/release/known-limitations.md) · [再現手順](docs/release/reproducibility.md)

新規 Faucet ボリュームには原資が必要です。資金入りセッションを維持し、別インスタンスは専用ブラウザプロファイルで操作してください。

外部のセキュリティ監査は受けていません。テスト資金を使用し、ループバックで起動してください。[セキュリティ](SECURITY.md) · [コントリビューション](CONTRIBUTING.md) · [第三者ライセンス](THIRD_PARTY_NOTICES.md)

プロジェクトのコードと教材のライセンスは権利者の承認待ちです。[リリース候補](docs/release/v0.1.0-release-candidate.md)
