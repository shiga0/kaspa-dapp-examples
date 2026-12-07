# UTXO Management の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/utxo-management)

UTXO は未使用の取引出力です。残高を構成する出力を一つずつ確認でき、自分のウォレットでは使う入力を選べます。

## 操作手順

1. **Devnet address** に対象アドレスを入力し、**Check utxo management** を押します。
2. 各行の **Outpoint**（取引 ID と出力番号）、**KAS**、**DAA score**、**Status** を確認します。結果が複数ページある場合は **Previous** / **Next** で移動します。
3. 自分の **Spendable** な出力を指定する場合は **Use input** を押します。選んだ outpoint が表示された [Transfer](../transfer/USAGE.md) が開きます。
4. 送金後はアドレスを再照会し、使った outpoint が消え、釣り銭や受取分が新しい outpoint として現れたことを確認します。

**Coinbase · … DAA remaining** は未成熟の採掘報酬、**Covenant** は制約付きの出力です。指定した入力一つで金額と手数料を賄えない場合は、金額を減らすか、トップページから Transfer を開き直して自動選択を使います。
