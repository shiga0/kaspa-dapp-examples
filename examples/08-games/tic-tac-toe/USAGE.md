# Tic-Tac-Toe の使い方

1. **Wallet** で開発用ウォレットを作り、トップページの **Games → Tic-Tac-Toe** を開きます。
2. **Generate Players** を押します。**Players and fee wallets** の Owner と Executor のアドレスに Faucet から資金を用意します。Owner の単独 UTXO が 3 KAS と初期化手数料を上回る必要があります。複数試合を行う場合は、その試合数に見合う大きさの入力を用意してください。
3. DAA 下限を入力して **Create Game** を押します。承認待ちの間は **Refresh** を押します。ターンが表示されたら盤面の空いているセルをクリックしてください。X から始まり、承認された一手ごとに O と X が交代します。
4. 勝利または引き分けが確定したら **Close and Recover Principal** を押します。途中終了は両方の承認欄を選んで **Cancel Game** を押します。片方が戻らない場合は最新の状態 UTXO の DAA 下限経過後に **Recover by Timeout** を押します。
5. 元本返却が承認されたら **Return to Faucet** で残高があるロールを順に返します。残高が分かれている場合は、前の返却の承認を待って繰り返します。

署名者は同じ開発セッションで操作します。アプリ再起動やセッション失効より先に返却を済ませてください。DAA は実時間に換算できません。待機下限を過ぎても一手が成立するため、Timeout と Move は競合します。
