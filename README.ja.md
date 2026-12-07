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

## 各サンプルの使い方

初めて操作するときは **Node Connection → Wallet → Faucet** の順に進みます。入金を確認したら、残高照会・送金・Counter・Voting を試せます。

| 画面 | 日本語の操作ガイド |
|---|---|
| Node Connection | [既存ノードとの接続を確認](examples/01-basics/node-connection/USAGE.md) |
| Wallet | [Devnet ウォレットを作る](examples/01-basics/wallet/USAGE.md) |
| Faucet | [テスト KAS を受け取る](examples/01-basics/faucet/USAGE.md) |
| Balance | [アドレスの残高を確認](examples/01-basics/balance/USAGE.md) |
| UTXO Management | [UTXO を照会し、送金入力を選ぶ](examples/01-basics/utxo-management/USAGE.md) |
| Transfer | [送金を作成・署名して承認を確認](examples/01-basics/transfer/USAGE.md) |
| Counter | [カウンターを作成して 0 → 1 に更新](examples/01-basics/counter/USAGE.md) |
| Governance · Voting | [投票を作成し、Vote Yes / Vote No で投票](examples/05-governance/voting/USAGE.md) |
| Governance · Native DAO | [固定メンバーの提案作成と投票](examples/05-governance/dao/USAGE.md) |
| Payments · Crowdfunding | [拠出、目標達成、個別返金を Devnet で検証。契約による拠出期限上限は未達](examples/02-payments/crowdfunding/USAGE.md) |
| Assets · Native Token | [固定供給トークンの発行、移転、分割、結合](examples/03-assets/token/USAGE.md) |
| Assets · Native NFT | [NFT の発行、所有権移転、メタデータ検証](examples/03-assets/nft/USAGE.md) |
| DeFi · Native Atomic Swap | [KET/KAS と KET/KEU を交換](examples/04-defi/atomic-swap/USAGE.md) |
| DeFi · Native Orderbook | [売り注文と部分約定](examples/04-defi/orderbook/USAGE.md) |
| DeFi · Native AMM | [定積プールで KET と KAS を交換](examples/04-defi/amm/USAGE.md) |
| Assets · Native Ticket | [発行、移転、受付での利用](examples/03-assets/ticket/USAGE.md) |
| Assets · NFT Marketplace | [出品、購入、取消](examples/03-assets/marketplace/USAGE.md) |
| Payments · Escrow | [条件付き決済、返金、仲裁](examples/02-payments/escrow/USAGE.md) |
| Security · Timelock | [指定した DAA まで KAS をロック・回収](examples/06-security/timelock/USAGE.md) |
| Security · Multisig | [異なる二人の署名で 10 KAS のロックを支出](examples/06-security/multisig/USAGE.md) |
| Security · Vault | [待機付き出金と Cold 回収](examples/06-security/vault/USAGE.md) |
| Security · Post-Quantum Vault | [暗号ラボで耐量子署名を検証](examples/06-security/post-quantum-vault/USAGE.md) |
