# Asset Composability の使い方

[画面を開く（8860）](http://127.0.0.1:8860/asset-composability) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/asset-composability.md)

## 操作手順

1. ローカル Devnet の **Wallet** を作成し、**Assets → Asset Composability** を開きます。**Generate Participants** で Issuer、Alice、Bob、Carol のアドレスを確認します。
2. 例では Faucet で Issuer に5 KAS、Alice と Bob に各3 KAS、Carol に **2.08 KAS と3 KASを別々の払い出し**で取得します。2.08 KAS は交換用、3 KAS は後続移転の費用用です。承認まで待ちます。
3. **Deploy Token → Initial Mint** で1,000 KCT を発行します。**Refresh** で genesis と Asset ID を控えます。
4. **Transfer Token** で Issuer から Alice に600 KCT、Alice から Bob に200 KCT を送ります。Bob の出力を **Split Token** で100 KCTずつに分割します。各段階で承認後に次の新しい outpoint を選びます。
5. Bob の100 KCT と、Carol の2.08 KAS の入力を選びます。**Test Invalid Settlement** で署名後の受取先／額の改変が拒否されることを確認できます。**Settle Atomic Swap** は Carol に100 KCT、Bob に2 KASを一取引で支払います。
6. Carol の100 KCT を Alice へ通常移転し、Alice の400 KCTと結合します。最終結果は Issuer 400・Alice 500・Bob 100・Carol 0 KCT です。
7. **Return Selected Wallet KAS** で通常 KAS を Faucet へ返却します。通常出力が複数ある場合は承認ごとに繰り返します。Token 出力は各1 KASを保持します。

検証中はアプリを再起動しないでください。セッションを失うと一時鍵と履歴が使えなくなります。

## KCT と KAS は1件の取引でどう交換されるか

```mermaid
flowchart LR
    bob[("Bob の入力：100 KCT")]
    carol[("Carol の支払い用入力：2.08 KAS")]
    swap["Settle Atomic Swap：双方の入力を消費"]
    token[("Carol の受取：100 KCT")]
    payment[("Bob の受取：2 KAS")]
    fee["KAS の差額：手数料0.08 KAS"]

    bob --> swap
    carol --> swap
    swap -->|"同じ Asset ID を引き継ぐ"| token
    swap --> payment
    swap -.-> fee

    classDef store fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    classDef process fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    class bob,carol,token,payment store;
    class swap process;
```

同じ取引に KCT の移転と KAS の支払いが入ります。この形なら、どちらか一方の出力だけが成立することはありません。KCT 出力に付く **1 KAS** は後継にも引き継がれ、Carol の支払い用入力 **2.08 KAS** は、Bob への代金 **2 KAS** と手数料 **0.08 KAS** に充てられます。取得した KCT は同じ Asset ID のまま、後から通常の移転や結合にも使えます。[交換取引の入力・出力と手数料](../token/scripts/token.mjs#L66)

## Settle Atomic Swap を押すと何が起きるか

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as Asset Composability 画面
    participant A as DApp サーバー
    participant N as Kaspa ノード
    participant R as REST Indexer

    U->>B: Bob の100 KCTと Carol の2.08 KASを選ぶ
    U->>B: Settle Atomic Swap
    B->>A: トークンと支払い用入力の Outpoint を送る
    A->>N: トークンと支払い用入力が未使用か照会
    alt 指定の入力を使え、所定の手数料で構築できる
        A->>A: 出力を組み立て、Bob と Carol の入力に署名
        A->>N: 双方の受取出力を含む取引を提出
        N-->>A: 提出結果
        A-->>B: 決済結果を返す
        U->>B: Refresh
        B->>A: 決済の承認と現在の出力を照会
        A->>R: TXID の承認候補を照会
        opt 承認候補がある
            A->>N: wRPC で承認ブロックを照合
        end
        A-->>B: 承認状況と新しいトークン出力を表示
    else 入力違い・使用済み・手数料不足
        A-->>B: 決済できない理由を返す
    end
```

**Settle Atomic Swap** は取引を提出する操作です。その後は **Refresh** で承認を確認し、Carol の新しい KCT 出力を選んで次の移転に進みます。[画面の操作処理](../../01-basics/basics.js#L914) · [交換条件の検査と提出](../token/scripts/token.mjs#L214)

## 画面・仕様・ボタン

![Asset Composability の初期画面](../../../docs/learning-guide/images/asset-composability/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 移転等に使う資産出力と、交換の場合は Carol の所定金額の KAS 出力を選びます。 |
| 実行できる状態 | 発行済みの同じ資産系列を使います。交換には有効な所有者と費用を含む利用可能入力が必要です。 |
| 操作後の結果 | 同じ資産系列で通常の移転・分割・結合と KAS との原子的な交換を試せます。 |
| 主な拒否・エラー | 代金や宛先の署名後改変、数量減少、系譜の変更を拒否します。Orderbook・AMM・Marketplace との共通化は研究範囲です。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Deploy Token** | 指定資産の発行用 Covenant を準備します。 |
| **Initial Mint** | 初期発行を実行して固定供給のトークン出力を作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Token input** | 移転・分割・結合に使う未使用のトークン出力を選びます。 |
| **Second input for merge** | 結合に使う2件目の同じ系譜のトークン出力を選びます。 |
| **Recipient** | トークンの移転先を選びます。資金返却操作では返却元の役にも使います。 |
| **Quantity (KCT)** | 移転または分割する数量を KCT の整数で指定します。 |
| **Transfer Token** | 選択したトークンを指定先に移します。 |
| **Split Token** | 入力のトークンを指定数量と残りの出力へ分けます。 |
| **Merge Token** | 選択した2つのトークン入力を一つにまとめます。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Carol’s exact funding output** | Carol が交換代金に使う所定金額の KAS 出力を選びます。 |
| **Settle Atomic Swap** | 選択したトークンと Carol の資金を原子的に同じ取引で交換します。 |
| **Signed payment mutation** | 署名後に宛先または金額を変える試験を選びます。 |
| **Test Invalid Settlement** | 署名済み決済の条件を変えた取引の拒否を確認します。 |
| **Test Token Decrease** | 資産量の不正な減少を拒否するか確認します。 |
| **Test Unauthorized Transfer** | 所有権を持たない署名者による譲渡を拒否するか確認します。 |
| **Test Invalid Mint** | 発行条件に反する候補を拒否するか確認します。 |
| **Test Changed Covenant ID** | 異なる Covenant ID に置き換えた出力が拒否されるか確認します。 |
