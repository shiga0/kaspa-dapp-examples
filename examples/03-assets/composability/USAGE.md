# Asset Composability の使い方

- ポート 8860 のアプリ · [Asset Composability を開く](http://127.0.0.1:8860/asset-composability)

1. ローカル Devnet の **Wallet** を作成し、**Assets → Asset Composability** を開きます。**Generate Participants** で Issuer、Alice、Bob、Carol のアドレスを確認します。
2. 例では Faucet で Issuer に5 KAS、Alice と Bob に各3 KAS、Carol に **2.08 KAS と3 KASを別々の払い出し**で取得します。2.08 KAS は交換用、3 KAS は後続移転の費用用です。承認まで待ちます。
3. **Deploy Token → Initial Mint** で1,000 KCT を発行します。**Refresh** で genesis と Asset ID を控えます。
4. **Transfer Token** で Issuer から Alice に600 KCT、Alice から Bob に200 KCT を送ります。Bob の出力を **Split Token** で100 KCTずつに分割します。各段階で承認後に次の新しい outpoint を選びます。
5. Bob の100 KCT と、Carol の2.08 KAS の入力を選びます。**Test Invalid Settlement** で署名後の受取先／額の改変が拒否されることを確認できます。**Settle Atomic Swap** は Carol に100 KCT、Bob に2 KASを一取引で支払います。
6. Carol の100 KCT を Alice へ通常移転し、Alice の400 KCTと結合します。最終結果は Issuer 400・Alice 500・Bob 100・Carol 0 KCT です。
7. **Return Selected Wallet KAS** で通常 KAS を Faucet へ返却します。通常出力が複数ある場合は承認ごとに繰り返します。Token 出力は各1 KASを保持します。

検証中はアプリを再起動しないでください。セッションを失うと一時鍵と履歴が使えなくなります。
