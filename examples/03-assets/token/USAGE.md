# Native Token の操作手順

- ポート 8860 のアプリ · [Native Token を開く](http://127.0.0.1:8860/token)
- このガイドの専用起動コマンドを実行した場合 · [Native Token（8792）](http://127.0.0.1:8792/token)

通常は上の 8860 の画面で進めます。検証セッションを分ける場合だけ、次のコマンドで専用アプリを起動します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-token-verification 8792
```

1. サンプルと同じポートの **Wallet** で Issuer を作成します。**Assets → Native Token → Generate Participants** で Alice と Bob の鍵を作ります。
2. 各役の **Fund** リンクから6 KASずつを目安に順番に受け取り、承認を待ちます。
3. **Compile → Deploy Token → Initial Mint** を実行します。**Refresh** で承認、Covenant ID、Issuer の1,000 KETを確認します。
4. Issuer の出力を選び、Recipient を Alice、Quantity を1000にして **Transfer Token**。次に Alice の出力から Bob に400 KETを送ります。Alice 600、Bob 400 KETを確認します。各取引後に **Refresh** で承認を確認してください。
5. Bob の400 KET出力を選び、Quantity を100にして **Split Token**。生成された100と300 KETの出力を両方選び、Recipient を Bob にして **Merge Token**。
6. Bob から Alice に400 KETを移し、Alice の600と400 KETの出力を両方選択し、Recipient を Alice にして **Merge Token**。1,000 KETの出力を確認します。
7. 異常系ボタンで無効な署名、数量の水増し、Covenant ID の差し替えに対するノードの応答を確認できます。
8. Recipient 欄で役を選び、**Return Selected Wallet KAS** で通常の KAS を1 UTXOずつ Faucet に返します。トークン UTXO の1 KASは保持されます。再起動・セッション期限の前に返却を終えてください。

Transfer の数量が入力より小さい場合は、受取人宛てと元の所有者のお釣りの2出力になります。Split の両出力は元の所有者が保持します。
