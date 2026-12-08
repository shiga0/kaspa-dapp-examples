# UI/UX レビュー

現行の 8860 に専用 Chrome プロファイルで接続し、45ルートをデスクトップ1280×900、タブレット768×1024、スマートフォン相当390×844でブラウザ表示しました。初期画面の135組でページ全体の横はみ出しはなく、全ページに viewport 指定があり、観測中の JavaScript 例外は0件でした。画面内のスクロール、実機のタッチ操作、承認済みの長い履歴は別の検証対象です。

| 観察 | 判定と改善 |
|---|---|
| ナビ・レイアウト | トップのカテゴリは一貫しています。狭い画面ではナビが複数行になるため、初回経路をまとめるとフォームへ届きやすくなります |
| 文字・配色 | 基本は16px、暗色とミント色で本文と操作が見分けられます。エラーと通常状況に同じ status 表示を使う箇所があり、見出し・文言・状態でも区別する余地があります。全状態の WCAG コントラストは未測定です |
| 操作しやすさ | 初期画面で測った表示ボタンの最小高さは38px。タッチで押し間違えやすい箇所を実機で優先測定します |
| 入力ラベル | Commit-Reveal と Secret Voting の `privacy-backup` textarea に関連付け済みラベルがありません。説明文があっても関連付けは別です |
| 回り込み | 共通 CSS はハッシュの折り返しと表の内側スクロールに対応します。長い実データの表・選択肢・履歴は全件のモバイル再現までは未実施です |
| Empty／Disabled | 未入金の Transfer では説明は出ますが、ナビを探して Wallet を開く必要があります。disabled の理由を操作の隣で説明し、前提へのリンクを置くと短縮できます |
| Loading／Success／Pending | 状況欄の使い方や手順が画面で異なります。コード・既存証跡で評価し、今回の初期画面撮影で承認後の全状態は再現していません |
| キーボードとアクセシビリティ | フォーカス可能なネイティブ入力とボタンを確認しました。Tab 順の全操作、スクリーンリーダー、フォーカス表示の全状態は未検証です |

## 共通デザイン案

操作に必要な情報を「現在の接続・Wallet」「次の操作と前提」「結果」の順に置きます。サンプルの機能説明、難易度、検証範囲は上部で短く示し、詳細は学習ガイドとコードへのリンクから確認できるようにします。画面内の契約ソースや内訳は必要な時に展開します。実装の共通化は status と取引表示の2箇所から始め、ゲームの盤面や Oracle の署名集約など固有の操作には適用しません。

### 取引表示と UTXO

初期表示は状態、宛先、送金額、手数料、入力・出力の件数、TXID を優先します。展開時は取引 Version、全 input/output、outpoint、Change、Mass、Compute Budget、Locktime、Sequence、Covenant ID、Script Public Key、承認ブロックを、取得できる項目だけ表示します。秘密鍵・未公開 witness は表示しません。対応するページで未実装の項目は空欄にせず、その用途に必要な情報を先に表示します。

Transfer の実証では100 KASの入力を消費し、受取10 KAS、釣銭89.997964 KAS、Fee 0.002036 KAS。Counter では現在 outpoint を消費し、同じ Covenant ID に count 1 の後継を作ります。この2つを表示部品の基準例にできます。終了取引は後継がないことを明示します。[Transfer の実証](../phase-1-verification.md) · [Counter の実証](../phase-2-counter-verification.md)

### エラーと承認

読み取り専用の異常系では、無効アドレスの照会が HTTP 400 と入力の説明を返し、未知の TXID の照会は HTTP 200 の not-yet-indexed でした。後者は照会結果であり、送金の成否を断定しません。

| 状態 | UI に表示する案 |
|---|---|
| 入力不正・残高不足 | 対象の入力欄か利用可能額を示し、修正または必要な資金の準備へ誘導 |
| 古い UTXO | どの入力が変わったかと、現在の UTXO へ更新する手順 |
| SDK／VM／Node | 拒否された層を分ける。VM ローカル試験は取引の提出有無も示す |
| 提出済み・未索引 | TXID を保持し、承認の照会と REST の状態を表示 |
| 送信応答不明 | 結果不明として記録し、既知 TXID の照会を案内する。自動再送しない |
| 承認済み | 照合した承認ブロックと現在の出力を表示 |

