# Lottery の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/lottery)

1. **Games → Lottery** で参加者を生成し、Owner と Executor を Faucet で入金します。
2. **Create Round** を押します。Alice、Bob、Carol を選択して **Register Ticket** を1回ずつ実行します。チケット ID は順に1、2、3です。
3. **Close Registration** 後に、各参加者で **Generate Share and Commit** を押します。全員の承認を確認して **Open Reveal** を押し、同じタブで各参加者の **Reveal My Share** を実行します。
4. **Finalize Result** の承認後に **Winning ticket** を確認します。**Close and Recover Principal** を押し、**Return to Faucet** でテスト残高を返します。
5. 不参加や Salt 紛失で止まった場合は、最新状態の待機下限のあとに **Recover Incomplete Round** を使います。任意の段階で **Refresh** から承認を確認できます。
