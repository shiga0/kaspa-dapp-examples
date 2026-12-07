# サンプル棚卸し

Phase 番号は ROADMAP の実装行に対応します。**Verified** は基本機能を実 Devnet で確認、**Partial** は要求された範囲の一部を実 Devnet で確認、**Experimental** はローカルまたはオフチェーンで確認、**Planned** は未実装です。第3フェーズの Level 1 は Verified で、固定メンバーの投票権は第16フェーズで別に実装しています。ROADMAP の「将来」と既存フェーズの未達機能は Planned です。

集計単位は Phase と画面の2種類です。Phase 0〜17 の18行は Verified 13、Partial 4、Experimental 1。Phase 1 の5画面を個別に数えると22サンプル（Verified 17、Partial 4、Experimental 1）です。「将来」と Phase 18 のレビュー行は実装集計から除外します。

接続と通常取引には WASM SDK v2.1.0、Silverscript ABI の生成・ローカル評価には Python SDK v2.1.0 を使用します。各資産サンプルの契約は個別です。P2PK は通常の入出金、P2SH はロックされた状態や支出ポリシーを担います。PQ ラボは Node.js/OpenSSL を使い、BLAKE3 プローブのみ Python SDK を使います。テスト手順はリンク先で、検証レイヤーの意味は[セキュリティモデル](security/README.md)で確認できます。

