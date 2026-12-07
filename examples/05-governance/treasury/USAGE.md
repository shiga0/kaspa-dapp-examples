# DAO Treasury の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/treasury)

1. Wallet で一時ウォレットを作り、Governance の **DAO Treasury** で **Generate Participants** を実行します。10 KASを入れ、2 KAS追加し、支払提案と全額終了を試す場合は Founder に25 KAS、Executor に5 KASを用意します。
2. **Initialize Governance** で Registry を作成し、承認を待って **Refresh** します。Deposit を 1000000000 sompi にして **Initialize Treasury** を押します。2 KASを追加する場合は 200000000 sompi を指定して **Deposit** を押します。
3. 提案の題名・説明・受取役を指定します。2 KASの支払いなら 200000000 sompi を設定し、待機 DAA と提案者を選んで **Create Proposal** を押します。
4. Proposal を選び、Alice と Bob がそれぞれ **Cast Vote** で YES を投じます。毎回承認と Refresh を挟みます。2 NO の提案は **Return Rejected Proposal Carrier** で carrier を回収できます。
5. Approved になったら残り DAA の経過を待ち、**Execute as Non-member** を押します。取引が承認されたら、固定受取先の正確な着金、Treasury の後継残高と旧 Proposal の消費を確認します。
6. 他の提案を実行するか、否決済み carrier を返却してから Treasury を閉じます。残高を回収するには、受取先を指定した上で **Propose a full-balance payment and close Treasury** を有効にして提案を作成します。2票で承認し、待機後に実行します。残高が途中で変わった場合は金額が一致する状態を用意してください。
7. Treasury が閉じ、実行待ちの Proposal が解決したら **Retire Closed Registry** で3 KASを返します。**Return KAS to Faucet** で各役割の通常 KAS を返却します。

Registry と Proposal は各3 KASの carrier を使います。取引ごとに承認と UTXO を確認し、回収が終わるまで一時鍵を保持してください。複数 Proposal の承認は残高の予約を意味しません。
