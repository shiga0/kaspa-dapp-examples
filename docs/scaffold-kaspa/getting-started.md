# Scaffold Kaspa の使い方

[画面を開く（8787）](http://127.0.0.1:8787/scaffold) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../learning-guide/scaffold.md)

[普段使いアプリ](../getting-started.md) が稼働中なら、このアプリの Wallet と Faucet で Counter を試せます。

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

## 画面・仕様・ボタン

![Scaffold Kaspa の初期画面](../learning-guide/images/scaffold/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Counter または Relative Timelock と、初期値・増分または DAA 待機を指定します。 |
| 実行できる状態 | 契約操作には開発ウォレットが必要です。更新・終了には現在の未使用出力と費用が必要で、送信は署名後に行います。 |
| 操作後の結果 | Compile、プレビュー、署名、提出を区別して表示します。承認済み Genesis と後継を追い、固定テンプレートの終了・回収を行えます。 |
| 主な拒否・エラー | 古い入力や下書き、契約に合わない後継、Covenant ID 差し替え・元本減額などを拒否します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Starter** | 使用する契約テンプレートを Counter または Relative Timelock から選びます。 |
| **Initial count** | 新しく作る Counter の初期値です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Preview Genesis** | 最初のロック出力を作る取引の下書きを生成します。 |
| **Increment amount** | Counter に渡す増分です。正常経路は1です。 |
| **Preview Increment** | Counter の現在出力を消費して後継を作る取引を確認します。Counter テンプレートを選んだ場合の操作です。 |
| **Preview Close** | 契約を閉じ、資金を戻す下書きを確認します。Relative Timelock では解除条件を満たす必要があります。 |
| **Sign Preview** | 表示中の下書きの内容で署名します。 |
| **Submit Signed Transaction** | 署名済みの下書きを Devnet ノードへ提出します。 |
| **Discard Preview** | 作業中の下書きを破棄します。 |
| **Devnet rejection test** | 不正署名、予期しない後継、Covenant ID 差し替え、元本減額から拒否テストを選びます。 |
| **Run Rejection Test** | 選択した不正候補を検証し、拒否の理由を表示します。 |
| **Return Test KAS to Faucet** | 対象ウォレットから回収可能なテスト KAS を Faucet へ戻します。 |
| **Delay (DAA)** | Relative Timelock を選ぶと Initial count の代わりに現れます。解除に必要な DAA Score の差を指定します。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Node / RPC** | Devnet ID、ノード版、同期状態と DAA Score の表示です。 |
| **REST / Indexer** | REST 側の索引がノードと照合できたかを表示します。 |
| **Wallet / UTXOs** | 使用中の公開アドレス、利用可能な sompi、UTXO 件数を表示します。 |
