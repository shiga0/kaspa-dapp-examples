# Phase 18 Architecture Review & Consolidation

Phase 0〜17 の実装、操作ガイド、テスト、検証証跡を整理しました。既存の稼働中コンテナで読み取りと合成取引の回帰を行いました。アプリのコード、SDK、ノード、コンセンサス、既存セッションを変更していません。

## 成果と分類

| 集計単位 | Verified | Partial | Experimental | 計 |
|---|---:|---:|---:|---:|
| ROADMAP の Phase 0〜17 | 13 | 4 | 1 | 18 |
| Phase 1 の5つの画面を個別に展開 | 17 | 4 | 1 | 22 |

`ROADMAP.md` の数値付き実装行を数え、レビューの Phase 18 と「将来」を除外しました。Phase 8・14・15・16 は Partial、Phase 17 は Experimental です。Phase 13 は要求された同一 Devnet の交換を Verified としています。Offer はこのフェーズの実装対象外です。Planned の研究・拡張は実装行数に含めません。

- Phase 0〜3 は読み取り、送金、初回の Covenant と票数遷移まで確認しています。
- Phase 4〜8 は時間・複数署名・回収・条件付き支払いと、募集期限上限を除く Crowdfunding の受取・個別返金を確認しています。
- Phase 9〜12 は固定供給 Token、単一 NFT、引換 Ticket、専用 NFT Marketplace を確認しています。
- Phase 13〜15 は同一 Devnet の原子的交換、売り注文の部分約定、単一 AMM の両方向交換を確認しています。
- Phase 16 は固定メンバーの提案と投票まで、Phase 17 はオフチェーン署名ラボまで確認しています。Treasury・自律実行、オンチェーン PQ 認証は未達です。

## リファレンスと変更ファイル

| ファイル | 内容 |
|---|---|
| [README.md](../README.md) · [README.ja.md](../README.ja.md) · [ROADMAP.md](../ROADMAP.md) | 対応環境、分類、索引、貢献手順 |
| [Getting Started](getting-started.md) · [Mastering Kaspa map](mastering-kaspa-map.md) | 既存環境の再現と理論編の章対応 |
| [architecture.md](architecture.md) · [architecture/README.md](architecture/README.md) | 従来の設計判断と5種類の構成・ライフサイクル図 |
| [Sample inventory](sample-inventory.md) · [Capability Matrix](capability-matrix.md) | サンプル別の根拠、19技術要素の利用・検証状況 |
| [Design Patterns](design-patterns/README.md) · [DApp template](design-patterns/dapp-template.md) | 20パターンと最小の雛形 |
| [Asset Composability](asset-composability.md) · [Security Model](security/README.md) | 専用資産の互換性、認証と信頼境界、5つの検証層 |
| [Mass and Fees](performance/README.md) · [UTXO Concurrency](utxo-concurrency.md) | 既存実測93行、共有・独立状態の競合記録 |
| [Verification Framework](verification-framework.md) | Phase 11 の公開ジャーナル、再開、回帰コマンド、共通化候補 |
| [Known Limitations](known-limitations.md) · [Research Backlog](research/backlog.md) | 既知の制約と研究候補 |
| この検証報告 | 実施結果、過去の残存資金、未解決事項 |

資産名が同じでも互換を示しません。Marketplace、Swap、Orderbook、AMM は個別の Script と genesis を使用します。Mass の内訳が残っていない取引は集約値だけを記録しました。測定条件が異なる取引を性能順に並べていません。

## 今回の安全な回帰

| 検証 | 結果 |
|---|---|
| Node.js | 18件成功。Wallet、Counter、Voting、Timelock、Multisig、Vault、PQ lab |
| Python／Silverscript | 32件成功。Escrow、Crowdfunding、Token、NFT、Ticket、Marketplace、Swap、Orderbook、AMM などのポリシーと PQ BLAKE3 プローブ |
| 共通検証 | 3件成功。Phase 11 の公開ジャーナルと再試行 |
| HTTP | localhost の24ルートに成功。既存の Node Connection API で Devnet 接続成功 |
| Devnet-only guard | 到達不能なループバック RPC を指定した一時アプリで、非 Devnet 設定の `pq-lab/status`、`dao/status`、`account` が HTTP 403。外部ネットワークに接続していません |

