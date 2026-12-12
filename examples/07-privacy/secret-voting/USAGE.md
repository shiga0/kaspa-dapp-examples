# Secret Voting の使い方

[画面を開く（8860）](http://127.0.0.1:8860/secret-voting) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/secret-voting.md)

## 操作手順

1. Wallet で開発用ウォレットを作り、**Privacy → Secret Voting** を開きます。**Generate Participants** を押し、Owner と Executor に Faucet から資金を用意します。
2. **Create Proposal** で 3 KAS をロックします。承認後、Alice、Bob、Carol を順に選び、票と新しい Salt を選択して **Commit Ballot** を押します。各取引の承認後に **Refresh** します。Commit 中は集計が 0対0 のままです。
3. 3件とも Commit 済みになったら **Open Reveal Phase** を押します。
4. Voter を切り替え、タブ内に保存された開示情報で **Reveal Ballot** を押します。タブに保存した情報を失った場合は、対象 Voter と Proposal が一致する手元のバックアップを **Restore Opening** で取り込みます。
5. 全員の開示が承認されたら **Finalize Result** を押します。Alice と Carol が YES、Bob が NO なら **YES 2 / NO 1** です。**Close and Recover Principal** の承認後、各ロールの残額を **Return to Faucet** で返します。
6. 未参加者や未開示票により停止した場合は、現在の状態 UTXO の相対 DAA 下限が経過後に **Refund Incomplete Vote** で Owner が元本を回収できます。この経路では結果を確定できません。待機下限は各状態更新後の UTXO から数えます。

未開示の票には投票結果を見てから開示を控える選択肢があります。Commit 期限の上限や、実時間換算による投票期限はありません。

## コミット段階と開示段階の違い

Alice と Carol が YES、Bob が NO の例です。コミット中の画面では人数だけが進み、開示が承認されるたびに合計へ票が加わります。

```mermaid
flowchart TB
    private["各投票者のタブ内：票と salt"] --> commit["Commit：3人分のダイジェストを登録<br/>集計は YES 0 / NO 0"]
    commit -->|3人がコミット済み| reveal["Reveal：票と salt を公開し登録値と照合"]
    private -->|開示に使う| reveal
    reveal -->|全員の開示が承認| final["Finalize Result：YES 2 / NO 1"]
    commit -->|未コミットのまま返金待機条件を満たす| refund["Owner が元本を回収。結果の確定なし"]
    reveal -->|未開示のまま返金待機条件を満たす| refund
    classDef local fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef phase fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef result fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class private local
    class commit,reveal phase
    class final,refund result
```

各コミットメントは投票者に紐付きます。開示後は、公開された票と投票者を対応付けられます。

## コミットから結果確定まで

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    loop Alice・Bob・Carol が1人ずつコミット
        Learner->>UI: Voter・Ballot を選び Commit Ballot
        UI->>UI: 票と salt をタブに保存しダイジェストを計算
        UI->>App: POST /api/devnet/secret-voting/commit
        App->>Node: ダイジェストを登録する取引を提出
        Note over Learner,UI: 各取引の承認を Refresh で確認
    end
    Learner->>UI: Open Reveal Phase
    UI->>App: POST /api/devnet/secret-voting/open
    App->>Node: 開示段階へ進める取引を提出
    Note over Learner,UI: 開示段階への移行が承認されるまで待つ
    loop 3人が1人ずつ開示
        Learner->>UI: Reveal Ballot
        UI->>App: POST /api/devnet/secret-voting/reveal（票と salt）
        App->>Node: 開示取引を提出し登録値と照合
        Note over Learner,UI: 承認後の集計を Refresh で確認
    end
    Learner->>UI: Finalize Result
    UI->>App: POST /api/devnet/secret-voting/finalize
    App->>Node: 結果を確定する取引を提出
    UI->>App: GET /api/devnet/secret-voting/status
    App-->>UI: 承認状態と集計結果を表示
```

票や salt がコミットメントと一致しない場合は、開示取引が拒否されます。

## 画面・仕様・ボタン

![Secret Voting の初期画面](../../../docs/learning-guide/images/secret-voting/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 登録投票者、票、32バイトの salt、未完了時の返金待機を指定します。 |
| 実行できる状態 | 現在の提案がコミット・開示の該当段階にあり、投票者ごとの署名と対象 outpoint が必要です。 |
| 操作後の結果 | コミット、開示開始、開示、集計を進めます。条件成立時は未完了の返金が可能です。 |
| 主な拒否・エラー | 二重登録、誤った開示、該当しない段階での操作、古い outpoint を拒否します。投票者の匿名性は保証していません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Inactive-state refund delay (DAA score units)** | 投票が進まないときの返金成立までの DAA Score 差を指定します。 |
| **Voter** | コミットや開示を行う登録済み投票者を選びます。 |
| **Ballot** | コミットする賛成・反対の内容を指定します。 |
| **Private salt (32 bytes, hexadecimal)** | コミットする値を推測されにくくする32バイトの秘密乱数です。開示前は共有しません。 |
| **Generate Salt** | 開示時に必要になるランダムな salt を生成します。 |
| **Calculate / Verify Commitment** | 値と salt からコミットメントを計算し、必要に応じて既存の値と照合します。 |
| **Export Opening** | 開示に必要なローカルデータを保存します。開示前の秘密が含まれるため共有しません。 |
| **Restore Opening** | 自分が保存した開示データをブラウザに復元します。 |
| **Forget Local Opening** | ブラウザに保存された開示データを消します。復元に使う控えがなければ開示できなくなります。 |
| **Create Proposal** | 入力した条件で新しい提案を作ります。 |
| **Commit Ballot** | 投票者として票のコミットメントを登録します。 |
| **Open Reveal Phase** | 状態を、参加者が値を開示できる段階に進めます。 |
| **Reveal Ballot** | 元の票と salt を提示して、コミットメントと合うことを確認します。 |
| **Finalize Result** | 開示済みの値から最終結果を確定します。 |
| **Close and Recover Principal** | 終了条件を満たした状態を消費し、ロックしていた元本を回収します。 |
| **Refund Incomplete Vote** | 進行しなかった投票を、期限などの条件成立後に返金します。 |
| **Test** | 試す改変や無効な操作の種類を選びます。 |
| **Submit Invalid Transaction** | 選択した不正候補を検証用に提出して、拒否結果を調べます。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
| **Private opening backup** | Export Opening の結果を確認し、復元する投票者の開示データを貼り付ける欄です。開示前の票と salt を含むため共有しません。 |
