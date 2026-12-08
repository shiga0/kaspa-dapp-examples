# Kaspa DApp Examples ドキュメント

最初に動かすなら [Getting Started](getting-started.md)、動作を追うなら [学習ロードマップ](learning-guide/learning-roadmap.md)、画面を探すなら [DApp・開発ツール一覧](example-catalog.md) を選んでください。

| 分類 | 入口 | 用途 |
|---|---|---|
| Getting Started | [起動手順](getting-started.md) | Dev Lab の準備、初回起動、接続診断 |
| Fundamentals | [Kaspa の基礎](learning-guide/foundations.md) · [用語集](learning-guide/glossary.md) · [Silverscript](learning-guide/silverscript.md) · [Rust](learning-guide/rust-basics.md) | UTXO、署名、Covenant、承認、言語の基本 |
| User Guide | [サンプルと操作手順](example-catalog.md) · [スクショの管理方針](screenshot-policy.md) | 実画面を開き、入力やボタンの条件を確認 |
| Learning Guide | [学習ガイド](learning-guide/README.md) · [Transfer](learning-guide/transfer.md) · [Counter](learning-guide/counter.md) | 画面からソースと取引を辿る |
| Developer Guide | [Scaffold](scaffold-kaspa/README.md) · [Speedrun](speedrun-kaspa/README.md) · [貢献手順](../CONTRIBUTING.md) | テンプレート、演習、検証手順 |
| Architecture | [現行アーキテクチャ](architecture.md) · [使用技術](technology-stack.md) · [関連プロジェクト](related-projects.md) | ブラウザ、コンテナ、ノード、REST |
| Design Patterns | [設計パターン](design-patterns/README.md) | 共有できる設計とサンプル固有の制約 |
| Security | [セキュリティ方針](../SECURITY.md) · [セキュリティモデル](security/README.md) | 運用境界、鍵、エラーと報告 |
| Performance | [性能記録](performance/README.md) | Mass、手数料、再現条件 |
| Verification | [検証基盤](verification-framework.md) · [結果集約](release/verification-summary.md) | 実ノードとローカル VM の証跡 |
| Research | [研究課題](research/backlog.md) | 検証途上の設計、暗号技術、未実装事項 |
| Reference | [能力と制約](capability-matrix.md) · [UTXO の並列性](utxo-concurrency.md) · [書籍との対応](mastering-kaspa-map.md) | 技術参照と設計の背景 |
| Release | [既知の制約](release/known-limitations.md) · [公開判断](release/final-release-readiness.md) · [Stage 1 の再点検](review/stage-1-public-safety.md) | 配布・再現性・ライセンスの確認 |

## どこを更新するか

| 情報 | 更新先 |
|---|---|
| 起動コマンド、通常ポート、前提サービス | [起動手順](getting-started.md)。ルート README は要約 |
| 画面リンクと検証ステータスの一覧 | [サンプル一覧](example-catalog.md)から辿る |
| UI の入力・操作・表示条件 | 各サンプルの操作ガイド。学習ガイドに同じ仕様を載せている場合は、一緒に照合する |
| API の処理、関数、契約制約を学ぶ説明 | [学習ガイド](learning-guide/README.md)。仕様の判断は対応するソースとテストを根拠にする |
| 実測の TXID・金額・テスト結果 | 各 Phase の検証記録。まとめや教材からは証跡へリンクする |
| 現行の制約、将来案、過去のレビュー | それぞれ Known Limitations、Research、レビュー報告。観測日と範囲を保持する |

[全体レビュー](review/README.md)には当時の全文書・画像・画面の棚卸しがあります。
