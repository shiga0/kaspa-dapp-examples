# Phase 0 検証記録

検証日 2026-12-06（日本時間）。

## 環境と既存ノード

| 項目 | 確認結果 |
|---|---|
| Git | 作業前は `main`、作業ツリーはクリーン、既存ファイルは `README.md`。作業ブランチは `feature/initial-setup` |
| ホスト | macOS arm64、Rust 1.100.1、Node.js 20.0.0 |
| Docker | Desktop 4.37.2、Client / Engine 27.4.0、Compose v2.31.0-desktop.2、Engine は Linux arm64 |
| 既存ノード | `kaspa-dev-lab-node-1`、`kaspanet/rusty-kaspad:v2.1.0`、コンテナ内の `kaspad --version` は 2.1.0 |
| 起動設定 | `--devnet`、`--utxoindex`、`--enable-unsynced-mining`、DNS seed・UPnP 無効、inbound / outbound peer 数上限 0 |
| Borsh wRPC | コンテナ内 `0.0.0.0:17310`、Mac 側 `127.0.0.1:17310` に公開。Docker Desktop 経由で到達を確認 |
| gRPC | コンテナ内 `0.0.0.0:16310` の起動設定。ホスト公開なし、RPC 呼び出し未検証 |
| JSON wRPC | 起動引数に JSON リスナーの指定なし、接続未検証 |
| ネットワーク / UTXO Index | RPC が `devnet` / `hasUtxoIndex: true` を返した |
| Covenants | 公式 v2.1.0 は Devnet の Toccata 有効化を明記。コントラクトのオンチェーン実行は未検証 |

## Silverscript

公式 v1.0.0 配布物 `silverc-darwin-arm64.tar.gz` の SHA-256 を GitHub API の配布物メタデータと照合しました。macOS arm64 上で `silverc --help` と `silverc smoke.sil -o smoke.json` が成功し、JSON 成果物を確認しました。Linux arm64 用の公式配布物もあり、この環境での Linux 版実行は未検証です。[公式リリース](https://github.com/kaspanet/silverscript/releases/tag/v1.0.0)

```sil
pragma silverscript ^0.1.0;
contract Smoke() {
    entry check(int value) {
        require(value == 1);
    }
}
```

## 動作確認

| ケース | 実測結果 |
|---|---|
| `docker compose config --quiet`、`docker compose up -d --build` | 成功。SDK の SHA-256 検証を含む Linux arm64 ビルドが完了し、HTTP を Mac の `127.0.0.1:8787` に公開 |
| `GET /api/node` | HTTP 200。kaspad 2.1.0、Devnet、未同期、UTXO Index 有効。virtual DAA score、ブロック数、ヘッダー数は観測時点でいずれも 5014。sink と DAG tip のハッシュも取得 |
| Chrome ヘッドレス | Connected、2.1.0、devnet、5014 の DOM 表示を確認 |
| `KASPA_NETWORK=simnet` で Devnet に接続 | HTTP 502、`connected: false`、ネットワーク不一致 |
| `KASPA_RPC_PORT=1` | HTTP 502、`connected: false`、WebSocket 接続エラー |
| `KASPA_NETWORK=mainnet` | プロセスは設定エラーで起動を拒否 |
| `POST /api/node`、`GET /unknown` | それぞれ HTTP 405、404 |
| JS 構文、`git diff --check`、環境ファイルの無視設定 | 成功。`.env` は無視し、`.env.example` は管理対象 |

異常系の接続設定は `docker compose run --rm -e KASPA_NETWORK=simnet -p 127.0.0.1:8788:8787 node-connection` で再現できます。別ターミナルで `curl -i http://127.0.0.1:8788/api/node` を実行します。ポート異常では `-e KASPA_RPC_PORT=1` を指定します。

実ノードで確認した経路は Devnet の Borsh wRPC です。Simnet、Testnet、JSON wRPC の正常接続と Covenant の実行は未検証です。
