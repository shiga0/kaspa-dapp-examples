# REV-01〜03 の対応状況

この表は[Stage 1 の監査](stage-1-public-safety.md)と[公開準備報告](../release/final-release-readiness.md)を参照する入口です。GitHub のリポジトリ設定を読み取りで再確認し、kaspa-dapp-examples は Public でした。閲覧できる状態と、再配布を承認している状態は別です。

| 項目 | 状態 | 確認結果・残作業 |
|---|---|---|
| REV-01 公開範囲 | 承認待ち | リポジトリは Public、公開準備判定は BLOCKED。Visibility の扱いは権利者が決める |
| REV-01 ライセンス・報告窓口 | 承認待ち | ルート LICENSE は未確定。通知は記録済み。プロジェクト固有の非公開報告先も未決定 |
| REV-02 NFT 素材 | 確認済み・許諾は承認待ち | 再配布許諾の記録を確認できなかったため、出典を明示できる自作素材への置換案を記録。公開紹介の代表画面には NFT・Ticket・Marketplace を選んでいない |
| REV-02 既存スクショと履歴 | 検査済み | Stage 1 で Git 履歴とスクショ56枚を検査し候補0件。今回 PNG は追加・編集していない。パターンや OCR の範囲外は保証対象外 |
| REV-03 SBOM・依存再監査 | 再検査済み | 稼働イメージを Trivy 0.76.2 で再検査。DB は前回と同じ2026-12-07更新。Debian 407行、Python 5行。保存版 SBOM はランタイム補記込み104件 |
| REV-03 依存の修正 | 未対応 | 検出行の到達性確認、修正版の選定と回帰、別イメージや SDK 内部依存の照合が残る |

[公開時の画像管理](../screenshot-policy.md) · [第三者通知](../../THIRD_PARTY_NOTICES.md) · [SBOM](../release/audit/catalog-linux-arm64.cdx.json)
