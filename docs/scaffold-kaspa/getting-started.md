# はじめに

[Scaffold を開く（8860）](http://127.0.0.1:8860/scaffold)。[普段使いアプリ](../getting-started.md) が稼働中なら、このアプリの Wallet と Faucet で Counter を試せます。

## Counter を試す

1. Dashboard で Node が Devnet、Indexer が Verified と表示されることを確認します。
2. **Open Wallet** から開発用 Wallet を生成し、**Request Devnet KAS** で 6–9 KAS を用意します。既定の高額のまま払い出す必要はありません。
3. Counter を選び、Initial count を 0 にして **Compile**。**Silverscript and ABI** でソースと成果物を確認します。
4. **Preview Genesis** から Inspector の元本、受取先、手数料、TXID を確認して **Sign Preview → Submit Signed Transaction**。**Refresh** で承認後の outpoint を確認します。
5. Increment amount を 1 として **Preview Increment → Sign Preview → Submit Signed Transaction**。承認後に count 1 と同じ Covenant ID を確認します。
6. **Run Rejection Test** で不正署名や違う後継を選びます。実ノード拒否は画面に表示されます。
7. **Preview Close → Sign Preview → Submit Signed Transaction**。承認後、**Return Test KAS to Faucet** を残高がなくなるまで繰り返します。Relative Timelock は [テンプレートの手順](template-design.md) を参照してください。

アプリが応答しない場合は、接続先がローカル Borsh wRPC であること、ノードと Indexer が稼働していることを確認します。Indexer が一時的に遅れている場合は Refresh で照合します。

## 検証セッションを分ける場合

普段使いの Wallet と隔離したい場合は、リポジトリのルートで次を実行し、新しいブラウザプロファイルで [専用 Scaffold（8850）](http://127.0.0.1:8850/scaffold) を開きます。同じホストの別ポート間では Cookie が共有されます。

```sh
sh scaffold/devtool.sh setup
sh scaffold/devtool.sh dev
sh scaffold/devtool.sh verify
```

専用アプリは Docker Desktop の `kaspa-dapp-verification` に表示されます。[回収後の停止手順](../getting-started.md#検証用アプリの起動と停止) · [アプリから分離できる範囲](../architecture/README.md#scaffold-と-speedrun-の分離範囲)
