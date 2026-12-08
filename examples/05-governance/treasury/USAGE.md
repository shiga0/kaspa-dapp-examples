# DAO Treasury の使い方

[画面を開く（8860）](http://127.0.0.1:8860/treasury) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/treasury.md)

## 操作手順

1. Wallet で一時ウォレットを作り、Governance の **DAO Treasury** で **Generate Participants** を実行します。10 KASを入れ、2 KAS追加し、支払提案と全額終了を試す場合は Founder に25 KAS、Executor に5 KASを用意します。
2. **Initialize Governance** で Registry を作成し、承認を待って **Refresh** します。Deposit を 1000000000 sompi にして **Initialize Treasury** を押します。2 KASを追加する場合は 200000000 sompi を指定して **Deposit** を押します。
3. 提案の題名・説明・受取役を指定します。2 KASの支払いなら 200000000 sompi を設定し、待機 DAA と提案者を選んで **Create Proposal** を押します。
4. Proposal を選び、Alice と Bob がそれぞれ **Cast Vote** で YES を投じます。毎回承認と Refresh を挟みます。2 NO の提案は **Return Rejected Proposal Carrier** で carrier を回収できます。
5. Approved になったら残り DAA の経過を待ち、**Execute as Non-member** を押します。取引が承認されたら、固定受取先の正確な着金、Treasury の後継残高と旧 Proposal の消費を確認します。
6. 他の提案を実行するか、否決済み carrier を返却してから Treasury を閉じます。残高を回収するには、受取先を指定した上で **Propose a full-balance payment and close Treasury** を有効にして提案を作成します。2票で承認し、待機後に実行します。残高が途中で変わった場合は金額が一致する状態を用意してください。
7. Treasury が閉じ、実行待ちの Proposal が解決したら **Retire Closed Registry** で3 KASを返します。**Return KAS to Faucet** で各役割の通常 KAS を返却します。

Registry と Proposal は各3 KASの carrier を使います。取引ごとに承認と UTXO を確認し、回収が終わるまで一時鍵を保持してください。複数 Proposal の承認は残高の予約を意味しません。

## 画面・仕様・ボタン

![DAO Treasury の初期画面](../../../docs/learning-guide/images/treasury/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 提案の題名・説明・受取先・支払額（sompi）・実行遅延（DAA）を指定します。 |
| 実行できる状態 | ガバナンス登録と Treasury を初期化し、支払いには正規の提案・承認・待機条件と未使用の出力が必要です。 |
| 操作後の結果 | 許可済みの支払いを別 Covenant の Treasury から実行します。全残高を払う経路では保管を終了します。 |
| 主な拒否・エラー | 別の Registry や提案、未達の待機条件、使われた出力、費用不足は拒否します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Initialize Governance** | 登録した投票権限でガバナンスの初期出力を作ります。 |
| **Deposit (sompi)** | Treasury に入れる元本を sompi で入力します。 |
| **Initialize Treasury** | ガバナンスで制御される Treasury の初期出力を作ります。 |
| **Deposit** | 既にある Treasury に Deposit (sompi) の金額を追加します。 |
| **Title** | 提案の一覧で識別する題名を入力します。 |
| **Description** | この請求や提案を識別するための説明を入力します。 |
| **Recipient** | 提案で資金を送るアドレスを指定します。 |
| **Payment (sompi)** | 提案に含める支払額を sompi で指定します。 |
| **Execution delay (DAA scores)** | 投票結果が出てから実行できるまでの待機を DAA Score の差で指定します。 |
| **Propose a full-balance payment and close Treasury** | Treasury の全残高を払って終了する案として提案します。 |
| **Member** | 投票に使用する登録済みメンバーを選びます。 |
| **Create Proposal** | 入力した条件で新しい提案を作ります。 |
| **Proposal** | 投票や実行の対象となる提案を選びます。 |
| **Vote** | 選んだメンバーが賛成または反対のどちらを投じるか指定します。 |
| **Cast Vote** | 選んだメンバーと票の内容で投票更新を行います。 |
| **Execute as Non-member** | 承認条件がそろった提案について、メンバー以外の実行者役で支払いを実行します。 |
| **Return Rejected Proposal Carrier** | 否決済み提案出力の保有に使った KAS を回収します。 |
| **Retire Closed Registry (Alice + Bob)** | 終了済みの登録状態を Alice と Bob の承認で片付けます。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return KAS to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
