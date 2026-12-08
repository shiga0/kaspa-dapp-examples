# Payment の使い方

[画面を開く（8860）](http://127.0.0.1:8860/payment) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/payment.md)

```mermaid
flowchart LR
    Invoice["Create Invoice"] --> Preview["Preview Transaction"]
    Preview --> Pay["Sign and Pay Invoice"]
    Pay --> Accepted["Refresh · 承認と入金額を照合"]
```

## 操作手順

1. **Wallet** で Devnet ウォレットを作成し、**Payments → Payment** を開きます。
2. **Generate Participants** で専用の Merchant、Customer、Creator、Supporter を生成します。Customer の **Fund** からテスト KAS を入金します。
3. 説明、金額、期限を入力し **Create Invoice** を押します。Invoice ID、専用の受取アドレス、公開 QR が表示されます。
4. **Preview Transaction** で送金先、実際に支払う金額、ネットワーク、手数料、入出力を確認し、**Sign and Pay Invoice** を押します。承認後に **Refresh** を押します。
5. Underpaid／Overpaid は、別の請求を作り、プレビュー用の支払金額を請求額から変えて検証します。期限超過後に送ると承認時に Late Payment と表示されます。
6. 外部の Devnet Wallet から専用アドレスへ送った場合は **Verify an on-chain output** を開き、その TXID と出力番号を指定します。履歴の再照会は新たな送信を行いません。

一時鍵はセッション終了で失われます。検証用残高の回収手順は [検証記録](../../../docs/phase-20-payment-suite-verification.md)を参照してください。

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
