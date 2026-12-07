# Native Ticket の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/ticket)
- このガイドの専用起動コマンドを実行した場合 · [サンプル（8798）](http://127.0.0.1:8798/ticket)

既存の kaspa-dev-lab を利用します。別ポートでアプリを起動します。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8798:8787 --name kaspa-ticket-verification node-connection
```

1. ポート8798の **Wallet** で Organizer を作成します。**Assets → Native Ticket → Generate Participants → Create Event** を実行します。
2. **Fund** から Organizer、Alice、Bob に順に5 KASを目安に入金します。Validator は受付署名を担当し、手数料を払いません。
3. **Compile → Issue Ticket**。承認後、**Verify Ticket** で genesis と Unused 状態を確認します。
4. Recipient を Bob にして **Transfer Ticket**。承認後、**Sign as Owner → Sign as Validator → Redeem Ticket → Refresh** の順に実行し、Used を確認します。
5. 別チケットを発行し、別 ID と独立した Unused 状態を確認します。**Test Unauthorized Redemption** は Owner 単独の承認、**Test Double Redemption** は Used からの巻き戻しの拒否を調べます。
6. 各役の通常 KAS を **Return Selected Wallet KAS** で Faucet に返します。1 UTXOずつ返すため、承認を待ちながら繰り返します。チケットには各1 KAS が残ります。

検証ではブラウザを別プロセスとして維持します。自動検証は専用のローカル Chrome の DevTools ポートと公開ジャーナルを指定します。ジャーナルを復旧する場合、同じアプリとブラウザを使用してください。TXID が未記録の払い出し・送信を見つけた場合は、先に公開履歴と UTXO で照合し、再送の可否を決めます。ログやジャーナルには秘密鍵を含めません。
