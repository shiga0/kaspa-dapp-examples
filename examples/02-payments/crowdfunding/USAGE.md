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

## 拠出・請求・返金で、共有の出力はどう変わるか

次は、目標 **100 KAS** のキャンペーンに Alice が30 KASを拠出したところからの例です。キャンペーンの状態出力には、集まった資金に加えて開始時の **1 KAS** が入ります。

```mermaid
flowchart TB
    start[("キャンペーン開始：状態用1 KAS")]
    alice[("Alice の拠出後：合計31 KAS")]
    full[("全員の拠出後：合計101 KAS")]
    under[("Bob の拠出後：合計81 KAS")]
    claim["Creator が拠出分100 KASと状態用1 KASを回収"]
    refund["Alice に30 KASを返金"]
    next[("返金後の共有出力：Bob の50 KAS＋状態用1 KAS")]
    end["Bob に50 KAS、Creator に状態用1 KASを返して終了"]

    start -->|"Alice が30 KASを拠出"| alice
    alice -->|"Bob と Carol が計70 KASを拠出"| full
    full -->|"目標達成：Claim Funds"| claim
    alice -->|"Bob だけが50 KASを拠出"| under
    under -->|"目標未達・DAA 条件成立：Refund"| refund
    refund -->|"同じ返金取引で後継出力を作る"| next
    next -->|"最後の Refund"| end

    classDef store fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    classDef action fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    class start,alice,full,under,next store;
    class claim,refund,end action;
```

拠出者ごとの金額は**共有の状態**に記録されます。拠出や返金では現在のキャンペーン出力を消費し、続きがある場合は新しい出力を作ります。取引手数料は別の入力から支払います。アプリは DAA の期限を過ぎた拠出を拒否しますが、契約が強制する返金の下限と、拠出期限の上限は別の条件です。[資金と後継出力の組み立て](scripts/crowdfunding.mjs#L319) · [契約で強制できる範囲](README.md)

## Contribute を押してから次の拠出ができるまで

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as Crowdfunding 画面
    participant A as DApp サーバー
    participant N as Kaspa ノード
    participant R as REST Indexer

    U->>B: 拠出者と金額を選んで Contribute
    B->>A: 拠出者と金額を送る
    A->>R: 現在のキャンペーン取引の承認候補を照会
    A->>N: 承認ブロックと現在の UTXO を確認
    alt 現在の出力が使え、期限・金額・資金の条件を満たす
        A->>N: 拠出と後継出力を含む取引を提出
        A-->>B: 提出結果を返す
        U->>B: Refresh
        B->>A: 後継出力と承認状況を照会
        A->>R: 新しい TXID の承認候補を照会
        opt 承認候補がある
            A->>N: ブロックと後継 UTXO を照合
        end
        A-->>B: 現在のキャンペーン状態を表示
    else 未承認・使用済み、または条件を満たさない
        A-->>B: 拠出できない理由を表示
    end
```

次の拠出では、直前の拠出で作られた承認済みの後継出力を使います。連続して拠出するときに毎回 **Refresh** を挟むのは、この出力を確認するためです。[状態の再照会](scripts/crowdfunding.mjs#L237)

## 画面・仕様・ボタン

![Crowdfunding の初期画面](../../../docs/learning-guide/images/crowdfunding/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 名称・説明、目標額、返金までの DAA 待機、拠出額を指定します。KAS は小数8桁以内です。 |
| 実行できる状態 | 拠出には使用可能な資金、請求には目標達成、返金には現在のキャンペーン出力と対象者の拠出記録、時間条件が必要です。 |
| 操作後の結果 | 共有出力にある拠出者ごとの金額を更新します。目標達成後の請求、または時間条件成立後の個別返金を行えます。 |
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
