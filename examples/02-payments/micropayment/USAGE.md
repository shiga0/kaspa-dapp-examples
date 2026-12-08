# Micropayment の使い方

[画面を開く（8860）](http://127.0.0.1:8860/micropayment) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/micropayment.md)

## 操作手順

1. **Payments → Micropayment** で参加者を生成します。Faucet から Customer に入金し、**UTXO Management** で承認済み outpoint を取得します。
2. **Customer funding outpoint** に `TXID:index` を入力し、**Run Minimum Payment Experiment** を押します。8金額の SDK 構築結果を確認します。このボタンは署名送信を実行しません。
3. 単一金額の **Preview Transaction** を実行し、入力・出力と手数料、手数料比率を確認します。Creator 以外へ送るときは有効な Devnet アドレスを指定します。
4. 構築できた少額の **Sign and Send Micro Payment** を押し、**Refresh** で承認を照合します。送信できなかった候補を承認済みと数えないでください。
5. 同じ入力を消費した後は別の outpoint を選びます。多数の小口出力を作る必要はありません。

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
