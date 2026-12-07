# 開発者ガイド

ランタイムは examples/scaffold、CLI は scaffold/devtool.sh。起動は既存 Compose イメージを使い、Node の依存を追加しません。環境変数 SCAFFOLD_PORT／SCAFFOLD_CONTAINER でリンクと実行先を指定できます。

| 操作 | コマンドまたは画面 |
|---|---|
| setup／dev | devtool.sh setup／dev |
| compile | ブラウザの Compile。または devtool.sh compile args.json |
| genesis | devtool.sh genesis がブラウザの Preview／署名／送信を案内 |
| test | devtool.sh test が Script VM と REST／wRPC アダプタの単体試験を実行 |
| verify | devtool.sh verify TXID が REST と wRPC の承認状態を取得 |
| 実 Devnet 再現 | 検証記録のブラウザテスト。Wallet と Faucet を含む |

compile の JSON は template（counter または timelock）、owner（公開 x-only key の32 bytes hex）、value（整数）を指定します。runtime ワークスペースは許可済みスターターの引数仕様を示し、Compile 後は SDK の正式な entrypoint ABI、状態フィールド、bytecode と template hash を表示します。任意アップロードのコードは実行しません。

追加スターターでは、開始・更新・回収を契約で検証し、入力選択、Preview、署名、承認とログを SDK adapter に委ねます。暗号は Phase 31 の SHA-256、固定ドメイン、順序付き Merkle の形式を候補とし、Lamport／PQ／ZK と外部署名を別レイヤーに残します。

Speedrun Kaspa では、初級者が Counter の値と TXID の対応を追い、次に Scope 固定の Timelock の Sequence と回収を検証する課題へ接続できます。持ち出すのは starter、公開テスト、再現手順です。運用キーや既存セッションは共有しません。

独立リポジトリ化は、実サンプル2件以上で共有 API を使い続け、別プロジェクトでも閉じた import 方向、SDK 固定、同一手順での回収を再現してから判断します。切り出し候補は取引組み立て、読み取りアダプタ、公開検証フィクスチャです。既存 DApp と Devnet インフラはそれぞれのリポジトリに置きます。
