# Native Orderbook の使い方

[画面を開く（8787）](http://127.0.0.1:8787/orderbook) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/orderbook.md)

- 専用起動コマンドを実行した場合は [検証用画面（8802）](http://127.0.0.1:8802/orderbook) を開きます。

検証セッションを分ける場合は、次のコマンドで専用アプリを起動します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-orderbook-verification 8802
```

## 部分約定で何が変わるか

Alice が **100 KET を 1 KET あたり 0.5 KAS** で出品し、Bob が **30 KET** を買う例です。注文 UTXO は、売り条件付きで KET を保管する取引出力です。

```mermaid
flowchart TB
    token["Alice：100 KET のトークン UTXO"] -->|Place Sell Order| order["売り注文 UTXO：100 KET × 0.5 KAS"]
    order --> fill["30 KET の部分約定"]
    payment["Bob：代金や費用に使う KAS 入力"] --> fill
    fill --> buyer["Bob：30 KET の受取 UTXO"]
    fill --> seller["Alice：代金 15 KAS の受取 UTXO"]
    fill --> next["後継の売り注文 UTXO：70 KET × 0.5 KAS"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef order fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef output fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class token,payment input
    class order,next order
    class buyer,seller output
```

約定すると元の100 KETの注文は消費されます。続けて買うときは、板から **新しい outpoint**（TXID と出力番号で特定する出力）を選びます。全量を買う場合は後継注文が作られず、**Cancel Order** を使う場合は未約定の KET が売り手に戻ります。図では代金と注文残量に絞り、担保、手数料、お釣りの内訳は画面で確認します。

## 操作手順

1. サンプルと同じポートの **Wallet** で Issuer を作り、**DeFi → Native Orderbook → Generate Participants** を開きます。
2. **Fund** リンクから Issuer と Alice に各5 KAS、Bob に50 KASと手数料を賄える額を順番に払い出します。複数回の部分約定では、追加担保も必要です。
3. **Issue 1,000 KET** を押します。承認後、Issuer 出力と Alice を選び、数量100で **Distribute KET**。
4. Alice の出力を選び、Limit price に0.5を入れて **Place Sell Order**。**Verify Order** と板で現行 outpoint を確認します。出品数量は選んだ Token UTXO の全量です。
5. Bob を選び、数量100なら **Fill Sell Order** で全量約定します。数量30なら15 KASで約定し、後継注文を選んで次の約定を行えます。未約定残は **Cancel Order** で Maker に戻せます。
6. **Test Invalid Order** で過少支払いなどを検査します。終了前に未約定注文を取り消し、各役の通常 KAS を **Return Selected Wallet KAS** で順に返却します。

検証ランナーは Chrome と独立しています。再開時は同じプロファイル、アプリ、公開ジャーナルを使います。送信結果が不明な操作は公開情報と照合してから再開してください。

## 出品から約定確認まで

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: Alice の 100 KET と指値 0.5 を選び Place Sell Order
    UI->>App: POST /api/orderbook/place
    App->>Node: 売り注文を作る取引を提出
    Learner->>UI: Verify Order
    UI->>App: GET /api/orderbook/verify
    Note over App,Node: 承認状態と現在の注文 UTXO を照合
    App-->>UI: 使用できる注文を板に表示
    Learner->>UI: 注文・Bob・数量 30 を選び Fill Sell Order
    UI->>App: POST /api/orderbook/fill
    App->>Node: 選んだ注文 UTXO と買い手の資金を照会
    alt 注文が使用済み、または資金不足
        App-->>UI: 約定できない理由を表示
    else 注文と資金を確認
        App->>Node: 代金・受取トークン・残注文を含む取引を提出
        Node-->>App: 提出結果
        App-->>UI: 提出結果を返す
        Learner->>UI: Verify Order
        UI->>App: GET /api/orderbook/verify
        Note over App,Node: 承認と新旧の注文 UTXO を照合
        App-->>UI: 承認状態と 70 KET の後継注文を表示
    end
```

## 売りを指定した買い注文

1. 既存の手順で売り注文を作成します。画面上部で対象の売り UTXO と、売り手とは別の買い手を選びます。
2. 買い手に売値の総額＋1.1 KAS（さらに登録手数料）を用意し、**Lock Buy Order** を押します。価格と数量は選択した売り出力の全残量に固定されます。
3. **Refresh** で承認を待ち、**Buy order** で選択して金額・費用を確認します。**Execute Match** で両注文を消費します。
4. 売りが先に取消・部分約定された場合は **Cancel Buy Order** で買い手にロック全額を返します。返却費用0.1 KASは買い手の通常 UTXO で負担します。
5. フィルターは現在のセッションにある注文を対象にします。履歴で承認状態と TXID を確認してください。

## 画面・仕様・ボタン

![Orderbook の初期画面](../../../docs/learning-guide/images/orderbook/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | トークン・注文出力、参加者、数量、1 KET 当たりの指値を指定します。売値は1 sompi〜100 KASです。 |
| 実行できる状態 | 売りには保有トークン、約定には未使用の注文と代金、取消には所有者の権限が必要です。固定 Buy は特定の売り出力を対象にします。 |
| 操作後の結果 | 全量約定または一部約定を行い、部分約定で残余注文を生成します。固定 Buy の約定・取消も扱います。 |
| 主な拒否・エラー | 価格範囲外は400。代金不足、古い出力、条件に合わない約定を拒否します。汎用の買い板と価格時間優先は提供していません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Issue 1,000 KET** | 注文に使う1,000 KET を発行します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Token or order UTXO** | 分配するトークン、または約定・取消する注文出力を選びます。 |
| **Recipient, taker or wallet for KAS return** | 分配先、注文の買い手、または回収するウォレットを選びます。 |
| **Limit price (KAS/KET)** | 1 KET 当たりの売値を KAS で入力します。 |
| **Quantity to distribute or fill** | 分配または部分約定に使う KET 数量を指定します。 |
| **Distribute KET** | 発行済み KET を選んだ参加者へ分配します。 |
| **Place Sell Order** | トークンを売り注文の条件でロックします。 |
| **Fill Sell Order** | 指定数量を購入します。部分約定なら残量の注文が後継として作られます。 |
| **Cancel Order** | 売り手として未約定分を回収します。 |
| **Verify Order** | 注文に関係する取引の承認と出力を確認します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Invalid transaction** | 不正な注文・約定候補の種類を選びます。 |
| **Test Invalid Order** | 選択した候補が拒否される理由を確認します。 |
| **Lock Buy Order** | 対象の売り注文を指定した買い注文に KAS をロックします。 |
| **Execute Match** | 選択した売りと買いの出力を同じ取引で決済します。 |
| **Cancel Buy Order** | 買い注文を取り消し、ロックしていた KAS を回収します。 |
| **Buy order** | 約定・取消の対象とする買い注文を選びます。 |
| **Filter live orders by outpoint or role** | 表示中の注文を outpoint または参加者名で絞り込みます。 |
