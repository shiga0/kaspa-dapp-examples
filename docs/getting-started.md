# 起動手順

必要なものは Docker Desktop と Compose v2、および稼働中の Rusty Kaspa ノードです。コンテナ内で Node.js と WASM SDK が動作します。

```sh
cp -n .env.example .env
docker compose config --quiet
docker compose up --build -d
curl -fsS http://127.0.0.1:8787/api/node
docker compose logs node-connection
```

ブラウザで http://127.0.0.1:8787 を開き、**Refresh** で再取得します。未同期のノードでも RPC が応答すれば接続成功として表示し、同期状態を別に示します。終了は `docker compose down` です。

| 変数 | 既定値 | 用途 |
|---|---|---|
| `APP_PORT` | `8787` | Mac のブラウザ・HTTP ポート |
| `KASPA_RPC_HOST` | `host.docker.internal` | コンテナから見たノードのホスト名または IPv4 |
| `KASPA_RPC_PORT` | `17310` | 既存ノードの wRPC ポート |
| `KASPA_RPC_ENCODING` | `borsh` | `borsh` または `json` |
| `KASPA_NETWORK` | `devnet` | `devnet`、`simnet`、または `testnet-10` などの完全なネットワーク ID |

Docker Desktop の [ホストアクセス](https://docs.docker.com/desktop/features/networking/networking-how-tos/) を利用します。既存ノードの設定で `--rpclisten-borsh` または `--rpclisten-json` のポートを確認してください。`--rpclisten` は gRPC 用です。Borsh では公式 SDK とノードのリリースを揃えてください。[Rusty Kaspa の wRPC 設定](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/README.md#wrpc)

- **接続拒否・タイムアウト** — Docker が起動しているか、ノードが設定ポートを待ち受けているか、コンテナからそのポートに到達できるか確認します。既存ノードの待受設定を変更する前に承認を得てください。
- **RPC エラー** — ポートとエンコード方式、Borsh の場合は SDK とノードのバージョンを確認します。
- **ネットワーク不一致** — ノードから取得したネットワーク ID と `KASPA_NETWORK` を照合してください。テストネットの番号も一致させます。

## ブラウザでサンプルを使う

最初にトップページの **Node Connection** で接続を確認し、**Wallet → Faucet** の順でテスト KAS を用意します。入金が承認されたら、Balance、UTXO Management、Transfer、Counter、Voting を試せます。サンプルごとのボタンの順番と確認ポイントは [日本語の操作ガイド一覧](../README.ja.md#各サンプルの使い方)にあります。

REST の接続先は `KASPA_REST_URL` で指定します。 `/info/health` の database の同期状態を確認してください。送信直後に REST が承認を返さない場合は、Indexer が次のブロックを読み取った後に再照会します。
