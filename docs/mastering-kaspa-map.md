# Mastering Kaspa と実践サンプルの対応

隣接する Mastering Kaspa のチェックアウト `57e5e8b` の目次を参照しました。DeFi、Governance、Post-Quantum は独立の同名章として番号を付けず、関連する章と実践を結び付けています。[確認した目次](https://github.com/shiga0/mastering-kaspa/blob/57e5e8b/src/SUMMARY.md)

| 概念 | 理論編の関連章 | 実践編 |
|---|---|---|
| UTXO | 15 UTXO Model & Transaction Processing | [UTXO Management](../examples/01-basics/utxo-management/USAGE.md) |
| Transaction | 15 UTXO Model & Transaction Processing、17 Mempool & Transaction Propagation | [Transfer](../examples/01-basics/transfer/USAGE.md) |
| Script / Signature | 16 Kaspa Script & Transaction Signing | [Timelock](../examples/06-security/timelock/USAGE.md) · [Multisig](../examples/06-security/multisig/USAGE.md) |
| Covenant | 31 Covenants & Advanced Scripting | [Counter](../examples/01-basics/counter/USAGE.md) · [Vault](../examples/06-security/vault/USAGE.md) |
| Silverscript | 32 Silverscript & Smart Contract Design | [Counter ABI と遷移](../examples/01-basics/counter/README.md) |
| Wallet | 24 Wallet Architecture & Key Management | [Wallet](../examples/01-basics/wallet/USAGE.md) · [Faucet](../examples/01-basics/faucet/USAGE.md) |
| RPC | 22 Kaspa RPC, wRPC & Application Integration | [Node Connection](../examples/01-basics/node-connection/USAGE.md) |
| Token | 関連 31–32 | [Native Token](../examples/03-assets/token/USAGE.md) |
| DeFi | 関連 15、31–32 | [Atomic Swap](../examples/04-defi/atomic-swap/USAGE.md) · [Orderbook](../examples/04-defi/orderbook/USAGE.md) · [AMM](../examples/04-defi/amm/USAGE.md) |
| Governance | 関連 31–32、35 Designing and Partially Implementing a Kaspa Application | [Voting](../examples/05-governance/voting/USAGE.md) · [DAO](../examples/05-governance/dao/USAGE.md) |
| Security | 20 Kaspa Network Security & Finality、28 Devnet & Integration Testing | [アプリのセキュリティモデル](security/README.md) |
| Post-Quantum Cryptography | 関連 03 Cryptographic Foundations | [署名ラボと調査](research/post-quantum-cryptography.md) |

Phase 31 はハッシュのドメイン分離、*ordered* Merkle tree、outpoint・出力の拘束、ワンタイム鍵の状態をローカル実験に対応付ける。[暗号能力表](research/cryptographic-capability-matrix.md)

Phase 32 は UTXO、Covenant、SDK と実ノードの章を、Scaffold の Preview、署名、承認済み後継の操作に対応付ける。次の Speedrun Kaspa で Counter と Timelock の実践課題に再利用できる。[Scaffold ガイド](scaffold-kaspa/README.md)

## Speedrun Kaspa

00 は章 07・10・22、01 は章 15・16・24、02 は章 31・32。相対 Timelock の設計は章 13・16、Merkle Proof の設計は章 03 と紐付けます。[課題別カリキュラム](speedrun-kaspa/curriculum.md)
