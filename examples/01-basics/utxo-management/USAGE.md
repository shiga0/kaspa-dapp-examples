# UTXO Management の使い方

[画面を開く（8860）](http://127.0.0.1:8860/utxo-management) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/utxo-management.md)

UTXO は未使用の取引出力です。残高を構成する出力を一つずつ確認でき、自分のウォレットでは使う入力を選べます。

## 操作手順

1. **Devnet address** に対象アドレスを入力し、**Check utxo management** を押します。
2. 各行の **Outpoint**（取引 ID と出力番号）、**KAS**、**DAA score**、**Status** を確認します。結果が複数ページある場合は **Previous** / **Next** で移動します。
3. 自分の **Spendable** な出力を指定する場合は **Use input** を押します。選んだ outpoint が表示された [Transfer](../transfer/USAGE.md) が開きます。
4. 送金後はアドレスを再照会し、使った outpoint が消え、釣り銭や受取分が新しい outpoint として現れたことを確認します。

**Coinbase · … DAA remaining** は未成熟の採掘報酬、**Covenant** は制約付きの出力です。指定した入力一つで金額と手数料を賄えない場合は、金額を減らすか、トップページから Transfer を開き直して自動選択を使います。

## 画面・仕様・ボタン

![UTXO Management の初期画面](../../../docs/learning-guide/images/utxo-management/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Devnet アドレスとページ番号を指定します。ページは1からで、1ページは最大100件です。 |
| 実行できる状態 | UTXO Index が有効であること。Use input は自分のウォレットの利用可能な出力で表示されます。 |
| 操作後の結果 | outpoint、金額、DAA、利用可否を表示します。Use input は選択した outpoint を Transfer に引き継ぎます。 |
| 主な拒否・エラー | 不正なアドレスやページ番号は400。照会後に別取引で使われた出力は、送金時の再照会で利用できなくなります。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Devnet address** | 残高や UTXO を調べたい公開アドレス（kaspadev:…）を入力します。 |
| **Check utxo management** | 指定アドレスの未使用出力を取得して、outpoint、金額、成熟度を一覧にします。 |
| **Previous** | UTXO 一覧を前のページに戻します。 |
| **Next** | UTXO 一覧を次のページに進めます。 |
| **Use input** | 対象 outpoint を入力候補として引き継ぎ、Transfer 画面へ移動します。送金はまだ行いません。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Total** | 照会結果の UTXO を合計した金額です。 |
| **Spendable** | 通常の送金で使用できると判定された金額です。未成熟な採掘報酬や Covenant 付き出力は除かれます。 |
| **UTXOs** | 照会で見つかった未使用出力数です。 |
| **Virtual DAA score** | ノードが現在見ている仮想状態の DAA Score。時間条件や Coinbase 成熟度を比較する基準です。 |
| **Outpoint** | 出力を特定する元の TXID と出力番号の組です。 |
| **KAS** | 1件の出力の金額を KAS で表示します。 |
| **DAA score** | その出力に記録されたブロックの DAA Score です。 |
| **Status** | 利用可能なら Spendable、未成熟な Coinbase なら残り DAA、Covenant 付きならその ID を表示します。 |
| **Action** | 自分の利用可能な出力を選んだ場合に Use input で Transfer へ移れます。 |
