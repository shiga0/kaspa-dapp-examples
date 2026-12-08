# 関連プロジェクト

~~~mermaid
flowchart LR
    Book["Mastering Kaspa：理論と仕様"] -->|"概念を実装で確かめる"| Examples["kaspa-dapp-examples：実装と学習"]
    Lab["kaspa-dev-lab：開発・検証環境"] -->|"ローカル Devnet を提供"| Examples
    Examples -->|"開発パターンを再利用"| Scaffold["Scaffold Kaspa：開発支援"]
    Examples -->|"完成例と検証を利用"| Speedrun["Speedrun Kaspa：実践演習"]
    Scaffold -->|"契約の実践環境"| Speedrun
~~~

| プロジェクト | 何をするか | 入口 |
|---|---|---|
| Mastering Kaspa | 仕様と背景を読み、UTXO、署名、Covenant の考え方を学ぶ | [GitHub](https://github.com/shiga0/mastering-kaspa) · [サンプルとの対応](mastering-kaspa-map.md) |
| kaspa-dev-lab | ノード、採掘、索引、履歴サービスをローカルで動かす | [GitHub（非公開・アクセス権が必要）](https://github.com/shiga0/kaspa-dev-lab) · [必要なサービス](getting-started.md#1-kaspa-dev-lab-を準備する) |
| kaspa-dapp-examples | 完成した実装を画面から操作し、取引とコードを照合する | [GitHub](https://github.com/shiga0/kaspa-dapp-examples) · [学習ガイド](learning-guide/README.md) |
| Scaffold Kaspa | テンプレートから契約のコンパイル、プレビュー、署名、提出を試す | [同じリポジトリ内の開発ツール](../scaffold/README.md) · [導入](scaffold-kaspa/getting-started.md) |
| Speedrun Kaspa | Starter を編集し、テストと実ノードの証跡で確認する | [同じリポジトリ内の演習](../speedrun/README.md) · [導入](speedrun-kaspa/getting-started.md) |

3件の GitHub リポジトリは読み取り API で所有者・名前・可視性を確認しました。Scaffold と Speedrun はこのリポジトリ内にあるので、移動や公開を前提にした外部 URL は使いません。
