# Secret Voting の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/secret-voting)

1. Wallet で開発用ウォレットを作り、**Privacy → Secret Voting** を開きます。**Generate Participants** を押し、Owner と Executor に Faucet から資金を用意します。
2. **Create Proposal** で 3 KAS をロックします。承認後、Alice、Bob、Carol を順に選び、票と新しい Salt を選択して **Commit Ballot** を押します。各取引の承認後に **Refresh** します。Commit 中は集計が 0対0 のままです。
3. 3件とも Commit 済みになったら **Open Reveal Phase** を押します。
4. Voter を切り替え、タブ内に保存された開示情報で **Reveal Ballot** を押します。タブに保存した情報を失った場合は、対象 Voter と Proposal が一致する手元のバックアップを **Restore Opening** で取り込みます。
5. 全員の開示が承認されたら **Finalize Result** を押します。Alice と Carol が YES、Bob が NO なら **YES 2 / NO 1** です。**Close and Recover Principal** の承認後、各ロールの残額を **Return to Faucet** で返します。
6. 未参加者や未開示票により停止した場合は、現在の状態 UTXO の相対 DAA 下限が経過後に **Refund Incomplete Vote** で Owner が元本を回収できます。この経路では結果を確定できません。待機下限は各状態更新後の UTXO から数えます。

未開示の票には投票結果を見てから開示を控える選択肢があります。Commit 期限の上限や、実時間換算による投票期限はありません。
