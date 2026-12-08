# ドキュメントの情報設計

[全244件の台帳](document-inventory.md)で目的別に分類し、ローカル相対パスの欠落候補は0件でした。全アンカーや外部リンクの到達性はこの結果に含めません。日英 README のカタログ、操作ガイド、学習ガイド、検証報告には意図的な重なりがあります。特に43の操作系文書に展開した画面仕様と学習ガイドの表を別々に更新すると、動作や拒否条件の記述がずれます。

| 読者 | 現在の入口 | 迷う箇所と提案 |
|---|---|---|
| Kaspa を初めて知った人 | ルート README | 冒頭に用語なしで説明した実画面と代表3例 |
| ブロックチェーン初心者 | 学習ガイドの共通基礎 | 初回に必要な Wallet・UTXO と高度な暗号を分ける |
| Rails 経験者 | 学習ガイド内の Rails 比較 | Controller→取引構築→ノードを Transfer のコードで追う |
| Ethereum 経験者 | 学習ガイド内の比較 | Counter の旧出力消費と後継生成を Account 型の状態更新と比較 |
| Kaspa DApp 開発者 | Scaffold と設計パターン | ABI、通常 SDK、Compiler、VM の実装を1経路で示す |
| OSS コントリビューター | CONTRIBUTING と AGENTS | テストの実行可否、資格情報不要の確認、変更対象を明示 |
| セキュリティ研究者 | SECURITY と検証報告 | VM 拒否とノード拒否の証跡を分け、非公開窓口を整備 |
| 保守担当者 | ROADMAP、検証まとめ、リリース資料 | 各資料の基準日、責任範囲、再検証手順を明示 |

提案する正本は操作手順＝USAGE、設計説明＝学習ガイド、実証データ＝Phase 報告、脆弱性報告＝SECURITY、現行の制約＝Known Limitations です。短い仕様表は双方に表示したまま、変更時に差分を比較する方法を優先し、作成の自動化は編集上の負担が確認できた時点で判断します。将来の `docs/README.md` を入口にして、既存パスを保ちます。

## ドキュメントサイトの比較

| 選択肢 | 読みやすさ、検索、前後移動 | Mermaid、画像、多言語 | Pages、再利用、保守 |
|---|---|---|---|
| GitHub Markdown | 検索・見出しリンクは利用可。章サイドバー・前後リンクは自分で用意 | Mermaid と相対画像を描画。言語ナビは手動 | ビルド不要で既存パスを再利用。現時点の推奨 |
| mdBook | 章順・サイドバー・検索が教材向き | Mermaid は追加処理を検討。相対画像、言語ごとの本の構成を検証 | 静的生成で Pages 候補。書籍構成の管理が必要 |
| VitePress | ナビ、サイドバー、前後移動、検索を整えやすい | Mermaid 統合とアセット base を検証。言語別設定あり | 静的出力を Pages に配備可能。依存とビルド構成を管理 |
| Docusaurus | 大規模文書のサイドバー、検索、版管理に向く | Mermaid 統合、画像パス、i18n を構成 | Pages 候補。React/Node 依存と移行コストを負う |

まず GitHub Markdown で案内の質を測ります。Mastering Kaspa は理論の書籍、DApp Examples は動作と証跡、Scaffold は開発土台、Speedrun は演習です。外部サイト化は、既存相対リンク・日本語・画像・Mermaid が壊れない小規模試作の後に決めます。[GitHub の Mermaid](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams) · [mdBook](https://rust-lang.github.io/mdBook/) · [VitePress](https://vitepress.dev/guide/what-is-vitepress) · [Docusaurus](https://docusaurus.io/docs)
