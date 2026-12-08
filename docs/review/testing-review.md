# テスト・CI・再現性

[59ファイルの台帳](test-inventory.md)はテスト実行コードと補助コードを含むファイル数です。既存コンテナで通常回帰スクリプトを実行し、**JavaScript 29件・Python／VM 61件が成功**しました。

| 種別 | 実行結果・コマンド | 前提 |
|---|---|---|
| Compose 構文 | docker compose config --quiet 成功 | Compose |
| 通常回帰 | sh scripts/release-regression.sh kaspa-dapp-examples-node-connection-1 成功 | アプリの Docker イメージ内の SDK、ホスト Python |
| ブラウザ | 既存アプリの45ルート、3幅、観測中の例外0 | 8860、専用 Chrome |
| PNG・相対リンク | 既存49画像のデコード成功、Markdown のパス欠落0件 | Python・Pillow。外部リンク全件の検証は未実施 |
| シークレット検査 | 追跡ファイル、到達履歴、画像OCRで候補0 | パターンと OCR に限定 |
| Speedrun | sh speedrun/devtool.sh test <exercise> が既存の入口。今回は未再実行 | 学習者の Starter と専用イメージ。TODO のままは失敗する |
| 実ノード・ライブの取引 | 個別 Phase の過去の実証を参照し、今回は再発行なし | 専用セッション、Devnet 資金、締めの回収 |
| 依存監査 | SBOM と既存報告を確認。新規 CVE 再スキャンは未実施 | 基準日付きの監査 DB と対象イメージ |

GitHub Actions は読み取り API で0件です。先に相対パス・画像・章リンク、マスキングありのシークレット検査、構文・オフライン回帰を PR で走らせる案を推奨します。実ノードに資金を使う確認は、別の明示実行ジョブとして扱います。CI のバッジはジョブの結果を確認できるようになった後に掲載します。

[通常回帰スクリプト](../../scripts/release-regression.sh) · [以前の再現報告](../release/reproducibility.md) · [過去の Phase 横断検証](../release/verification-summary.md)
