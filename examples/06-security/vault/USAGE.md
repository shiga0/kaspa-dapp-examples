# Vault の使い方

1. 既存 kaspa-dev-lab と Miner を起動済みの状態で `docker compose up -d --build` を実行します。**Wallet** を作り、Faucet から 10 KAS と手数料分を超える資金を受け取ります。検証では 13 KAS を使いました。
2. **Security → Vault** で **Generate Keys** を押します。Hot、Recovery の公開鍵と Cold アドレスを確認します。**Compile** はプレビュー、**Create Vault** は入力した DAA 待機期間を使う Vaulted／Pending のスクリプトを設定します。
3. **Deposit · 10 KAS** を押し、**Refresh** で Vaulted が承認されたことを確認します。**Test Unauthorized Withdrawal** は Hot Key の署名があっても直接送金できないことを実ノードで確認します。
4. **Request Withdrawal** を押し、**Refresh** で Pending へ移行したことを確認します。Covenant ID と 10 KAS は維持され、outpoint が変わります。
5. 正常出金は Pending の残り DAA が 0 になるまで待ち、**Finalize Withdrawal** を押します。待機中の **Test Early Withdrawal** は通常出金に必要な sequence を欠く試験取引を拒否させます。
6. 緊急回収は別のウォレットセッションで Vault を作り、Pending の間に **Emergency Recovery** を押します。**Test Invalid Recovery** を押すと Cold 以外への回収案の拒否を確認できます。
7. **Refresh** で終端取引の承認を確認し、履歴の TXID、消費された UTXO、受取アドレスと手数料を読みます。**Return Funding Wallet Funds** と **Return Cold Funds** は、承認済みの終了後に一つずつ UTXO を Faucet へ戻します。各返却の承認を確認してから繰り返し、Funding／Cold の残高を確認します。

途中でアプリを再起動したりウォレットが失効したりすると、開発鍵や履歴が失われます。出金・回収・余りの返却までセッションを維持してください。保護された出力と別に、手数料を払える資金元 UTXO が必要です。
