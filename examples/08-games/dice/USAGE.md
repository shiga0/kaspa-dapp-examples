# Dice の使い方

[画面を開く（8787）](http://127.0.0.1:8787/dice) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/dice.md)

## 操作手順

1. Wallet で開発用ウォレットを作り、**Games → Dice** を開きます。**Generate Participants** 後、Owner と Executor を Faucet で入金します。
2. **Create Round** を押します。承認後、Alice と Bob を順に選び、**Generate Share and Commit** を押します。Share と Salt はこのタブに保存されます。
3. 承認後に **Open Reveal** を押し、Alice と Bob をそれぞれ選んで **Reveal My Share** を押します。
4. **Finalize Result** を押し、1〜6 の結果を確認します。**Close and Recover Principal** で元本を回収し、**Return to Faucet** で残高を返します。
5. 開示が止まった場合は、最新 UTXO の待機下限が経過したら **Recover Incomplete Round** で元本を回収できます。閉じる前に取引の承認を確認してください。

## 2人の乱数から出目が決まるまで

Alice と Bob がそれぞれ 0〜5 の乱数（Share）を用意します。例えば Share が 2 と 5 なら、和の 7 を 6 で割った余りは 1 なので、出目は **2** になります。出目に賞金は付かず、元本は Owner に戻ります。

```mermaid
flowchart TB
    local["各プレイヤーのタブ内：Share と Salt"] --> commit["公開するのはコミットメント"]
    commit --> reveal["2人が Share と Salt を開示し照合"]
    reveal -->|両方一致| roll["出目：1 ＋ 合計を 6 で割った余り"]
    roll --> result["終了取引で元本を Owner へ返却"]
    reveal -->|開示が止まり待機条件を満たす| failure["結果を出さずに元本回収"]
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
    Learner->>UI: Create Round
    UI->>App: POST /api/devnet/dice/create
    App->>Node: 初期ラウンドの取引を提出
    loop Alice と Bob が1回ずつ
        Learner->>UI: Generate Share and Commit
        UI->>UI: Share と Salt をタブに保存
        UI->>App: POST /api/devnet/dice/commit
        App->>Node: ダイジェストを記録する取引を提出
    end
    Learner->>UI: Open Reveal
    UI->>App: POST /api/devnet/dice/open
    App->>Node: 開示段階への移行を提出
    Note over Learner,UI: 承認後、2人とも同じタブで Reveal My Share
    UI->>App: POST /api/devnet/dice/reveal（各人の Share と Salt）
    App->>Node: 開示内容を使う更新取引を提出
    Learner->>UI: 両方の開示承認後に Finalize Result
    UI->>App: POST /api/devnet/dice/resolve
    App->>Node: 結果を確定する取引を提出
    UI->>App: GET /api/devnet/dice/status
    App-->>UI: 承認状態と出目
```

各取引の承認を **Refresh** で確認してから次へ進みます。開示しない参加者がいると結果を確定できないため、条件成立後に **Recover Incomplete Round** を使います。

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
