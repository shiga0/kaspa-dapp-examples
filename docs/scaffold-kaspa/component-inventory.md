# Phase 0–31 コンポーネント棚卸し

| 範囲 | 分類 | Scaffold MVP |
|---|---|---|
| 0–1 Node Connection、Wallet、Faucet、Balance、Transfer | RPC、SDK、インフラ、鍵境界 | withNode、Wallet、Faucet、アカウント照会を再利用。REST 照会と受け入れ判定を client.mjs へ抽出 |
| 2–5 Counter、Voting、Timelock、Multisig | 単一状態、署名、投票、時間条件 | 新規 Counter と相対 Timelock を allowlist 化。旧サンプルを置換しない |
| 6–8 Vault、Escrow、Crowdfunding | 固定支出先、元本、複数署名、分岐 | 取引・回収パターンのみ参考。各認可と計算はサンプル専用 |
| 9–16 Token、NFT、Ticket、Marketplace、Swap、Orderbook、AMM、DAO | 資産とガバナンスのドメイン | SDK 取引ビルダー、outpoint、P2SH を再利用。Covenant の固有ルール、入力整列と資産保存式はサンプルに残す |
| 17–19 PQ、設計整理、資産合成 | 実験、設計資料、共通取引 | PQ はオフチェーン Lab。資産共有の tx builder を参照し、全 DApp の移行は行わない |
| 20–23 Payment、Subscription、Advanced Orderbook／AMM | 手数料・請求・市場固有ルール | REST の既存利用は維持。請求・価格・LP 管理を workspace に持ち込まない |
| 24–28 Oracle、Lending、Stablecoin、Treasury、Recovery | Cross-covenant、状態・権限固有 | Oracle 認証、貸借、Treasury 投票、鍵更新はサンプル固有。独立手数料入力・同一系譜照合を参考 |
| 29–31 Privacy、Games、Cryptography | ブラウザ開示管理、暗号、検証と研究 | 共通公開ジャーナル、専用プロファイル、固定長ベクトルを参照。秘密入力を汎用 Draft へ持ち込まない |
| すべての検証 | VM／SDK、実ノード、資金回収 | Python 共通 session helper と既存一括回帰手順を再利用 |

UI の汎用コンポーネント化は見送った。既存 CSS とブラウザのネイティブ入力で構成し、共通の取引ビューは Scaffold 内のみ。現状の import 方向は既存アプリの composition root → Scaffold／DApp → 既存 SDK adapter。Scaffold から既存アプリの composition root を import しない。旧関数の注入位置を維持し、循環を避ける。配布時に共通パッケージ化する場合は、SDK ライフサイクル、認証 Cookie、資金回収を別にレビューする。
