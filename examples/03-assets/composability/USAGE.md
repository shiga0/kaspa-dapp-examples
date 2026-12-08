# Asset Composability の使い方

[画面を開く（8860）](http://127.0.0.1:8860/asset-composability) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/asset-composability.md)

## 操作手順

1. ローカル Devnet の **Wallet** を作成し、**Assets → Asset Composability** を開きます。**Generate Participants** で Issuer、Alice、Bob、Carol のアドレスを確認します。
2. 例では Faucet で Issuer に5 KAS、Alice と Bob に各3 KAS、Carol に **2.08 KAS と3 KASを別々の払い出し**で取得します。2.08 KAS は交換用、3 KAS は後続移転の費用用です。承認まで待ちます。
3. **Deploy Token → Initial Mint** で1,000 KCT を発行します。**Refresh** で genesis と Asset ID を控えます。
4. **Transfer Token** で Issuer から Alice に600 KCT、Alice から Bob に200 KCT を送ります。Bob の出力を **Split Token** で100 KCTずつに分割します。各段階で承認後に次の新しい outpoint を選びます。
5. Bob の100 KCT と、Carol の2.08 KAS の入力を選びます。**Test Invalid Settlement** で署名後の受取先／額の改変が拒否されることを確認できます。**Settle Atomic Swap** は Carol に100 KCT、Bob に2 KASを一取引で支払います。
6. Carol の100 KCT を Alice へ通常移転し、Alice の400 KCTと結合します。最終結果は Issuer 400・Alice 500・Bob 100・Carol 0 KCT です。
7. **Return Selected Wallet KAS** で通常 KAS を Faucet へ返却します。通常出力が複数ある場合は承認ごとに繰り返します。Token 出力は各1 KASを保持します。

検証中はアプリを再起動しないでください。セッションを失うと一時鍵と履歴が使えなくなります。

## 画面・仕様・ボタン

![Asset Composability の初期画面](../../../docs/learning-guide/images/asset-composability/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 移転等に使う資産出力と、交換の場合は Carol の所定金額の KAS 出力を選びます。 |
| 実行できる状態 | 発行済みの同じ資産系列を使います。交換には有効な所有者と費用を含む利用可能入力が必要です。 |
| 操作後の結果 | 同じ資産系列で通常の移転・分割・結合と KAS との原子的な交換を試せます。 |
| 主な拒否・エラー | 代金や宛先の署名後改変、数量減少、系譜の変更を拒否します。Orderbook・AMM・Marketplace との共通化は研究範囲です。 |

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
| **Recipient** | トークンの移転先を選びます。資金返却操作では返却元の役にも使います。 |
| **Quantity (KET)** | 移転または分割する数量を KET の整数で指定します。 |
| **Transfer Token** | 選択したトークンを指定先に移します。 |
| **Split Token** | 入力のトークンを指定数量と残りの出力へ分けます。 |
| **Merge Token** | 選択した2つのトークン入力を一つにまとめます。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Carol’s exact funding output** | Carol が交換代金に使う所定金額の KAS 出力を選びます。 |
| **Settle Atomic Swap** | 選択したトークンと Carol の資金を原子的に同じ取引で交換します。 |
| **Signed payment mutation** | 署名後に宛先または金額を変える試験を選びます。 |
| **Test Invalid Settlement** | 署名済み決済の条件を変えた取引の拒否を確認します。 |
| **Test Token Decrease** | 資産量の不正な減少を拒否するか確認します。 |
| **Test Unauthorized Transfer** | 所有権を持たない署名者による譲渡を拒否するか確認します。 |
| **Test Invalid Mint** | 発行条件に反する候補を拒否するか確認します。 |
| **Test Changed Covenant ID** | 異なる Covenant ID に置き換えた出力が拒否されるか確認します。 |
