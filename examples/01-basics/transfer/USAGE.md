# Transfer の使い方

この画面では、Devnet 送金を **プレビュー → 署名 → 送信 → 承認確認** の順に行います。

## 操作手順

1. [Wallet](../wallet/USAGE.md) で Alice と Bob を別のブラウザセッションで作ります。Alice に [Faucet](../faucet/USAGE.md) から入金し、承認を確認します。
2. Alice のウィンドウで **Transfer** を開きます。**From** が Alice であることを確認し、**Recipient Devnet address** に Bob のアドレス、**Amount (KAS)** に例として `10` を入力します。
3. **Preview transfer** を押し、受取先、金額、手数料、釣り銭、入力を確認します。プレビューの有効期間は 2 分です。
4. **Sign** を押し、続いて **Broadcast on Devnet** を押します。表示された取引 ID を控えます。
5. **Check acceptance** で承認を確認します。続いて [Balance](../balance/USAGE.md) と [UTXO Management](../utxo-management/USAGE.md) で Alice の釣り銭と Bob の受取を確認します。

プレビューや署名が成功しても着金はまだ確認できていません。送信応答が不明な場合は、同じ支払いをもう一度作る前に取引 ID を照会してください。金額を変更した場合や入力が他の取引で消費された場合は、プレビューからやり直します。