変更したドキュメントのローカル相対リンク436件を検査し、切れたリンクはありませんでした。コマンドは[検証基盤](verification-framework.md)に記載しました。ライブ取引の再送、Faucet の払い出し、資産ロック、回収送金は今回の回帰対象外です。フェーズごとの実 Devnet 結果は過去の証跡に基づきます。新規開発者向け手順は稼働中の既存環境と照合しました。クリーン環境から Dev Lab を再構築する試験は行っていません。

## 未回収・契約内の残存資金

各フェーズ終了時の歴史的記録です。残高が現在も同じかは照会していません。Phase 18 では新規払い出しと未回収出力は発生していません。

| フェーズ | 記録終点と扱い |
|---|---|
| 1–3 | Phase 1 の最終 Alice 89.997964 KAS、Bob 10 KAS。Counter 更新後 0.997751 KAS、Voting の本試験最終状態 0.993031 KAS。別の Voting 競合試験は Phase 3 の TXID 参照。[送金](phase-1-verification.md) · [Counter](phase-2-counter-verification.md) · [Voting](phase-3-voting-verification.md) |
| 4 | 初回試験でロック出力1 KASが未回収。再試験では通常回収を確認。[Timelock](phase-4-timelock-verification.md) |
| 5 | ロック出力3件は消費済み。通常の受取出力3件に各9.996239 KASを残しセッション終了。[Multisig](phase-5-multisig-verification.md) |
| 6 | 初回の失効セッションに Vaulted 10 KAS＋通常釣銭2.990726 KAS。修正版2経路は Faucet 返却済み。[Vault](phase-6-vault-verification.md) |
| 7–8 | 正常シナリオは通常 KAS を返却、未回収預託なし。別の Escrow 追加試験でセッション喪失により Buyer の通常 UTXO 10.0001 KAS が未回収。[Escrow](phase-7-escrow-verification.md) · [Crowdfunding](phase-8-crowdfunding-verification.md) |
| 9–11 | 通常 KAS 運用分を返却、Token 出力に1 KAS、NFT 2出力に計2 KAS、Ticket 3出力に計3 KASを保持。[Token](phase-9-token-verification.md) · [NFT](phase-10-nft-verification.md) · [Ticket](phase-11-ticket-verification.md) |
| 12 | 初回セッションでは通常出力4件と1 KASの NFT が未回収。再試行は通常 KAS 返却済みで3 NFT 出力に各1 KAS。[Marketplace](phase-12-marketplace-verification.md) |
| 13–14 | 通常 KAS は返却済み。Swap 6出力と Orderbook 8出力はそれぞれ各1 KASの担保を保持。[Swap](phase-13-atomic-swap-verification.md) · [Orderbook](phase-14-orderbook-verification.md) |
| 15 | 通常 KAS は返却済み。Pool 12.01 KAS＋3 Token 出力各1 KASを保持。[AMM](phase-15-amm-verification.md) |
| 16–17 | DAO は提案状態3件に各1 KASを保持。PQ ラボは取引なし。[DAO](phase-16-dao-verification.md) · [PQ](phase-17-post-quantum-vault-verification.md) |

## 未解決事項と次の研究候補

過去の取引で報告されなかった Script サイズや storage mass 内訳は未計測のままです。再現性を高める候補は、読み取り専用の測定収集、資産 genesis の相互照合、共有 UTXO と独立 UTXO を分けた競合計測です。既存セッションを使った新規取引は伴いません。資金を使う次の実装検証では、厳密な募集期限、正規 Asset の横断認証、DAO Treasury、PQ 認証の取引結合を個別に計画します。[研究バックログ](research/backlog.md)
