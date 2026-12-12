# Native NFT Marketplace の使い方

[画面を開く（8860）](http://127.0.0.1:8860/marketplace) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/marketplace.md)

- 専用起動コマンドを実行した場合は [検証用画面（8796）](http://127.0.0.1:8796/marketplace) を開きます。

検証セッションを分ける場合は、次のコマンドで専用アプリを起動します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-marketplace-verification 8796
```

## 操作手順

1. サンプルと同じポートの **Wallet** で Issuer を作ります。**Assets → NFT Marketplace → Generate Participants** で Seller、Buyer、Buyer2 を生成します。
2. **Fund** から Issuer と Seller にそれぞれ5 KAS、Buyer に100 KASと手数料を十分に賄う額を払い出します。払い出しは順番に行い、承認を待ちます。
3. **Compile → Mint NFT**。承認後、Recipient を Seller にして **Transfer NFT**。次に価格100 KASで **Create Listing**。各取引後に **Refresh** で承認を確認します。
4. **Verify Listing** で出品状態とメタデータを照合し、Buyer を選択して **Buy NFT**。履歴に NFT 出力0、Seller 支払出力1、手数料と mass が出ます。
5. 取消は別 NFT を発行・出品して **Cancel Listing** を選択します。異常系のボタンでは支払い不足、支払先差し替え、複製、第三者による取消などを試せます。
6. 検証後に役を選び **Return Selected Wallet KAS** で通常 KAS を1 UTXOずつ返します。承認を待ち、残高がゼロになるまで繰り返します。NFT 自体は各1 KASを保持します。

Phase 10 の既存 NFT はこの販売機能に移行できません。セッションを終了する前に売却または取消、通常 KAS の返却を完了してください。

## 購入と取消で NFT はどこへ行くか

操作手順と同じ **100 KAS** の出品を例にします。

```mermaid
flowchart LR
    owned[("Seller の NFT")]
    listing[("出品 UTXO：価格100 KAS")]
    funds[("Buyer の KAS 入力")]
    buy["Buy NFT：出品と買い手の入力を消費"]
    buyer[("出力0：Buyer に NFT")]
    pay[("出力1：Seller に100 KAS")]
    returned[("出力：Seller に NFT が戻る")]

    owned -->|"Create Listing：所有者が署名"| listing
    listing --> buy
    funds -->|"代金と費用"| buy
    buy --> buyer
    buy --> pay
    listing -->|"Cancel Listing：Seller が署名"| returned
    classDef output fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    classDef action fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    class owned,listing,funds,buyer,pay,returned output;
    class buy action;
```

購入時は **買い手への NFT と売り手への代金が1件の取引で成立**します。契約が代金の金額と支払先を検査するため、代金を省いた購入候補では支出できません。購入と取消は同じ出品出力を消費するため、片方が承認された時点で、同じ出品に対するもう片方の操作は成立しません。[購入・取消の支出条件](contracts/listing.sil#L40)

## Buy NFT を押してから Sold を確認するまで

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as Marketplace 画面
    participant A as DApp サーバー
    participant N as Kaspa ノード
    participant R as REST Indexer

    U->>B: 出品と購入者を選び Buy NFT
    B->>A: 出品 Outpoint と買い手を渡す
    A->>N: 出品が未使用か、買い手の資金が足りるか確認
    alt 出品と資金を使える
        A->>A: NFT と代金の出力を組み立て、買い手の入力に署名
        A->>N: 購入取引を提出
        A-->>B: 提出結果を返す
        U->>B: Refresh
        B->>A: 購入の TXID と現在の NFT を照会
        A->>R: 承認候補を照会
        opt 承認候補がある
            A->>N: wRPC で承認ブロックと現在の出力を照合
        end
        A-->>B: 承認状況と現在の所有者を表示
    else 先に購入・取消された、または資金が足りない
        A-->>B: 購入できない理由を返す
    end
```

**Verify Listing** は出品側の証跡を照合する操作です。**Buy NFT** を押したあとは **Refresh** で購入取引の承認を確認し、履歴で同じ TXID の NFT 出力0と代金出力1を比べます。[画面の操作処理](../../01-basics/basics.js#L1111) · [購入の取引構築](scripts/marketplace.mjs#L209)

## 画面・仕様・ボタン

![NFT Marketplace の初期画面](../../../docs/learning-guide/images/marketplace/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | NFT または出品、参加者、出品価格1〜1,000 KASを指定します。 |
| 実行できる状態 | NFT は所有者が出品し、購入には未使用の出品と代金・費用、取消には売り手の承認が必要です。 |
| 操作後の結果 | 購入では売り手への固定代金と購入者への NFT を同じ取引で成立させます。取消では NFT を売り手に戻します。 |
| 主な拒否・エラー | 範囲外の価格は400。代金や宛先の改変、無権限の取消、既に消費された出品は成立しません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Mint NFT** | 新しい NFT の初回出力を作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **NFT or listing** | 操作対象の NFT または公開中の出品を選択します。 |
| **Recipient, buyer, or wallet for KAS return** | 譲渡先、購入者、または Faucet に KAS を戻すウォレットを選びます。 |
| **Listing price (KAS)** | 売り手が受け取る固定価格を KAS で入力します。 |
| **Transfer NFT** | 選んだ NFT を指定の譲渡先へ移します。 |
| **Create Listing** | 選んだ NFT を指定価格で買える出品出力へ移します。 |
| **Buy NFT** | 代金を支払い、同じ取引で NFT を購入者へ移します。 |
| **Cancel Listing** | 出品を取り消し、NFT を売り手へ戻します。 |
| **Verify Listing** | 選んだ出品の公開取引と承認状況を照合します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Invalid purchase case** | 購入検証で使う代金・支払い先などの不正ケースを選びます。 |
| **Test Invalid Purchase** | 選択した不正購入候補の拒否を確認します。 |
| **Test Unauthorized Cancellation** | 権限のない鍵による出品取消が拒否されることを確認します。 |
