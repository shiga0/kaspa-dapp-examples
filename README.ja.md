# Kaspa DApp Examples

[English](README.md)

Kaspa L1 の UTXO、Covenants、Silverscript を使った DApp 開発を学ぶためのサンプル集です。ブラウザから Node Connection、Devnet Wallet、Balance、UTXO Management、Transfer、Faucet を操作できます。

```sh
cp -n .env.example .env
docker compose up --build -d
```

http://127.0.0.1:8787 を開きます。初期設定は、Borsh wRPC をポート 17310 で公開するローカル Devnet ノード向けです。Docker Desktop では `host.docker.internal` がホストを指します。Simnet や Testnet を使う場合は、`.env` で接続先、エンコード方式、期待するネットワークを指定してください。Node Connection は Mainnet とネットワーク不一致を拒否し、Wallet と送金機能は Devnet を要求します。

- [起動手順とトラブルシューティング](docs/getting-started.md)
- [構成と技術選定](docs/architecture.md)
- [セキュリティ](docs/security.md)
- [ロードマップ](ROADMAP.md)
- [ノード接続サンプル](examples/01-basics/node-connection/README.md)

- [Wallet](examples/01-basics/wallet/README.md) · [Balance](examples/01-basics/balance/README.md) · [UTXO Management](examples/01-basics/utxo-management/README.md) · [Transfer](examples/01-basics/transfer/README.md) · [Faucet](examples/01-basics/faucet/README.md) · [Counter](examples/01-basics/counter/README.md)
