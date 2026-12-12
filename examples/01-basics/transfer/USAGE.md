# Transfer の使い方

[画面を開く（8860）](http://127.0.0.1:8860/transfer) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/transfer.md)

## 操作手順

1. [Wallet](../wallet/USAGE.md) で Alice と Bob を別のブラウザセッションで作ります。Alice に [Faucet](../faucet/USAGE.md) から入金し、承認を確認します。
2. Alice のウィンドウで **Transfer** を開きます。**From** が Alice であることを確認し、**Recipient Devnet address** に Bob のアドレス、**Amount (KAS)** に例として `10` を入力します。
3. **Preview transfer** を押し、受取先、金額、手数料、釣り銭、入力を確認します。プレビューの有効期間は 2 分です。
4. **Sign** を押し、続いて **Broadcast on Devnet** を押します。表示された取引 ID を控えます。
5. **Check acceptance** で承認を確認します。続いて [Balance](../balance/USAGE.md) と [UTXO Management](../utxo-management/USAGE.md) で Alice の釣り銭と Bob の受取を確認します。

プレビューや署名が成功しても着金はまだ確認できていません。送信応答が不明な場合は、同じ支払いをもう一度作る前に取引 ID を照会してください。金額を変更した場合や入力が他の取引で消費された場合は、プレビューからやり直します。

## ボタンを押すたびに何が起きるか

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as ブラウザ
    participant A as DApp サーバー
    participant N as Kaspa ノード
    participant R as REST Indexer

    U->>B: Preview transfer
    B->>A: 宛先と金額を渡す
    A->>N: 使える UTXO を照会
    A-->>B: 下書きの入力・金額・手数料・釣り銭を表示
    U->>B: Sign
    B->>A: 下書き ID を渡す
    A->>N: 入力がまだ使えるか再確認
    A->>A: ウォレットの鍵で署名
    A-->>B: 署名済みの下書きを返す
    U->>B: Broadcast on Devnet
    B->>A: 署名済みの下書きを指定
    A->>N: 入力を再確認し、取引を提出
    alt ノードの応答で TXID が一致
        A-->>B: submitted と TXID
    else 提出したか確認できない
        A-->>B: 結果不明。控えた TXID を照会
    end
    U->>B: Check acceptance
    B->>A: TXID の承認を照会
    A->>R: 承認候補のブロックを調べる
    opt REST が承認候補を返した
        A->>N: wRPC で承認ブロックを照合
    end
    A-->>B: 承認状況を表示
```

**Preview** は内容確認、**Sign** は支出の承認、**Broadcast** は取引の提出です。着金を確認するときは **Check acceptance** で承認を照会し、続けて受取先の出力を確認します。[署名と提出](../wallet/devnet.mjs#L324) · [REST と wRPC の照合](../../scaffold/lib/client.mjs#L20)

## 入力の 100 KAS はどこへ行くか

既存の Devnet 検証では、Alice が1つの入力から Bob に10 KASを送りました。取引が承認されると、元の入力は使用済みになり、受取分と釣り銭が別々の出力になります。

```mermaid
flowchart LR
    input[("Alice の旧 UTXO：100 KAS")]
    tx["送金取引"]
    payment[("出力 0：Bob の受取 10 KAS")]
    change[("出力 1：Alice の釣り銭 89.997964 KAS")]
    fee["入出力の差：手数料 0.002036 KAS"]
    input -->|"旧出力を丸ごと消費"| tx
    tx --> payment
    tx --> change
    tx -.-> fee

    classDef output fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    classDef processing fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    class input,payment,change output;
    class tx processing;
```

受取と釣り銭は同じ送金 TXID を持ち、出力番号で区別します。手数料は入力の合計から出力の合計を引いた差額です。[実測の TXID と検証記録](../../../docs/phase-1-verification.md)

## コードを読む順番

[画面のボタン](index.html#L21) → [ブラウザの Preview・Sign・送信処理](../basics.js#L735) → [API の振り分け](../wallet/devnet.mjs#L710) → [SDK を使う取引プレビュー](../wallet/devnet.mjs#L268)。

## 画面・仕様・ボタン

![Transfer の初期画面](../../../docs/learning-guide/images/transfer/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 自分とは異なる Devnet 受取先と正の KAS 金額（小数8桁以内）。必要なら入力 outpoint を指定します。 |
| 実行できる状態 | Devnet ウォレットと手数料を含めて足りる利用可能 UTXO が必要です。プレビューは2分で失効し、送信にはその下書きへの署名が必要です。 |
| 操作後の結果 | プレビューで宛先・入力・手数料・釣銭を確認し、署名済み取引を提出します。承認は TXID で別に照会します。 |
| 主な拒否・エラー | 形式不正は400。期限切れ・未署名・入力の消費・残高不足は409。送信結果が不明なら TXID を先に照会します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Recipient Devnet address** | 受取先の公開 Devnet アドレス（kaspadev:…）を入力します。 |
| **Amount (KAS)** | 送金または払い出しの金額を KAS で入力します。手数料は別に確認します。 |
| **Preview transfer** | 指定した宛先と金額で、入力、釣銭、手数料を含む下書きを作ります。 |
| **Sign** | 現在の下書きに送信元ウォレットの鍵で署名します。 |
| **Broadcast on Devnet** | 署名済み取引をローカル Devnet に提出します。送信後に承認を照会します。 |
| **Transaction ID** | 調べたい取引の TXID を入力します。64桁の16進表記です。 |
| **Check acceptance** | TXID から承認状況を照会します。未反映の場合は送金を再実行せず照会を待ちます。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Recipient** | 署名前の下書きに確定した公開受取先です。 |
| **Amount** | 署名前の下書きで受取先へ渡す KAS です。 |
| **Fee** | 取引の入力合計から出力合計を引いた手数料です。 |
| **Change** | 受取額と手数料を除いて送信元へ戻す釣銭です。 |
| **Inputs** | 取引が消費する候補の出力を outpoint で示します。 |
