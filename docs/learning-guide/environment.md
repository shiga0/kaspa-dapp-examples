# Stage 1｜環境と実験の始め方

稼働中の環境なら [サンプル一覧](http://127.0.0.1:8787/) を開きます。Docker Desktop では Dev Lab の5コンテナと日常用アプリ1コンテナです。Scaffold と Speedrun のブラウザ画面にも同じアプリから移動できます。

~~~sh
docker compose -p kaspa-dapp-examples ps
docker ps --filter label=com.docker.compose.project=kaspa-dev-lab
curl -fsS http://127.0.0.1:8787/api/node
~~~

応答が Devnet、v2.1.0 であることと、同期・UTXO Index が有効であることを確認します。初回ビルドと既存アプリ再開のコマンドは[起動手順](../getting-started.md)を参照してください。既存セッションに資金がある状態での再ビルド・再起動は避けます。

課題でソースを変更するときは独立した作業領域を使います。

~~~sh
git worktree add --detach ../kaspa-learning HEAD
cd ../kaspa-learning
git status --short
~~~

合成 UTXO のローカルテストから始めます。実ノード試験に進む場合は専用ポートと専用ブラウザプロファイルを使い、回収の承認後に検証用セッションを終了します。[検証用アプリの手順](../getting-started.md#検証用アプリの起動と停止) · [共通テスト](../verification-framework.md)
