# Crowdfunding の使い方

[画面を開く（8860）](http://127.0.0.1:8860/crowdfunding) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/crowdfunding.md)

- 専用起動コマンドを実行した場合は [検証用画面（8790）](http://127.0.0.1:8790/crowdfunding) を開きます。

検証セッションを分ける場合は、次のコマンドで専用アプリを起動します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-crowdfunding-verification 8790
```

## 操作手順

1. サンプルと同じポートの **Wallet** を開き、Creator を生成します。**Payments → Crowdfunding → Generate Participants** を選択します。
2. 各役の **Fund** リンクから、Creator に5 KAS、Alice に35 KAS、Bob に55 KAS、Carol に25 KASを目安に順番に入金します。各入金の承認を待ちます。
3. 名前、目標、DAA 単位の待機幅を指定します。**Compile** でバイトコードを確認し、**Create Campaign** で1 KASの状態 UTXO を作ります。**Refresh** で承認と Campaign ID を確認します。
4. **Act as** で役を選び、**Contribute** を押します。次の拠出前に **Refresh** で承認を確認します。目標100 KASなら、Alice 30、Bob 50、Carol 20 KASを拠出し、Creator を選んで **Claim Funds** で受け取れます。
5. 返金を試す場合は新しいキャンペーンに Alice 30、Bob 50 KASだけ拠出します。必要な役へ Faucet から追加で入金します。**Refresh** で **Expired** を確認したら、Alice と Bob を順に選び、**Refund** と承認確認を行います。未拠出のキャンペーンは Creator の **Cancel Empty Campaign** で閉じられます。
6. **Test Unauthorized Claim** と **Test Invalid Refund** の結果は Verification に表示されます。通常の送信エラーと区別して確認できます。
7. 検証後に各役を選び、**Return Selected Wallet Funds** で残余資金を Faucet に返します。1回で1 UTXO を送るため、承認を待って残高がゼロになるまで繰り返します。

表示される有効期限までブラウザとアプリを維持してください。画面操作のエラー時には Refresh と取引履歴で状態を確認し、ブラウザやアプリを再起動する前に復旧または返金を完了してください。DAA は経過秒数を表す値ではありません。アプリの拠出期限と契約が強制する返金下限の違いは [README](README.md) を参照してください。

## 画面・仕様・ボタン

![Crowdfunding の初期画面](../../../docs/learning-guide/images/crowdfunding/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 名称・説明、目標額、返金までの DAA 待機、拠出額を指定します。KAS は小数8桁以内です。 |
| 実行できる状態 | 拠出には使用可能な資金、請求には目標達成、返金には現在の個別拠出出力と条件成立が必要です。 |
| 操作後の結果 | 共有集計と個別拠出を更新します。目標達成後の請求、または時間条件成立後の個別返金を行えます。 |
| 主な拒否・エラー | 手数料入力不足や無権限の請求・返金は拒否します。拠出期限の厳密な上限と期限後の競合には制約が残ります。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Campaign name** | 募集を識別する名前を入力します。 |
| **Description (off-chain)** | 募集内容を説明する文です。アプリで管理する表示情報です。 |
| **Goal (KAS)** | 請求経路を使うために必要な募集目標額を KAS で入力します。 |
| **Refund delay from creation (DAA units)** | キャンペーン作成から返金経路を使えるようになるまでの DAA 差を指定します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Campaign** | 目標と返金待機条件を持つ募集を作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Act as** | 拠出・請求・返金などを行う参加者役を選びます。 |
| **Contribution (KAS)** | 参加者がこの募集に拠出する KAS を指定します。 |
| **Contribute** | 指定金額を拠出し、募集の累計と参加者の拠出出力を更新します。 |
| **Claim Funds** | 目標を達成した募集の資金を主催者が請求します。 |
| **Refund** | 返金条件を満たす拠出を元の参加者へ戻します。 |
| **Cancel Empty Campaign** | 拠出前の空の募集を取り消します。 |
| **Return Selected Wallet Funds** | 選んだ役の回収可能なテスト KAS を戻します。 |
| **Test Unauthorized Claim** | 許可されていない募集資金の請求を拒否するか確認します。 |
| **Test Invalid Refund** | 条件や出力を書き換えた返金が拒否されるか確認します。 |
