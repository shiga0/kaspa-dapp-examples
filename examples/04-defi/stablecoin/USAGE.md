# Native Stablecoin の使い方

- ポート 8860 のアプリ · [Native Stablecoin を開く](http://127.0.0.1:8860/stablecoin) · [Stablecoin Oracle を開く](http://127.0.0.1:8860/stablecoin-oracle)

1. Wallet で一時ウォレットを作り、**Native Stablecoin** で **Generate Participants** を押します。Issuer に16 KAS、Alice に17 KAS、Bob に10 KAS を用意すれば、2ポジションと分割・返済の例を試せます。
2. 同じブラウザの **Stablecoin Oracle** で参加者を作成し、模擬価格 90000000 を入力して **Initialize Feed** を押します。承認後、Stablecoin に戻って **Initialize Zero-Supply Authority** を実行します。
3. Alice に担保 500000000 sompi と300単位を指定し、**Lock Collateral and Mint** を押します。次に Bob に 400000000 sompi と200単位を指定します。取引ごとに承認を待ち、**Refresh** で同じ Asset ID の残高、供給500単位、債務500単位を確認します。
4. Alice の Position で **Add Collateral** を使えます。Alice の Token ロットから100単位を Carol に **Transfer or Split** で送り、Carol の同じロットを Alice へ戻せます。必要に応じて **Merge Lots** で同所有者のロットを結合します。
5. 返済する Position と所有者の Token ロットを選び、**Burn Selected Lot and Repay** を押します。100単位を返済すると債務だけが減り、残りを返済すると担保全額を回収します。返済に使った Token carrier も返ります。
6. すべての Position を返済した後、**Close Zero-Supply Authority** を押します。Stablecoin Oracle の **Close Feed** も実行して元本を回収します。各役割の **Return KAS to Faucet** を通常残高がゼロになるまで実行します。

発行・分割には Token carrier 用の追加3 KASとネットワーク手数料が必要です。通常 KAS が一つの入力で不足する場合は Faucet の金額を調整してください。Oracle の価格は模擬であり、期限上限を Script が検証する構成ではありません。すべての回収が終わるまで一時鍵のあるセッションを維持してください。
