# 推奨リポジトリ構成

既存のファイルを移動せず、入口を追加する案です。

~~~text
README.md / README.ja.md    最短の導入と代表画面
docs/
  README.md                読者別の目次（追加案）
  getting-started.md        Dev Lab 前提、起動、接続診断
  learning-guide/          基礎 → 画面 → コード → 課題
  architecture/            配置、データフロー、責務
  design-patterns/         再利用できる設計例
  scaffold-kaspa/          開発・ABI・回収
  speedrun-kaspa/          教材、Starter、証跡検査
  phase-*-verification.md 実証記録
  research/                未実装・未検証の研究
  release/                 監査・配布判断
examples/                  DApp 実装と同じ場所の操作ガイド
scaffold/ / speedrun/      CLI と演習配布
scripts/                   検証、将来の静的文書チェック
~~~

日英 README → docs の読者別目次 → 役割別の正本と辿れる構造を優先します。既存 README のカタログは、入口再編後に重複の量を評価します。現時点では [文書台帳](document-inventory.md) を移行対象の根拠に使います。
