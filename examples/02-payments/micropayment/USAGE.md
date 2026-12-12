# Micropayment の使い方

[画面を開く（8787）](http://127.0.0.1:8787/micropayment) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/micropayment.md)

## 操作手順

1. **Payments → Micropayment** で参加者を生成します。Faucet から Customer に入金し、**UTXO Management** で承認済み outpoint を取得します。
2. **Customer funding outpoint** に `TXID:index` を入力し、**Run Minimum Payment Experiment** を押します。8金額の SDK 構築結果を確認します。このボタンは署名送信を実行しません。
3. 単一金額の **Preview Transaction** を実行し、入力・出力と手数料、手数料比率を確認します。Creator 以外へ送るときは有効な Devnet アドレスを指定します。
4. 構築できた少額の **Sign and Send Micro Payment** を押し、**Refresh** で承認を照合します。送信できなかった候補を承認済みと数えないでください。
5. 同じ入力を消費した後は別の outpoint を選びます。多数の小口出力を作る必要はありません。

## 実験と実際の送金はどう違うか

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as Micropayment 画面
    participant A as Payment API・SDK
    participant N as Kaspa ノード
    participant R as REST Indexer

    alt 同じ入力で8金額を比べる
        U->>B: outpoint を指定して Run Minimum Payment Experiment
        B->>A: 測定する入力を渡す
        loop 8種類の金額
            A->>N: Customer の未使用出力を照会
            A->>A: 候補を構築し、可否を記録して下書きを破棄
        end
        A-->>B: 構築可否と、構築できた候補の手数料比率を表示
    else 1件の少額決済を送る
        U->>B: 金額を指定して Preview Transaction
        B->>A: 金額と任意の宛先・入力を渡す
        A->>N: Customer の未使用出力を照会
        A-->>B: 下書きの入出力と手数料を表示
        U->>B: Sign and Send Micro Payment
        B->>A: 下書き ID を渡す
        A->>N: 入力を再確認
        A->>A: Customer の鍵で署名
        A->>N: 入力を再確認し、署名済み取引を提出
        A-->>B: TXID と提出結果を返す
        U->>B: Refresh
        B->>A: 取引履歴を照会
        A->>R: TXID の承認候補を照会
        opt 承認候補がある
            A->>N: wRPC で承認ブロックと出力を照合
        end
        A-->>B: 承認状況を表示
    end
```

実験は UTXO を照会して取引候補を作り、各下書きを破棄します。署名や提出をしないので、同じ入力で金額だけを変えて比較できます。実際に送るときは単発のプレビューから進み、**Refresh** で承認を確認します。[実験のループと単発プレビュー](../payment/suite.mjs#L274)

## 同じ手数料でも割合はどう変わるか

既存の Devnet 検証で承認された2件では、手数料がどちらも **0.002036 KAS** でした。比率は **手数料 ÷ 送金額 × 100** で求めます。

```mermaid
flowchart LR
    fee["実測の手数料：0.002036 KAS"]
    small["0.2 KAS の支払いに対して"]
    large["0.5 KAS の支払いに対して"]
    fee --> small --> a["手数料比率：1.018%"]
    fee --> large --> b["手数料比率：0.4072%"]
```

これらは、実際に送った2件の値です。上の8金額の実験では、固定した入力で **1 KAS は構築のみ**、**0.1 KAS 以下の試験候補は SDK が拒否**しました。構築可否は入力や釣り銭の条件でも変わるので、この結果からネットワーク共通の最低送金額は決まりません。[比較条件・実測値・承認済み TXID](../../../docs/phase-20-payment-suite-verification.md)

## 画面・仕様・ボタン

![Micropayment の初期画面](../../../docs/learning-guide/images/micropayment/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 顧客の入力 outpoint、任意の Devnet 宛先、比較または送金したい金額を指定します。宛先省略時は Creator です。 |
| 実行できる状態 | 比較には使える顧客入力が必要です。通常のプレビューでは入力の選択を任せることもできます。 |
| 操作後の結果 | 金額ごとの構築可否・手数料比率を測定します。別の送信操作で署名済みの少額取引を提出できます。 |
| 主な拒否・エラー | 金額が小さすぎるなど、SDK が標準取引を構築できないケースがあります。測定で構築できても、送信や承認は別です。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Customer funding outpoint (optional for single preview)** | 比較に使う顧客側の入力 UTXO です。単発プレビューなら未指定で入力選択を任せられます。 |
| **Devnet recipient (optional, defaults to Creator)** | テストの受取先です。空欄のときは Creator のアドレスを使います。 |
| **Run Minimum Payment Experiment** | 指定入力を使って複数の少額候補を構築し、手数料割合や構築の可否を比較します。 |
| **Payment amount (KAS)** | 支払い候補の金額を KAS で指定します。 |
| **Preview Transaction** | 署名前に入力、宛先、金額、手数料、釣銭を確認する取引候補を作ります。 |
| **Sign and Send Micro Payment** | 確認した少額取引を署名して提出します。 |
