# Hash Authorization の使い方

[画面を開く（8860）](http://127.0.0.1:8860/hash-authorization) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/hash-authorization.md)

```mermaid
flowchart LR
    Proof["公開 Merkle 証明を確認"] --> Commit["Commit UTXO"]
    Commit -->|証明・Preimage・署名| Redeem["固定の受取先に支出"]
    Commit -->|待機後・Owner 署名| Recover["Owner に回収"]
```

## 操作手順

1. Wallet で開発用ウォレットを作り、**Cryptography → Hash Authorization** を開きます。
2. 参加者を生成し、Owner と Executor を Faucet で入金します。Owner には元本 3 KAS と手数料を上回る単独入力が必要です。
3. **Verify Proof Locally** で公開 Tree を確認し、**Generate Secret and Commit** を押します。Preimage は同じブラウザタブに保存されます。
4. **Refresh** で承認を確認して **Redeem to Fixed Recipient** を押します。開示をやめる場合は待機下限後に **Recover to Owner** を押します。
5. 承認後、**Return to Faucet** で Owner、Executor、着金した Recipient を返します。アプリを再起動する前に回収してください。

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
