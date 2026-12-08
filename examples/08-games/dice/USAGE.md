# Dice の使い方

[画面を開く（8860）](http://127.0.0.1:8860/dice) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/dice.md)

```mermaid
flowchart LR
    Create["Create Round"] --> Commit["Alice と Bob が Commit"]
    Commit --> Reveal["双方が Reveal"]
    Reveal --> Result["Finalize Result · 1〜6"]
    Result --> Recover["Close and Recover Principal"]
    Reveal -.->|開示が止まり待機条件を満たす| Refund["Recover Incomplete Round"]
```

## 操作手順

1. Wallet で開発用ウォレットを作り、**Games → Dice** を開きます。**Generate Participants** 後、Owner と Executor を Faucet で入金します。
2. **Create Round** を押します。承認後、Alice と Bob を順に選び、**Generate Share and Commit** を押します。Share と Salt はこのタブに保存されます。
3. 承認後に **Open Reveal** を押し、Alice と Bob をそれぞれ選んで **Reveal My Share** を押します。
4. **Finalize Result** を押し、1〜6 の結果を確認します。**Close and Recover Principal** で元本を回収し、**Return to Faucet** で残高を返します。
5. 開示が止まった場合は、最新 UTXO の待機下限が経過したら **Recover Incomplete Round** で元本を回収できます。閉じる前に取引の承認を確認してください。

## 画面・仕様・ボタン

![Dice の初期画面](../../../docs/learning-guide/images/dice/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 参加者、待機幅（1〜10,000 DAA）、コミットした乱数シェアと開示値を使います。 |
| 実行できる状態 | 有効な現在のラウンドを参照し、該当段階の参加者が操作すること。終了していないと次のラウンドを作れません。 |
| 操作後の結果 | コミット・開示を照合してダイス結果を計算し、終了精算または期限後の回収を行います。 |
| 主な拒否・エラー | 不正な16進値、古い outpoint、コミットと開示の不一致は拒否します。開示を放棄する参加者に対する完全な公平性は未達です。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Inactivity refund delay (DAA score units)** | 進行しないラウンドで元本を回収できるまでの DAA Score 差を指定します。 |
| **Create Round** | 抽選・ダイス用の初期ラウンド出力を作ります。 |
| **Participant** | 登録、コミット、開示などを行う参加者を選びます。 |
| **Generate Share and Commit** | 参加者の乱数シェアを生成し、コミットメントをラウンドに記録します。 |
| **Open Reveal** | 状態を、参加者が値を開示できる段階に進めます。 |
| **Reveal My Share** | 先に固定した自分のシェアを開示して照合します。 |
| **Finalize Result** | 開示済みの値から最終結果を確定します。 |
| **Close and Recover Principal** | 終了条件を満たした状態を消費し、ロックしていた元本を回収します。 |
| **Recover Incomplete Round** | 参加者が開示しない場合などに、待機条件を満たしたラウンドを回収します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
