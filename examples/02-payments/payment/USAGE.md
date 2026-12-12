# Payment の使い方

[画面を開く（8787）](http://127.0.0.1:8787/payment) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/payment.md)

## 操作手順

1. **Wallet** で Devnet ウォレットを作成し、**Payments → Payment** を開きます。
2. **Generate Participants** で専用の Merchant、Customer、Creator、Supporter を生成します。Customer の **Fund** からテスト KAS を入金します。
3. 説明、金額、期限を入力し **Create Invoice** を押します。Invoice ID、専用の受取アドレス、公開 QR が表示されます。
4. **Preview Transaction** で送金先、実際に支払う金額、ネットワーク、手数料、入出力を確認し、**Sign and Pay Invoice** を押します。承認後に **Refresh** を押します。
5. Underpaid／Overpaid は、別の請求を作り、プレビュー用の支払金額を請求額から変えて検証します。期限超過後に送ると承認時に Late Payment と表示されます。
6. 外部の Devnet Wallet から専用アドレスへ送った場合は **Verify an on-chain output** を開き、その TXID と出力番号を指定します。履歴の再照会は新たな送信を行いません。

一時鍵はセッション終了で失われます。検証用残高の回収手順は [検証記録](../../../docs/phase-20-payment-suite-verification.md)を参照してください。

## 請求を作ってから支払いを照合するまで

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant P as Payment 画面と API
    participant W as 外部 Devnet Wallet
    participant N as Kaspa ノード
    participant R as REST Indexer

    U->>P: Create Invoice（説明・金額・期限）
    P-->>U: 請求 ID、専用受取アドレス、QR
    alt アプリ内の Customer で支払う
        U->>P: Preview Transaction
        P-->>U: 宛先、実支払額、手数料、入出力
        U->>P: Sign and Pay Invoice
        P->>N: 署名済みの取引を提出
        U->>P: Refresh で承認状況を確認
    else 外部 Wallet で支払う
        U->>W: 専用アドレスを使って支払う
        W->>N: 署名済みの取引を提出
        U->>P: Verify Output（対象の請求・TXID・出力番号）
    end
    P->>R: 承認と対象出力を照会
    opt 承認の証跡がある
        P->>N: wRPC でブロックと出力を照合
    end
    P-->>U: 照合結果と請求の状態を表示
```

請求 ID と QR は、アプリが用意した支払いの案内です。着金を確認するには、実際の取引の **TXID と出力番号**から、請求の専用アドレスに届いた出力を特定します。同じ TXID に複数の出力がある場合も、釣り銭と受取分を区別できます。[支払出力の照合](suite.mjs#L45)

## 照合後にどの状態が表示されるか

```mermaid
flowchart TB
    receipt["請求に関連付いた支払いを確認"]
    accepted{"承認時刻を確認できた？"}
    pending["Pending：承認待ち"]
    expiry{"承認時刻は期限前？"}
    late["Late Payment：期限後に承認"]
    compare{"支払い額と請求額を比較"}
    under["Underpaid：不足"]
    paid["Paid：金額一致"]
    over["Overpaid：超過"]

    receipt --> accepted
    accepted -->|いいえ| pending
    accepted -->|はい| expiry
    expiry -->|いいえ| late
    expiry -->|はい| compare
    compare -->|少ない| under
    compare -->|同額| paid
    compare -->|多い| over

    classDef decision fill:#fef3c7,stroke:#d97706,color:#78350f,stroke-width:2px;
    classDef success fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    classDef attention fill:#ffe4e6,stroke:#e11d48,color:#881337;
    class accepted,expiry,compare decision;
    class paid success;
    class pending,late,under,over attention;
```

この図は、照合対象の支払いが請求に関連付いた場合です。支払いの記録がなければ **Unpaid**、期限に達していれば **Expired** です。期限を過ぎて承認された取引は、金額が一致しても **Late Payment** になります。期限や金額による分類はアプリが行います。[請求状態の判定](suite.mjs#L11)

## コードを読む順番

[請求画面のボタン](index.html#L11) → [Payment のブラウザ処理](../../01-basics/basics.js#L1754) → [Payment API の振り分け](../../01-basics/wallet/devnet.mjs#L434) → [請求・決済・照合の実装](suite.mjs#L29)。

## 画面・仕様・ボタン

![Payment の初期画面](../../../docs/learning-guide/images/payment/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 請求の説明、KAS 金額、有効秒数を入力します。支払い照合には TXID と出力番号を使えます。 |
| 実行できる状態 | 役の準備が必要です。支払には顧客側の利用可能 UTXO、受領確認には REST と wRPC の承認証跡が必要です。 |
| 操作後の結果 | 請求をセッションに記録し、払込出力を宛先・金額・承認時刻と照合します。 |
| 主な拒否・エラー | 承認時刻不明、宛先不一致、他の請求に記録済みの出力、REST と wRPC の不一致は409。請求の期限はアプリが判定します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Description** | 請求の品目や用途を識別する説明を入力します。 |
| **Invoice amount (KAS)** | 請求する金額を KAS で入力します。 |
| **Expires in (seconds)** | 請求をアプリで受け付ける秒数です。 |
| **Create Invoice** | 請求金額と説明を受取用アドレスに結び付け、請求を作成します。 |
| **Invoice** | 支払いまたは照合の対象とする請求を選びます。 |
| **Transaction ID** | 調べたい取引の TXID を入力します。64桁の16進表記です。 |
| **Output index** | 1件の取引に含まれる、照合対象の出力番号です。最初の出力は0です。 |
| **Verify Output** | TXID と出力番号を手掛かりに、支払い先、金額、承認状況を請求と照合します。 |
| **Payment amount (KAS)** | 顧客役が送金する金額です。上の Invoice amount (KAS) は請求額、ここは実際の支払額です。 |
| **Preview Transaction** | 署名前に入力、宛先、金額、手数料、釣銭を確認する取引候補を作ります。 |
| **Sign and Pay Invoice** | プレビュー済みの請求支払を署名して提出します。 |
