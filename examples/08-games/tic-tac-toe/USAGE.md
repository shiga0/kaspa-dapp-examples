# Tic-Tac-Toe の使い方

[画面を開く（8860）](http://127.0.0.1:8860/tic-tac-toe) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/tic-tac-toe.md)

## 操作手順

1. **Wallet** で開発用ウォレットを作り、トップページの **Games → Tic-Tac-Toe** を開きます。
2. **Generate Players** を押します。**Players and fee wallets** の Owner と Executor のアドレスに Faucet から資金を用意します。Owner の単独 UTXO が 3 KAS と初期化手数料を上回る必要があります。複数試合を行う場合は、その試合数に見合う大きさの入力を用意してください。
3. DAA 下限を入力して **Create Game** を押します。承認待ちの間は **Refresh** を押します。ターンが表示されたら盤面の空いているセルをクリックしてください。X から始まり、承認された一手ごとに O と X が交代します。
4. 勝利または引き分けが確定したら **Close and Recover Principal** を押します。途中終了は両方の承認欄を選んで **Cancel Game** を押します。片方が戻らない場合は最新の状態 UTXO の DAA 下限経過後に **Recover by Timeout** を押します。
5. 元本返却が承認されたら **Return to Faucet** で残高があるロールを順に返します。残高が分かれている場合は、前の返却の承認を待って繰り返します。

署名者は同じ開発セッションで操作します。アプリ再起動やセッション失効より先に返却を済ませてください。DAA は実時間に換算できません。待機下限を過ぎても一手が成立するため、Timeout と Move は競合します。

## 一手ごとに盤面が更新される仕組み

盤面と次の手番は、1つの状態 UTXO（未使用の取引出力）に記録されます。一手を置くたびに直前の出力が消費され、新しい盤面の出力が作られます。

```mermaid
flowchart TB
    local["初期盤面：空の 3×3、X の手番"] --> commit["空きマスに X を置く"]
    commit --> reveal["新しい盤面 UTXO：次は O"]
    reveal -->|空きマスに O を置く| roll["新しい盤面 UTXO：次は X、または試合終了"]
    roll -->|試合続行| commit
    roll -->|勝利または引き分け| result["終了取引で元本回収"]
    reveal -->|待機下限を経過して回収が先に成立| failure["最新の盤面を消費して Timeout 回収"]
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
    Learner->>UI: Create Game
    UI->>App: POST /api/devnet/tic-tac-toe/create
    App->>Node: 初期盤面の取引を提出
    Note over Learner,UI: Refresh で承認と X の手番を確認
    Learner->>UI: 盤面の空きマスをクリック
    UI->>App: POST /api/devnet/tic-tac-toe/move（現在の outpoint とマス）
    App->>Node: 盤面 UTXO を照会
    alt その盤面が使用済み
        App-->>UI: 更新を拒否し、現在の状態の確認を促す
    else 合法な一手
        App->>Node: 現在の手番で署名し、後継の盤面取引を提出
        UI->>App: GET /api/devnet/tic-tac-toe/status
        App-->>UI: 承認後の盤面・手番・勝敗
    end
```

**Refresh** で、今回の一手が承認されたことを確認してから次の手を置きます。タイムアウト回収も同じ盤面を使うため、一手と競合します。

## 画面・仕様・ボタン

![Tic-Tac-Toe の初期画面](../../../docs/learning-guide/images/tic-tac-toe/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | プレイヤー X/O、空いているマス、放置時の回収待機（DAA）、合意取消の承認を使います。 |
| 実行できる状態 | 着手は未使用の現在盤面かつ手番のプレイヤー。合意取消は双方の承認、放置回収は時間条件が必要です。 |
| 操作後の結果 | 着手すると盤面を更新し、勝敗・引き分けや、条件に沿った終了・回収を記録します。 |
| 主な拒否・エラー | 手番違反・埋まったマス・古い盤面の再使用・承認不足の取消は成立しません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Players** | X と O の開発ウォレットを作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Inactivity timeout (DAA score units)** | 着手が進まないときの回収までの DAA Score 差を指定します。 |
| **Create Game** | 空の盤面と最初の手番を持つ状態出力を作ります。 |
| **Player X approves cancellation / Player O approves cancellation** | 合意取消にそれぞれのプレイヤーが同意するか指定します。 |
| **Cancel Game** | 両者の合意があるゲームを取り消します。 |
| **Recover by Timeout** | 放置時間の条件が成立したゲームを終了し、資金を回収します。 |
| **Close and Recover Principal** | 終了条件を満たした状態を消費し、ロックしていた元本を回収します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
| **盤面の9マス** | 現在の手番で空いているマスを押すと着手します。占有済みのマス、終了後の盤面などは操作できません。 |