## 全画面の棚卸し

各行は今回 Chrome で観測した登録 URL、実画面への参照、改善案です。モバイルの新規撮影がない行には既存の実デスクトップ撮影をリンクしています。

| URL | 表示した画面 | 画像 | 改善案 |
|---|---|---|---|
| `/` | Kaspa DApp Examples | [実画面](images/home-390.png) | カテゴリを最上部から選べる目次を追加し、Wallet→Faucet→Transfer を初回入口にする |
| `/node-connection` | Kaspa Node Connection | [実画面](../learning-guide/images/node-connection/01-initial.png) | RPC 接続・同期・UTXO Index を一行の要約と詳細に分ける |
| `/wallet` | Devnet Wallet | [実画面](../learning-guide/images/wallet/01-initial.png) | セッション期限・次の資金取得をアドレスの近くに置く |
| `/balance` | Balance | [実画面](../learning-guide/images/balance/01-initial.png) | Total と Spendable の差を、利用できない理由と合わせて説明する |
| `/utxo-management` | UTXO Management | [実画面](images/utxo-management-390.png) | 表を横スクロールできると知らせ、outpoint の選択状態を明確にする |
| `/transfer` | Devnet Transfer | [実画面](images/transfer-390.png) | 資金未準備時の Wallet/Faucet をフォームの直前に案内し、Check acceptance は常に使えることを示す |
| `/faucet` | Devnet Faucet | [実画面](../learning-guide/images/faucet/01-initial.png) | 前回払い出し中、資金不足、元本の成熟待ちを別表示にする |
| `/counter` | Counter | [実画面](../learning-guide/images/counter/01-initial.png) | 現在の count と次の操作を先に置き、コンパイル済み成果物を折りたたむ |
| `/speedrun` | Speedrun Kaspa | [実画面](images/speedrun-390.png) | 00–02 を実行課題として目立たせ、03–17 の設計課題と見分けやすくする |
| `/scaffold` | Scaffold Kaspa | [実画面](images/scaffold-390.png) | テンプレート選択、Compile、Preview、Sign、Submit の現在ステップを表示する |
| `/hash-authorization` | Hash Authorization | [実画面](../learning-guide/images/hash-authorization/01-initial.png) | ローカル proof 検証と実取引による引換を別グループで表示する |
| `/cryptography` | Cryptography Lab | [実画面](../learning-guide/images/cryptography/01-initial.png) | ブラウザ内計算とネットワークを使うサンプルの境界を案内する |
| `/prediction-market` | Prediction Market | [実画面](../learning-guide/images/prediction-market/01-initial.png) | 模擬価格と賭け金がないことを市場の結果欄にも表示する |
| `/dice` | Dice | [実画面](../learning-guide/images/dice/01-initial.png) | Commit・Reveal・Resolve の現在段階と操作する役を並べる |
| `/lottery` | Lottery | [実画面](../learning-guide/images/lottery/01-initial.png) | チケット登録数と締切段階を行動ボタンの近くに置く |
| `/tic-tac-toe` | Tic-Tac-Toe | [実画面](../learning-guide/images/tic-tac-toe/01-initial.png) | 現在手番を盤面に近づけ、回収の操作と着手を視覚的に分ける |
| `/commit-reveal` | Native Commit-Reveal | [実画面](../learning-guide/images/commit-reveal/01-initial.png) | 秘密のバックアップ欄にプログラムで紐付くラベルを追加する |
| `/secret-voting` | Secret Voting | [実画面](../learning-guide/images/secret-voting/01-initial.png) | 秘密のバックアップ欄にラベルを付け、開示できる投票者を示す |
| `/recovery` | Native Social Recovery | [実画面](../learning-guide/images/recovery/01-initial.png) | 現所有者・Guardian・実行者の各役で押せる操作をグループ化する |
| `/treasury` | DAO Treasury | [実画面](../learning-guide/images/treasury/01-initial.png) | 承認票・待機・送信可否を提案カード側で要約する |
| `/dao` | Kaspa Devnet DAO | [実画面](../learning-guide/images/dao/01-initial.png) | 提案選択、メンバー選択、投票済み状態の関係を近接表示する |
| `/voting` | Simple Voting | [実画面](images/voting-390.png) | 財布準備、初期化、投票、承認の次の一手をボタンのそばに出す |
| `/timelock` | Timelock | [実画面](../learning-guide/images/timelock/01-initial.png) | DAA と秒の違い、未到達時の次の確認方法を条件欄にまとめる |
| `/multisig` | 2-of-3 Multisig | [実画面](../learning-guide/images/multisig/01-initial.png) | 必要な2署名と署名済みの役を現在の下書きに近づける |
| `/advanced-amm` | Advanced Native AMM | [実画面](images/advanced-amm-390.png) | Quote・Swap と LP 拠出・回収を見出しで分離する |
| `/lending` | Native Lending | [実画面](../learning-guide/images/lending/01-initial.png) | 貸出申込、借入、返済、期限後処分の各段階を選択中の契約と並べる |
| `/stablecoin` | Native Stablecoin | [実画面](../learning-guide/images/stablecoin/01-initial.png) | 発行量の最小単位と担保額 sompi の換算例をラベルの横で示す |
| `/stablecoin-oracle` | Stablecoin Oracle | [実画面](../learning-guide/images/stablecoin-oracle/01-initial.png) | 通常 Oracle との系列の違いと Stablecoin に戻るリンクをタイトル側に置く |
| `/oracle` | Native Oracle | [実画面](../learning-guide/images/oracle/01-initial.png) | 価格報告の署名と実際の公開結果を2つの段階にする |
| `/amm` | Native AMM | [実画面](../learning-guide/images/amm/01-initial.png) | 最低受取額を満たさないときの Quote 更新方法を説明する |
| `/orderbook` | Native Orderbook | [実画面](../learning-guide/images/orderbook/01-initial.png) | 売りと固定 Buy の対象出力・数量・指値を別々に要約する |
| `/atomic-swap` | Native Atomic Swap | [実画面](../learning-guide/images/atomic-swap/01-initial.png) | Alice と相手の署名を取引プレビューに直接表示する |
| `/ticket` | Kaspa Devnet Conference | [実画面](../learning-guide/images/ticket/01-initial.png) | 使用可能・引換待ち・引換済みの違いを一覧で識別しやすくする |
| `/marketplace` | NFT Marketplace | [実画面](../learning-guide/images/marketplace/01-initial.png) | 掲載中と未出品、購入と取消で見るべき項目を出品カードに整理する |
| `/nft` | Native NFT | [実画面](../learning-guide/images/nft/01-initial.png) | 所有者、ID、メタデータ検証結果を画像の近くに集約する |
| `/asset-composability` | Asset Composability | [実画面](../learning-guide/images/asset-composability/01-initial.png) | 通常の転送と原子的交換の入力・確認事項を分ける |
| `/token` | Kaspa Example Token | [実画面](../learning-guide/images/token/01-initial.png) | 数量保存の確認欄を操作結果の近くに表示する |
| `/subscription` | Native Subscription | [実画面](../learning-guide/images/subscription/01-initial.png) | 手動請求と前払い Covenant の手順に互いの状態を混ぜない |
| `/payment` | Payment | [実画面](../learning-guide/images/payment/01-initial.png) | 請求額と実支払額の違いを近くで説明し、照合先を明示する |
| `/tipping` | Tipping | [実画面](../learning-guide/images/tipping/01-initial.png) | 定額ボタンで変わる入力欄を隣接させ、署名・送信は別操作と分かるようにする |
| `/micropayment` | Micropayment | [実画面](../learning-guide/images/micropayment/01-initial.png) | 送信なしの測定と実送信を視覚的に区別する |
| `/crowdfunding` | Basic Crowdfunding | [実画面](../learning-guide/images/crowdfunding/01-initial.png) | 目標達成、返金可否、期限上限が拘束されないことを状態欄から読めるようにする |
| `/escrow` | Basic Escrow | [実画面](../learning-guide/images/escrow/01-initial.png) | 経路ごとの必要署名が案を選ぶ前に分かるようにする |
| `/post-quantum-vault` | Post-Quantum Vault | [実画面](../learning-guide/images/post-quantum-vault/01-initial.png) | オフチェーン署名ラボで KAS 支出を行わないことを結果欄にも示す |
| `/vault` | Basic Vault | [実画面](../learning-guide/images/vault/01-initial.png) | Vaulted と Pending の現在段階および Cold 回収の固定先を一目で確認できるようにする |
