# Balance の使い方

ウォレットの残高や送金の着金を、公開アドレスを使って確認する画面です。自分以外の Devnet アドレスも照会できます。

## 操作手順

1. トップページの **Balance** を開きます。
2. **Devnet address** を確認します。自分のウォレットがある場合はそのアドレスが入ります。別のアドレスを確認する場合は貼り替えます。
3. **Check balance** を押します。
4. **Total**、**Spendable**、**UTXOs** を確認します。送金前後を比べるときは、承認後に同じアドレスをもう一度照会します。

**Total** は照会時点の UTXO の合計、**Spendable** はそこから未成熟の採掘報酬と Covenant 付き出力を除いた額です。Spendable 全額を送れるとは限りません。手数料や、別の保留中取引が使っている入力も考慮します。

Faucet から 100 KAS が着金し、以前の残高が 0 KAS なら、承認後の Total は 100 KAS です。内訳を確認したい場合は [UTXO Management](../utxo-management/USAGE.md) を開きます。
