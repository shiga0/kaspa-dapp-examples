# Native Atomic Swap の使い方

[画面を開く（8787）](http://127.0.0.1:8787/atomic-swap) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/atomic-swap.md)

- 専用起動コマンドを実行した場合は [検証用画面（8800）](http://127.0.0.1:8800/atomic-swap) を開きます。

検証セッションを分ける場合は、次のコマンドで専用アプリを起動します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-swap-verification 8800
```

## 1 件の取引で何が動くか

**100 KET for 50 KAS** を Bob と実行した場合です。図の UTXO は、次の取引で入力として使える未使用の出力です。

```mermaid
flowchart TB
    subgraph before["交換前の UTXO"]
        ketIn["Alice：100 KET のトークン UTXO"]
        kasIn["Bob：代金と手数料を賄う KAS UTXO"]
    end
    ketIn --> tx["Alice と Bob が署名した 1 件の取引"]
    kasIn --> tx
    tx --> check{"Devnet の検証を通過？"}
    check -->|承認| ketOut["Bob：100 KET の新しいトークン UTXO"]
    check -->|承認| kasOut["Alice：50 KAS の新しい UTXO"]
    check -->|承認かつお釣りあり| change["Bob：手数料を差し引いたお釣り"]
    check -->|拒否| rejected["この取引による資産移動は発生しない"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef output fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    classDef decision fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef failure fill:#ffe4e6,stroke:#e11d48,color:#881337
    class ketIn,kasIn input
    class ketOut,kasOut,change output
    class check decision
    class rejected failure
```

両方の受取先を同じ取引に入れるので、交換は一緒に成立します。**100 KET for 200 KEU** では、Bob の 200 KEU の UTXO も入力に加え、Alice に 200 KEU を引き渡します。この場合も Bob の KAS 入力で手数料を賄います。

## 操作手順

1. サンプルと同じポートの **Wallet** で Issuer を作り、**DeFi → Native Atomic Swap → Generate Participants** を開きます。
2. **Fund** リンクから、Issuer に数 KAS、Bob に50 KASと手数料を賄える額を順に入金します。
3. KET を選び **Deploy Token → Refresh → Distribute Token**。もう一度 Refresh して Alice の100 KETを確認します。
4. **100 KET for 50 KAS → Create Swap → Preview Swap**。入力、宛先、金額、手数料を確認し、**Sign as Alice → Sign as Bob → Execute Swap**。**Verify Swap** で決済を確認します。
5. Token/Token の例は Alice 向けに KET を再分配し、KEU を発行して Bob へ200 KEUを分配します。**100 KET for 200 KEU** を選び、同じ署名と送信手順を実施します。
6. 終了時は役を選び、**Return Selected Wallet KAS** で通常 KAS を1 UTXOずつ Faucet へ戻します。Token 出力の1 KASは保持されます。

検証ランナーと Chrome は別プロセスです。再開時は同じブラウザ、アプリ、公開ジャーナルを使います。不明な TXID の送信や Faucet 払い出しは公開履歴で照合してから再開します。

## 下書きから承認確認まで

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: Create Swap
    UI->>App: POST /api/swap/plan
    App->>Node: 使用できる UTXO と手数料の見積もりを取得
    App-->>UI: 交換案の TXID・入力・出力・手数料
    Learner->>UI: Preview Swap
    UI->>UI: 下書き欄へ移動
    Learner->>UI: Sign as Alice
    UI->>App: POST /api/swap/sigalice
    Learner->>UI: Sign as Bob（KET/KAS では Carol も選択可）
    UI->>App: POST /api/swap/signbob
    Note over UI,App: 同じ下書きに対する署名を集める
    Learner->>UI: Execute Swap
    UI->>App: POST /api/swap/execute
    alt 入力が変わった、または署名が不足
        App-->>UI: 提出前に拒否
    else 同じ下書きに双方の署名あり
        App->>Node: 署名を付けて取引を提出
        Node-->>App: 提出結果
        App-->>UI: 送信結果を表示
        Learner->>UI: Verify Swap
        UI->>App: GET /api/swap/verify
        Note over App,Node: 承認状態と現在の UTXO を照合
        App-->>UI: 履歴と UTXO を更新
    end
```

**Preview Swap** で Alice への対価、相手への KET、手数料を確認します。**Verify Swap** では履歴が承認済みになったことと、元のトークン UTXO が消費され、受取側に新しい UTXO が表示されることを確認します。

## 画面・仕様・ボタン

![Atomic Swap の初期画面](../../../docs/learning-guide/images/atomic-swap/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | KET/KAS または KET/KEU、交換相手、対象取引を選択します。交換比率は画面の固定デモ条件です。 |
| 実行できる状態 | 双方の必要な資産出力と費用があり、同じ下書きに Alice と相手の署名がそろうこと。 |
| 操作後の結果 | 双方の受取を同一 Devnet の1取引で成立させ、入力と後継、承認を照合できます。 |
| 主な拒否・エラー | 資金不足、署名不足、既に使用された出力、拘束した対価や宛先の改変では成立しません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Token** | 発行・分配するデモ資産を選びます。 |
| **Deploy Token** | 指定資産の発行用 Covenant を準備します。 |
| **Distribute Token** | 交換に必要なトークンをデモ参加者へ分配します。 |
| **Exchange** | KET/KAS または KET/KEU の交換ペアを選びます。 |
| **Taker or wallet to return KAS** | 交換に応じる役、または Faucet に KAS を戻すウォレットを選びます。 |
| **Create Swap** | 参加者と交換ペアを使って双方の入出力を含む交換案を作ります。 |
| **Preview Swap** | 作成済みの下書き欄へ移動して、入出力、対価、手数料を確認します。 |
| **Sign as Alice** | Alice の鍵で現在の案に署名します。 |
| **Sign as Bob / Sign as Carol** | 交換相手に選んだ Bob または Carol の鍵で下書きに署名します。 |
| **Execute Swap** | 画面で確認した条件で交換取引を提出します。 |
| **Verify Swap** | 交換取引の公開データと承認結果を照合します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Invalid swap** | 対価省略や出力改変などの交換テストを選択します。 |
| **Test Invalid Swap** | 不正な交換候補の拒否を確認します。 |
