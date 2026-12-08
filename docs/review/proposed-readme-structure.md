# 日英 README の構成案

1. プロジェクト名、一文の用途、言語切替を置く。バッジは確認済みの CI、ライセンス、リリースがある場合に追加する。
2. 最初の画面は [サンプル一覧の実画面](images/home-1280.png)。表示するのは公開情報だけにし、現在の UI と同じことをレビューする。
3. 「操作する」「中身を学ぶ」「実装する」の入口を用意する。Wallet→Transfer→Counter、学習ロードマップ、Scaffold／Speedrun へ導く。
4. 構成は Browser → App → Dev Lab の小図と詳細へのリンクに絞る。前提取得から起動・ヘルスチェックまで同じ Quick Start にまとめる。
5. Documentation と Example Catalog で入口を分ける。Verified、Partial、Experimental、Research の意味を明記する。
6. Verification、Known Limitations、Roadmap、Contributing、Security、License のリンクを置く。ライセンス承認前は現在の状態を説明する。

冒頭の文案は「Kaspa L1 の UTXO と Covenant を、ローカル Devnet の実画面・取引・コードを照合して学ぶ開発者向け教材です。」です。localhost は「自分の環境で起動後に開く」と書き、公開サイトのリンクと誤認させません。

日英の対応は見出し、代表画面、ポート、手順、既知の制約を対象に確認します。[レビューの根拠](readme-review.md)
