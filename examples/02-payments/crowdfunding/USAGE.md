# Crowdfunding の操作手順

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/crowdfunding)
- このガイドの専用起動コマンドを実行した場合 · [サンプル（8790）](http://127.0.0.1:8790/crowdfunding)

既存 kaspa-dev-lab を稼働させます。現在のアプリセッションを維持する場合は別ポートを使います。Faucet はアプリ間で共有するため、払い出しは順に実行します。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8790:8787 --name kaspa-crowdfunding-verification node-connection
```

1. ブラウザでポート8790の Wallet を開き、Creator を生成します。**Payments → Crowdfunding → Generate Participants** を選択します。
2. 各役の **Fund** リンクから、Creator に5 KAS、Alice に35 KAS、Bob に55 KAS、Carol に25 KASを目安に順番に入金します。各入金の承認を待ちます。
3. 名前、目標、DAA 単位の待機幅を指定します。**Compile** でバイトコードを確認し、**Create Campaign** で1 KASの状態 UTXO を作ります。**Refresh** で承認と Campaign ID を確認します。
4. **Act as** で役を選び、**Contribute** を押します。次の拠出前に **Refresh** で承認を確認します。目標100 KASなら、Alice 30、Bob 50、Carol 20 KASを拠出し、Creator を選んで **Claim Funds** で受け取れます。
5. 返金を試す場合は新しいキャンペーンに Alice 30、Bob 50 KASだけ拠出します。必要な役へ Faucet から追加で入金します。**Refresh** で **Expired** を確認したら、Alice と Bob を順に選び、**Refund** と承認確認を行います。未拠出のキャンペーンは Creator の **Cancel Empty Campaign** で閉じられます。
6. **Test Unauthorized Claim** と **Test Invalid Refund** の結果は Verification に表示されます。通常の送信エラーと区別して確認できます。
7. 検証後に各役を選び、**Return Selected Wallet Funds** で残余資金を Faucet に返します。1回で1 UTXO を送るため、承認を待って残高がゼロになるまで繰り返します。

表示される有効期限までブラウザとアプリを維持してください。画面操作のエラー時には Refresh と取引履歴で状態を確認し、ブラウザやアプリを再起動する前に復旧または返金を完了してください。DAA は経過秒数を表す値ではありません。アプリの拠出期限と契約が強制する返金下限の違いは [README](README.md) を参照してください。
