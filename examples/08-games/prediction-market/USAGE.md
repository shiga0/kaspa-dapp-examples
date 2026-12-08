# Prediction Market の使い方

[画面を開く（8860）](http://127.0.0.1:8860/prediction-market) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/prediction-market.md)

## 操作手順

1. **Games → Prediction Market** で **Generate Participants** を押します。Owner に Feed 1 KAS、Market 3 KAS とそれぞれの手数料を上回るテスト資金を用意します。Executor にも別途手数料用の UTXO を用意します。
2. Round 1 の模擬価格を入力し **Initialize Oracle Round 1** を押します。例えば `4000000` は 0.04 USD です。承認後に **Create Market** を押します。
3. Alice と Bob を選び、それぞれ1回だけ **Register Prediction** を押します。両方が承認されたら **Close Registration** を押します。
4. `5000000` などの Round 2 価格を選び、**Publish as Two Mock Publishers** を押します。承認後に **Resolve With Oracle** を押します。0.05 以上で YES が確定します。
5. **Recover Principal**、**Close Oracle** の順に行い、その後 **Return to Faucet** で資金を返します。未確定の Market は最新 UTXO の待機下限後に回収できます。各操作後は必要に応じて **Refresh** で承認を確認してください。

## 画面・仕様・ボタン

![Prediction Market の初期画面](../../../docs/learning-guide/images/prediction-market/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 模擬 Oracle 価格を1 USD＝1億単位で入力し、参加者と予測内容を指定します。 |
| 実行できる状態 | 予測は登録中の市場を対象にします。結果確定では受付を締め、条件に合う正規 Oracle の報告が必要です。 |
| 操作後の結果 | 賭け金なしの予測を記録し、模擬 Oracle の結果で市場を終了・精算します。 |
| 主な拒否・エラー | 古い状態、未承認の前回更新、模擬 Oracle の不一致、費用不足では進めません。現実の価格の正しさは検証対象外です。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Mock price in units of 10⁻⁸ USD** | 模擬 Oracle の価格を1 USD＝1億単位の整数で入力します。 |
| **Initialize Oracle Round 1** | 市場が参照する模擬 Oracle の最初のラウンドを作ります。 |
| **Publish as Two Mock Publishers** | 2人の模擬発行者による承認で価格を公開します。 |
| **Close Oracle** | 模擬価格系列を終了し、ロック資金を回収します。 |
| **Create Market** | 予測を登録する市場出力を作ります。 |
| **Participant** | 登録、コミット、開示などを行う参加者を選びます。 |
| **Prediction** | 参加者が市場に登録する予測内容を選びます。 |
| **Register Prediction** | 選択した参加者の予測を市場に登録します。 |
| **Close Registration** | 新規参加の受付を閉じ、次の段階へ進めます。 |
| **Resolve With Oracle** | 正規の模擬 Oracle が公開した価格を使って結果を確定します。 |
| **Recover Principal** | 終了後に市場へロックしていた元本を回収します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