| Phase / Category | サンプル | Status | 構造・状態 | 正常系・セキュリティの確認点 | 制約・残作業 | 証跡 |
|---|---|---|---|---|---|---|
| 0 / basics | [Node Connection](../examples/01-basics/node-connection/README.md) | Verified | Node/DAG を読み取る wRPC。取引なし | ノード情報・DAA を確認。設定不一致と接続エラー | 同期・発行の検証は別工程 | [手順](../examples/01-basics/node-connection/USAGE.md) · [記録](phase-0-verification.md) |
| 1 / basics | [Wallet](../examples/01-basics/wallet/README.md) | Verified | 一時セッションに鍵、公開アドレスを表示 | Devnet アドレス生成。ネットワークとセッション境界 | セッション終了で一時鍵を失う | [手順](../examples/01-basics/wallet/USAGE.md) · [記録](phase-1-verification.md) |
| 1 / basics | [Balance](../examples/01-basics/balance/README.md) | Verified | アドレスと wRPC UTXO の合計・spendable 判定 | 入金前後の残高と成熟境界 | 履歴の集計は別 | [手順](../examples/01-basics/balance/USAGE.md) · [記録](phase-1-verification.md) |
| 1 / basics | [UTXO Management](../examples/01-basics/utxo-management/README.md) | Verified | outpoint・金額・Coinbase・成熟状態をページ表示 | 送金前後の一覧、無効ページと未成熟入力 | 表示時点以降に状態が変化する | [手順](../examples/01-basics/utxo-management/USAGE.md) · [記録](phase-1-verification.md) |
| 1 / basics | [Transfer](../examples/01-basics/transfer/README.md) | Verified | P2PK 入力 → 受取＋釣銭。Schnorr 全体署名 | 10 KAS 送金・承認。誤ネットワーク、未署名、消費済み入力 | 再送前に最新 UTXO を再取得 | [手順](../examples/01-basics/transfer/USAGE.md) · [記録](phase-1-verification.md) |
| 1 / basics | [Faucet](../examples/01-basics/faucet/README.md) | Verified | 開発専用の永続鍵から配布。既存 Miner で原資供給 | 配布と着金、金額上限・連続払い出し制御 | 資金供給と成熟待ちが必要 | [手順](../examples/01-basics/faucet/USAGE.md) · [記録](phase-1-verification.md) |
| 2 / basics | [Counter](../examples/01-basics/counter/README.md) · [Script](../examples/01-basics/counter/counter.sil) | Verified | P2SH Covenant genesis → 1:1 状態継承、count +1 | 0→1、ローカルで不正遷移を拒否 | 同一状態入力は直列。更新費用でロック額減少 | [手順](../examples/01-basics/counter/USAGE.md) · [記録](phase-2-counter-verification.md) |
| 3 / governance | [Voting Level 1](../examples/05-governance/voting/README.md) · [Script](../examples/05-governance/voting/contracts/simple-voting.sil) | Verified | Covenant 1:1 継承、YES/NO の片方 +1 | 連続投票、旧 UTXO 消費。ローカルで改変拒否 | 同じ利用者が繰り返し投票可 | [手順](../examples/05-governance/voting/USAGE.md) · [記録](phase-3-voting-verification.md) |
| 4 / security | [Timelock](../examples/06-security/timelock/README.md) · [Script](../examples/06-security/timelock/contracts/timelock.sil) | Verified | P2SH に絶対 DAA 下限と所有者署名を固定 | 1 KAS の回収。早期支出を実ノードが拒否 | DAA は実時間ではない | [手順](../examples/06-security/timelock/USAGE.md) · [記録](phase-4-timelock-verification.md) |
| 5 / security | [Multisig](../examples/06-security/multisig/README.md) · [Script](../examples/06-security/multisig/contracts/multisig.sil) | Verified | P2SH 2-of-3、各署名を登録鍵・取引に結合 | 独立した UTXO で全3ペア、署名不足・重複拒否 | 同じアプリで役割を切替 | [手順](../examples/06-security/multisig/USAGE.md) · [記録](phase-5-multisig-verification.md) |
| 6 / security | [Vault](../examples/06-security/vault/README.md) · [Script](../examples/06-security/vault/contracts/vault.sil) | Verified | Vaulted→Pending→固定先、相対 DAA、外部費用入力 | 通常・Cold 回収。宛先・元本改変拒否 | 同一 Pending で回収と出金が競合 | [手順](../examples/06-security/vault/USAGE.md) · [記録](phase-6-vault-verification.md) |
| 7 / payments | [Escrow](../examples/02-payments/escrow/README.md) · [Script](../examples/02-payments/escrow/contracts/escrow.sil) | Verified | 4署名経路、固定宛先・元本、外部費用入力 | 決済・合意返金・両方向仲裁。単独支出と宛先改変拒否 | 配送・品質・紛争事実はオフチェーン | [手順](../examples/02-payments/escrow/USAGE.md) · [記録](phase-7-escrow-verification.md) |
| 8 / payments | [Crowdfunding](../examples/02-payments/crowdfunding/README.md) · [Script](../examples/02-payments/crowdfunding/contracts/crowdfunding.sil) | Partial | 共有集計＋個別拠出、目標額で Claim、期限下限で Refund | 目標達成・個別返金。宛先や元本改変の検証 | 拠出期限上限と期限後競合 | [手順](../examples/02-payments/crowdfunding/USAGE.md) · [記録](phase-8-crowdfunding-verification.md) |
| 9 / assets | [Native Token](../examples/03-assets/token/README.md) · [Script](../examples/03-assets/token/contracts/fixed-supply.sil) | Verified | 固定供給 genesis、入力所有者署名、移転・分割・結合 | 1,000 KET 保存。増量・偽 genesis の実ノード拒否 | 別アプリの同名資産と互換未確認 | [手順](../examples/03-assets/token/USAGE.md) · [記録](phase-9-token-verification.md) |
| 10 / assets | [Native NFT](../examples/03-assets/nft/README.md) · [Script](../examples/03-assets/nft/contracts/singleton.sil) | Verified | 単一後継、Covenant ID、所有者・メタデータハッシュ | 発行・移転。複製・ID・メタデータ変更拒否 | Collection と外部規格は対象外 | [手順](../examples/03-assets/nft/USAGE.md) · [記録](phase-10-nft-verification.md) |
| 11 / assets | [Native Ticket](../examples/03-assets/ticket/README.md) · [Script](../examples/03-assets/ticket/contracts/ticket.sil) | Verified | 所有者移転、所有者と Validator で redeemed へ遷移 | 移転後の引換・再引換拒否・競合 | イベント運営と再発行は別 | [手順](../examples/03-assets/ticket/USAGE.md) · [記録](phase-11-ticket-verification.md) |
| 12 / assets | [NFT Marketplace](../examples/03-assets/marketplace/README.md) · [Script](../examples/03-assets/marketplace/contracts/listing.sil) | Verified | 専用 NFT を listing に遷移、固定額購入／取消 | 購入・取消・競合、代金省略／宛先改変拒否 | Phase 10 NFT の互換は未検証 | [手順](../examples/03-assets/marketplace/USAGE.md) · [記録](phase-12-marketplace-verification.md) |
| 13 / defi | [Native Atomic Swap](../examples/04-defi/atomic-swap/README.md) · [Script](../examples/04-defi/atomic-swap/contracts/token.sil) | Verified | 専用 Token と KAS または別 Token を同一取引で交換、段階署名 | 原子的決済と競合、異常な出力拒否 | 同一ネットワークの KET/KAS と KET/KEU | [手順](../examples/04-defi/atomic-swap/USAGE.md) · [記録](phase-13-atomic-swap-verification.md) |
| 14 / defi | [Native Orderbook](../examples/04-defi/orderbook/README.md) · [Script](../examples/04-defi/orderbook/contracts/order.sil) | Partial | 専用 Token を注文 UTXO に移し、全量・部分・取消 | 複数段階の部分約定、買い手・取消競合 | 買い注文、交差、価格時間優先、検索 | [手順](../examples/04-defi/orderbook/USAGE.md) · [記録](phase-14-orderbook-verification.md) |
| 15 / defi | [Native AMM](../examples/04-defi/amm/README.md) · [Script](../examples/04-defi/amm/contracts/pool.sil) | Partial | 専用 Token と KAS Reserve を同じ pool 状態で継承 | 両方向、整数丸め、競合、reserve 改変拒否 | Swap Fee、LP 出入、LP Token | [手順](../examples/04-defi/amm/USAGE.md) · [記録](phase-15-amm-verification.md) |
| 16 / governance | [Native DAO](../examples/05-governance/dao/README.md) · [Script](../examples/05-governance/dao/contracts/proposal.sil) | Partial | 提案ごとの Covenant、登録鍵ごとの投票済みビット | 可決・否決、二重票・改変拒否、独立クライアント競合 | Treasury、自律実行、実行 Timelock | [手順](../examples/05-governance/dao/USAGE.md) · [記録](phase-16-dao-verification.md) |
| 17 / security | [Post-Quantum Vault](../examples/06-security/post-quantum-vault/README.md) | Experimental | OpenSSL で公開メッセージ検証、ローカル BLAKE3 Script プローブ | ブラウザ署名と改変拒否。PQ 支出の実ノード試験なし | KAT、取引結合、鍵更新、回収、ハイブリッド | [手順](../examples/06-security/post-quantum-vault/USAGE.md) · [記録](phase-17-post-quantum-vault-verification.md) |

