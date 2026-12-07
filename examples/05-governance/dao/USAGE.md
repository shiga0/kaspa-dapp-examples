# Native DAO の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/dao)

1. ローカル Devnet のアプリで **Wallet** を開き、Founder の開発用ウォレットを作成します。
2. **Faucet** で Founder にテスト KAS を入金し、承認を待ちます。提案1件につき1 KASの状態出力とネットワーク手数料が必要です。投票手数料も Founder の通常 UTXO が負担します。
3. **Governance → Native DAO** を開き、**Generate Participants** で参加者を生成します。メンバー欄で Alice、Bob、Carol、Dave の公開鍵を確認します。
4. タイトルと説明を入力し、**Compile** で提案 Script のアドレスとバイトコードを確認します。**Create Proposal** で初期状態を作ります。**Refresh** で承認と有効な提案 UTXO を確認すると投票ボタンが使えます。
5. Alice、Bob、Carol を順に選び、**Vote YES** を押します。各送信後に **Refresh** し、現在の UTXO、投票済み状態、Transaction Inspector の入力・出力を確認してください。YES 3 で Approved になります。
6. 別の提案を作成し、Alice と Bob が **Vote NO** を押すと Rejected になります。同じメンバーでも新しい提案では未投票から始まります。
7. **Security Tests** で拒否ケースとメンバーを選び、**Test Invalid Vote** でローカル Devnet ノードの結果を確認します。Duplicate vote は投票済みメンバーを、Closed proposal は可決・否決済み提案を指定します。

このサンプルでは可決後の実送金は行われません。各提案の状態出力に1 KASが残ります。開発用鍵と提案履歴はサーバーセッションにあり、アプリ再起動やセッション期限で失効します。
