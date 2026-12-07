# v0.1.0 RC 検証集約

**Verified** は記載範囲をローカル実ノードで確認、**Partial** は基本経路と未達の要件が共存、**Experimental** はローカル VM／オフチェーンの実験、**Research** は設計または調査、**Not Implemented** は提供していない機能です。いずれも本番運用の保証や外部監査を表しません。

従来の42項目という集計は参照値です。RC の実測はトップページからの重複なし HTML 44ルートです。内訳はトップ1、通常サンプル39、Advanced Cryptography 2、開発ツール2です。フェーズ行、サンプル、ルート、機能検証件数には異なる数え方を使います。[サンプル棚卸し](../sample-inventory.md) · [能力表](../capability-matrix.md)

[フェーズ別成果](#フェーズ別成果) · [最終イメージでの再試験](#最終イメージでの再試験) · [過去の検証残高](#過去の検証残高) · [Git と配布物の点検](#git-と配布物の点検)

## フェーズ別成果

| Phase | 成果と検証段階 | 証跡 |
|---:|---|---|
| 0 | Verified — Node Connection・DAG 読み取り | [記録](../phase-0-verification.md) |
| 1 | Verified — Wallet、残高、UTXO、Transfer、Faucet | [記録](../phase-1-verification.md) |
| 2 | Verified — Counter 状態継承 | [記録](../phase-2-counter-verification.md) |
| 3 | Verified — Voting Level 1 | [記録](../phase-3-voting-verification.md) |
| 4 | Verified — 絶対 DAA Timelock | [記録](../phase-4-timelock-verification.md) |
| 5 | Verified — 2-of-3 Multisig | [記録](../phase-5-multisig-verification.md) |
| 6 | Verified — Vault 通常出金・緊急回収 | [記録](../phase-6-vault-verification.md) |
| 7 | Verified — Escrow 4経路 | [記録](../phase-7-escrow-verification.md) |
| 8 | Partial — Crowdfunding、厳密な期限上限は未達 | [記録](../phase-8-crowdfunding-verification.md) |
| 9 | Verified — 固定供給 Token | [記録](../phase-9-token-verification.md) |
| 10 | Verified — Singleton NFT | [記録](../phase-10-nft-verification.md) |
| 11 | Verified — Ticket 移転・引換 | [記録](../phase-11-ticket-verification.md) |
| 12 | Verified — 固定価格 NFT Marketplace | [記録](../phase-12-marketplace-verification.md) |
| 13 | Verified — 同一 Devnet Atomic Swap | [記録](../phase-13-atomic-swap-verification.md) |
| 14 | Partial — Orderbook 売りと部分約定 | [記録](../phase-14-orderbook-verification.md) |
| 15 | Partial — AMM 定積・双方向 Swap | [記録](../phase-15-amm-verification.md) |
| 16 | Partial — 固定メンバー DAO | [記録](../phase-16-dao-verification.md) |
| 17 | Experimental — Post-Quantum Vault の署名ラボ | [記録](../phase-17-post-quantum-vault-verification.md) |
| 18 | レビュー — 棚卸しと設計レビュー | [記録](../phase-18-architecture-review.md) |
| 19 | Partial — 同一資産の移転・原子的交換 | [記録](../phase-19-asset-composability-verification.md) |
| 20 | Verified — Payment、Tipping、Micropayment の範囲 | [記録](../phase-20-payment-suite-verification.md) |
| 21 | Verified — Subscription、事前払いと解約 | [記録](../phase-21-subscription-verification.md) |
| 22 | Partial — Advanced Orderbook の固定 Bid | [記録](../phase-22-advanced-orderbook-verification.md) |
| 23 | Partial — Advanced AMM の固定 LP | [記録](../phase-23-advanced-amm-verification.md) |
| 24 | Partial — Oracle、鮮度の厳密な拘束は未達 | [記録](../phase-24-oracle-verification.md) |
| 25 | Partial — Lending、期限後処分・市場清算は区別 | [記録](../phase-25-lending-verification.md) |
| 26 | Partial — Stablecoin 発行・回収、市場清算とペッグは未達 | [記録](../phase-26-stablecoin-verification.md) |
| 27 | Partial — 固定 DAO Treasury と相対待機 | [記録](../phase-27-treasury-verification.md) |
| 28 | Verified — 固定 Guardian Social Recovery | [記録](../phase-28-recovery-verification.md) |
| 29 | Partial — Commit-Reveal と Secret Voting、匿名性は研究 | [記録](../phase-29-privacy-verification.md) |
| 30 | Verified — ゲームの状態遷移、抽選と Oracle は実験条件付き | [記録](../phase-30-games-verification.md) |
| 31 | Verified — Merkle 認可 / Experimental: Lamport・PQ / Research: Native ZK | [記録](../phase-31-cryptography-verification.md) |
| 32 | Verified — Scaffold の固定 Counter／Relative Timelock | [記録](../phase-32-scaffold-verification.md) |
| 33 | Verified — Speedrun 00–02 / Research: 03–17 の教材案 / Not Implemented: 03–17 の実行課題 | [記録](../phase-33-speedrun-verification.md) |

## 最終イメージでの再試験

2026-12-07。実行コードの基準は `b02d7b2`。Docker Engine 27.4.0、Compose 2.31.0、イメージ内 Node.js 24.11.1／Python 3.13.11、両 SDK 2.1.0。

| 確認 | 結果 |
|---|---|
| 既存 JavaScript | 29件合格 |
| 既存 Python／VM／共通基盤 | 61件合格。うち共通セッション3件はホストで実行 |
| Speedrun JavaScript／Counter VM | 学習者コードで3件／9例合格。未完成 Starter は JavaScript 3件と VM の最初の正常例で意図どおり失敗 |
| 新規 Compose 8858 | 新規アプリボリュームから起動、Devnet 2.1.0 同期・UTXO Index とトップページの HTML 44ルートを確認 |
| ローカル保護 | 不正 Host と異なる Origin を 403 で拒否。ネットワークなしの隔離コンテナで非 Devnet 設定を 403 で拒否。別々の Cookie jar で Wallet 分離と Cookie 属性を確認。不明 TXID の読み取りは `not-yet-indexed` |
| Phase 33 の 8856 | ページ・参照先、公開の接続状態まで。実取引の通し試験は当時 8854／8855 |
| RC の 8857 | 8856 と同じ同期表示を含むソースを新規作業領域からビルド。専用プロファイルで Wallet、Faucet、Transfer、Scaffold Counter、Speedrun 00〜02、回収まで71秒で確認 |

RC の Transfer は `246fd73d5847e3774d0a6dba7224e2c836213daa4d8f45f62b086c9b35e2ce0f`。Counter は Genesis `e89a58ca6aa52b8cb18981de2be87c1b98e5da2c0f1037ce58a1e25e363e2d97`、Increment `ba146558de97c73d60d099e7819d30328f53545be12e6e5f04c1df36bb6cc314`、Close `271079366ab7ae1a00bd56885f104728989718816da16854f8f620a25edcffba` が承認されました。改変後継 `e72fea72105f9614d96417db2029fae6d2fdc9b1277cf66db07737089a325f2a` はノードが拒否しました。資金12 KASのうち 11.956980 KAS を Faucet に戻し、通常残高・未回収 Covenant はゼロ。差分は手数料です。RC で全 DApp の取引を再実行したわけではなく、個別の実ノード証跡は上表にあります。

## 過去の検証残高

以下は各報告書の**記録終点**です。Phase 7 の outpoint は最終レビューで読み取り照合しました。他の過去残高は現在未確認です。資産の carrier・研究用状態を通常 KAS の損失と合算しません。既存セッションや回収権限には介入していません。

| Phase | 区分 | 残高・扱い |
|---|---|---|
| 0、17、18 | 資金移動なし | Node 読み取り、PQ ラボ、レビュー |
| 1–3 | 歴史的残高 | Alice 89.997964 KAS、Bob 10 KAS。Counter 0.997751 KAS、Voting 本試験 0.993031 KAS。別の Voting 競合 fixture は Phase 3 の公開 TXID 参照 |
| 4 | セッション喪失 | 初回 Timelock 1 KAS。再試験は回収済み |
| 5 | セッション終了 | Multisig ロック3件は消費。受取出力 9.996239 KAS ×3 と、資金元の釣銭 9.993859 KAS |
| 6 | セッション喪失 | 初回 Vaulted 10 KAS と釣銭 2.990726 KAS。再試験2経路は返却 |
| 7 | 回収済み＋セッション喪失 | 正常4経路と追加検証の再試行分は回収。別の初回追加試験では Buyer の通常 UTXO 10.0001 KAS が未回収。預託取引は送信前に拒否され、Escrow UTXO は作られなかった。最終レビュー時も REST 承認と wRPC の live outpoint を確認。[Phase 7](../phase-7-escrow-verification.md#テスト資金の返却) |
| 8 | 回収済み | Crowdfunding の通常残高および未回収預託なし |
| 9–11 | 意図的保持 | Token 1出力の 1 KAS、NFT 2出力の計2 KAS、Ticket 3出力の計3 KAS |
| 12 | セッション喪失＋保持 | 初回の通常4出力は 6.919278、8、207、105 KAS、NFT 1 KAS。再試験の3 NFT は各1 KASを保持、未決済 Listing なし |
| 13–14 | 意図的保持 | Swap 6 Token、Orderbook 8 Token の carrier は各1 KAS |
| 15–16 | 研究用状態＋保持 | AMM Pool 12.01 KAS と Token carrier 3 KAS。DAO 提案状態3件の計3 KAS |
| 19、22、23 | 意図的保持 | Composability の Token carrier 3 KAS、Advanced Orderbook 4 KAS。Advanced AMM は予備と最終それぞれ4 KAS、Pool Reserve は両方ゼロ |
| 20–21、24–28 | 返却済み | 各報告の試験で通常残高・対象契約の回収を確認 |
| 29 | セッション Cookie 上書き | 初期 Owner 10 KAS、Executor 2 KAS の通常 UTXO、計12 KAS。初回 Covenant は成立せず。その後のシナリオは回収済み |
| 30–33 | 返却済み | Games、Cryptography 実ノード分、Scaffold、Speedrun の検証ロール残高と対象 Covenant はゼロ |
| 今回 | 返却済み | 8857 のテスト資金の残高ゼロ。8858 のセッション分離試験用 Wallet は払出なし |

[Phase 18 の歴史的集計](../phase-18-architecture-review.md#未回収契約内の残存資金) · [Phase 29 の経緯](../phase-29-privacy-verification.md)

## Git と配布物の点検

初期作業ツリーはクリーンでした。追跡済みファイルと全ローカル ref 由来の履歴824 blob に対し、秘密鍵 PEM、既知形式のトークン、資格情報付き URL、固定長の実 Cookie、ユーザー固有の作業パスをパターンで確認し、該当は検出されませんでした。任意形式の秘密情報を保証する検査ではありません。履歴の最大 blob は NFT サンプル画像の 2,224,645 バイト。生成物、ローカル環境ファイル、秘密鍵用の ignore を確認し、Python キャッシュとローカル Faucet ディレクトリを追加しました。Markdown のローカル相対リンク先 968 件を確認しました。この検査はファイルとディレクトリの存在を対象とし、外部 URL やアンカーの有効性は別途確認が必要です。各アプリの責務を維持し、実装の移動や削除は行っていません。
