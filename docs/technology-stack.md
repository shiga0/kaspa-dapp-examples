# Technology Stack

バージョンはローカルのインストール状況ではなく、アプリの Dockerfile、固定依存と、開発環境の Compose 定義から記載しています。

| 分類 | 技術・バージョン | 実装上の役割 |
|---|---|---|
| フロントエンド | HTML、CSS、JavaScript、ブラウザ標準 API | 静的なフォームと Fetch で UI を実装。別の SPA フレームワークを導入していません |
| HTTP サーバー | Node.js 24.11.1、組み込み node:http | HTML 配信、Devnet API、Wallet セッション |
| 取引 SDK | Kaspa WASM SDK v2.1.0 | Node.js から wRPC、鍵操作と取引構築・提出 |
| 契約 SDK | CPython 3.13.11、kaspa 2.1.0 | Python から Silverscript コンパイル、ABI、ローカル Script VM の検査 |
| 契約言語 | Silverscript。Counter のソースは pragma ^0.1.0 | pragma は契約の言語指定です。コンパイラの供給元は Python SDK 2.1.0 |
| QR 補助 | qrcode 8.2 | Payment の QR 画像生成 |
| インフラ | Docker Compose v2、アプリのベース Debian Bookworm 系 | アプリと別プロジェクトの Dev Lab を実行。Compose 自体の細かな版はホストに依存 |
| Dev Lab | Rusty Kaspa v2.1.0 を digest 固定、CPU Miner を digest 固定 | ノードが UTXO を検証。Miner は Devnet のブロックを生成 |
| データベース・索引 | postgres:17-alpine、Simply Kaspa Indexer と REST API | PostgreSQL は Dev Lab の索引側で使用。確認した Dev Lab の Indexer／REST 定義は latest タグで、固定バージョンではない |
| 通信 | ブラウザからローカル HTTP、アプリから Borsh wRPC（WebSocket）と REST（HTTP） | ノードの UTXO と提出、Indexer の履歴、両者を照合した承認判定 |
| 状態の保管 | サーバーの一時 Wallet セッション、Faucet 用 Docker ボリューム | DApp の状態の正当性はノードで確認。PostgreSQL はアプリの Wallet 保存先ではない |
| テスト | node:test／assert、Python unittest、Script VM、Chrome DevTools Protocol、実 Devnet | 取引のローカル検査と、実ノード・ブラウザでの確認を分離 |

[アプリ Dockerfile](../examples/01-basics/node-connection/Dockerfile) · [Kaspa Python 依存](../examples/01-basics/counter/requirements.txt) · [Payment 依存](../examples/02-payments/payment/requirements.txt) · [Compose](../compose.yaml) · [通常回帰](../scripts/release-regression.sh) · [検証の区分](verification-framework.md)

Dev Lab の定義を参照するには [kaspa-dev-lab のアクセス権](https://github.com/shiga0/kaspa-dev-lab) が必要です。上記はローカルで確認した Compose の記載であり、latest タグが解決する配布版は将来変わり得ます。
