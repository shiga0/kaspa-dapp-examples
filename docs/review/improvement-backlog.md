# 改善バックログ

確認済みは計測・コード・既存記録から指摘できる問題です。提案は効果を試して判断する候補です。ここでの ID はレビュー用であり、GitHub Issue の番号ではありません。

| ID | 状態・カテゴリ | 優先 | 対象 | 現状と問題 | 根拠 | 改善案 | 期待効果 | 影響 | 難度 | 時期 |
|---|---|---|---|---|---|---|---|---|---|---|
| REV-01 | 確認済み／公開 | P0 | GitHub、RC | Public と配布判断 BLOCKED が並存 | [安全性](security-review.md) | 所有者が公開範囲、ライセンスと報告先を決定 | 配布条件を明確化 | GitHub・文書 | 中 | Stage 1 |
| REV-02 | 確認済み／権利 | P0 | NFT PNG、3画面、画像、履歴 | 再配布許諾の記録がない | [画像](screenshot-review.md) | 許諾確認または許諾済み素材への差し替え、履歴公開の判断 | 第三者素材の不確実性を解消 | 素材・UI・履歴方針 | 中 | Stage 1 |
| REV-03 | 確認済み／依存 | P0 | Dockerfile、SBOM | 過去の監査で要対応。最新 DB での再検査未実施 | [既存監査](../release/final-release-readiness.md) | イメージを特定して再スキャンし、利用経路と対応期限を記録 | 公開判断を現況に合わせる | ビルド・監査 | 中 | Stage 1 |
| REV-04 | 確認済み／導入 | P1 | 日英 README、起動案内 | 「この Mac」の記述と既存 Dev Lab 前提が初心者の入口を曖昧にする | [README](readme-review.md) | 自環境起動、実画面1枚、前提とローカル URL を共通構成にする | 最初の操作を開始しやすい | 日英文書 | 小 | Stage 2 |
| REV-05 | 確認済み／GitHub | P2 | Description、Topics、Website | Description、Topics、Website は空 | [状態](repository-review.md) | Description、Topics を設定し Website は公開先決定後 | 探しやすさ | GitHub | 小 | Stage 2 |
| REV-06 | 確認済み／文書 | P2 | USAGE・学習・検証 | 操作表・画像を複数で使用し、更新漏れの余地 | [情報設計](documentation-review.md) | docs の目次と正本のルール、整合チェック | 検索と保守 | 文書 | 中 | Stage 3 |
| REV-07 | 確認済み／学習 | P1 | 44学習ガイド | 実コードと取引例を結ぶ深さがばらつく | [学習レビュー](learning-guide-review.md) | Transfer／Counter を見本にカテゴリごとに事実ベースで詳説 | 画面からコードを追える | 教材 | 中 | Stage 4 |
| REV-08 | 確認済み／UI | P1 | Transfer・Voting・他 | 無効状態や次の操作の説明が名称と別の場所にある | [全画面](ui-ux-review.md) | 操作の隣に現在段階・不足条件・次のリンク | 初回操作の迷いを減らす | フロント | 中 | Stage 5 |
| REV-09 | 確認済み／アクセシビリティ | P1 | Privacy の textarea | 2画面でラベルを関連付けていない | [UI](ui-ux-review.md) | 明示ラベルと Tab／読上げで検証 | 入力目的が伝わる | 2画面 | 小 | Stage 5 |
| REV-10 | 提案／取引表示 | P2 | Inspector、状態・エラー | 取引属性を出す順序・名称が画面で異なる | [UI](ui-ux-review.md) | 要約＋詳細、提出・採用・未索引・結果不明の共通表記を2例で試作 | 前後関係が追いやすい | 2画面から | 中 | Stage 5–6 |
| REV-11 | 確認済み／保守 | P2 | basics.js、devnet.mjs | 多数の処理が集中し変更点の入口を追いにくい | [コード](source-code-review.md) | UI 配線と純粋表示から画面単位の小さな分離を試す | 読みやすさと変更範囲の局所化 | JS・API | 中 | Stage 6 |
| REV-12 | 確認済み／CI | P2 | scripts、.github | 通常回帰は実行可、Actions 0件 | [テスト](testing-review.md) | 相対リンク・画像・秘密情報・オフライン回帰を CI 候補に | 手動の取りこぼしを減らす | CI・スクリプト | 中 | Stage 7 |
| REV-13 | 提案／再現性 | P2 | Quick Start、Dev Lab | このレビューは既存 Devnet を使用 | [起動レビュー](readme-review.md) | 新規の隔離された環境で第三者に再現手順を実行してもらう | 手順が個人環境に依存しないか確認 | 検証 | 中 | Stage 7 |
| REV-14 | 提案／サイト | P3 | docs | GitHub Markdown の前後移動、検索に制約 | [比較](documentation-review.md) | 目次で解消できない場合だけ外部構成を比較試作 | 教材の回遊性 | 文書基盤 | 中 | Stage 8 |
