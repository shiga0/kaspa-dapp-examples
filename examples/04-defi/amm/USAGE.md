# Native AMM の使い方

[Native AMM を開く（8787）](http://127.0.0.1:8787/amm) · [Advanced Native AMM を開く（8787）](http://127.0.0.1:8787/advanced-amm) · [画面・仕様・ボタン](#画面仕様ボタン)

- 専用起動コマンドを実行した場合は [検証用画面（8804）](http://127.0.0.1:8804/amm) を開きます。

検証セッションを分ける場合は、次のコマンドで専用アプリを起動します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-amm-verification 8804
```

## 交換でプールの残高はどう変わるか

Native AMM の初期プールで、Bob が **1 KAS（100,000,000 sompi）** を KET に交換する例です。プール UTXO は、現在の準備金を保持する未使用の取引出力です。

```mermaid
flowchart TB
    pool["交換前のプール UTXO<br/>1,000 KET / 10 KAS"] --> swap["同じ取引でプールを更新し、Bob に支払う"]
    bob["Bob の KAS 入力<br/>交換に投入する額は 1 KAS"] --> swap
    swap --> next["新しいプール UTXO<br/>910 KET / 11 KAS"]
    swap --> received["Bob の受取出力<br/>90 KET"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef action fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef output fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class pool,bob input
    class swap action
    class next,received output
```

この例の受取量は `1,000 × 1 ÷ (10 + 1)` を整数に切り捨てた **90 KET** です。入力した **最低受取額 89 KET** を満たします。図は準備金と交換量を示しています。ネットワーク手数料、KET 出力に付く KAS 担保、お釣りは取引履歴で確認できます。

## 操作手順

1. Native AMM と同じポートの **Wallet** で Issuer を作成し、**Generate Participants** を押します。
2. **Fund** で Issuer に3 KAS、Alice に12 KAS、Bob に6 KASを順に払い出します。Carol で試す場合は Carol にも入金します。
3. **Issue 10,000 KET** を押します。承認を待ち、**Initialize 1,000 KET / 10 KAS** でプールを作ります。**Refresh** でプール ID と実 Reserve を確認します。
4. Bob と **KAS → KET** を選び、入力100000000 sompi、最小89 KETで **Get Quote**。90 KETの見積もりを確認して **Execute Swap**。承認後に Refresh します。
5. **KET → KAS** と Bob の90 KET出力を選び、最小98000000 sompiで見積もりと交換を実行します。プールから受け取る KAS と、通常出力に戻る1 KAS担保を区別します。
6. **Test Invalid Swap** で水増し・Reserve の改変などを確認できます。終了前に **Return Selected Wallet KAS** を役ごとに実行します。

プールの流動性と Token UTXO 上の担保は契約内に残ります。検証は少額で行い、正規の返却対象は各ウォレットの通常 KAS です。

## 見積もりから承認確認まで

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: 交換方向・投入額・最低受取額を指定し Get Quote
    UI->>App: POST /api/devnet/amm/quote
    App->>Node: 現在のプール UTXO を照会
    App-->>UI: 想定受取額と交換後の準備金
    Learner->>UI: Execute Swap
    UI->>App: POST /api/devnet/amm/swap
    App->>Node: 使用するプール UTXO を再確認
    alt プールが更新済み、または最低受取額を満たさない
        App-->>UI: 提出前に交換を拒否
        Note over Learner,UI: Refresh して最新の条件で見積もり直す
    else 交換条件を満たす
        App->>Node: 受取出力と後継プールを含む取引を提出
        Node-->>App: 提出結果
        App-->>UI: 送信結果を返す
        Learner->>UI: Refresh
        UI->>App: GET /api/devnet/amm/status
        App->>Node: 現在の UTXO を照会
        App-->>UI: 承認状態とプールの準備金を表示
    end
```

見積もり後に入力欄を変更すると、**Get Quote** が再度必要になります。送信後は、履歴の承認状態と新しい **Pool UTXO** を確認します。Advanced AMM も同じ操作で、API は `/api/devnet/advancedamm/` を使います。Advanced AMM の見積もりには **0.3% の交換手数料** が反映されます。

## Advanced AMM で流動性を追加・回収する

1. Advanced AMM と同じポートの Wallet で一時ウォレットを作ります。Advanced AMM に戻り、**Generate Participants** で役割を作成します。
2. 役割一覧の **Fund** リンクから Issuer に 3 KAS、Alice に 12 KAS、Bob に 8 KAS、Carol に 6 KAS を用意します。Dave を使う場合は 5 KAS を用意します。承認を待ってから画面を更新します。
3. **Issue 10,000 KET**、**Initialize 1,000 KET / 10 KAS** の順に実行し、取引ごとに **Refresh** で承認を確認します。初期持分は Alice が 1,000、Bob が 0 です。
4. **Allocate KET to Bob** で Bob に 500 KET を用意します。承認後に Bob とその 500 KET の出力を選び、**Add Liquidity** を押します。初期比率では 5 KAS が追加され、Bob が 500 持分を得ます。選んだ KET 出力を丸ごと使い、現在の比率と厳密に一致する場合のみ追加できます。
5. Swap では KAS 入力を sompi で入力するか、売却する KET 出力を選びます。最低受取額の単位は買いが KET、売りが sompi です。**Get Quote** の後で **Execute Swap** を押します。価格計算に 0.3% が含まれ、実際のネットワーク手数料は取引履歴に表示されます。
6. **Liquidity provider** と焼却する持分を指定し、概算受取額を確認します。Alice の 200、Bob の 500、Alice の残り 800 を順に **Remove Liquidity** で回収できます。承認と Refresh を毎回挟みます。最後の回収で Closed になります。
7. 受取先が違う支出などを試すには **Test Invalid Withdrawal** を使います。実験はこの Devnet 限定です。終了後、各役割の **Return Selected Wallet KAS** を残高がなくなるまで実行します。

追加時は KAS 入金とネットワーク手数料、回収時は KET 出力用の 1 KAS とネットワーク手数料を支払える単独の通常 UTXO が必要です。Pool に残っている KAS はネットワーク手数料に使いません。回収した KET と 1 KAS の carrier は専用 Covenant 出力です。通常 KAS の返却機能はこれらの出力を消費しません。回収・返却が終わるまでアプリとブラウザのセッションを保持してください。

## 画面・仕様・ボタン

### Native AMM

[学習ガイド](../../../docs/learning-guide/amm.md)

![Native AMM の初期画面](../../../docs/learning-guide/images/amm/01-initial.png)

#### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | KAS→KET または KET→KAS を選びます。買いは sompi、売りは KET 出力、最低受取額は受取側の単位で指定します。 |
| 実行できる状態 | 初期化済みの未使用プール、トレーダーの入力、現在の条件での Quote が必要です。 |
| 操作後の結果 | 準備金から交換量を見積もり、約定でトレーダー出力とプール後継を作ります。 |
| 主な拒否・エラー | 古いプール入力、最低受取額を満たさない、受取0・準備金の範囲を外れる候補は成立しません。 |

#### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Issue 10,000 KET** | この AMM 用のデモ KET を発行します。 |
| **Initialize 1,000 KET / 10 KAS** | 1,000 KET と10 KAS を初期準備金としてプールを作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Direction** | KAS→KET の買い、または KET→KAS の売りを選びます。 |
| **Trader or wallet for KAS return** | 交換を行う参加者、または KAS を Faucet へ戻す役を選びます。 |
| **KAS input (sompi)** | 買いに投入する KAS を sompi の整数で入力します。1 KAS は1億 sompi です。 |
| **KET input for a sell** | 売りで消費する KET 出力を選びます。 |
| **Minimum output (KET or sompi)** | 許容する最低受取額。買いは KET、売りは KAS の sompi で指定します。 |
| **Get Quote** | 現在の準備金から想定受取額と交換後の準備金を見積もります。 |
| **Execute Swap** | 画面で確認した条件で交換取引を提出します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Invalid KAS-to-KET swap** | 数量の水増し、準備金や ID の変更、最低受取額違反などを選びます。 |
| **Test Invalid Swap** | 不正な交換候補の拒否を確認します。 |

流動性の追加や回収は [Advanced AMM](../../../docs/learning-guide/advanced-amm.md) の画面で操作します。

### Advanced Native AMM

[学習ガイド](../../../docs/learning-guide/advanced-amm.md)

![Advanced Native AMM の初期画面](../../../docs/learning-guide/images/advanced-amm/01-initial.png)

#### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 交換条件に加え、固定 LP の Alice または Bob、追加する KET 出力、回収に使う持分数を指定します。 |
| 実行できる状態 | 現在の未使用プールと資金が必要です。回収には十分な保有持分が必要です。 |
| 操作後の結果 | 双方向交換と0.3%の交換手数料、提供・部分回収・プール終了を扱います。交換手数料は準備金に残り、ネットワーク手数料は別です。 |
| 主な拒否・エラー | 古い outpoint、持分超過、残る参加者の最低回収条件を満たせない変更を拒否します。持分を別の利用者へ移転する機能はありません。 |

#### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Issue 10,000 KET** | この AMM 用のデモ KET を発行します。 |
| **Initialize 1,000 KET / 10 KAS** | 1,000 KET と10 KAS を初期準備金としてプールを作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Direction** | KAS→KET の買い、または KET→KAS の売りを選びます。 |
| **Trader or wallet for KAS return** | 交換を行う参加者、または KAS を Faucet へ戻す役を選びます。 |
| **KAS input (sompi)** | 買いに投入する KAS を sompi の整数で入力します。1 KAS は1億 sompi です。 |
| **KET input for a sell** | 売りで消費する KET 出力を選びます。 |
| **Minimum output (KET or sompi)** | 許容する最低受取額。買いは KET、売りは KAS の sompi で指定します。 |
| **Get Quote** | 現在の準備金から想定受取額と交換後の準備金を見積もります。 |
| **Execute Swap** | 画面で確認した条件で交換取引を提出します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Issuer KET to allocate to Bob** | 発行者が保有する KET から Bob に割り当てる数量を入力します。 |
| **Allocate KET to Bob** | 指定した KET を Bob に割り当て、流動性追加に使えるようにします。 |
| **Liquidity provider** | 持分を追加・回収する提供者を Alice または Bob から選びます。 |
| **KET lot to add** | 流動性の追加に使う KET 出力を選びます。 |
| **Add Liquidity** | 選択した KET と必要な KAS を準備金に加え、選んだ提供者の持分を更新します。 |
| **Shares to burn** | 回収と引き換えに削除する LP 持分の数量を入力します。 |
| **Remove Liquidity** | 指定持分に応じた KET と KAS を回収します。 |
| **Invalid withdrawal** | 不正な署名者、受取先、減額から回収のテストケースを選びます。 |
| **Test Invalid Withdrawal** | 選択した不正回収が拒否されることを確認します。 |
| **Invalid KAS-to-KET swap** | 数量の水増し、準備金や ID の変更、最低受取額違反などを選びます。 |
| **Test Invalid Swap** | 不正な交換候補の拒否を確認します。 |
