# Native Oracle の使い方

- ポート 8860 のアプリ · [Native Oracle を開く](http://127.0.0.1:8860/oracle)

1. 既存のローカル Devnet とアプリを起動し、Wallet で一時ウォレットを作ります。DeFi の **Native Oracle** を開き、**Generate Participants** を押します。
2. **Fund aggregator** から開発用 KAS を取得します。1 KAS の Feed と 1 KAS の支払いを一つずつ試す場合は、手数料の余裕を含め 5 KAS を用意します。
3. Publisher A に 5000000、B に 5100000、C に 20000000 を入力します。それぞれで同じ **Report round** を指定し、**Sign Report** を押します。**Verify Signed Report** で個別に確認し、**Verify Reports and Calculate Median** で 0.05100000 USD を確認します。
4. 5000000 を入力し、**Initialize Feed** を押します。承認後 **Refresh** で Round 1 と 1 KAS の Oracle UTXO を確認します。
5. **Maximum price** に 4000000、**Minimum Oracle round** に 2 を指定して **Lock 1 KAS for Payment** を押します。承認後、価格条件が未成立と表示されます。
6. 3900000 を入力し、公開を承認する2役を選んで **Publish Price** を押します。承認後に **Refresh** して Round 2 を確認します。支払いを選び、**Execute Conditional Payment** を押します。
7. 承認後に Consumer への全額着金と、Oracle UTXO が新しい outpoint に移り価格とラウンドが維持されたことを Transaction Inspector で確認します。
8. 残る支払いは **Refund Payment** で回収し、**Close Feed** で Oracle の元本を回収します。Aggregator と Consumer の通常 KAS を **Return KAS to Faucet** から返却します。承認を待ってからセッションを終了します。

取引ごとに TXID と承認を確認してから次に進みます。アプリ再起動で一時鍵が失われます。価格は模擬データで、Consumer の最低ラウンドは観測時刻の期限上限に相当しません。

価格更新の結果が HTTP 502 などで不明な場合は、**Refresh** で現在のラウンドと outpoint、履歴の TXID を照合します。更新を自動で再送せず、試験を終了する場合は未決済の支払いを Refund してから Feed を閉じます。
