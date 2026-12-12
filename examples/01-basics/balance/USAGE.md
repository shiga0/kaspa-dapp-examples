# Balance の使い方

[画面を開く（8787）](http://127.0.0.1:8787/balance) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/balance.md)

ウォレットの残高や送金の着金を、公開アドレスを使って確認する画面です。自分以外の Devnet アドレスも照会できます。

## 操作手順

1. **Devnet address** を確認します。自分のウォレットがある場合はそのアドレスが入ります。別のアドレスを確認する場合は貼り替えます。
2. **Check balance** を押します。
3. **Total**、**Spendable**、**UTXOs** を確認します。送金前後を比べるときは、承認後に同じアドレスをもう一度照会します。

**Total** は照会時点の UTXO の合計、**Spendable** はそこから未成熟の採掘報酬と Covenant 付き出力を除いた額です。Spendable 全額を送れるとは限りません。手数料や、別の保留中取引が使っている入力も考慮します。

Faucet から 100 KAS が着金し、以前の残高が 0 KAS なら、承認後の Total は 100 KAS です。内訳を確認したい場合は [UTXO Management](../utxo-management/USAGE.md) を開きます。

## 残高はどこから来るか

```mermaid
flowchart LR
    browser["ブラウザ：Devnet address と Check balance"]
    subgraph app["DApp サーバー"]
        api["Balance API"]
        sum["UTXO の件数、Total、Spendable を集計"]
        api --> sum
    end
    subgraph lab["ローカル Devnet"]
        node["Kaspa ノード"]
        index[("アドレス別 UTXO Index")]
        node -->|"指定アドレスの未使用出力を検索"| index
    end
    browser -->|"HTTP：公開アドレスを指定"| api
    api -->|"wRPC：未使用出力を照会"| node
    sum -->|"集計結果を JSON で返す"| browser

    classDef client fill:#dbeafe,stroke:#2563eb,color:#172554,stroke-width:2px;
    classDef service fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    classDef store fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    class browser client;
    class api,sum,node service;
    class index store;
```

アプリは、指定アドレスに現在いくつの未使用出力があり、それぞれにいくら入っているかをノードから取得します。公開アドレスでの読み取りなので、自分の Wallet や署名は不要です。[ブラウザの照会処理](../basics.js#L717) · [ノードからの取得と集計](../wallet/devnet.mjs#L243)

## Total と Spendable はなぜ違うのか

次は計算を読むための例です。指定アドレスに通常出力3 KASと、まだ使えない採掘報酬2 KASがあるとします。

```mermaid
flowchart LR
    normal["通常出力：3 KAS"]
    reward["未成熟の採掘報酬：2 KAS"]
    total["Total：5 KAS"]
    spendable["Spendable：3 KAS"]
    count["UTXOs：2件"]
    normal --> total
    reward --> total
    normal --> spendable
    normal --> count
    reward --> count
```

**Total** と **UTXOs** には両方が入ります。**Spendable** は、採掘報酬が十分に成熟したかと Covenant ID の有無で絞った合計です。この例では報酬が成熟すれば、出力が消費されていない限り次の照会で Spendable は5 KASになります。金額は未使用出力が持つ値の合計なので、Spendable から実際にいくら送れるかは Transfer のプレビューで手数料も含めて確認します。[支出可否の判定](../wallet/devnet.mjs#L89)

## 画面・仕様・ボタン

![Balance の初期画面](../../../docs/learning-guide/images/balance/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 公開 Devnet アドレス（kaspadev:…）を指定します。 |
| 実行できる状態 | 接続先の UTXO Index が有効であること。自分のウォレットの生成や入金なしでも公開アドレスを照会できます。 |
| 操作後の結果 | 合計、通常送金に使える金額、UTXO 件数、現在の DAA Score を表示します。未成熟の Coinbase や Covenant 付き出力は利用可能額から除きます。 |
| 主な拒否・エラー | 無効なアドレスは400、UTXO Index が無効なら503です。残高0は正常です。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Devnet address** | 残高や UTXO を調べたい公開アドレス（kaspadev:…）を入力します。 |
| **Check balance** | 指定アドレスの合計残高と利用可能な残高を読み出します。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Total** | 照会結果の UTXO を合計した金額です。 |
| **Spendable** | 通常の送金で使用できると判定された金額です。未成熟な採掘報酬や Covenant 付き出力は除かれます。 |
| **UTXOs** | 照会で見つかった未使用出力数です。 |
| **Virtual DAA score** | ノードが現在見ている仮想状態の DAA Score。時間条件や Coinbase 成熟度を比較する基準です。 |
