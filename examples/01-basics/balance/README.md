# Balance

[画面操作ガイド（日本語）](USAGE.md)

ブラウザの `/balance` で、任意の Devnet アドレスの UTXO 合計と、このサンプルで送金に使用できる金額を確認できます。Wallet のアドレスは自動入力されます。比較用の受取アドレスは手入力できます。

**Total** は wRPC の UTXO Index にある全出力、**Spendable** は未成熟 coinbase と covenant 付き出力を除いた額です。別の保留中の取引が消費する入力や手数料により、実際に送信できる額は少なくなる場合があります。未承認の受取は合計に加えません。単位変換は整数 sompi で処理します。

[起動手順](../../../docs/getting-started.md) · [UTXO Management](../utxo-management/README.md)
