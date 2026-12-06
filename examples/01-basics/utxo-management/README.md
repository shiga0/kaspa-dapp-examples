# UTXO Management

[画面操作ガイド（日本語）](USAGE.md)

ブラウザの `/utxo-management` で Devnet アドレスを照会し、outpoint、金額、ブロック DAA score、成熟状態、取得できた Covenant ID を確認できます。Covenant 付き出力は普通の送金の選択対象から除外します。

自分の Wallet の spendable UTXO では **Use input** で送金に使う出力を一つ指定できます。指定した入力だけで金額と手数料を賄えない場合は、金額を減らすか Transfer ページを開き直して SDK の自動選択を使います。

[起動手順](../../../docs/getting-started.md) · [Transfer](../transfer/README.md)
