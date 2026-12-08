# 起動手順

## 1. Kaspa Dev Lab を準備する

Docker の Compose v2 と、DApp 用とは別の [kaspa-dev-lab](https://github.com/shiga0/kaspa-dev-lab) を用意します。必要なのは Devnet v2.1.0 のノード、UTXO Index、Indexer と REST です。すでに稼働している場合は起動済みの環境をそのまま使います。初めて用意する場合は、Dev Lab の README で取得方法と起動前の設定を確認し、そのリポジトリで次を実行します。

~~~sh
docker compose version
docker compose --profile rest up -d
docker compose --profile rest ps
curl -fsS http://127.0.0.1:8000/info/health
~~~

実際に送金を承認させるには、Devnet のブロックが進むことと、Faucet に利用可能なテスト KAS があることも必要です。Dev Lab の mining プロファイルを使う新規環境では、まず Dev Lab の説明に沿って専用の Devnet 採掘先を設定し、その後で起動します。

~~~sh
docker compose --profile rest --profile mining up -d
~~~

新規 Faucet は残高0から始まります。入金と報酬成熟は[初回の資金供給](../examples/01-basics/faucet/README.md#初回の資金供給)を参照してください。稼働中の Dev Lab のマイナーや採掘先の変更は、既存環境の運用者と確認してください。

## 2. アプリをポート 8860 に起動する

必要なものは Docker Desktop と Compose v2、および稼働中の kaspa-dev-lab（Rusty Kaspa Devnet v2.1.0）です。コンテナ内で Node.js と WASM・Python SDK を使います。次の起動例はアプリを初めて起動するときのものです。稼働中のアプリに維持すべき一時セッションがある場合は、下のチェックリストに従ってください。

```sh
cp -n .env.example .env
docker compose config --quiet
APP_PORT=8860 docker compose -p kaspa-dapp-examples up --build -d
curl -fsS http://127.0.0.1:8860/api/node
docker compose -p kaspa-dapp-examples logs node-connection
```

自分の環境で起動後に [サンプル一覧（8860）](http://127.0.0.1:8860/) を開き、Node Connection の **Refresh** で再取得します。未同期のノードでも RPC が応答すれば接続成功として表示し、同期状態を別に示します。

| 変数 | 既定値 | 用途 |
|---|---|---|
| `APP_PORT` | `8787` | Compose の既定値。README とこのガイドの起動コマンドでは `8860` を明示 |
| `KASPA_RPC_HOST` | `host.docker.internal` | コンテナから見たノードのホスト名または IPv4 |
| `KASPA_RPC_PORT` | `17310` | 既存ノードの wRPC ポート |
| `KASPA_RPC_ENCODING` | `borsh` | `borsh` または `json` |
| `KASPA_NETWORK` | `devnet` | このリファレンスで使用するローカルネットワーク |
| `KASPA_RPC_URL` | `ws://host.docker.internal:17310` | wRPC 接続先。空ならホスト・ポート変数から組み立てる |
| `KASPA_REST_URL` | `http://host.docker.internal:8000` | 既存 Indexer の REST 照会先 |

Docker Desktop の [ホストアクセス](https://docs.docker.com/desktop/features/networking/networking-how-tos/) を利用します。既存ノードの設定で `--rpclisten-borsh` または `--rpclisten-json` のポートを確認してください。`--rpclisten` は gRPC 用です。Borsh では公式 SDK とノードのリリースを揃えてください。[Rusty Kaspa の wRPC 設定](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/README.md#wrpc)

- **接続拒否・タイムアウト** — Docker が起動しているか、ノードが設定ポートを待ち受けているか、コンテナからそのポートに到達できるか確認します。既存ノードの待受設定を変更する前に承認を得てください。
- **RPC エラー** — ポートとエンコード方式、Borsh の場合は SDK とノードのバージョンを確認します。
- **ネットワーク不一致** — ノードから取得したネットワーク ID と `KASPA_NETWORK` を照合してください。

## ブラウザでサンプルを使う

最初にトップページの **Node Connection** で接続を確認し、**Wallet → Faucet** の順でテスト KAS を用意します。入金が承認されたら、Balance、UTXO Management、Transfer、Counter、Voting を試せます。サンプルごとのボタンの順番と確認ポイントは [日本語の操作ガイド一覧](../README.ja.md#各サンプルの使い方)にあります。

REST の接続先は `KASPA_REST_URL` で指定します。 `/info/health` の database の同期状態を確認してください。送信直後に REST が承認を返さない場合は、Indexer が次のブロックを読み取った後に再照会します。

## 既存 Dev Lab を使う開発者向けチェックリスト

1. Docker Desktop と Compose v2 を確認します。既存の `kaspa-dev-lab` で `docker compose ps` を実行し、Node v2.1.0、Indexer、REST、DB の稼働を確認します。Miner は既存 Faucet の残高が不足するときの供給元です。稼働中のサービス設定やボリュームはそのまま利用します。
2. `.env.example` を基準に `KASPA_NETWORK=devnet`、Borsh wRPC のホストポート17310、REST のホストポート8000を照合します。既に一時セッションがある場合、上の `up --build` はコンテナを置き換える可能性があるため、現在のアプリを利用するか、空きポートで別のアプリを起動します。
3. **Node Connection** で接続・UTXO Index を確認し、**Wallet** で作った公開 Devnet アドレスへ **Faucet** からテスト資金を受け取ります。Faucet が不足なら既存の[資金供給手順](../examples/01-basics/faucet/README.md)を確認します。
4. **Transfer** で別の開発用アドレスへの送金を作成し、署名・送信・承認確認まで行います。**Balance** と **UTXO Management** で送金前後を照合します。[Transfer 手順](../examples/01-basics/transfer/USAGE.md)
5. 最初の Covenant は **Counter** で compile → create → add を試し、Covenant ID と新旧 UTXO を確認します。次に **Voting Level 1** や **Escrow** の手順へ進みます。各状態の担保や復元の前提は個別ガイドで確認してください。[Counter](../examples/01-basics/counter/USAGE.md) · [サンプル索引](sample-inventory.md)
6. テストは最初に[読み取り／合成 UTXO の回帰手順](verification-framework.md)を実行します。ライブ検証は資金が動くため、対象フェーズの実行順序と元セッションの継続条件を確認します。

`KASPA_RPC_URL` が設定されている場合はホスト・ポートの個別変数より優先します。REST が応答しても Indexer の同期に遅れがある場合は、読み取りだけを再試行します。未承認・既知 TXID・消費済み outpoint を区別し、応答不明を根拠に別操作を発行しないでください。

## 検証用アプリの起動と停止

普段は [サンプル一覧（8860）](http://127.0.0.1:8860/) から全 DApp を使えます。別セッションで検証するときだけ、リポジトリのルートで次を実行します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-verify-demo 8861
sh scripts/verification-app.sh ps
```

例では [ポート 8861 のサンプル一覧](http://127.0.0.1:8861/) を専用ブラウザプロファイルで開きます。名前とポートは未使用のものを選びます。検証用アプリ、Scaffold、Speedrun の新規インスタンスは Docker Desktop の **kaspa-dapp-verification** グループに入ります。ノード、Indexer、REST は既存の kaspa-dev-lab を参照し、Faucet は既存のボリュームを共有します。

資金回収と承認確認が済んだら、`docker stop kaspa-verify-demo` でその検証用アプリだけを停止します。停止で一時鍵は消えます。新規インスタンスの停止時にコンテナは自動削除されません。以前に作成済みのインスタンスのグループは作成時の設定のままです。

<!-- Compatibility anchor for links to the prior startup heading. -->
<a id="この-mac-で今すぐ開く"></a>

## 起動済みのアプリを開く

自分の環境で稼働中なら [サンプル一覧（8860）](http://127.0.0.1:8860/) を開きます。停止中の既存コンテナを再開する場合は、リポジトリのルートで次を実行します。

~~~sh
APP_PORT=8860 docker compose -p kaspa-dapp-examples start node-connection
~~~
