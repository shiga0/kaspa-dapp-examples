# Subscription の使い方

[画面を開く（8787）](http://127.0.0.1:8787/subscription) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/subscription.md)

## 操作手順

1. **Wallet** で Devnet ウォレットを作り、**Payments → Subscription** を開きます。
2. **Generate Participants** で Subscriber、Provider、Executor、Attacker を生成します。Subscriber と Executor の **Fund** から既存 Faucet を使えます。Provider が費用を負担する場合は Provider にも入金します。
3. **Create Plan** で名前と Covenant 用の DAA 間隔を登録します。料金は1期2 KAS、計3期です。

## 手動更新と事前払い

**Manual renewal** または **Prepaid** を選んで **Subscribe** を押します。**Generate Invoice / Renew → Preview Payment → Sign and Pay Invoice** の順で送金します。手動は各期2 KAS、事前払いは6 KASです。承認後の **Refresh** で取引、残り期数、利用期限を確認します。**Cancel Future Billing** は将来請求を止め、既存支払いはそのままです。

## 請求払いと Covenant の支払いはどう違うか

請求払いには **Manual renewal** と **Prepaid** の2種類があります。どちらも請求書を使う経路です。**Deposit 6 KAS** は、前払いと同じ額でも、資金を契約出力で管理する別の経路です。

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant A as Subscription 画面・API
    participant N as Kaspa Devnet ノード

    alt 請求払い
        U->>A: Subscribe → Generate Invoice / Renew
        A-->>U: 手動は1期2 KAS、事前払いは3期分6 KAS
        U->>A: Preview Payment → Sign and Pay Invoice
        A->>N: 署名済みの請求支払取引を提出
        U->>A: Refresh で支払状況を照会
        A-->>U: 承認・残り期数・利用期限を表示
        opt 今後の請求を止める
            U->>A: Cancel Future Billing
            A-->>U: アプリ内の今後の請求を停止
        end
    else Covenant に預託する
        U->>A: Deposit 6 KAS
        A->>N: 元本をロックする取引を提出
        U->>A: Refresh で現在の Subscription UTXO を確認
        alt 指定 DAA に達し、次の期を支払う
            U->>A: Executor または Provider を選び Execute Payment
            A->>N: 今期の2 KASを支払う取引を提出
        else 途中で契約を終了する
            U->>A: Cancel and Refund
            A->>N: Subscriber の署名で残元本を返す取引を提出
        end
    end
```

請求払いの **Cancel Future Billing** はアプリの状態を変えます。Covenant の **Cancel and Refund** は現在の契約出力を消費し、残元本を Subscriber に戻す取引を提出します。[請求と預託の処理](scripts/subscription.mjs#L199)

## Covenant 支払いと返金

```mermaid
stateDiagram-v2
    direction LR
    state "残元本 6 KAS・残り3期" as Three
    state "残元本 4 KAS・残り2期" as Two
    state "残元本 2 KAS・残り1期" as One
    state "支払完了・後継なし" as Done
    state "返金済み・後継なし" as Refunded
    [*] --> Three: 預託を承認
    Three --> Two: DAA 条件を満たして Provider に2 KAS
    Two --> One: DAA 条件を満たして Provider に2 KAS
    One --> Done: DAA 条件を満たして Provider に2 KAS
    Three --> Refunded: Subscriber に6 KAS返金
    Two --> Refunded: Subscriber に4 KAS返金
    One --> Refunded: Subscriber に2 KAS返金
```

各支払いで現在の契約出力を消費します。残期があれば図の残元本で後継出力が作られ、最後の支払い・返金では後継がありません。周期支払いの手数料は Executor または Provider の通常 UTXO から支払い、図の残元本とは区別します。支払いや返金を提出したら **Refresh** で承認を確認します。[後継と返金の取引構築](scripts/subscription.mjs#L138)

検証専用アプリを再起動する前に、ロックを終了し通常 KAS を整理してください。再現・返却コマンドは [検証記録](../../../docs/phase-21-subscription-verification.md)にあります。

## 画面・仕様・ボタン

![Subscription の初期画面](../../../docs/learning-guide/images/subscription/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | プラン名、DAA 間隔、手動更新または前払い方式を指定します。前払いは6 KAS を預託します。 |
| 実行できる状態 | 手動請求の支払には顧客の資金、周期支払いには未使用の Subscription UTXO、時間条件、別の手数料入力が必要です。 |
| 操作後の結果 | 手動では請求・支払・今後の請求停止を管理します。前払いでは周期支払いで後継を作り、取消では残りの元本を返します。 |
| 主な拒否・エラー | 古い契約入力、別入力の資金不足、手数料上限超過で拒否します。DAA 条件を満たさない周期支払いは成立しません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Plan name** | 購読プランの表示名を入力します。 |
| **Covenant interval (DAA units)** | オンチェーンの支払い間隔を DAA Score の差で指定します。 |
| **Create Plan** | 名前と周期を持つプランを登録します。 |
| **Plan** | 申込対象のプランを選びます。 |
| **Billing mode** | アプリからの手動請求または前払い Covenant の利用方式を選びます。 |
| **Subscribe** | 選んだプランと請求方式で申込みを作成します。 |
| **Subscription** | 請求、更新、取消の対象となる申込みを選びます。 |
| **Generate Invoice / Renew** | 選択した申込みの請求書を作るか、次回分に更新します。 |
| **Preview Payment** | 請求支払いを署名する前に取引の内容を表示します。 |
| **Sign and Pay Invoice** | プレビュー済みの請求支払を署名して提出します。 |
| **Cancel Future Billing** | アプリ上の今後の請求を停止します。 |
| **Deposit 6 KAS** | 前払い方式で6 KAS を契約出力にロックします。 |
| **Subscription UTXO** | 周期支払や返金の対象となる契約出力を選びます。 |
| **Fee payer for scheduled payment** | 周期支払いの手数料を供給する役を選びます。 |
| **Execute Payment** | 周期条件が成立した前払い出力から今回分を支払います。 |
| **Cancel and Refund** | 前払い契約の取消経路を使い、残額を所定の返金先に戻します。 |
