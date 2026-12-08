# Native Token の使い方

[画面を開く（8860）](http://127.0.0.1:8860/token) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/token.md)

- 専用起動コマンドを実行した場合は [検証用画面（8792）](http://127.0.0.1:8792/token) を開きます。

検証セッションを分ける場合は、次のコマンドで専用アプリを起動します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-token-verification 8792
```

## 操作手順

1. サンプルと同じポートの **Wallet** で Issuer を作成します。**Assets → Native Token → Generate Participants** で Alice と Bob の鍵を作ります。
2. 各役の **Fund** リンクから6 KASずつを目安に順番に受け取り、承認を待ちます。
3. **Compile → Deploy Token → Initial Mint** を実行します。**Refresh** で承認、Covenant ID、Issuer の1,000 KETを確認します。
4. Issuer の出力を選び、Recipient を Alice、Quantity を1000にして **Transfer Token**。次に Alice の出力から Bob に400 KETを送ります。Alice 600、Bob 400 KETを確認します。各取引後に **Refresh** で承認を確認してください。
5. Bob の400 KET出力を選び、Quantity を100にして **Split Token**。生成された100と300 KETの出力を両方選び、Recipient を Bob にして **Merge Token**。
6. Bob から Alice に400 KETを移し、Alice の600と400 KETの出力を両方選択し、Recipient を Alice にして **Merge Token**。1,000 KETの出力を確認します。
7. 異常系ボタンで無効な署名、数量の水増し、Covenant ID の差し替えに対するノードの応答を確認できます。
8. Recipient 欄で役を選び、**Return Selected Wallet KAS** で通常の KAS を1 UTXOずつ Faucet に返します。トークン UTXO の1 KASは保持されます。再起動・セッション期限の前に返却を終えてください。

Transfer の数量が入力より小さい場合は、受取人宛てと元の所有者のお釣りの2出力になります。Split の両出力は元の所有者が保持します。

## 画面・仕様・ボタン

![Native Token の初期画面](../../../docs/learning-guide/images/token/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 移転・分割・結合の入力 outpoint、受取役、KET 数量を指定します。数量欄は1〜1,000の整数です。 |
| 実行できる状態 | 発行を完了した同一系列の出力、所有者の承認、手数料用 KAS が必要です。結合では別々の入力を選びます。 |
| 操作後の結果 | 固定供給1,000 KET を発行し、総数量を保ちながら移転、分割、結合します。 |
| 主な拒否・エラー | 出力不足、他人の入力、増量・不正発行、Covenant ID の差し替えは成立しません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Deploy Token** | 指定資産の発行用 Covenant を準備します。 |
| **Initial Mint** | 初期発行を実行して固定供給のトークン出力を作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Token input** | 移転・分割・結合に使う未使用のトークン出力を選びます。 |
| **Second input for merge** | 結合に使う2件目の同じ系譜のトークン出力を選びます。 |
| **Recipient** | トークンを受け取る役を選びます。資金返却操作では返却元の役にも使います。 |
| **Quantity (KET)** | 移転または分割する数量を KET の整数で指定します。 |
| **Transfer Token** | 選択したトークンを指定先に移します。 |
| **Split Token** | 入力のトークンを指定数量と残りの出力へ分けます。 |
| **Merge Token** | 選択した2つのトークン入力を一つにまとめます。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Test Unauthorized Transfer** | 所有権を持たない署名者による譲渡を拒否するか確認します。 |
| **Test Invalid Mint** | 発行条件に反する候補を拒否するか確認します。 |
| **Test Changed Covenant ID** | 異なる Covenant ID に置き換えた出力が拒否されるか確認します。 |

Carol の資金を使う原子的交換は [Asset Composability](../../../docs/learning-guide/asset-composability.md) の画面で操作します。
