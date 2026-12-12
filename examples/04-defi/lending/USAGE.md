# Native Lending の使い方

[画面を開く（8787）](http://127.0.0.1:8787/lending) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/lending.md)

## 借入と返済で何が動くか

**元本100単位、固定利息10単位、担保10 KAS** の例です。トークンのロットは、指定数量のデモ資産を持つ1つの UTXO（未使用の取引出力）です。図では追加担保を入れない場合を示し、手数料やトークン出力に付く KAS は省いています。

```mermaid
flowchart TB
    offer["融資オファー UTXO<br/>Lender の元本100単位"]
    kas["Borrower の担保<br/>10 KAS"]
    offer --> accept["融資を引き受ける取引"]
    kas --> accept
    accept --> principal["Borrower が受け取る100単位"]
    accept --> loan["融資 UTXO<br/>担保10 KAS・債務110単位・DAA 期限"]
    principal --> merge["Merge Lots"]
    interest["事前に用意した利息分10単位"] --> merge
    merge --> repayment["返済用の110単位ロット"]
    repayment --> repay["返済と担保回収を行う1件の取引"]
    loan --> repay
    repay --> lender["Lender が110単位を受け取る"]
    repay --> borrower["Borrower が担保10 KASを回収"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef state fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef output fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class offer,kas,interest input
    class loan,repayment state
    class principal,lender,borrower output
```

返済では、貸し手への110単位の支払いと借り手への担保返却が同じ取引で成立します。期限経過後に貸し手が担保を請求する経路も、同じ融資 UTXO を使います。どちらかの支出が承認されると、もう一方はその出力を使えません。Oracle を使う担保認証は、担保率の確認に使います。

## 操作手順

1. 既存 Devnet を起動し、Wallet から一時ウォレットを作ります。DeFi の **Native Lending** を開き、**Generate Participants** を押します。
2. **Fund issuer** と **Fund borrower** を使います。10 KAS 担保と 2 KAS 追加の例では Issuer に 9 KAS、Borrower に 14 KAS 用意します。
3. **Issue 1,000 Demo Units** を実行します。承認後、Issuer のロットを選び、Lender に 100 単位を **Allocate Units** で渡します。Issuer の残りから、利息分の 10 単位を Borrower へ渡します。各取引の承認を待って **Refresh** します。
4. Lender の100単位ロットを選び、利息10、担保 1000000000 sompi、期間を入力します。**Create Loan Offer** で提示し、**Accept Loan and Lock Collateral** で成立させます。取消を試す場合は未成立の提示で **Cancel Offer** を押し、新しい提示を作ります。
5. **Add Collateral** で担保を追加できます。債務110単位と期限を維持したまま、担保額だけが増えます。
6. Borrower の100単位と10単位のロットを選び **Merge Lots** で110単位にします。承認後、そのロットと対象の Loan を選び、**Repay and Recover Collateral** を押します。Lender の110単位着金と Borrower の全担保返却を確認します。
7. 期限後処分を試す場合は別の少額融資を作ります。DAA の期限経過後に **Claim Collateral After Deadline** で Lender に担保を移せます。同じ担保の返済が先に承認された場合、その Loan は閉じます。
8. Oracle を試す場合は同じセッションの **Native Oracle** で別の Feed を初期化し、提示作成時に Oracle のチェックを入れます。模擬価格と担保額が125%を満たすと **Certify Collateral at 125% or Above** を実行できます。10–12 KAS と債務110単位の例では、0.15 USD で合格し、12 KAS でも 0.10 USD なら不合格です。評価は担保を移転しません。Feed を閉じても返済できます。
9. 全 Loan の返済または期限後処分を終えてから、残る Token ロットを **Retire Selected Demo Lot and Recover Carrier** で焼却します。Oracle も閉じ、役割を選んで **Return KAS to Faucet** を繰り返し、通常 KAS を返します。

KAS 入力は単独で希望金額と手数料を賄える必要があります。未承認送信や結果不明の操作は履歴から照合してください。鍵を保持するため、返却が終わるまでアプリとブラウザセッションを維持します。

## オファー作成から返済確認まで

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: Create Loan Offer
    UI->>App: POST /api/devnet/lending/offer
    App->>Node: 融資オファーを作る取引を提出
    Note over Learner,UI: Refresh でオファーの承認を確認
    Learner->>UI: Accept Loan and Lock Collateral
    UI->>App: POST /api/devnet/lending/accept
    App->>Node: 元本を渡し担保をロックする取引を提出
    Note over Learner,UI: 承認後、Merge Lots で110単位の返済用ロットを作る
    Learner->>UI: 承認済みロットと融資を選び Repay and Recover Collateral
    UI->>App: POST /api/devnet/lending/repay
    App->>Node: 融資 UTXO と返済ロットの状態を照会
    alt 融資が使用済み、または返済ロットの数量・資産が違う
        App-->>UI: 返済を拒否
    else 返済条件を満たす
        App->>Node: 返済と担保返却を含む取引を提出
        Node-->>App: 提出結果
        App-->>UI: TXID
        Learner->>UI: Refresh
        UI->>App: GET /api/devnet/lending/status
        App-->>UI: 承認状態と現在の出力を表示
    end
```

承認後は **Active loan** から対象の融資が消えたことと、取引履歴で貸し手への返済出力と借り手への担保返却出力を確認します。

## 画面・仕様・ボタン

![Native Lending の初期画面](../../../docs/learning-guide/images/lending/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 借入条件に貸出単位、固定利息、担保額（sompi）、期限（DAA）を指定します。担保認証では正規 Oracle を参照します。 |
| 実行できる状態 | 未使用の融資申込・契約、担保や返済に必要な資産、別の手数料入力が必要です。 |
| 操作後の結果 | 引受・追加担保・返済と担保回収・期限後処理を行えます。Oracle を使った担保率125%以上の認証経路があります。 |
| 主な拒否・エラー | 古い契約、資金不足、認証条件不成立で進めません。期限後処分は市場清算と区別します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Issue 1,000 Demo Units** | 融資実験に使う1,000単位のデモ資産を発行します。 |
| **Token lot** | 配分・返済・移転・結合などに使うトークン出力を選びます。 |
| **Second token lot to merge** | 結合の2番目の入力出力を選びます。 |
| **Units to allocate** | 選んだ受取役へ配分するデモ資産の数量を指定します。 |
| **Recipient** | 分配するデモ資産を受け取る参加者を選びます。 |
| **Allocate Units** | 指定数量の貸出用デモ資産を受取役へ割り当てます。 |
| **Merge Lots** | 選んだ2つの出力を消費し、合計単位を持つ1つの出力にまとめます。 |
| **Fixed interest (units)** | 返済で元本に上乗せするデモ資産の固定単位数です。 |
| **Collateral (sompi)** | 担保に入れる KAS を sompi の整数で指定します。 |
| **Term (DAA scores)** | 融資の期限を DAA Score の差で指定します。 |
| **Bind this session’s accepted Oracle feed for collateral certification** | このセッションで承認済みの価格 feed を担保評価の参照先として固定します。 |
| **Create Loan Offer** | 貸し出す資産・担保・利息・期限の条件を持つ申込出力を作ります。 |
| **Available offer** | 引き受けまたは取り消す融資申込を選びます。 |
| **Accept Loan and Lock Collateral** | 選んだ条件で融資を引き受け、同じ処理で担保をロックします。 |
| **Cancel Offer** | 未成立の申込を取り消して、貸出用資産を戻します。 |
| **Active loan** | 追加担保、返済、期限後処理の対象とする融資を選びます。 |
| **Additional collateral (sompi)** | 現在の担保に追加する KAS を sompi で指定します。 |
| **Add Collateral** | 選んだ融資またはポジションに担保を追加します。 |
| **Repay and Recover Collateral** | 元本と利息を返し、ロックされた担保を回収します。 |
| **Claim Collateral After Deadline** | 期限条件成立後に契約で定めた担保請求を行います。 |
| **Certify Collateral at 125% or Above** | 指定された価格 feed で担保率が125%以上か検証する経路を実行します。 |
| **Retire Selected Demo Lot and Recover Carrier** | 選択したデモ資産の出力を廃止し、付随する KAS を回収します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return KAS to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
