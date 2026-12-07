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
