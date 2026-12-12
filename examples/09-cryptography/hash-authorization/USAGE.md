# Hash Authorization の使い方

[画面を開く（8860）](http://127.0.0.1:8860/hash-authorization) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/hash-authorization.md)

## 何を証明すると 3 KAS を支出できるか

**Verify Proof Locally** は、Owner に対応する葉から、隣接するハッシュを決められた順番で2段たどり、計算した Merkle root を公開済みの値と照合します。**Generate Secret and Commit** で作る Preimage は、ロックしたコミットメントを開くための秘密値です。開示まではブラウザのタブ内に保存されます。

```mermaid
flowchart TB
    proof["公開情報：Owner の葉と深さ2のハッシュ経路"] --> root["ブラウザで Merkle root を再計算・照合"]
    root -.->|支出前の確認| redeem["通常支出：正規の証明・Preimage・Owner 署名"]
    secret["ブラウザで生成した Preimage"] --> commitment["ハッシュをコミットメントとして記録"]
    commitment --> locked["ロック UTXO：3 KAS"]
    secret -->|支出時に開示| redeem
    locked --> redeem
    locked --> recover["回収：待機 DAA 経過後に Owner が署名"]
    redeem -->|Script の検証を通過| recipient["固定 Recipient に 3 KAS"]
    recover -->|Script の検証を通過| owner["Owner に 3 KAS"]
    classDef browser fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef condition fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef output fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class proof,root,secret browser
    class commitment,locked,redeem,recover condition
    class recipient,owner output
```

通常支出と回収は同じロック UTXO を消費します。どちらかが承認されると、もう一方はその出力を使えません。

## 操作手順

1. Wallet で開発用ウォレットを作り、**Cryptography → Hash Authorization** を開きます。
2. 参加者を生成し、Owner と Executor を Faucet で入金します。Owner には元本 3 KAS と手数料を上回る単独入力が必要です。
3. **Verify Proof Locally** で公開 Tree を確認し、**Generate Secret and Commit** を押します。Preimage は同じブラウザタブに保存されます。
4. **Refresh** で承認を確認して **Redeem to Fixed Recipient** を押します。開示をやめる場合は待機下限後に **Recover to Owner** を押します。
5. 承認後、**Return to Faucet** で Owner、Executor、着金した Recipient を返します。アプリを再起動する前に回収してください。

## 証明の確認から支出の承認まで

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: Verify Proof Locally
    UI->>UI: 公開情報から Merkle root を計算して照合
    Learner->>UI: Generate Secret and Commit
    UI->>UI: Preimage を生成してタブ内に保存
    UI->>App: POST /api/devnet/hash-authorization/create（ハッシュと待機幅）
    App->>Node: 3 KAS をロックする取引を提出
    Note over Learner,UI: Refresh でロック取引の承認を確認
    alt Preimage を使って支出
        Learner->>UI: Redeem to Fixed Recipient
        UI->>App: POST /api/devnet/hash-authorization/redeem（outpoint と Preimage）
        App->>Node: 証明・Preimage・署名を含む支出取引を提出
    else 待機後に Owner が回収
        Learner->>UI: Recover to Owner
        UI->>App: POST /api/devnet/hash-authorization/recover
        App->>Node: 時間条件と署名を使う回収取引を提出
    end
    UI->>App: GET /api/devnet/hash-authorization/status
    App-->>UI: 承認状態・消費された出力・受取出力を表示
```

タブから Preimage を取得できないと、ブラウザは通常支出のリクエストを止めます。その場合は **Refresh** で残り DAA を確認し、条件成立後に **Recover to Owner** を使います。

## 画面・仕様・ボタン

![Hash Authorization の初期画面](../../../docs/learning-guide/images/hash-authorization/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 正規の Merkle 証明、コミットした秘密値と、対象の鍵・回収待機条件を使います。 |
| 実行できる状態 | ロック出力が未使用であること。通常の解除は指定した証明と署名、回収には所有者と時間条件が必要です。 |
| 操作後の結果 | 固定先への解除、または所有者への時間条件付き回収を行います。ローカル証明の検証は取引を作りません。 |
| 主な拒否・エラー | 根が不一致の Merkle 経路、不正な preimage・署名、古い出力、条件成立前の回収では支出できません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Verify Proof Locally** | 葉とハッシュ経路から Merkle root を再計算し、ローカルで照合します。 |
| **Recovery delay (DAA units)** | 回収経路を使えるようになるまでの DAA Score の差を設定します。 |
| **Generate Secret and Commit** | 秘密値を生成し、そのコミットメントを使うロック出力を作ります。 |
| **Redeem to Fixed Recipient** | 必要な証明と署名を使い、契約に固定された受取先へ資金を移します。 |
| **Recover to Owner** | 条件成立後に所有者の回収経路を使います。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