## Phase 18 棚卸し後の追加

この表は上の Phase 0〜17 集計に含めません。

| Phase / Category | サンプル | Status | 構造と制約 |
|---|---|---|---|
| 19 / assets | [Native Asset Composability](../examples/03-assets/composability/README.md) | Partial | 通常移転と原子的交換は同じ契約で検証。Orderbook・AMM・Marketplace は研究範囲 |
| 20 / payments | [Payment](../examples/02-payments/payment/README.md) | Verified | 専用受取アドレスの請求と通常 KAS 決済。期限と状態はアプリの責務 |
| 20 / payments | [Tipping](../examples/02-payments/tipping/README.md) | Verified | 独立した送信者からの投げ銭、REST と wRPC 照合。履歴はセッション内 |
| 20 / payments | [Micropayment](../examples/02-payments/micropayment/README.md) | Verified | 同一入力で8金額を比較し、構築できた少額送金を実 Devnet で確認。Batch 未実装 |
| 21 / payments | [Native Subscription](../examples/02-payments/subscription/README.md) | Verified | 手動、事前払い、相対 DAA による支払いと固定返金。払込確認とオンチェーン契約を区別 |

| 22 / defi | [Advanced Native Orderbook](../examples/04-defi/orderbook/README.md) | Partial | 固定された売り UTXO に対する全量 Buy、取消、原子的マッチ。汎用 Buy・部分 Buy・共通資産は未達 |
| 23 / defi | [Advanced Native AMM](../examples/04-defi/amm/README.md) | Partial | 専用 genesis、手数料、固定 2 LP、部分回収と Pool 終了。移転可能 LP・共通資産は未達 |
| 24 / defi | [Native Oracle](../examples/04-defi/oracle/README.md) | Partial | 模擬価格、固定 3 発行者中2署名、系譜を認証した決済。厳密な期限上限は未達 |
| 25 / defi | [Native Lending](../examples/04-defi/lending/README.md) | Partial | 独立 Loan、返済・担保回収、期限後処分、Oracle 担保評価。市場清算・Pool は未実装 |
| 26 / defi | [Native Stablecoin](../examples/04-defi/stablecoin/README.md) | Partial | ゼロ供給、発行と担保、同一 Asset ID の焼却と回収、正規 Oracle。市場清算と Peg は未達 |
| 27 / governance | [DAO Treasury](../examples/05-governance/treasury/README.md) | Partial | 固定投票、別 Covenant の支出、待機、全額終了。任意参加・多資産は未達 |
| 28 / security | [Native Social Recovery](../examples/06-security/recovery/README.md) | Level 1–3 | 固定 Guardian と候補鍵証明、相対 DAA 下限、取消、全額終了。[検証](phase-28-recovery-verification.md) |
| 29 / privacy | [Commit-Reveal](../examples/07-privacy/commit-reveal/README.md) · [Secret Voting](../examples/07-privacy/secret-voting/README.md) | Level 1–3 | 開示前の内容秘匿と実ノードでの開示・集計。匿名性と ZK は研究範囲 |
| 30 / games | [Tic-Tac-Toe](../examples/08-games/tic-tac-toe/README.md) · [Dice](../examples/08-games/dice/README.md) · [Lottery](../examples/08-games/lottery/README.md) · [Prediction Market](../examples/08-games/prediction-market/README.md) | Level 1–4 | ルールと結果を Covenant で検証。抽選の中断と mock Oracle の信頼条件あり |
| 31 / cryptography | [Hash Lab](../examples/09-cryptography/hash/README.md) · [Merkle Authorization](../examples/09-cryptography/hash-authorization/README.md) | Level 1–2 | SHA-256、深度2のMerkle 証明、Preimage と Schnorr。Lamport・PQ・ZK の段階は能力表に記録 |
