# Escrow の使い方

[画面を開く（8787）](http://127.0.0.1:8787/escrow) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/escrow.md)

起動が必要な場合は [起動手順](../../../docs/getting-started.md) を参照してください。

## 操作手順

1. Wallet で Buyer を作成します。Faucet で Buyer に10 KASより多く入金し、承認を待ちます。4経路を続けて試す場合は、手数料分を含めて45 KASが目安です。
2. トップページの **Payments → Escrow** を開き、**Generate Participants** で Seller と Arbiter を生成します。**Compile** でソースとバイトコードを確認できます。
3. 必要なら商品名を入力し、**Create Escrow → Deposit** を押します。**Refresh** で Funded と承認済みになり、入金 TXID、Covenant ID、outpoint が表示されるまで待ちます。
4. 決済経路を選びます。下の表の各役を **Sign as** で選び、**Sign Transaction** を押します。合意返金では **Approve Refund as Seller** で Seller の署名を追加できます。
5. **Submit Transaction → Refresh** で承認を確認します。履歴で入力として消費した Escrow outpoint と、決済先の新しい10 KAS出力を照合できます。
6. ほかの経路を試すには **Create Escrow → Deposit** から繰り返します。各回に異なる預託 UTXO を使います。
7. 最後に **Return Buyer Funds**、**Return Seller Funds** で残余資金を Faucet へ返します。1回で1 UTXOを返すので、承認を待ちながら残りの UTXO ごとに繰り返します。

| 操作 | 署名する役 | 受取先 |
|---|---|---|
| Release Payment | Buyer | Seller |
| Request Refund | Buyer と Seller | Buyer |
| Arbitrate to Buyer | Buyer と Arbiter | Buyer |
| Arbitrate to Seller | Seller と Arbiter | Seller |

預託中に **Test Unauthorized Spend** を押すと、破損した署名の決済をローカル Devnet ノードへ送信して拒否を確認できます。取引説明はオフチェーンです。一時鍵の有効期限は画面に表示されます。有効期限やアプリの再起動までに決済と資金返却を終えてください。

入金・決済が HTTP 502 などで結果不明になったら、同じブラウザで **Refresh** し、履歴の TXID と現在の Escrow UTXO を先に確認します。次の預託は、前の決済が承認され、対象出力が消費済みと確認してから作ります。

## 誰が署名すれば、どちらに10 KASが届くか

```mermaid
flowchart LR
    funded[("Funded：預けた10 KASの Escrow UTXO")]
    release["通常の支払い：Buyer"]
    refund["合意による返金：Buyer ＋ Seller"]
    arbBuyer["買い手への仲裁：Buyer ＋ Arbiter"]
    arbSeller["売り手への仲裁：Seller ＋ Arbiter"]
    seller[("Released：Seller に10 KAS")]
    buyer[("Refunded：Buyer に10 KAS")]
    funded --> release --> seller
    funded --> refund --> buyer
    funded --> arbBuyer --> buyer
    funded --> arbSeller --> seller

    classDef store fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    classDef route fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    class funded,seller,buyer store;
    class release,refund,arbBuyer,arbSeller route;
```

4経路は同じ預託出力を使う選択肢です。承認された決済はその出力を消費するため、同じ預託を別経路でも決済することはできません。決済の手数料は別の入力から払い、受取額の10 KASは維持されます。[署名経路の定義](scripts/escrow.mjs#L13) · [支出条件を検査する契約](contracts/escrow.sil)

## 経路を選んでから決済が承認されるまで

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as Escrow 画面
    participant A as DApp サーバー
    participant N as Kaspa ノード
    participant R as REST Indexer

    U->>B: 支払い・返金・仲裁の経路を選ぶ
    B->>A: 現在の預託出力と経路を渡す
    A->>N: 預託出力と手数料用の入力を確認
    A-->>B: 決済案・受取先・必要な署名を表示
    loop 選んだ経路に必要な署名者ごと
        U->>B: 役を選んで Sign Transaction
        B->>A: 署名する役と現在の決済案を指定
        A-->>B: 署名済みの役を更新
    end
    U->>B: Submit Transaction
    B->>A: 署名を集めた決済案を提出
    A->>N: 署名済み取引を提出
    N-->>A: 提出結果
    U->>B: Refresh
    B->>A: TXID の承認状況を照会
    A->>R: 承認候補を照会
    opt 承認候補がある
        A->>N: wRPC で承認ブロックを照合
    end
    A-->>B: 承認結果と決済の状態を表示
```

経路ボタンを押した段階では、必要な署名者と受取先を決めた**決済案**が表示されます。署名をそろえ、提出した取引の承認を確認してから、履歴で元の Escrow outpoint と新しい受取出力を照合します。[画面の操作処理](../../01-basics/basics.js#L760) · [決済案と署名の処理](scripts/escrow.mjs#L321)

## 画面・仕様・ボタン

![Escrow の初期画面](../../../docs/learning-guide/images/escrow/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 取引説明と支出経路を選びます。預託元本は10 KAS。受取先は設定済みの Buyer または Seller です。 |
| 実行できる状態 | 預託済みの未使用出力、経路に必要な署名、元本とは別の手数料入力が必要です。正常支払いは Buyer、合意返金は Buyer と Seller、仲裁は Arbiter と受取側の署名で進めます。 |
| 操作後の結果 | 元本全額を固定先へ移し、承認後に Released または Refunded と表示します。 |
| 主な拒否・エラー | 必要な署名を欠く候補、改変した宛先・元本は契約を満たしません。別入力が手数料を負担できなければ構築時に止まります。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Trade description (off-chain)** | 商品の説明や契約を識別する文です。アプリで管理する表示情報です。 |
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Escrow** | 買い手、売り手、仲裁者と決済条件を関連付けて Escrow を準備します。 |
| **Deposit** | 買い手が10 KAS を Escrow の保管出力へ預けます。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Release Payment** | 買い手が売り手への通常支払いの案を選びます。 |
| **Request Refund** | 買い手に返金する合意経路の案を作ります。 |
| **Approve Refund as Seller** | 合意返金案に売り手として承認を加えます。 |
| **Arbitrate to Buyer / Arbitrate to Seller** | 仲裁結果の受取先を買い手または売り手にする経路を選びます。必要な2者の承認をそろえます。 |
| **Sign as** | 現在の取引案に署名する役を選びます。 |
| **Sign Transaction** | 選んだ参加者の鍵で現在の合意案へ署名します。 |
| **Submit Transaction** | 必要な署名がそろった取引をノードへ提出します。 |
| **Test Unauthorized Spend** | 必要な署名や権限を欠く Escrow 支出の拒否を確認します。 |
| **Return Buyer Funds / Return Seller Funds** | 買い手または売り手の通常残高を Faucet に戻します。 |
