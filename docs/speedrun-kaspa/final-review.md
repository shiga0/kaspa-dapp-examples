# Phase 0〜33 最終レビュー

[サンプル棚卸し](../sample-inventory.md) の Verified、Partial、Experimental を各サンプルの根拠とします。集計単位の違いは [RC 検証集約](../release/verification-summary.md) に記載しています。Phase 31 の暗号画面は Cryptography Lab と Hash Authorization の2画面で、暗号機能の確認範囲は [暗号能力表](../research/cryptographic-capability-matrix.md) に記録しています。Scaffold と Speedrun は開発ツール2画面として別に集計します。[Capability Matrix](../capability-matrix.md) は支出条件や署名、費用など個々の機能の証跡を示します。

- **実装済みの主な領域**は接続、Wallet／Transfer、Counter、Voting、Timelock、Multisig、Vault、Escrow、Token／NFT／Ticket、専用 Marketplace、Atomic Swap、Payment Suite と Subscription です。Covenant の認証、元本維持、A→B 状態継承、外部費用入力が繰り返し使われています。[設計パターン](../design-patterns/)
- **部分完了**には共通資産の互換性、Crowdfunding の期限、汎用注文、移転可能 LP、Oracle の厳格な期限、Lending と Stablecoin の市場清算、汎用 DAO 実行が含まれます。[既知の制約](../known-limitations.md)
- **実験と研究**では PQ 署名と Merkle 検証の実行範囲、取引結合、鍵更新、回収とスクリプト予算を分けています。匿名性、汎用市場、オラクルの真実性は個別に検証が必要です。[Cryptography 検証](../phase-31-cryptography-verification.md)
- **共通検証基盤**は SDK・ローカル Script VM・実ノードを分け、承認照会と live UTXO を突き合わせます。Scaffold は Preview、Sign、Submit、ABI と回収を提供し、Speedrun はその入口に教材と達成判定を加えました。[検証基盤](../verification-framework.md) · [Scaffold](../scaffold-kaspa/README.md)
- **性能と運用**では状態 UTXO の同時消費を直列化し、REST 索引遅延と wRPC の状態差を観察します。ローカル実測から本番容量を推定しません。Phase 29 の 12 KAS は未回収として残ります。[性能](../performance/) · [Phase 29](../phase-29-privacy-verification.md)

## OSS 公開準備

| 項目 | 確認結果 |
|---|---|
| README、再現性 | 日英の入口、実ノード前提、実行コマンド、公開ジャーナルの参照を更新。Windows/Linux と初学者の手動導線は未確認 |
| LICENSE | リポジトリルートに公開ライセンスが見当たらない。権利者がソースと教材の配布条件を決める必要がある |
| CONTRIBUTING、SECURITY、CHANGELOG | セキュリティ設計文書あり。ルートの貢献手順、脆弱性の連絡窓口、リリース履歴は未整備 |
| Issue／Pull Request | ルートにテンプレートなし。公開時は再現手順・検証レイヤー・資金回収を報告欄にする |
| Dependency License | SDK とビルドイメージの由来は既存 Dockerfile を参照。SDK、コンテナ、推移依存や教材の配布条件を一括した台帳は未作成 |
| Secret Leakage | Phase 33 の成果物に鍵やブラウザ Cookie を含めず、検証ジャーナルは公開フィールドのみ。過去の Git 履歴含むリリース監査は未実施 |
| Known Limitations | 現行の制約と未回収を明記 |

独立リポジトリ化は、最初の学習者が 00〜02 を再現して課題の境界が固まり、共通 Scaffold の API と教材ライセンスが確定した後に再評価します。当面は既存リポジトリの教材として維持します。
