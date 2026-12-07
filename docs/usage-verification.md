# 操作ガイドの再検証

2026-12-08 に [8860 のサンプル一覧](http://127.0.0.1:8860/) を使い、`kaspa-dapp-examples` 1コンテナと、既存の kaspa-dev-lab の Devnet v2.1.0 を対象に確認しました。カテゴリを順に消化する前提はありません。各サンプルの前提、取引フロー、回収手順は個別の USAGE を参照してください。

## 全画面と操作ガイド

- Chrome で HTML 45ルートを直接開き、見出しと初期表示を確認しました。観測した起動時 JavaScript 例外と、ページの処理に必要なリクエストの HTTP エラーは0件でした。
- USAGE 40件の画面 URL、主要な操作名、Wallet／Faucet への導線を照合しました。別ポート起動が必須に読めた8件は、8860 で通常操作し、専用起動は必要時だけ選べるよう修正しました。
- 既存回帰は JavaScript 29、Python／Script VM／共通セッション 61がすべて成功しました。Speedrun では未完成 Starter の意図的な失敗と、編集後の JavaScript 3・Counter VM 9の成功を確認しました。

## 再検証の読み方

「画面確認」は移動・表示・公開の状態読み取り、「実ノード確認」は当日の送金・状態遷移・承認照合を指します。実ノード試験には、実際のボタン操作と、同じブラウザセッションから画面と同じ API を使う既存テストが含まれます。個々の過去の TXID や残存資産は [Phase 別検証記録](release/verification-summary.md) を参照してください。

Counter と Voting の元の画面はコンパイルまで再確認しました。ロック元本を回収する操作がないため、新規 genesis は作成していません。回収できる Counter は Scaffold／Speedrun で実ノードを通して検証しています。NFT／Ticket／Token など、終点でも資産 carrier が残るサンプルの既存資産には触れていません。

## 実ノードで今回確認した経路

| 対象 | 操作と結果 |
|---|---|
| Wallet／Faucet／Balance／UTXO Management／Transfer | Alice と Bob を別プロファイルで生成。Faucet 入金、残高・UTXO 照会、1 KAS の Preview・Sign・Broadcast・承認確認をブラウザで実行。旧入力の消費と釣銭を確認し、双方の通常残高を0にした |
| Payment／Tipping／Micropayment | 請求の正額・不足・超過・期限後、投げ銭、小口見積りと送信。請求アドレスと参加者の残高0 |
| Crowdfunding | ブラウザで 2 KAS 目標の作成・拠出・達成時受取。対象資金を回収し、通常残高0。期限後返金は今回未実行 |
| Subscription | 手動・事前払い・Covenant 支払い・競合・解約を実行。通常残高0、対象契約の残額なし |
| Multisig | ブラウザで独立した3つのロック出力を使用し、Alice＋Bob、Alice＋Carol、Bob＋Carol の支出を承認。署名が1人の時点で送信ボタンが無効になることと、通常残高0を確認 |
| Timelock | ブラウザでコンパイル、1 KAS ロック、早期支出拒否、成熟後の解除、回収を確認。通常残高0 |
| Vault | 通常出金と緊急回収を独立したブラウザで実行。両方とも旧 UTXO の消費と残高0を確認 |
| Escrow | Buyer の承認で Seller に10 KAS の通常支払い。不正署名を拒否。追加預託で HTTP 502 が出たため、返金・仲裁の3経路は今回未完。資金は双方とも回収済み |
| Commit-Reveal／Secret Voting | 開示・投票・集計・返却。最終残高0 |
| Dice／Lottery | コミット、開示、結果確定、元本回収。Lottery の状態取得は一度失敗したため同じブラウザとジャーナルで再開。最終残高0 |
| Lending | 各状態の承認、担保追加、返済、期限後処分、Token carrier の回収を確認。通常残高0 |
| Stablecoin | 担保付き発行・移転・返済・Authority と Feed の終了を確認。DevTools 切断後に再開し、通常残高0 |
| Oracle | Feed と条件付き支払いのロックを確認。追加価格更新が HTTP 502 で中断し、結果不明の更新を再送せず Refund・Close・Faucet 返却を確認。最終残高0 |
| Tic-Tac-Toe／Prediction Market | 勝敗、引き分け、競合、Oracle による市場決済と資金回収。最終残高0 |
| Treasury | 承認、待機、競合、決済、Treasury と Registry の終了を確認。DevTools 切断後の再開を経て残高0 |
| Social Recovery | 鍵の回復と競合、終了、返却を確認。通常残高0 |
| Hash Authorization | SHA-256 の画面確認、Merkle 認可、早期拒否、正規支出と回収。通常残高0 |
| Scaffold | Counter と Relative Timelock を承認・回収まで検証。通常残高0 |
| Speedrun | 専用ビルドで課題 00〜02 を完了し、通常残高0。専用アプリは停止済み |

Post-Quantum Vault は、同じ8860で ML-DSA／SLH-DSA の署名、改変拒否、画面再読込後のセッション維持を確認しました。これはオフチェーンの検証です。

通常送金の TXID は `edf57391b7bd798294bcc8ce76884580d28f44aa583d51ec58cd3f5dff25c26e`、Timelock 解除の TXID は `0d21126f2ec41a6d81cf444d12bef29d0bef6c6eb8a5b241181ecb9dc8a0a39c` です。今回の試験で使った通常残高と回収対象の契約元本は回収済みです。過去の残存資産は [資金台帳](release/verification-summary.md#過去の検証残高) に分けて記録しています。

## 発行やロックを再実行しなかった対象

Token、Asset Composability、NFT、Ticket、Marketplace、Atomic Swap、Orderbook、AMM／Advanced AMM、DAO は、入金なしで参加者作成まで確認しました。Token、Asset Composability、NFT、Marketplace、DAO では同じセッションで **Compile** も実行しました。各資産の発行、取引、契約残高の回収までを今回の結果として数えていません。ZK Lab は研究資料です。

## 502・競合が出たとき

DevTools 接続が切れた場合も、元の Chrome プロファイルと公開ジャーナルから再開します。

同じブラウザセッションのまま **Refresh** し、履歴の TXID と現在の UTXO を確認します。読み取りは再試行できます。送信結果が不明な取引は、状態を照合するまで再送しません。今回観測した HTTP 502 の直接原因は切り分けできていません。
