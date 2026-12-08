# セキュリティと公開品質

**P0：GitHub は Public で、既存の公開準備判断は BLOCKED のままです。** GitHub API の license は null、ルート LICENSE もありません。閲覧可能であることと、第三者が再配布できることは別です。今回 Visibility は変更していません。[公開準備報告](../release/final-release-readiness.md)

| 項目 | 今回の確認 | 残る対応 |
|---|---|---|
| 鍵・シード・Faucet・トークン・Cookie | 追跡536ファイル、到達履歴1,178 blob、画像49点の OCR で既知パターン候補0。レビュー前の未追跡・無視ファイル0 | パターンにない秘密値、OCR で読めない領域や画像への埋込みは未保証 |
| 素材 | NFT 素材の再配布承認記録は未確認。NFT・Ticket・Marketplace のスクショにも写る | 権利者が確認し、必要に応じて許諾済みの素材へ差し替える。過去の履歴へ残る素材は公開範囲を別途判断 |
| 第三者依存 | 通知、SBOM、過去の依存監査が存在 | 現在の DB とイメージで再スキャンし、影響範囲と対応を文書化 |
| Devnet 境界 | 当日のアプリ、wRPC、REST はホスト側 127.0.0.1 で待受。ノードは同期した Devnet v2.1.0。コードでは Host・Origin を検査 | 診断ページの接続設定と資金操作の Devnet 制限を分けて説明。外部にネットワークを露出しない |
| Wallet と Faucet | 鍵は一時セッションと永続ボリュームに分かれる。レビューで内容は閲覧していない | 資金入りセッションを回収完了まで維持する |
| 報告窓口・外部監査 | SECURITY.md あり。非公開の報告先とサポート期間は未確定。外部監査なし | 権利者と非公開経路を決め、教育用としての制約を明記し続ける |

[第三者通知](../../THIRD_PARTY_NOTICES.md) · [SBOM](../release/audit/catalog-linux-arm64.cdx.json) · [既存監査の明細](../release/audit/dependency-findings.csv) · [SECURITY](../../SECURITY.md) · [画像台帳](screenshot-inventory.md)
