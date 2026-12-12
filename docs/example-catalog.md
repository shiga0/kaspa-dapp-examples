# DApp・開発ツール一覧

表の「操作ガイド」を開くと、手順に加えて「画面・仕様・ボタン」から実画面のスクショ、実行条件、入力欄と各ボタンの意味を確認できます。📖 の項目は研究資料です。

画面リンクはポート 8787 を使います。カテゴリ番号は一覧の分類です。目的の画面から始め、各ガイドの準備手順を確認してください。✅ は記載した範囲を検証済み、🟡 は部分実装、🔬 は実験、📖 は研究資料です。MVP は記載の課題やテンプレートに限定します。[検証記録](release/verification-summary.md) · [操作ガイドの再検証](usage-verification.md)

[01. Basics](#01-basics) · [02. Payments](#02-payments) · [03. Assets](#03-assets) · [04. DeFi](#04-defi) · [05. Governance](#05-governance) · [06. Security](#06-security) · [07. Privacy](#07-privacy) · [08. Games](#08-games) · [09. Advanced Cryptography](#09-advanced-cryptography) · [10. Developer Tools](#10-developer-tools)

### 01. Basics

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Node Connection](http://127.0.0.1:8787/node-connection) | ✅ | [接続と同期を確認](../examples/01-basics/node-connection/USAGE.md) |
| [Wallet](http://127.0.0.1:8787/wallet) | ✅ | [開発用アドレスを作る](../examples/01-basics/wallet/USAGE.md) |
| [Balance](http://127.0.0.1:8787/balance) | ✅ | [残高を確認する](../examples/01-basics/balance/USAGE.md) |
| [UTXO Management](http://127.0.0.1:8787/utxo-management) | ✅ | [UTXO を確認し、入力を選ぶ](../examples/01-basics/utxo-management/USAGE.md) |
| [Transfer](http://127.0.0.1:8787/transfer) | ✅ | [送金を作成・署名し、承認を確認](../examples/01-basics/transfer/USAGE.md) |
| [Faucet](http://127.0.0.1:8787/faucet) | ✅ | [テスト KAS を受け取る](../examples/01-basics/faucet/USAGE.md) |
| [Counter](http://127.0.0.1:8787/counter) | ✅ | [カウンターを作成し 0 → 1 に更新](../examples/01-basics/counter/USAGE.md) |

### 02. Payments

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Payment](http://127.0.0.1:8787/payment) | ✅ | [請求書、QR と決済照合](../examples/02-payments/payment/USAGE.md) |
| [Tipping](http://127.0.0.1:8787/tipping) | ✅ | [投げ銭を送る](../examples/02-payments/tipping/USAGE.md) |
| [Micropayment](http://127.0.0.1:8787/micropayment) | ✅ | [少額決済を測る](../examples/02-payments/micropayment/USAGE.md) |
| [Subscription](http://127.0.0.1:8787/subscription) | ✅ | [支払の更新、事前払い、解約](../examples/02-payments/subscription/USAGE.md) |
| [Escrow](http://127.0.0.1:8787/escrow) | ✅ | [条件付き決済、返金、仲裁](../examples/02-payments/escrow/USAGE.md) |
| [Crowdfunding](http://127.0.0.1:8787/crowdfunding) | 🟡 | [拠出・個別返金。拠出期限の上限は未達](../examples/02-payments/crowdfunding/USAGE.md) |

### 03. Assets

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Token](http://127.0.0.1:8787/token) | ✅ | [固定供給トークンの発行、移転、分割、結合](../examples/03-assets/token/USAGE.md) |
| [NFT](http://127.0.0.1:8787/nft) | ✅ | [発行、移転、メタデータ検証](../examples/03-assets/nft/USAGE.md) |
| [Ticket](http://127.0.0.1:8787/ticket) | ✅ | [発行、移転、引換](../examples/03-assets/ticket/USAGE.md) |
| [Marketplace](http://127.0.0.1:8787/marketplace) | ✅ | [出品、購入、取消](../examples/03-assets/marketplace/USAGE.md) |
| [Asset Composability](http://127.0.0.1:8787/asset-composability) | 🟡 | [同じ資産の移転と原子的交換](../examples/03-assets/composability/USAGE.md) |

### 04. DeFi

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Atomic Swap](http://127.0.0.1:8787/atomic-swap) | ✅ | [KET/KAS と KET/KEU の交換](../examples/04-defi/atomic-swap/USAGE.md) |
| [Orderbook](http://127.0.0.1:8787/orderbook) | 🟡 | [売り注文、部分約定、対象指定の買い注文](../examples/04-defi/orderbook/USAGE.md) |
| [AMM](http://127.0.0.1:8787/amm) · [Advanced AMM](http://127.0.0.1:8787/advanced-amm) | 🟡 | [定積プールで交換し、Advanced AMM で流動性を回収](../examples/04-defi/amm/USAGE.md) |
| [Oracle](http://127.0.0.1:8787/oracle) | 🟡 | [模擬価格の発行と価格条件付き決済](../examples/04-defi/oracle/USAGE.md) |
| [Lending](http://127.0.0.1:8787/lending) | 🟡 | [担保付き融資と原子的な返済・担保回収](../examples/04-defi/lending/USAGE.md) |
| [Stablecoin](http://127.0.0.1:8787/stablecoin) · [Stablecoin Oracle](http://127.0.0.1:8787/stablecoin-oracle) | 🟡 | [担保付き発行、焼却、担保回収](../examples/04-defi/stablecoin/USAGE.md) |

### 05. Governance

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Voting Level 1](http://127.0.0.1:8787/voting) | ✅ | [賛成・反対の票数を更新する](../examples/05-governance/voting/USAGE.md) |
| [Voting Level 2](http://127.0.0.1:8787/dao) | ✅ | [DAO 画面で固定メンバーの一人一票を試す](../examples/05-governance/dao/USAGE.md) |
| [Proposal](http://127.0.0.1:8787/dao) | ✅ | [DAO 画面で提案を作成し、可決・否決を確認](../examples/05-governance/dao/USAGE.md) |
| [Treasury](http://127.0.0.1:8787/treasury) | 🟡 | [固定メンバーの承認支出を検証。任意参加と多資産は未達](../examples/05-governance/treasury/USAGE.md) |
| [DAO](http://127.0.0.1:8787/dao) | 🟡 | [固定メンバーの提案・投票を検証。汎用実行は未達](../examples/05-governance/dao/USAGE.md) |

### 06. Security

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Timelock](http://127.0.0.1:8787/timelock) | ✅ | [指定 DAA まで KAS をロックして回収](../examples/06-security/timelock/USAGE.md) |
| [Multisig](http://127.0.0.1:8787/multisig) | ✅ | [異なる二人の署名で支出](../examples/06-security/multisig/USAGE.md) |
| [Vault](http://127.0.0.1:8787/vault) | ✅ | [待機付き出金と Cold 回収](../examples/06-security/vault/USAGE.md) |
| [Recovery](http://127.0.0.1:8787/recovery) | ✅ | [2-of-3 Guardian による遅延付き回復](../examples/06-security/recovery/USAGE.md) |
| [Post-Quantum Vault](http://127.0.0.1:8787/post-quantum-vault) | 🔬 | [オフチェーンで耐量子署名を比較](../examples/06-security/post-quantum-vault/USAGE.md) |

### 07. Privacy

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Commit-Reveal](http://127.0.0.1:8787/commit-reveal) | ✅ | [コミット、開示、資金回収](../examples/07-privacy/commit-reveal/USAGE.md) |
| [Secret Voting](http://127.0.0.1:8787/secret-voting) | 🟡 | [固定3名で投票。開示後の匿名性は未達](../examples/07-privacy/secret-voting/USAGE.md) |
| ZK Voting | 📖 | [設計を読む](research/privacy-design.md) |
| ZK Authentication | 📖 | [実現可能性を読む](research/zk-verification-feasibility.md) |

### 08. Games

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Dice](http://127.0.0.1:8787/dice) | ✅ | [2人の乱数コミットから出目を決める](../examples/08-games/dice/USAGE.md) |
| [Lottery](http://127.0.0.1:8787/lottery) | ✅ | [チケット登録と抽選を試す](../examples/08-games/lottery/USAGE.md) |
| [Tic-Tac-Toe](http://127.0.0.1:8787/tic-tac-toe) | ✅ | [3×3 の盤面を更新し勝敗を確定](../examples/08-games/tic-tac-toe/USAGE.md) |
| [Prediction Market](http://127.0.0.1:8787/prediction-market) | ✅ | [模擬 Oracle で賭け金なしの結果を確定](../examples/08-games/prediction-market/USAGE.md) |

### 09. Advanced Cryptography

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Hash](http://127.0.0.1:8787/cryptography) | ✅ | [ブラウザのハッシュ計算と VM の検証例](../examples/09-cryptography/hash/README.md) |
| [Merkle Proof](http://127.0.0.1:8787/hash-authorization) | ✅ | [Hash Authorization 画面で深度2の証明を検証](../examples/09-cryptography/hash-authorization/USAGE.md) |
| [Hash Authorization](http://127.0.0.1:8787/hash-authorization) | ✅ | [証明と Preimage による支出、期限後回収](../examples/09-cryptography/hash-authorization/USAGE.md) |
| [Lamport Signature](http://127.0.0.1:8787/cryptography) | 🔬 | [ブラウザ署名と縮小版 VM 実験](../examples/09-cryptography/hash/README.md) |
| [ML-DSA](http://127.0.0.1:8787/post-quantum-vault) | 🔬 | [オフチェーンの署名ラボ](../examples/06-security/post-quantum-vault/USAGE.md) |
| [SLH-DSA](http://127.0.0.1:8787/post-quantum-vault) | 🔬 | [オフチェーンの署名ラボ](../examples/06-security/post-quantum-vault/USAGE.md) |
| Native ZK | 📖 | [実ノード検証の研究を読む](research/native-zk-verification.md) |

### 10. Developer Tools

| サンプル・画面 | 状況 | 操作ガイド |
|---|:---:|---|
| [Scaffold Kaspa](http://127.0.0.1:8787/scaffold) | ✅ MVP | [Counter・Relative Timelock の開発ワークスペース](scaffold-kaspa/getting-started.md) |
| [Speedrun Kaspa](http://127.0.0.1:8787/speedrun) | ✅ MVP | [課題 00〜02 の Starter を編集して検証](speedrun-kaspa/getting-started.md) |
