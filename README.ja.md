# Kaspa DApp Examples

Kaspa L1 の送金と Covenant を、ローカル Devnet の実画面・取引・ソースコードで学ぶプロジェクトです。

[English](README.md) · [ドキュメント目次](docs/README.md)

![動作中の Kaspa DApp Examples のサンプル一覧](docs/learning-guide/images/home/01-initial.png)

実際の Devnet アプリのトップ画面です。Wallet、Transfer、Counter から始め、条件付き支出、資産交換、開発用ワークスペースへ進めます。

## 何を学べるか

Kaspa が取引の入力と出力をどう検証するかを、ブラウザの操作とコードを照合して学びます。Kaspa の非公式な教育・研究用プロジェクトで、ローカル Devnet 専用です。

## 代表的な DApp

| [Transfer](docs/learning-guide/transfer.md) | [Counter](docs/learning-guide/counter.md) | [Escrow](docs/learning-guide/escrow.md) |
|---|---|---|
| [![Transfer](docs/learning-guide/images/transfer/01-initial.png)](docs/learning-guide/transfer.md) | [![Counter](docs/learning-guide/images/counter/01-initial.png)](docs/learning-guide/counter.md) | [![Escrow](docs/learning-guide/images/escrow/01-initial.png)](docs/learning-guide/escrow.md) |
| 入力 UTXO、釣銭、手数料がどう決まるかを追います。 | 旧出力の消費と、同じ Covenant ID の次の状態を確認します。 | 複数当事者の承認と、出力先を拘束する支出条件を学びます。 |

## 目的別ナビゲーション

- **操作する**　[サンプル一覧](docs/example-catalog.md)から手順と画面を選びます。
- **中身を学ぶ**　[学習ロードマップ](docs/learning-guide/learning-roadmap.md)から基礎とコードを順に追います。
- **実装する**　[Scaffold Kaspa](docs/scaffold-kaspa/getting-started.md)で取引を組み立てるか、[Speedrun Kaspa](docs/speedrun-kaspa/getting-started.md)の課題を解きます。

## システム構成

~~~mermaid
flowchart LR
    Browser["ブラウザ"] -->|"localhost:8860"| App["DApp Examples"]
    App -->|"Borsh wRPC"| Node["Kaspa Devnet ノード"]
    App -->|"REST"| Indexer["Dev Lab の履歴・承認照会"]
~~~

DApp コンテナは UI、Wallet、取引構築を担当します。ノードへの提出と UTXO の取得は wRPC、履歴を使う承認確認は REST と wRPC の照合で行います。[構成と信頼境界](docs/learning-guide/architecture.md)

## Technology Stack

| 分類 | 使用技術 |
|---|---|
| 言語・ランタイム | JavaScript、HTML/CSS、Node.js 24.11.1、Python 3.13.11、Silverscript |
| SDK | Kaspa WASM SDK 2.1.0 と Python SDK 2.1.0 |
| アプリと通信 | ブラウザの標準 API、Node.js の HTTP サーバー、Borsh wRPC、Indexer REST |
| インフラとデータ | Docker Compose、Kaspa Devnet ノード v2.1.0、Simply Kaspa Indexer、PostgreSQL 17 |
| 検証 | Node.js のテストランナー、Python unittest、Script VM、Chrome DevTools Protocol、実 Devnet |

[依存関係、固定設定、テストの根拠](docs/technology-stack.md) · [関連プロジェクトと関係図](docs/related-projects.md)

## クイックスタート

1. Docker と Compose v2 を用意します。上流の kaspa-dev-lab は非公開のため、アクセス権か稼働中の互換 Devnet が必要です。[Kaspa Dev Lab の起動手順](docs/getting-started.md#1-kaspa-dev-lab-を準備する)でノードと履歴サービスを起動します。すでに稼働中なら接続確認から進みます。
2. 初めて使う場合は、作業ディレクトリで次を実行します。すでに clone 済みであれば、リポジトリのルートから cp 以降を実行します。

   ~~~sh
   git clone https://github.com/shiga0/kaspa-dapp-examples.git
   cd kaspa-dapp-examples
   cp -n .env.example .env
   APP_PORT=8860 docker compose -p kaspa-dapp-examples up --build -d
   curl -fsS http://127.0.0.1:8860/api/node
   ~~~

3. 応答のネットワークが `devnet` で、同期と UTXO Index が有効であることを確認します。自分の環境で起動後に [サンプル一覧（8860）](http://127.0.0.1:8860/) を開き、[Wallet](examples/01-basics/wallet/USAGE.md) → [Faucet](examples/01-basics/faucet/USAGE.md) → [Transfer](examples/01-basics/transfer/USAGE.md) の順に進みます。

既存アプリに資金入りの一時ウォレットがある場合は、そのアプリを使ってください。再ビルドでコンテナが置き換わると一時鍵を失います。[既存アプリの確認と起動の詳細](docs/getting-started.md)

## 学習ガイド

操作手順ではボタンと入力条件を確認できます。学習ガイドでは画面、API、取引、承認を実装に沿って追います。[日本語の学習ガイド](docs/learning-guide/README.md) · [基礎知識](docs/learning-guide/foundations.md)

## 各サンプルの使い方

[全 DApp・開発ツール一覧](docs/example-catalog.md) に、カテゴリ別の画面、検証状況、スクショ付き操作ガイドがあります。実装済み、部分実装、実験、研究を区別しています。

## Scaffold Kaspa

契約テンプレートを使い、コンパイル、取引のプレビュー、署名、提出、承認を個別に試す開発用ワークスペースです。[Scaffold の導入](docs/scaffold-kaspa/getting-started.md)

## Speedrun Kaspa

Starter を変更してテストを通す演習です。実行できる課題は00〜02です。[課題一覧と導入](docs/speedrun-kaspa/getting-started.md)

## 検証結果と制約

[検証の集約](docs/release/verification-summary.md)に、実ノード、ローカル VM、実験の別を記載しています。[既知の制約](docs/release/known-limitations.md) · [ロードマップ](ROADMAP.md)

## Security

本番資産を使用しないでください。外部セキュリティ監査は受けていません。[報告と運用上の注意](SECURITY.md)

## Contributing

変更時はローカル検証と実ノード検証を分け、対象の仕様と再現手順を記録してください。[貢献手順](CONTRIBUTING.md) · [リポジトリ方針](AGENTS.md)

## License

リポジトリ全体のライセンスは承認待ちです。[第三者通知](THIRD_PARTY_NOTICES.md) · [公開準備の状況](docs/release/final-release-readiness.md)
