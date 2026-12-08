# Lottery の使い方

[画面を開く（8860）](http://127.0.0.1:8860/lottery) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/lottery.md)

## 操作手順

1. **Games → Lottery** で参加者を生成し、Owner と Executor を Faucet で入金します。
2. **Create Round** を押します。Alice、Bob、Carol を選択して **Register Ticket** を1回ずつ実行します。チケット ID は順に1、2、3です。
3. **Close Registration** 後に、各参加者で **Generate Share and Commit** を押します。全員の承認を確認して **Open Reveal** を押し、同じタブで各参加者の **Reveal My Share** を実行します。
4. **Finalize Result** の承認後に **Winning ticket** を確認します。**Close and Recover Principal** を押し、**Return to Faucet** でテスト残高を返します。
5. 不参加や Salt 紛失で止まった場合は、最新状態の待機下限のあとに **Recover Incomplete Round** を使います。任意の段階で **Refresh** から承認を確認できます。

## 画面・仕様・ボタン

![Lottery の初期画面](../../../docs/learning-guide/images/lottery/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 参加者のチケット登録、待機幅（1〜10,000 DAA）、コミットと開示する乱数シェアを使います。 |
| 実行できる状態 | 受付中はチケットを登録でき、締めたラウンドで所定の段階に沿って開示・終了します。 |
| 操作後の結果 | 正規のラウンドで当選者を決め、終了精算や不参加・中断時の回収を行います。 |
| 主な拒否・エラー | 範囲外の待機幅、古いラウンド、無効な参加者や開示を拒否します。開示を妨げられる場合の公平性に制約があります。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Inactivity refund delay (DAA score units)** | 進行しないラウンドで元本を回収できるまでの DAA Score 差を指定します。 |
| **Create Round** | 抽選・ダイス用の初期ラウンド出力を作ります。 |
| **Participant** | 登録、コミット、開示などを行う参加者を選びます。 |
| **Register Ticket** | 選んだ参加者を抽選のチケット枠に登録します。 |
| **Close Registration** | 新規参加の受付を閉じ、次の段階へ進めます。 |
| **Generate Share and Commit** | 参加者の乱数シェアを生成し、コミットメントをラウンドに記録します。 |
| **Open Reveal** | 状態を、参加者が値を開示できる段階に進めます。 |
| **Reveal My Share** | 先に固定した自分のシェアを開示して照合します。 |
| **Finalize Result** | 開示済みの値から最終結果を確定します。 |
| **Close and Recover Principal** | 終了条件を満たした状態を消費し、ロックしていた元本を回収します。 |
| **Recover Incomplete Round** | 参加者が開示しない場合などに、待機条件を満たしたラウンドを回収します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
