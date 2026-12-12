# Tipping の使い方

[画面を開く（8860）](http://127.0.0.1:8860/tipping) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/tipping.md)

## 操作手順

1. **Payments → Tipping** で参加者を生成します。Payment で作成済みなら共用できます。
2. Supporter と Customer のアドレスに必要に応じて Faucet で入金します。
3. 送信者を選び、金額のボタンまたは任意の金額を入力します。
4. **Preview Transaction** で Creator 宛の出力と費用を確認し、**Sign and Send Tip** を押します。
5. **Refresh** で TXID・承認と受取総額を確認します。別の送信者を選ぶと独立の開発用アドレスから同じ Creator に支払えます。

## 送信者を変えると何が変わるか

**Sender wallet** を切り替えると、取引に使う入力・署名の鍵・釣り銭の戻り先が変わります。受取先は同じ **Creator** です。下図の金額は既存の Devnet 検証で、2人が別々に送ったときの実測値です。

```mermaid
flowchart LR
    supporter[("Supporter の UTXO")]
    customer[("Customer の UTXO")]
    tipA["Supporter の取引"]
    tipB["Customer の取引"]
    creator["Creator：受取合計 1.5 KAS"]
    supporter -->|"入力を消費"| tipA
    customer -->|"入力を消費"| tipB
    tipA -->|"受取出力：1 KAS"| creator
    tipB -->|"受取出力：0.5 KAS"| creator

    classDef store fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    classDef service fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    class supporter,customer store;
    class tipA,tipB service;
```

この例では Creator に届いた金額を合計しています。手数料は送信者側の入力から支払われ、釣り銭も送信者に戻ります。[2件の TXID、手数料、釣り銭の実測](../../../docs/phase-20-payment-suite-verification.md)

## 金額を選んでから受取総額に反映されるまで

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as Tipping 画面
    participant A as DApp サーバー
    participant N as Kaspa ノード
    participant R as REST Indexer
    U->>B: 送信者と金額を選ぶ
    Note over U,B: 定額ボタンは金額欄を埋める
    U->>B: Preview Transaction
    B->>A: 送信者と金額を渡す
    A->>N: 選んだ送信者の UTXO を照会
    A-->>B: Creator 宛の下書きと手数料・釣り銭
    U->>B: Sign and Send Tip
    B->>A: 下書き ID を送る
    A->>N: 入力を再確認
    A->>A: 選んだ送信者の鍵で署名
    A->>N: 署名済み取引を提出
    A-->>B: 提出結果を返す
    U->>B: Refresh
    B->>A: セッションの履歴を照会
    A->>R: TXID の承認候補を取得
    opt 承認候補がある
        A->>N: ブロックと受取出力を照合
    end
    A-->>B: 承認状況と確認できた受取総額を表示
```

定額ボタンと **Preview Transaction** は送信前の操作です。**Refresh** では過去の送信を照会し、このセッションで承認を確認できた投げ銭を集計します。Creator のアドレスにある全残高を表す値は [Balance](../../01-basics/balance/USAGE.md) で確認できます。[照合と受取額の集計](../payment/suite.mjs#L86)

## 画面・仕様・ボタン

![Tipping の初期画面](../../../docs/learning-guide/images/tipping/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 送信者役と正の KAS 金額を指定します。定額ボタンは金額欄を変更します。 |
| 実行できる状態 | 役を準備し、送信者に手数料込みの資金が必要です。プレビューを作ってから送信します。 |
| 操作後の結果 | Creator 向けの通常 KAS 取引を署名・提出します。承認とこのセッションの投げ銭履歴を確認できます。 |
| 主な拒否・エラー | 残高不足、使えなくなった入力、古いプレビューでは進めません。見積手数料がデモ上限を超える候補は拒否します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Sender wallet** | 投げ銭を送るウォレットを選びます。 |
| **0.01 KAS / 0.1 KAS / 1 KAS** | 選んだ定額を投げ銭の金額欄に入れます。 |
| **Payment amount (KAS)** | 投げ銭の金額を KAS で設定します。定額ボタンで設定した値もここに表示されます。 |
| **Preview Transaction** | 署名前に入力、宛先、金額、手数料、釣銭を確認する取引候補を作ります。 |
| **Sign and Send Tip** | プレビューを選択済み送信者の鍵で署名して Devnet に提出します。 |
