# 01 Wallet & Transfer

課題 00 の完了後に進みます。秘密鍵は署名、公開鍵は署名の検証、アドレスは受取先の表現に使います。UTXO を入力として全額消費して受取と釣銭を出力し、差分を手数料に充てます。SDK が Mass に応じて手数料を見積もります。

`transfer.mjs` の `sumSpendable` は利用可能な UTXO の整数 sompi を合計し、10進文字列を返します。 `verifyPlan` は有効な整数の input、payment、fee、change を読み、入力と出力・手数料が一致する場合に成功します。支払いは正、手数料と釣銭は非負です。全量を扱うため `BigInt` を使います。

アドレスを確認し、Preview、Sign、Submit、承認確認、釣銭の照合、Sweep の順に進みます。無効なアドレス、残高不足、既に消費した入力を使う計画は作れないことを確認します。秘密鍵は既存ウォレットに管理させます。[完成済みリファレンス](../../../examples/01-basics/transfer/USAGE.md)
