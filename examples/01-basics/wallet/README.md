# Devnet Wallet

[画面操作ガイド（日本語）](USAGE.md)

起動は [Getting started](../../../docs/getting-started.md) を参照してください。ブラウザの `/wallet` で **Generate wallet** を押すと、公式 SDK のランダム鍵生成を使った `kaspadev:` アドレスが表示されます。追加の受取アドレスを作る場合は、別のブラウザプロファイルまたはプライベートウィンドウを使います。

秘密鍵はサーバープロセスのメモリに最大 8 時間保持します。ブラウザには HttpOnly セッション Cookie と公開アドレスを返します。アプリの再起動または有効期限切れで鍵を失うため、Devnet 学習用の少額だけを入金してください。鍵のインポート、エクスポート、バックアップはありません。

## テスト資金

Wallet の **Request Devnet test KAS** を開くと、[Faucet](../faucet/README.md) にこのアドレスが入力されます。Faucet の初回入金を済ませた後、**Request KAS** で請求します。運用者が Wallet に直接送金する場合も、同じ公開アドレスを使えます。

固定 Devnet（10 BPS）の coinbase 成熟条件は、報酬 UTXO の DAA score から 1,000 増加することです。**Check test funds** で spendable が増えるまでマイニングを続けます。送金を承認させるためにも、ブロックの生成を継続してください。[Rusty Kaspa v2.1.0 の成熟定数](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/consensus/core/src/config/constants.rs) · [Devnet パラメータ](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/consensus/core/src/config/params.rs)
