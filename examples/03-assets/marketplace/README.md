# Native NFT Marketplace

ローカル Kaspa Devnet v2.1.0 の固定価格サンプルです。Issuer、Seller、Buyer、Buyer2 の鍵を同じアプリセッションが保持します。鍵を各利用者が独立管理する環境では、購入に Seller の再署名を要求しない契約構造を検証します。[使い方](USAGE.md) · [検証記録](../../../docs/phase-12-marketplace-verification.md)

## 方式比較

| 方式 | Phase 10 互換性 | 署名、取消、検証、費用 |
|---|---|---|
| A NFT 内に販売状態を追加 | 新規 genesis が必要。画像とメタデータの識別方式は再利用 | 出品・取消を Seller が署名し、購入は Buyer だけが署名。価格と決済先を Script が検証。出品と決済が別取引 |
| B 独立 Listing Covenant | 現行 Phase 10 は同一テンプレート継承を強制。異なるテンプレートに移す経路には対応していない | 相互の系譜と同時消費を検証する契約が必要。別 UTXO の出力・入力で mass が増える |
| C 署名済み注文 | 現行契約の通常移転は可能。価格付き・任意 Buyer 向けの注文とは別 | `ALL` は出力全部にコミット。 `SINGLE` は入力と同じ位置の出力をコミットするため、NFT 出力0に対応する署名だけで Seller 出力1を保護できない。Seller が具体的な Buyer と支払内容に同時署名する方式は別設計 |

A を採用しました。既存 Phase 10 NFT は同じテンプレートの引き継ぎを強制するため、別の契約への出品や移行はできません。Phase 10 の契約と UTXO は維持し、このサンプルで発行する Marketplace 対応 NFT に販売状態を追加しました。Phase 11 の Ticket 実装・検証記録は作業ブランチにありませんでした。[Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [Kaspa v2.1.0 Sighash](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/consensus/core/src/hashing/sighash.rs) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)

## 固定価格と原子的決済

- 発行時の Covenant ID を Asset ID に使います。出品中の Listing ID は出品取引の outpoint です。Listing UTXO 自体が NFT を保持します。
- Seller の署名で価格を正の sompi 整数に設定します。受取先は NFT を所有する Seller の P2PK アドレスに固定します。価格変更は取消してから再出品します。
- 購入の出力0は同じ ID・Metadata Hash・1 KAS を保持する単一 NFT です。出力1は Seller への正確な販売価格、出力2は Buyer のお釣りです。入力は Listing と Buyer の通常 KAS です。Buyer の SIGHASH ALL が出力全部にコミットします。Script は Seller の再署名を要求しません。
- 取消には Seller の署名が必要です。元の ID、Metadata Hash と1 KAS が Seller 保有状態に戻ります。売却・取消は同じ outpoint を消費して競合します。
- UI の Owned、Listed、Sold、Cancelled は承認済み取引履歴から導出します。価格がゼロの保有状態と正の出品状態は Script が区別します。
- 発見範囲は現在のアプリセッションで発行・出品した NFT です。REST と wRPC の承認、現在の outpoint、Covenant ID、P2SH、KAS 額を照合します。Verify Listing は同じ状態から Script を再コンパイルし、ブラウザが JSON の SHA-256 を確認します。

1 KAS は取引可能な NFT と一緒に移動します。価格100 KASの場合、Seller 受取額は100 KAS、Buyer の通常 KAS から失われるのは100 KASとネットワーク手数料です。発行・出品・取消の手数料も通常 KAS 入力で供給します。運営手数料、ロイヤリティはありません。1 KAS の回収専用経路は設けていません。Storage Mass は入力・出力値と構成の影響を受けます。[KIP-9](https://github.com/kaspanet/kips/blob/master/kip-0009.md)

## Ethereum との比較

ERC-721 の Marketplace では、コントラクトが NFT の預託や approve と価格を管理し、一つの呼び出しで NFT と対価の移転を原子的に実行できます。買い手は同じ出品に対する取引順で競合し、出品検索はイベントや外部索引を使えます。ここでは発行済み UTXO の継続が出品であり、決済や取消で outpoint が消えます。価格、受取先、NFT の後継出力は Script で検証し、確認は REST と wRPC を照合します。EVM のガスに対し Kaspa では mass と KAS の手数料を考慮します。オークション、オファー、ロイヤリティ、手数料徴収、複数 NFT の決済は別フェーズです。[ERC-721](https://eips.ethereum.org/EIPS/eip-721)
