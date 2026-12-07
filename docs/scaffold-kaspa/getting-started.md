# はじめに

- ポート 8860 のアプリ · [Scaffold を開く](http://127.0.0.1:8860/scaffold)
- このガイドの専用起動コマンドを実行した場合 · [専用起動の Scaffold を開く](http://127.0.0.1:8850/scaffold)

既存 kaspa-dev-lab の Devnet、Miner、Indexer、REST が動いていることを確認します。このワークスペースはサービスを重複して作りません。

```sh
sh scaffold/devtool.sh setup
sh scaffold/devtool.sh dev
sh scaffold/devtool.sh verify
```

専用のブラウザプロファイルで出力 URL を開きます。Cookie は同じホストの別ポートに共有されるため、他の検証で資金を保持しているプロファイルを使わないでください。

1. Dashboard で Node が Devnet、Indexer が Verified と表示されることを確認します。
2. **Open Wallet** から開発用 Wallet を生成し、**Request Devnet KAS** で 6–9 KAS を用意します。既定の高額のまま払い出す必要はありません。
3. Counter を選び、Initial count を 0 にして **Compile**。**Silverscript and ABI** でソースと成果物を確認します。
4. **Preview Genesis** から Inspector の元本、受取先、手数料、TXID を確認して **Sign Preview → Submit Signed Transaction**。**Refresh** で承認後の outpoint を確認します。
5. Increment amount を 1 として **Preview Increment → Sign Preview → Submit Signed Transaction**。承認後に count 1 と同じ Covenant ID を確認します。
6. **Run Rejection Test** で不正署名や違う後継を選びます。実ノード拒否は画面に表示されます。
7. **Preview Close → Sign Preview → Submit Signed Transaction**。承認後、**Return Test KAS to Faucet** を残高がなくなるまで繰り返します。Timelock を試す場合は後述のガイドを参照してください。

アプリが応答しない場合は、接続先がローカル Borsh wRPC であること、ノードと Indexer が稼働していることを確認します。Indexer が一時的に遅れている場合は Refresh で照合します。
