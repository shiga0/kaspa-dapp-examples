# Commit-Reveal の使い方

[画面を開く（8860）](http://127.0.0.1:8860/commit-reveal) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/commit-reveal.md)

## 操作手順

1. Wallet で開発用ウォレットを作り、**Privacy → Native Commit-Reveal** を開きます。
2. **Generate Participants** を押します。Faucet から Owner に 3 KAS を超える額、Executor に手数料用 KAS を払い出します。
3. 1バイトのメッセージを16進数で入力し、**Generate Salt** を押します。**Calculate / Verify Commitment** はタブ内で SHA-256 を計算します。必要なら **Export Opening** で開示情報を手元に控えます。
4. **Commit** を押して承認を待ちます。公開履歴には Salt やメッセージが入りません。
5. **Refresh** で残り DAA を確認します。下限が過ぎたら **Reveal and Close** を押します。実行するとメッセージと Salt が公開され、3 KAS が Owner に戻ります。開示を取りやめる場合や Salt を失った場合は **Cancel and Recover Principal** を選びます。
6. 承認後に **Return to Faucet** で Owner、Executor の残額を返します。複数の UTXO は承認を待って順に返します。

開示情報はタブの sessionStorage に保存します。タブを閉じる前に必要ならバックアップし、第三者へ渡さないでください。バックアップでアプリの署名鍵や失効したウォレットセッションを復元することはできません。拒否試験の開示操作では、失敗取引の内容も Devnet ノードに送信されます。廃棄前提のテスト票で試してください。

## 画面・仕様・ボタン

![Commit-Reveal の初期画面](../../../docs/learning-guide/images/commit-reveal/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 1バイトの値（16進数2桁）、32バイトの salt、DAA 待機条件を指定します。 |
| 実行できる状態 | 参加者と費用を用意し、開示・取消は現在の未使用 Covenant に対し、その経路の条件を満たす必要があります。 |
| 操作後の結果 | コミット時はダイジェストを記録し、開示で値と salt の一致を確かめます。取消・回収経路もあります。 |
| 主な拒否・エラー | 16進表記の桁数・文字種の不正は400。古い outpoint は409。誤った開示値、権限不足や早すぎる取消は契約を満たしません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Reveal delay (DAA score units)** | 開示の契約に使う DAA Score の待機条件を指定します。 |
| **Message (one hexadecimal byte)** | コミットする1バイトの値を、16進数2桁で入力します。 |
| **Private salt (32 bytes, hexadecimal)** | コミットする値を推測されにくくする32バイトの秘密乱数です。開示前は共有しません。 |
| **Generate Salt** | 開示時に必要になるランダムな salt を生成します。 |
| **Calculate / Verify Commitment** | 値と salt からコミットメントを計算し、必要に応じて既存の値と照合します。 |
| **Export Opening** | 開示に必要なローカルデータを保存します。開示前の秘密が含まれるため共有しません。 |
| **Restore Opening** | 自分が保存した開示データをブラウザに復元します。 |
| **Forget Local Opening** | ブラウザに保存された開示データを消します。復元に使う控えがなければ開示できなくなります。 |
| **Commit** | 計算したコミットメントを状態出力に記録します。 |
| **Reveal and Close** | 値と salt を開示してコミットメントを検証し、契約を終了します。 |
| **Cancel and Recover Principal** | 取消の時間・権限条件を満たした場合に元本を戻します。 |
| **Test** | 試す改変や無効な操作の種類を選びます。 |
| **Submit Invalid Transaction** | 選択した不正候補を検証用に提出して、拒否結果を調べます。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
| **Private opening backup** | Export Opening の結果を確認し、再利用時に自分の開示データを貼り付ける欄です。開示前の値や salt を含むため共有しません。 |
