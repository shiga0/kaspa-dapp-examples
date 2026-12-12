# Timelock の使い方

[画面を開く（8860）](http://127.0.0.1:8860/timelock) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/timelock.md)

[Timelock README](README.md) に、押すボタンの順番、解除できる境界、承認の見方、資金回収までの注意点をまとめています。

| 表示や状態 | 次の操作 |
|---|---|
| **Create Timelock** が無効 | 同じブラウザで **Wallet** を作成し、Faucet で入金します。 |
| **Test Early Unlock** が無効 | ロック取引の承認前、または回収済みです。**Refresh** で状態を確認します。 |
| **Unlock** が無効 | ロックが承認され、現在の DAA が目標値を超えるまで待ちます。 |
| 回収を送信した直後 | **Refresh** で回収取引が承認されるまで待ち、Balance で着金を確認します。 |

## DAA 条件と所有者署名

作成時の DAA Score に指定した待機幅を足して目標値を決めます。解除には、現在の DAA Score が目標値を超えていることと、所有者の有効な署名が必要です。

```mermaid
flowchart TB
    wallet["所有者の KAS 入力"] -->|Create Timelock| locked["ロック UTXO：金額と目標 DAA"]
    locked --> condition{"目標 DAA を超え、所有者署名が有効？"}
    condition -->|はい| result["所有者の受取出力：手数料差引後の KAS"]
    condition -->|いいえ| rejected["解除できない"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef state fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef result fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    classDef failure fill:#ffe4e6,stroke:#e11d48,color:#881337
    class wallet input
    class locked state
    class result result
    class rejected failure
```

## 操作のシーケンス

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: 金額と待機 DAA を入力し Create Timelock
    UI->>App: POST /api/devnet/timelock/create
    App->>Node: 現在の DAA を取得しロック取引を提出
    Note over Learner,UI: Refresh で承認と目標 DAA を確認
    alt 条件成立前の拒否を試す
        Learner->>UI: Test Early Unlock
        UI->>App: POST /api/devnet/timelock/test
        App->>App: ローカルで Script を検証
        App->>Node: 早期解除候補を提出
        App-->>UI: ローカル検証とノードの拒否結果を表示
    else 目標 DAA を超えた
        Learner->>UI: Unlock
        UI->>App: POST /api/devnet/timelock/unlock
        App->>Node: 所有者署名を付けた回収取引を提出
        UI->>App: GET /api/devnet/timelock/status
        App-->>UI: 回収取引の承認状態を表示
    end
```

## 画面・仕様・ボタン

![Timelock の初期画面](../../../docs/learning-guide/images/timelock/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | ロック額を KAS、待機幅を1〜100,000 DAA 単位で指定します。 |
| 実行できる状態 | 作成には資金が必要です。解除には対象の未使用出力、所有者署名、現在の DAA が設定したしきい値を超えることが必要です。 |
| 操作後の結果 | 絶対 DAA 条件で KAS を保護し、条件成立後に所有者へ戻します。 |
| 主な拒否・エラー | 範囲外の待機幅は400。早期解除は時間条件を満たさず、費用をまかなえない出力からは回収取引を構築できません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Lock amount (KAS)** | 時間条件を満たすまでロックする KAS を指定します。 |
| **DAA score units to wait** | 解除できるまでの DAA Score の差を設定します。秒数とは異なります。 |
| **Create Timelock** | 指定額と時間条件でロック出力を作ります。 |
| **Test Early Unlock** | 解放条件を満たさない支出候補を作り、早期解除の拒否を確認します。 |
| **Unlock** | 時間条件が成立した資金を所有者の署名で回収します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Owner address** | Timelock を解除して資金を受け取る所有者の公開アドレスです。 |
| **Current virtual DAA** | ノードから取得した現在の DAA Score です。 |
| **Unlock when DAA exceeds** | 解除判定で現在値と比較する DAA のしきい値です。 |
| **Remaining DAA units** | 解除や通常出金に必要な残りの DAA Score 差です。残り秒数ではありません。 |
| **Original locked amount** | Timelock 作成時の元本です。回収する取引の手数料とは別に表示されます。 |
| **Locked outpoint** | Timelock でロックした元の出力です。 |
