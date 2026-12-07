# Dice の使い方

1. Wallet で開発用ウォレットを作り、**Games → Dice** を開きます。**Generate Participants** 後、Owner と Executor を Faucet で入金します。
2. **Create Round** を押します。承認後、Alice と Bob を順に選び、**Generate Share and Commit** を押します。Share と Salt はこのタブに保存されます。
3. 承認後に **Open Reveal** を押し、Alice と Bob をそれぞれ選んで **Reveal My Share** を押します。
4. **Finalize Result** を押し、1〜6 の結果を確認します。**Close and Recover Principal** で元本を回収し、**Return to Faucet** で残高を返します。
5. 開示が止まった場合は、最新 UTXO の待機下限が経過したら **Recover Incomplete Round** で元本を回収できます。閉じる前に取引の承認を確認してください。
