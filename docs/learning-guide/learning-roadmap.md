# 学習ロードマップ

操作が分からないときは個別ページの USAGE、ソースや検証レイヤーで迷ったときは [アーキテクチャ](architecture.md) と [共通基礎](foundations.md) に戻ります。下の課題でコードを変更するときは[独立した作業領域](environment.md)を使います。

| 順番と目標 | 読んで操作する | 読むコード | 実践課題と次に進む条件 |
|---|---|---|---|
| 1. 接続と照会 | [環境](environment.md)、[Node Connection](node-connection.md) | [withNode と queryNode](../../examples/01-basics/node-connection/server.mjs) | Network・Synced・UTXO Index を確認。Indexer が遅れた場合に、どこで何を確かめるか説明できる |
| 2. 鍵、入金、UTXO | [Wallet](wallet.md)、[Faucet](faucet.md)、[Balance](balance.md)、[UTXO 管理](utxo-management.md) | [Devnet API](../../examples/01-basics/wallet/devnet.mjs) の publicWallet と accountInfo | 手元の公開アドレスに対する金額を合計する。秘密鍵、アドレス、Cookie の目的と寿命を区別できる |
| 3. 取引を構築する | [Transfer](transfer.md)、[Payment](payment.md)、[Micropayment](micropayment.md) | [preview と updateDraft](../../examples/01-basics/wallet/devnet.mjs) | 宛先、入力、釣銭、Fee の収支を紙に書く。署名済みと承認済みの違いを説明できる |
| 4. Script で支出を制約 | [Counter](counter.md)、[Timelock](timelock.md)、[Multisig](multisig.md)、[Hash Authorization](hash-authorization.md) | [Counter](../../examples/01-basics/counter/counter.sil)、[Timelock](../../examples/06-security/timelock/contracts/timelock.sil) | 局所的な不正入力試験を読む。UI、VM、ノードの拒否がそれぞれ何を証明したか説明できる |
| 5. 出力先と状態の権限 | [Escrow](escrow.md)、[Vault](vault.md)、[Recovery](recovery.md)、[Voting](voting.md)、[DAO](dao.md)、[Treasury](treasury.md) | [Vault](../../examples/06-security/vault/contracts/vault.sil)、[Treasury](../../examples/05-governance/treasury/contracts/treasury.sil) | 同じ出力を消費する2つの経路を描く。片方が承認されたときにもう片方が使えない理由を説明できる |
| 6. 資産の保存と交換 | [Token](token.md)、[NFT](nft.md)、[Ticket](ticket.md)、[Marketplace](marketplace.md)、[Atomic Swap](atomic-swap.md)、[Orderbook](orderbook.md)、[AMM](amm.md)、[Lending](lending.md)、[Stablecoin](stablecoin.md) | [Fixed Supply](../../examples/03-assets/token/contracts/fixed-supply.sil)、[Pool](../../examples/04-defi/amm/contracts/pool.sil) | 資産量と KAS の収支を別に表にする。増量防止と価格・清算の未達条件を説明できる |
| 7. 外部情報と暗号 | [Oracle](oracle.md)、[Commit-Reveal](commit-reveal.md)、[Secret Voting](secret-voting.md)、[Dice](dice.md)、[Prediction Market](prediction-market.md)、[Cryptography Lab](cryptography.md)、[PQ Lab](post-quantum-vault.md) | [Commit-Reveal](../../examples/07-privacy/commit-reveal/contracts/commit-reveal.sil)、[Oracle Feed](../../examples/04-defi/oracle/contracts/feed.sil) | 開示前後に公開される値の表を作る。発行者の署名と外部情報の真実性、ローカル署名と合意で有効な署名を区別できる |
| 8. 自力で組み立てる | [Scaffold](scaffold.md)、[Speedrun](speedrun.md)、[検証](verification.md) | [Workspace](../../examples/scaffold/lib/workspace.mjs)、[Speedrun の証跡判定](../../examples/speedrun/evidence.mjs) | Starter の意図した失敗を1つ直し、正常と異常の理由を説明する。資金を使った場合は回収と承認を確認する |

理解度確認では、最後に1画面を選び、操作 → JavaScript → HTTP → Builder → VM／ノード → 承認 → 画面更新のうち、実際に通る経路を図にしてください。セッションにしかない値とチェーン上に残る値を別の色にすると、再起動時の影響を説明しやすくなります。
