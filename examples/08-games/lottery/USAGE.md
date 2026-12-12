# Lottery の使い方

[画面を開く（8860）](http://127.0.0.1:8860/lottery) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/lottery.md)

## 操作手順

1. **Games → Lottery** で参加者を生成し、Owner と Executor を Faucet で入金します。
2. **Create Round** を押します。Alice、Bob、Carol を選択して **Register Ticket** を1回ずつ実行します。チケット ID は順に1、2、3です。
3. **Close Registration** 後に、各参加者で **Generate Share and Commit** を押します。全員の承認を確認して **Open Reveal** を押し、同じタブで各参加者の **Reveal My Share** を実行します。
4. **Finalize Result** の承認後に **Winning ticket** を確認します。**Close and Recover Principal** を押し、**Return to Faucet** でテスト残高を返します。
5. 不参加や Salt 紛失で止まった場合は、最新状態の待機下限のあとに **Recover Incomplete Round** を使います。任意の段階で **Refresh** から承認を確認できます。

## チケット登録から当選番号まで

Alice・Bob・Carol は、それぞれチケット 1・2・3 を登録します。抽選結果は **1 ＋ Share の合計を 3 で割った余り**です。番号は学習用で、当選時の賞金はありません。

```mermaid
flowchart TB
    local["Alice・Bob・Carol：チケット 1・2・3"] --> commit["受付を締め、3人が乱数をコミット"]
    commit --> reveal["3人が Share と Salt を開示し照合"]
    reveal --> roll["当選番号：1・2・3 のいずれか"]
    roll --> result["終了取引で元本を Owner へ返却"]
    reveal -->|開示が止まり待機条件を満たす| failure["当選を確定せず元本回収"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef state fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef outcome fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class local input
    class commit,reveal,roll state
    class result,failure outcome
```

## 操作のシーケンス

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: ラウンドを作り、各参加者で Register Ticket
    UI->>App: POST /api/devnet/lottery/register（参加者ごと）
    App->>Node: チケット登録の更新取引を提出
    Learner->>UI: Close Registration
    UI->>App: POST /api/devnet/lottery/seal
    App->>Node: 受付を締める取引を提出
    loop 各参加者が1回ずつ
        Learner->>UI: Generate Share and Commit
        UI->>App: POST /api/devnet/lottery/commit
        App->>Node: ダイジェストを記録する取引を提出
    end
    Learner->>UI: すべて承認後に Open Reveal
    UI->>App: POST /api/devnet/lottery/open
    App->>Node: 開示段階への移行を提出
    Note over Learner,UI: 承認後、3人とも Reveal My Share
    UI->>App: POST /api/devnet/lottery/reveal（各人の Share と Salt）
    App->>Node: 開示内容を使う更新取引を提出
    Learner->>UI: 開示承認後に Finalize Result
    UI->>App: POST /api/devnet/lottery/resolve
    App->>Node: 抽選結果を確定する取引を提出
    UI->>App: GET /api/devnet/lottery/status
    App-->>UI: 承認状態と Winning ticket
```

各取引の承認を **Refresh** で確認してから次へ進みます。開示しない参加者がいると結果を確定できないため、条件成立後に **Recover Incomplete Round** を使います。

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
