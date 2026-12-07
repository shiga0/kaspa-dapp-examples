# Native AMM の使い方

既存の kaspa-dev-lab を利用し、別ポートでアプリを起動します。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8804:8787 --name kaspa-amm-verification node-connection
```

1. ポート8804の **Wallet** で Issuer を作成し、**DeFi → Native AMM → Generate Participants** を開きます。
2. **Fund** で Issuer に3 KAS、Alice に12 KAS、Bob に6 KASを順に払い出します。Carol で試す場合は Carol にも入金します。
3. **Issue 10,000 KET** を押します。承認を待ち、**Initialize 1,000 KET / 10 KAS** でプールを作ります。**Refresh** でプール ID と実 Reserve を確認します。
4. Bob と **KAS → KET** を選び、入力100000000 sompi、最小89 KETで **Get Quote**。90 KETの見積もりを確認して **Execute Swap**。承認後に Refresh します。
5. **KET → KAS** と Bob の90 KET出力を選び、最小98000000 sompiで見積もりと交換を実行します。プールから受け取る KAS と、通常出力に戻る1 KAS担保を区別します。
6. **Test Invalid Swap** で水増し・Reserve の改変などを確認できます。終了前に **Return Selected Wallet KAS** を役ごとに実行します。

プールの流動性と Token UTXO 上の担保は契約内に残ります。検証は少額で行い、正規の返却対象は各ウォレットの通常 KAS です。

## Advanced AMM で流動性を追加・回収する

1. Wallet で一時ウォレットを作り、`/advanced-amm` を開きます。**Generate Participants** で役割を作成します。
2. 役割一覧の **Fund** リンクから Issuer に 3 KAS、Alice に 12 KAS、Bob に 8 KAS、Carol に 6 KAS を用意します。Dave を使う場合は 5 KAS を用意します。承認を待ってから画面を更新します。
3. **Issue 10,000 KET**、**Initialize 1,000 KET / 10 KAS** の順に実行し、取引ごとに **Refresh** で承認を確認します。初期持分は Alice が 1,000、Bob が 0 です。
4. **Allocate KET to Bob** で Bob に 500 KET を用意します。承認後に Bob とその 500 KET の出力を選び、**Add Liquidity** を押します。初期比率では 5 KAS が追加され、Bob が 500 持分を得ます。選んだ KET 出力を丸ごと使い、現在の比率と厳密に一致する場合のみ追加できます。
5. Swap では KAS 入力を sompi で入力するか、売却する KET 出力を選びます。最低受取額の単位は買いが KET、売りが sompi です。**Get Quote** の後で **Execute Swap** を押します。価格計算に 0.3% が含まれ、実際のネットワーク手数料は取引履歴に表示されます。
6. **Liquidity provider** と焼却する持分を指定し、概算受取額を確認します。Alice の 200、Bob の 500、Alice の残り 800 を順に **Remove Liquidity** で回収できます。承認と Refresh を毎回挟みます。最後の回収で Closed になります。
7. 受取先が違う支出などを試すには **Test Invalid Withdrawal** を使います。実験はこの Devnet 限定です。終了後、各役割の **Return Selected Wallet KAS** を残高がなくなるまで実行します。

追加時は KAS 入金とネットワーク手数料、回収時は KET 出力用の 1 KAS とネットワーク手数料を支払える単独の通常 UTXO が必要です。Pool に残っている KAS はネットワーク手数料に使いません。回収した KET と 1 KAS の carrier は専用 Covenant 出力です。通常 KAS の返却機能はこれらの出力を消費しません。回収・返却が終わるまでアプリとブラウザのセッションを保持してください。
