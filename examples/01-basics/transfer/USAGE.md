# Transfer の使い方

[画面を開く（8860）](http://127.0.0.1:8860/transfer) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/transfer.md)

```mermaid
flowchart LR
    Input["Alice の入力 UTXO"] --> Preview["Preview transfer"]
    Preview --> Sign["Sign"]
    Sign --> Send["Broadcast on Devnet"]
    Send --> Accepted["Check acceptance"]
    Accepted --> Bob["Bob の受取 UTXO"]
    Accepted --> Change["Alice の釣り銭 UTXO"]
```

## 操作手順

1. [Wallet](../wallet/USAGE.md) で Alice と Bob を別のブラウザセッションで作ります。Alice に [Faucet](../faucet/USAGE.md) から入金し、承認を確認します。
2. Alice のウィンドウで **Transfer** を開きます。**From** が Alice であることを確認し、**Recipient Devnet address** に Bob のアドレス、**Amount (KAS)** に例として `10` を入力します。
3. **Preview transfer** を押し、受取先、金額、手数料、釣り銭、入力を確認します。プレビューの有効期間は 2 分です。
4. **Sign** を押し、続いて **Broadcast on Devnet** を押します。表示された取引 ID を控えます。
5. **Check acceptance** で承認を確認します。続いて [Balance](../balance/USAGE.md) と [UTXO Management](../utxo-management/USAGE.md) で Alice の釣り銭と Bob の受取を確認します。

プレビューや署名が成功しても着金はまだ確認できていません。送信応答が不明な場合は、同じ支払いをもう一度作る前に取引 ID を照会してください。金額を変更した場合や入力が他の取引で消費された場合は、プレビューからやり直します。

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
