# Native Stablecoin の使い方

[Native Stablecoin を開く（8787）](http://127.0.0.1:8787/stablecoin) · [Stablecoin Oracle を開く（8787）](http://127.0.0.1:8787/stablecoin-oracle) · [画面・仕様・ボタン](#画面仕様ボタン)

## 発行・焼却で担保と債務はどう変わるか

Alice が **5 KAS（500,000,000 sompi）** を担保に **300単位（3 KUSD-LAB）** を発行する例です。模擬価格が 0.90 USD/KAS のとき、担保評価額は 4.50 USD で、発行時の担保率は 150% です。

```mermaid
flowchart TB
    feed["承認済みの専用 Oracle Feed<br/>模擬価格 0.90 USD/KAS"] --> mint["Lock Collateral and Mint"]
    auth["ゼロ供給の発行権限 UTXO"] --> mint
    kas["Alice の担保 5 KAS"] --> mint
    mint --> token["Alice のトークン出力：300単位"]
    mint --> pos["ポジション出力：担保 5 KAS・債務300単位"]
    mint --> next["発行権限の後継出力：発行累計300単位"]
    token -->|先に100単位に分けて焼却| partial["部分返済"]
    pos --> partial
    partial --> rest["後継ポジション：担保 5 KAS・債務200単位"]
    rest --> full["残り200単位を焼却して完済"]
    full --> refund["Alice に担保 5 KAS を全額返却"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef state fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef output fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class feed,auth,kas input
    class pos,next,rest state
    class token,refund output
```

UTXO は次の取引で使える未使用の出力です。部分返済では債務だけが減り、担保全額が後継ポジションに残ります。流通量（発行累計から焼却累計を引いた値）も焼却した数量だけ減ります。図は Alice の例に絞り、Bob の発行分、トークン出力に付く KAS、ネットワーク手数料を省いています。

## 操作手順

1. Wallet で一時ウォレットを作り、**Native Stablecoin** で **Generate Participants** を押します。Issuer に16 KAS、Alice に17 KAS、Bob に10 KAS を用意すれば、2ポジションと分割・返済の例を試せます。
2. 同じブラウザの **Stablecoin Oracle** で参加者を作成し、模擬価格 90000000 を入力して **Initialize Feed** を押します。承認後、Stablecoin に戻って **Initialize Zero-Supply Authority** を実行します。
3. Alice に担保 500000000 sompi と300単位を指定し、**Lock Collateral and Mint** を押します。次に Bob に 400000000 sompi と200単位を指定します。取引ごとに承認を待ち、**Refresh** で同じ Asset ID の残高、供給500単位、債務500単位を確認します。
4. Alice の Position で **Add Collateral** を使えます。Alice の Token ロットから100単位を Carol に **Transfer or Split** で送り、Carol の同じロットを Alice へ戻せます。必要に応じて **Merge Lots** で同所有者のロットを結合します。
5. 返済する Position と所有者の Token ロットを選び、**Burn Selected Lot and Repay** を押します。100単位を返済すると債務だけが減り、残りを返済すると担保全額を回収します。返済に使った Token carrier も返ります。
6. すべての Position を返済した後、**Close Zero-Supply Authority** を押します。Stablecoin Oracle の **Close Feed** も実行して元本を回収します。各役割の **Return KAS to Faucet** を通常残高がゼロになるまで実行します。

発行・分割には Token carrier 用の追加3 KASとネットワーク手数料が必要です。通常 KAS が一つの入力で不足する場合は Faucet の金額を調整してください。Oracle の価格は模擬であり、期限上限を Script が検証する構成ではありません。すべての回収が終わるまで一時鍵のあるセッションを維持してください。

## 発行から返済の承認確認まで

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: Stablecoin Oracle で Initialize Feed
    UI->>App: POST /api/devnet/stableoracle/initialize
    App->>Node: 価格 Feed の初期化取引を提出
    Note over Learner,UI: 承認後、Native Stablecoin に戻る
    Learner->>UI: Initialize Zero-Supply Authority
    UI->>App: POST /api/devnet/stablecoin/genesis
    App->>Node: 発行権限の初期化取引を提出
    Note over Learner,UI: 承認を確認してから発行に進む
    Learner->>UI: Alice・5 KAS・300単位を指定して Lock Collateral and Mint
    UI->>App: POST /api/devnet/stablecoin/mint
    App->>Node: 使用できる発行権限と専用 Feed を照会
    alt Feed を認証できない、または担保率が不足
        App-->>UI: 提出前に発行を拒否
    else 発行条件を満たす
        App->>Node: 担保をロックしトークンを発行する取引を提出
        Note over Learner,UI: Refresh で承認と新しいポジションを確認
        Learner->>UI: ポジションとトークンを選び Burn Selected Lot and Repay
        UI->>App: POST /api/devnet/stablecoin/repay
        App->>Node: 選択ロットを焼却し債務を減らす取引を提出
        Node-->>App: 提出結果
        Learner->>UI: Refresh
        UI->>App: GET /api/devnet/stablecoin/status
        App-->>UI: 履歴の承認状態と現在の供給量・ポジションを表示
    end
```

返済には、ポジション所有者が持つ同じ Asset ID のトークン出力を選びます。部分返済後は **Active position** に残債と全額の担保が残ることを、完済後は取引履歴で担保が所有者に戻ったことを確認します。

## 画面・仕様・ボタン

### Native Stablecoin

[学習ガイド](../../../docs/learning-guide/stablecoin.md)

![Native Stablecoin の初期画面](../../../docs/learning-guide/images/stablecoin/01-initial.png)

#### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | KAS 担保を sompi、発行量を整数単位（100単位＝1 KUSD-LAB）で指定します。返済時は同一系列の資産を選びます。 |
| 実行できる状態 | ゼロ供給の発行権限と正規の価格 feed、適合する担保・手数料入力が必要です。 |
| 操作後の結果 | 担保を入れて発行し、同じ資産系列の焼却によって返済・担保回収を行います。ゼロ供給時の権限終了も扱います。 |
| 主な拒否・エラー | 古い出力、別系列の返済、資金不足や担保条件違反を拒否します。市場清算と価格維持は未達です。 |

#### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Initialize Zero-Supply Authority** | 供給量0から始める発行用の権限出力を作ります。 |
| **Collateral owner** | 担保を預ける開発ウォレットを選びます。 |
| **Collateral (sompi)** | 担保に入れる KAS を sompi の整数で指定します。 |
| **Mint quantity (integer units, 100 units per KUSD-LAB)** | 発行数量を最小整数単位で入力します。100単位が1 KUSD-LABです。 |
| **Lock Collateral and Mint** | KAS を担保にロックし、条件に合う数量を発行します。 |
| **Active position** | 担保追加や返済の対象となるポジションを選びます。 |
| **Additional collateral (sompi)** | 現在の担保に追加する KAS を sompi で指定します。 |
| **Add Collateral** | 選んだ融資またはポジションに担保を追加します。 |
| **Burn Selected Lot and Repay** | 選んだ正規資産を焼却して返済し、条件に合う担保を回収します。 |
| **Token lot** | 配分・返済・移転・結合などに使うトークン出力を選びます。 |
| **Second lot** | 結合に使う2番目のトークン出力を選びます。 |
| **Transfer recipient** | 資産の譲渡先を指定します。 |
| **Transfer units** | 選択した出力から移す最小単位の数量を入力します。 |
| **Transfer or Split** | 指定数量を移し、余りがあれば同じ資産系列の分割出力として残します。 |
| **Merge Lots** | 選んだ2つの出力を消費し、合計単位を持つ1つの出力にまとめます。 |
| **Close Zero-Supply Authority** | 供給量が0の場合の発行権限終了経路を実行します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return KAS to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |

### Stablecoin Oracle

[学習ガイド](../../../docs/learning-guide/stablecoin-oracle.md)

![Stablecoin Oracle の初期画面](../../../docs/learning-guide/images/stablecoin-oracle/01-initial.png)

#### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 発行者、1億倍した整数価格、ラウンド、承認者ペアを指定します。 |
| 実行できる状態 | 使用中の Stablecoin が照合する専用 feed を使います。有効な feed と更新に必要な2名の承認が必要です。 |
| 操作後の結果 | Stablecoin 用の価格とラウンドを公開し、Stablecoin 側でその系列を参照できます。 |
| 主な拒否・エラー | 別系列や承認不足では条件を満たしません。通常 Oracle と画面が似ていても、発行された系列を取り違えないようにします。 |

#### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Publisher** | 価格レポートに署名する発行者を選びます。 |
| **Price (scale 100,000,000)** | 価格を1億倍した整数で入力します。 |
| **Report round** | 価格の報告回を指定します。異なる回の署名は同じ集計に混ぜません。 |
| **Create Price Message** | 価格とラウンドを含む署名前のメッセージを作ります。 |
| **Sign Report** | 選択した発行者でその価格メッセージに署名します。 |
| **Verify Signed Report** | 保存したレポートと発行者の署名を照合します。 |
| **Verify Reports and Calculate Median** | 有効な報告を確認し、対象ラウンドの価格の中央値を求めます。 |
| **Publish approvals** | 価格更新を承認する発行者を選びます。 |
| **Initialize Feed · lock 1 KAS** | 1 KAS をロックして価格系列の初期出力を作ります。 |
| **Publish Price** | 必要な承認を使って価格を後継の feed 出力に反映します。 |
| **Close Feed** | 価格系列を終了してロックした資金を回収します。 |
| **Maximum price (scale 100,000,000)** | 条件付き支払いを許可する価格の上限を1億倍の整数で入力します。 |
| **Minimum Oracle round** | 条件付き支払いに使える最小の価格報告回を入力します。 |
| **Lock 1 KAS for Payment** | 価格条件を満たした場合に支払う1 KAS をロックします。 |
| **Active payment** | 決済または返金する未使用の支払い出力を選びます。 |
| **Execute Conditional Payment** | 正規の feed と価格条件を確認して支払いを実行します。 |
| **Refund Payment** | 返金経路で、選んだ支払いにロックした KAS を戻します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return KAS to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
