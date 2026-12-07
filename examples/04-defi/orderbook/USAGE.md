# Native Orderbook の使い方

既存の kaspa-dev-lab を利用し、別ポートで起動します。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8802:8787 --name kaspa-orderbook-verification node-connection
```

1. ポート8802の **Wallet** で Issuer を作り、**DeFi → Native Orderbook → Generate Participants** を開きます。
2. **Fund** リンクから Issuer と Alice に各5 KAS、Bob に50 KASと手数料を賄える額を順番に払い出します。複数回の部分約定では、追加担保も必要です。
3. **Issue 1,000 KET** を押します。承認後、Issuer 出力と Alice を選び、数量100で **Distribute KET**。
4. Alice の出力を選び、Limit price に0.5を入れて **Place Sell Order**。**Verify Order** と板で現行 outpoint を確認します。出品数量は選んだ Token UTXO の全量です。
5. Bob を選び、数量100なら **Fill Sell Order** で全量約定します。数量30なら15 KASで約定し、後継注文を選んで次の約定を行えます。未約定残は **Cancel Order** で Maker に戻せます。
6. **Test Invalid Order** で過少支払いなどを検査します。終了前に未約定注文を取り消し、各役の通常 KAS を **Return Selected Wallet KAS** で順に返却します。

検証ランナーは Chrome と独立しています。再開時は同じプロファイル、アプリ、公開ジャーナルを使います。送信結果が不明な操作は公開情報と照合してから再開してください。
