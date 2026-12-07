# Prediction Market の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/prediction-market)

1. **Games → Prediction Market** で **Generate Participants** を押します。Owner に Feed 1 KAS、Market 3 KAS とそれぞれの手数料を上回るテスト資金を用意します。Executor にも別途手数料用の UTXO を用意します。
2. Round 1 の模擬価格を入力し **Initialize Oracle Round 1** を押します。例えば `4000000` は 0.04 USD です。承認後に **Create Market** を押します。
3. Alice と Bob を選び、それぞれ1回だけ **Register Prediction** を押します。両方が承認されたら **Close Registration** を押します。
4. `5000000` などの Round 2 価格を選び、**Publish as Two Mock Publishers** を押します。承認後に **Resolve With Oracle** を押します。0.05 以上で YES が確定します。
5. **Recover Principal**、**Close Oracle** の順に行い、その後 **Return to Faucet** で資金を返します。未確定の Market は最新 UTXO の待機下限後に回収できます。各操作後は必要に応じて **Refresh** で承認を確認してください。
