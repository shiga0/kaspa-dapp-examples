# Commit-Reveal の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/commit-reveal)

1. Wallet で開発用ウォレットを作り、**Privacy → Native Commit-Reveal** を開きます。
2. **Generate Participants** を押します。Faucet から Owner に 3 KAS を超える額、Executor に手数料用 KAS を払い出します。
3. 1バイトのメッセージを16進数で入力し、**Generate Salt** を押します。**Calculate / Verify Commitment** はタブ内で SHA-256 を計算します。必要なら **Export Opening** で開示情報を手元に控えます。
4. **Commit** を押して承認を待ちます。公開履歴には Salt やメッセージが入りません。
5. **Refresh** で残り DAA を確認します。下限が過ぎたら **Reveal and Close** を押します。実行するとメッセージと Salt が公開され、3 KAS が Owner に戻ります。開示を取りやめる場合や Salt を失った場合は **Cancel and Recover Principal** を選びます。
6. 承認後に **Return to Faucet** で Owner、Executor の残額を返します。複数の UTXO は承認を待って順に返します。

開示情報はタブの sessionStorage に保存します。タブを閉じる前に必要ならバックアップし、第三者へ渡さないでください。バックアップでアプリの署名鍵や失効したウォレットセッションを復元することはできません。拒否試験の開示操作では、失敗取引の内容も Devnet ノードに送信されます。廃棄前提のテスト票で試してください。
