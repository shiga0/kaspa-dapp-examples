# Faucet の使い方

[画面を開く（8860）](http://127.0.0.1:8860/faucet) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/faucet.md)

Faucet は既存の専用ウォレットから Devnet のテスト KAS を送ります。受取先のウォレットを先に用意してください。

## ウォレットに入金する

1. [Wallet](../wallet/USAGE.md) でアドレスを生成し、**Request Devnet test KAS** を押します。Faucet を直接開いた場合は **Recipient Devnet address** に受取先を入力します。
2. **Spendable** と **Amount (KAS)** を確認します。既定額は 100 KAS です。送金には配布額に加えて手数料が必要です。
3. **Request KAS** を押し、表示された取引 ID を確認します。
4. **Check acceptance** を押します。**Accepted** が表示されるまで時間をおいて確認します。
5. Wallet の **Check test funds** か [Balance](../balance/USAGE.md) で受取先の spendable が増えたことを確認します。

## テスト KAS はどこから来るか

```mermaid
flowchart LR
    source["運用者の送金、または Faucet 宛ての採掘報酬"]
    pool[("Faucet 専用ウォレットの利用可能 UTXO")]
    app["DApp サーバー：Faucet の鍵で署名"]
    node["Kaspa Devnet ノード：提出・承認"]
    receiver[("指定アドレスの受取 UTXO")]
    source -->|"採掘報酬の場合は成熟後"| pool
    pool -->|"配布額と手数料を賄う入力"| app
    app -->|"wRPC：署名済み取引を提出"| node
    node -->|"承認後に照会できる"| receiver

    classDef service fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    classDef store fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    class app,node service;
    class pool,receiver store;
```

Faucet は専用ウォレットにある KAS を分けて送ります。払い出しの署名と手数料は Faucet 側が負担するため、受取側は公開 Devnet アドレスを指定すれば依頼できます。[Faucet の原資と設定](README.md)

## Request KAS を押すと何が起きるか

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as ブラウザ
    participant A as Faucet API
    participant N as Kaspa ノード
    participant R as REST Indexer
    U->>B: 宛先と金額を入力して Request KAS
    B->>A: POST /api/devnet/faucet
    alt 宛先・金額が不正、または設定の上限超過
        A-->>B: HTTP 400 と理由
    else 入力が有効
        A->>N: Faucet の未承認送信を照会
        alt 前回の送信が残っている
            A-->>B: HTTP 409、前回の承認を先に確認
        else 送信を進められる
            A->>N: Faucet の利用可能な UTXO を照会
            A->>A: 払い出し取引を組み立てて署名
            A->>N: 署名済み取引を提出
            A-->>B: TXID と提出状態
            U->>B: Check acceptance
            B->>A: TXID の承認を照会
            A->>R: 承認候補を照会
            opt 承認候補がある
                A->>N: wRPC で承認ブロックを照合
            end
            A-->>B: 承認状況を表示
        end
    end
```

**Request KAS** は受取を要求する操作で、着金は **Check acceptance** と受取先の残高で確認します。提出結果が不明で TXID が表示された場合も、再依頼する前にその TXID を照会します。[画面の操作処理](../basics.js#L121) · [払い出し API](../wallet/devnet.mjs#L652)

## 入金できないとき

- **Total はあるのに Spendable が少ない** 場合、採掘報酬が未成熟の可能性があります。既存 Devnet の採掘報酬は報酬の DAA score から 1,000 進むと成熟します。
- **直前の送金が処理中** の場合、その取引の承認を先に確認します。
- **専用ウォレットの資金が足りない** 場合は、運用者向けの初回資金供給手順を参照してください。配布額と上限の設定方法もこちらにあります。 [Faucet README](README.md)

## 画面・仕様・ボタン

![Faucet の初期画面](../../../docs/learning-guide/images/faucet/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Devnet 受取アドレスと、設定上限内の正の金額（小数8桁以内）を指定します。未指定なら設定の既定額です。 |
| 実行できる状態 | Faucet がローカル Devnet で有効で、成熟した原資と手数料を供給できること。前回の払い出し中は待ちます。 |
| 操作後の結果 | Faucet が署名・提出し TXID を返します。受取人の残高への反映は承認後に照会します。 |
| 主な拒否・エラー | 上限超過・金額やアドレスの不正は400。処理中や前回送信の Mempool 滞留は409。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Recipient Devnet address** | 受取先の公開 Devnet アドレス（kaspadev:…）を入力します。 |
| **Amount (KAS)** | 送金または払い出しの金額を KAS で入力します。手数料は別に確認します。 |
| **Request KAS** | 公開受取先に指定分のテスト KAS の払い出しを依頼します。 |
| **Check acceptance** | TXID から承認状況を照会します。未反映の場合は送金を再実行せず照会を待ちます。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Faucet address** | テスト KAS を配布する元の公開アドレスです。 |
| **Spendable** | 通常の送金で使用できると判定された金額です。未成熟な採掘報酬や Covenant 付き出力は除かれます。 |
| **Total** | 照会結果の UTXO を合計した金額です。 |
