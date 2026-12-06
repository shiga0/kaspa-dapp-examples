# Devnet Faucet

[画面操作ガイド（日本語）](USAGE.md)

`/faucet` で受取先の `kaspadev:` アドレスと金額を指定し、**Request KAS** を押します。既定値は 100 KAS、リクエストの上限は 1,000 KAS です。`.env` の `KASPA_FAUCET_DEFAULT_KAS` と `KASPA_FAUCET_MAX_KAS` で変更できます。ノードが取引を受け取ったら、表示された ID の **Check acceptance** を押します。

## 初回の資金供給

1. [アプリを起動](../../../docs/getting-started.md)して Faucet を開きます。画面に並ぶ Faucet アドレスはアプリ専用です。秘密鍵は専用の Docker ボリューム `faucet-state` に権限 0600 で保存され、コンテナの作り直し後も使用します。ボリュームを削除すると鍵を失います。
2. 既存の Devnet 資金を持つ運用者が Faucet アドレスに送金するか、承認を得て既存 Miner のイメージで一時採掘します。秘密鍵やシードをアプリに渡す必要はありません。
3. 採掘で入金した場合、Faucet の **Spendable** が増えるまで待ちます。Devnet 2.1.0 の coinbase は報酬 UTXO の DAA score から 1,000 増加すると成熟します。Faucet は未成熟出力と Covenant 付き出力を使用しません。

採掘を選ぶ場合は `kaspa-dev-lab` ディレクトリで次を実行します。元の Miner が稼働中なら、運用者が停止してから実行し、成熟確認後に元の Miner を再開してください。新しいノードやインデクサーを起動する必要はありません。

```sh
docker compose --profile mining stop miner
docker compose --profile mining run --rm --no-deps miner \
  --kaspad-address=127.0.0.1 --port=16310 --threads=1 --mine-when-not-synced \
  --mining-address=<Faucet画面のkaspadevアドレス>
# Ctrl+C で一時 Miner を終了した後、元が稼働中だった場合に再開
docker compose --profile mining start miner
```

アプリはホストのループバックにのみ HTTP を公開します。Faucet は同一 Origin の POST を要求し、決められたローカル RPC ホストとノードの Devnet 応答を検証します。並行送信は直列化し、mempool に Faucet の送金がある間は次のリクエストを拒否します。取引の生成、出力照合、検証付き署名、wRPC 送信は Transfer と同じ処理を使います。
