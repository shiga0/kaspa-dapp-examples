# Native Oracle の使い方

[画面を開く（8860）](http://127.0.0.1:8860/oracle) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/oracle.md)

## 操作手順

1. 既存のローカル Devnet とアプリを起動し、Wallet で一時ウォレットを作ります。DeFi の **Native Oracle** を開き、**Generate Participants** を押します。
2. **Fund aggregator** から開発用 KAS を取得します。1 KAS の Feed と 1 KAS の支払いを一つずつ試す場合は、手数料の余裕を含め 5 KAS を用意します。
3. Publisher A に 5000000、B に 5100000、C に 20000000 を入力します。それぞれで同じ **Report round** を指定し、**Sign Report** を押します。**Verify Signed Report** で個別に確認し、**Verify Reports and Calculate Median** で 0.05100000 USD を確認します。
4. 5000000 を入力し、**Initialize Feed** を押します。承認後 **Refresh** で Round 1 と 1 KAS の Oracle UTXO を確認します。
5. **Maximum price** に 4000000、**Minimum Oracle round** に 2 を指定して **Lock 1 KAS for Payment** を押します。承認後、価格条件が未成立と表示されます。
6. 3900000 を入力し、公開を承認する2役を選んで **Publish Price** を押します。承認後に **Refresh** して Round 2 を確認します。支払いを選び、**Execute Conditional Payment** を押します。
7. 承認後に Consumer への全額着金と、Oracle UTXO が新しい outpoint に移り価格とラウンドが維持されたことを Transaction Inspector で確認します。
8. 残る支払いは **Refund Payment** で回収し、**Close Feed** で Oracle の元本を回収します。Aggregator と Consumer の通常 KAS を **Return KAS to Faucet** から返却します。承認を待ってからセッションを終了します。

取引ごとに TXID と承認を確認してから次に進みます。アプリ再起動で一時鍵が失われます。価格は模擬データで、Consumer の最低ラウンドは観測時刻の期限上限に相当しません。

価格更新の結果が HTTP 502 などで不明な場合は、**Refresh** で現在のラウンドと outpoint、履歴の TXID を照合します。更新を自動で再送せず、試験を終了する場合は未決済の支払いを Refund してから Feed を閉じます。

## 画面・仕様・ボタン

![Native Oracle の初期画面](../../../docs/learning-guide/images/oracle/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 発行者、1億倍した整数価格、報告ラウンド、公開時の承認者ペアを指定します。条件付き支払いは価格上限と最小ラウンドも指定します。 |
| 実行できる状態 | 価格公開には正規 feed の未使用出力と固定3人中2人の承認が必要です。消費側は認証済みの feed を参照します。 |
| 操作後の結果 | 署名済み報告を照合して中央値を確認し、価格系列を更新します。条件一致時に支払う経路と返金経路があります。 |
| 主な拒否・エラー | 承認不足、系列の不一致、価格やラウンドの条件不成立では実行できません。厳密な鮮度上限は実装済み範囲に含みません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Publisher** | 価格レポートに署名する発行者を選びます。 |
| **Price (scale 100,000,000)** | 価格を1億倍した整数で入力します。 |
| **Report round** | 価格の報告回を指定します。異なる回の署名は同じ集計に混ぜません。 |
| **Create Price Message** | 価格とラウンドを含む署名前のメッセージを作ります。 |
| **Sign Report** | 選択した発行者でその価格メッセージに署名します。 |
| **Verify Signed Report** | 保存したレポートと発行者の署名を照合します。 |
| **Verify Reports and Calculate Median** | 有効な報告を確認し、対象ラウンドの価格の中央値を求めます。 |
| **Publish approvals** | 価格更新を承認する発行者を選びます。 |
| **Initialize Feed · lock 1 KAS** | 1 KAS をロックして価格系列の初期出力を作ります。 |
| **Publish Price** | 必要な承認を使って価格を後継の feed 出力に反映します。 |
| **Close Feed** | 価格系列を終了してロックした資金を回収します。 |
| **Maximum price (scale 100,000,000)** | 条件付き支払いを許可する価格の上限を1億倍の整数で入力します。 |
| **Minimum Oracle round** | 条件付き支払いに使える最小の価格報告回を入力します。 |
| **Lock 1 KAS for Payment** | 価格条件を満たした場合に支払う1 KAS をロックします。 |
| **Active payment** | 決済または返金する未使用の支払い出力を選びます。 |
| **Execute Conditional Payment** | 正規の feed と価格条件を確認して支払いを実行します。 |
| **Refund Payment** | 返金経路で、選んだ支払いにロックした KAS を戻します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return KAS to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
