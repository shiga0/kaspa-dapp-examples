# Stage 1〜4 の実施記録

| 対象 | 改善前 | 今回の変更 | 残る判断・確認 |
|---|---|---|---|
| REV-01〜03 | Public と配布条件未確定が併存。過去のイメージ監査のみ | [公開安全性の再確認](stage-1-public-safety.md)。素材の確認、履歴とスクショ、稼働イメージの再監査を記録 | 配布許諾、Public の扱い、報告窓口、修正済み依存の選定 |
| REV-04、05 | 日英 README に全一覧が2つあり、既存 Mac の稼働が前提の案内 | [日本語 README](../../README.ja.md)、[英語 README](../../README.md)、[起動](../getting-started.md)。実画面・代表例・前提からの起動を追加し、一覧を共通化。[GitHub メタデータ案](github-metadata-proposal.md) | 独立ホストでの初回起動、GitHub での設定反映 |
| REV-06 | 各資料の検索入口が分散 | [ドキュメント目次](../README.md)、[例のカタログ](../example-catalog.md)。正本と検証記録の関係を整理 | 操作ガイドと学習ガイドに同じ仕様がある場合は変更時に照合する |
| REV-07 | 学習ガイドにボタンと仕様はあるが、実測と関数の説明の深さが不均一 | [Transfer](../learning-guide/transfer.md)と[Counter](../learning-guide/counter.md)で、UI、実関数、API、SDK、ノード、承認、Rails 比較を統合。その後42本へ固有の設計課題と確認例を追加 | 他の42本はすべての関数と Request／Response を基準2本と同じ粒度で展開したわけではない |

画面画像は現行のアプリで撮影済みのトップ、Transfer、Counter、Counter のコンパイル結果を再利用しました。取引再発行や資金使用を伴う撮り直しはしていません。

- Compose 構文確認、通常回帰の JavaScript 29件・Python／VM 61件が成功。速度や新規環境からのセットアップは測定対象外です。
- localhost 8860 で Node、Wallet、Counter status、Counter compile、未知 TXID の acceptance を読み取り確認。全て HTTP 200。Wallet 作成・署名・取引提出は実行していません。
- 編集ファイルのローカル相対リンク・見出しアンカー・行アンカーを確認。学習ガイドの Mermaid 15種類は専用 Chrome で描画しました。

Stage 5 の候補は[UI/UX レビュー](ui-ux-review.md)にあるラベルと操作前提の改善です。UI、ノード、スキャン対象のイメージ、既存ウォレット、Faucet、Phase 29 の資金、GitHub の状態はこの作業で変更していません。
