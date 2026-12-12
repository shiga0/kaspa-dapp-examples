# Vault の使い方

[画面を開く（8787）](http://127.0.0.1:8787/vault) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/vault.md)

## 操作手順

1. [起動手順](../../../docs/getting-started.md) に沿ってアプリを用意し、**Wallet** を作ります。Faucet から 10 KAS と手数料分を受け取ります。検証では 13 KAS を使いました。
2. **Security → Vault** で **Generate Keys** を押します。Hot、Recovery の公開鍵と Cold アドレスを確認します。**Compile** はプレビュー、**Create Vault** は入力した DAA 待機期間を使う Vaulted／Pending のスクリプトを設定します。
3. **Deposit · 10 KAS** を押し、**Refresh** で Vaulted が承認されたことを確認します。**Test Unauthorized Withdrawal** は Hot Key の署名があっても直接送金できないことを実ノードで確認します。
4. **Request Withdrawal** を押し、**Refresh** で Pending へ移行したことを確認します。Covenant ID と 10 KAS は維持され、outpoint が変わります。
5. 正常出金は Pending の残り DAA が 0 になるまで待ち、**Finalize Withdrawal** を押します。待機中の **Test Early Withdrawal** は通常出金に必要な sequence を欠く試験取引を拒否させます。
6. 緊急回収は別のウォレットセッションで Vault を作り、Pending の間に **Emergency Recovery** を押します。**Test Invalid Recovery** を押すと Cold 以外への回収案の拒否を確認できます。
7. **Refresh** で終端取引の承認を確認し、履歴の TXID、消費された UTXO、受取アドレスと手数料を読みます。**Return Funding Wallet Funds** と **Return Cold Funds** は、承認済みの終了後に一つずつ UTXO を Faucet へ戻します。各返却の承認を確認してから繰り返し、Funding／Cold の残高を確認します。

途中でアプリを再起動したりウォレットが失効したりすると、開発鍵や履歴が失われます。出金・回収・余りの返却までセッションを維持してください。保護された出力と別に、手数料を払える資金元 UTXO が必要です。

## Hot Key と Recovery Key で何ができるか

預けた10 KAS は、通常出金の要求で Vaulted から Pending の出力へ移ります。元本と Covenant ID は維持され、手数料は別の入力から支払います。通常出金と緊急回収は同じ Pending UTXO を使うため、片方が承認されるともう片方はその出力を使えません。

```mermaid
flowchart TB
    deposit["入金：10 KAS"] --> vaulted["Vaulted UTXO"]
    vaulted -->|Hot Key で出金要求| pending["Pending UTXO：元本 10 KAS"]
    pending -->|待機後に通常出金| withdrawn["資金元ウォレット：10 KAS"]
    pending -->|Recovery Key で緊急回収| recovered["固定の Cold Wallet：10 KAS"]
    vaulted -->|Hot Key で直接送金を試す| rejected["Script が拒否"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef state fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef result fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    classDef failure fill:#ffe4e6,stroke:#e11d48,color:#881337
    class deposit input
    class vaulted,pending state
    class withdrawn,recovered result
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
    Learner->>UI: Request Withdrawal
    UI->>App: POST /api/devnet/vault/request
    App->>Node: Hot Key で Pending 出力を作る取引を提出
    Note over Learner,UI: Refresh で Pending の承認を確認
    alt 待機後に通常出金
        Learner->>UI: Finalize Withdrawal
        UI->>App: POST /api/devnet/vault/finalize
        App->>Node: 資金元ウォレットへの取引を提出
    else Pending から緊急回収
        Learner->>UI: Emergency Recovery
        UI->>App: POST /api/devnet/vault/recover
        App->>Node: Recovery Key で固定 Cold Wallet への取引を提出
    end
    UI->>App: GET /api/devnet/vault/status
    App-->>UI: 承認状態と支出先を表示
```

## 画面・仕様・ボタン

![Vault の初期画面](../../../docs/learning-guide/images/vault/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 相対待機幅を1〜100,000 DAA 単位で指定します。Hot、Recovery、Cold の各鍵を準備して10 KASを預けます。 |
| 実行できる状態 | 通常出金は Hot Key で Pending に移した後、待機条件が必要です。緊急回収は未使用の Pending と Recovery Key を使います。 |
| 操作後の結果 | 通常宛先または固定の Cold Wallet に元本を移します。手数料は別入力から払います。 |
| 主な拒否・エラー | Hot Key の即時支出、短縮した待機条件、別の回収先や減額は成立しません。確定と回収は同じ Pending を消費するため競合します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Withdrawal delay (DAA score units)** | 出金要求から通常出金までに必要な DAA Score の差を指定します。 |
| **Generate Keys** | Hot、Recovery、Cold の独立した開発鍵を作成します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Vault** | 待機条件と鍵を使って Vault の設定を作ります。 |
| **Deposit · 10 KAS** | 10 KAS を Vault の保管用出力へ入金します。 |
| **Request Withdrawal** | Hot Key の承認で保管出力を Pending 出力へ移します。 |
| **Finalize Withdrawal** | 指定の待機条件を満たした Pending 出力から通常の出金を行います。 |
| **Emergency Recovery** | Recovery Key を使い、固定の Cold Wallet に資金を移します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Test Unauthorized Withdrawal** | 権限のない即時出金が拒否されることを確認します。 |
| **Test Early Withdrawal** | 待機条件より早い通常出金を拒否するか確認します。 |
| **Test Invalid Recovery** | 回収先や金額などが不正な回収候補を検証します。 |
| **Return Cold Funds** | Cold Wallet が受け取った通常 KAS を Faucet に戻します。 |
| **Return Funding Wallet Funds** | 元の資金提供ウォレットに残った通常 KAS を戻します。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Vault state** | 保管中、出金待機中、出金または回収済みなどの現在段階です。 |
| **Protected balance** | 保管または待機の契約出力に残っている元本です。 |
| **Current virtual DAA** | ノードから取得した現在の DAA Score です。 |
| **Remaining DAA units** | 解除や通常出金に必要な残りの DAA Score 差です。残り秒数ではありません。 |
| **Current UTXO** | 画面が追跡している現在の状態出力の outpoint です。承認・使用済み表示も合わせて確認します。 |
| **Covenant ID** | 契約の系譜を示す識別子です。同じ系譜の状態更新では出力の outpoint と区別します。 |
| **Hot public key** | 通常出金を要求する Hot Key の公開鍵です。 |
| **Recovery public key** | 緊急回収を承認する鍵の公開鍵です。 |
| **Cold wallet address** | 緊急回収で資金を受け取る固定の公開アドレスです。 |
| **Normal destination** | 待機条件が成立した後、通常出金で資金を受け取る固定先です。 |
| **Funding wallet balance** | 入金や取引費用に使うウォレットの残高です。 |
| **Cold wallet balance** | 緊急回収先のウォレットにある通常残高です。 |
