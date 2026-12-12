# Speedrun Kaspa の使い方

[画面を開く（8787）](http://127.0.0.1:8787/speedrun) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../learning-guide/speedrun.md)

課題一覧は普段使いアプリで確認できます。編集した Starter を実 Devnet で試すときは、以下の手順で学習者用ビルドを起動します。

```mermaid
flowchart LR
    Starter["Starter 展開"] --> Edit["TODO を実装"]
    Edit --> Test["ローカルテスト"]
    Test --> Deploy["学習者ビルドを起動"]
    Deploy --> Devnet["Devnet で照合"]
    Devnet --> Recover["Close・Sweep で返却"]
```

Docker Desktop、同期済みの kaspa-dev-lab Devnet v2.1.0、稼働中の REST／Indexer、既存 Faucet の Docker ボリュームを用意します。Mac の Docker から Borsh wRPC は host.docker.internal:17310、REST は host.docker.internal:8000 を使います。既存インフラの起動手順は [プロジェクトの接続ガイド](../getting-started.md) を参照してください。

リポジトリのルートから実行します。`<新規ディレクトリ>` は手元の未作成パスに置き換えてください。

```sh
sh speedrun/devtool.sh list
sh speedrun/devtool.sh setup
sh speedrun/devtool.sh start /tmp/kaspa-learning
sh speedrun/devtool.sh test /tmp/kaspa-learning
```

初回は TODO に対応するテストが失敗します。[課題手順](../../speedrun/README.md) を読み、生成された `hello.mjs`、`transfer.mjs`、`counter.sil` を編集します。Counter はマーカー内だけを編集します。

```sh
sh speedrun/devtool.sh test /tmp/kaspa-learning
sh speedrun/devtool.sh deploy /tmp/kaspa-learning
sh speedrun/devtool.sh status
```

[Learning Dashboard](http://127.0.0.1:8854/speedrun) を開きます。学習者アプリは Docker Desktop の **kaspa-dapp-verification** に表示されます。[検証アプリの停止手順](../getting-started.md#検証用アプリの起動と停止)

複数人が同じ Mac を使うときは、起動前に `SPEEDRUN_CONTAINER` と `SPEEDRUN_PORT` を別々に設定します。標準以外の Faucet ボリュームは `SPEEDRUN_FAUCET_VOLUME` で指定します。

1. **00** はダッシュボードで実ノードと Indexer を確認します。
2. **01** は Wallet を作り、Faucet から 5 KAS を取得して承認を待ちます。Transfer で画面表示の Faucet アドレスへ 1 KAS を送り、承認後にダッシュボードで `Verified` を確認します。この時点では change を残します。Scaffold で残余を Sweep し、承認後にダッシュボードで `Completed` を確認します。
3. **02** は同じウォレットに 7 KAS を追加し、Scaffold で Compile と ABI を確認します。Genesis で 3 KAS をロックし、承認済み count 0 に対して `Unexpected successor` を試します。Increment の承認後に Verified を確認してから Close し、残余も Sweep します。Completed と残高 0 を確認します。

各送金では Preview → Sign → Submit → Refresh の順に進みます。承認待ちでは同じ操作を再送せず Refresh します。課題 01/02 が Verified になる前に該当 UTXO を使うと、ライブ照合のやり直しが必要です。鍵を持つブラウザとアプリのセッションは全資金を返却するまで維持します。CLI の verify は接続確認で、学習の達成はブラウザの Check Current Session を使います。

接続できない場合は出力の node エラーと indexed エラーを分けて読みます。Docker ホストからポート公開、ネットワーク名、ノード同期、Indexer と REST の稼働順を確認します。別のポートに既存アプリがあるときは、上書きせず新しいコンテナ名とポートを指定します。

[Scaffold と Speedrun の分離範囲](../architecture/README.md#scaffold-と-speedrun-の分離範囲)

## 画面・仕様・ボタン

![Speedrun Kaspa の初期画面](../learning-guide/images/speedrun/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 実践する課題を選び、Check Current Session でブラウザセッションの証跡を確認します。 |
| 実行できる状態 | Hello は接続確認、Transfer と Counter は各実践操作の証跡が必要です。Starter の実装とテスト判定は学習者用ビルドを使います。 |
| 操作後の結果 | 課題の状態、公開 TXID・現在の証跡、案内を表示します。チェック自体は取引を提出しません。 |
| 主な拒否・エラー | 異なるセッション、未承認や不足している証跡では条件を満たしません。実行課題は00〜02で、03以降は教材案です。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Check Current Session** | 同じブラウザセッションの公開証跡を読み、Speedrun の各課題で達成した条件を照合します。 |
| **Start learning** | その課題を「学習開始済み」としてブラウザに記録します。実践画面は Open practice workspace、Starter の手順は Starter instructions、完成例は Completed reference から開きます。Hints を展開するとヒントを確認できます。 |
