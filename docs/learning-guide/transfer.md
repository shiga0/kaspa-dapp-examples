# Transfer

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/transfer) · [画面操作の完全な手順](../../examples/01-basics/transfer/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 自分とは異なる Devnet 受取先と正の KAS 金額（小数8桁以内）。必要なら入力 outpoint を指定します。 |
| 実行できる状態 | Devnet ウォレットと手数料を含めて足りる利用可能 UTXO が必要です。プレビューは2分で失効し、送信にはその下書きへの署名が必要です。 |
| 操作後の結果 | プレビューで宛先・入力・手数料・釣銭を確認し、署名済み取引を提出します。承認は TXID で別に照会します。 |
| 主な拒否・エラー | 形式不正は400。期限切れ・未署名・入力の消費・残高不足は409。送信結果が不明なら TXID を先に照会します。 |

## 01–05｜何を学ぶか

支払い先、釣銭、手数料を確定した取引を作り、署名して送信する。買い手から売り手への一方向の支払い。受け手は送金者に DB の更新を依頼せず着金を照会できる。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Transfer の初期画面](images/transfer/01-initial.png)

初期状態から手順を追うときは、Recipient と Amount を入力し Preview transfer → Sign → Broadcast on Devnet → Check acceptance。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Recipient Devnet address** | 受取先の公開 Devnet アドレス（kaspadev:…）を入力します。 |
| **Amount (KAS)** | 送金または払い出しの金額を KAS で入力します。手数料は別に確認します。 |
| **Preview transfer** | 指定した宛先と金額で、入力、釣銭、手数料を含む下書きを作ります。 |
| **Sign** | 現在の下書きに送信元ウォレットの鍵で署名します。 |
| **Broadcast on Devnet** | 署名済み取引をローカル Devnet に提出します。送信後に承認を照会します。 |
| **Transaction ID** | 調べたい取引の TXID を入力します。64桁の16進表記です。 |
| **Check acceptance** | TXID から承認状況を照会します。未反映の場合は送金を再実行せず照会を待ちます。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Recipient** | 署名前の下書きに確定した公開受取先です。 |
| **Amount** | 署名前の下書きで受取先へ渡す KAS です。 |
| **Fee** | 取引の入力合計から出力合計を引いた手数料です。 |
| **Change** | 受取額と手数料を除いて送信元へ戻す釣銭です。 |
| **Inputs** | 取引が消費する候補の出力を outpoint で示します。 |

資金を伴う続きの画面は、上の操作手順と公開検証記録を併用してください。[撮影範囲](screenshots.md)

## 実測取引を端から端まで読む

| 順序 | 何が起きるか | どこで確認するか |
|---|---|---|
| 1 | Alice の 100 KAS を含む入力を選ぶ | 入金 TXID `150d103c03c438bb9c39a9f0b1fc8bce6c5ea0f4ec571e256ccce34033660746` の出力 0 |
| 2 | Bob 向け 10 KAS、Alice の釣銭、手数料を含む下書きにする | Preview の入力、釣銭、Fee。ここではノードに送信していない |
| 3 | サーバーのセッション鍵で下書きを署名する | `updateDraft` が未使用入力を照会してから SDK の `pending.sign` を実行 |
| 4 | 署名済み候補の TXID を保持してから提出する | 送信 TXID `fef1fa7ec3cdc3f59f406c46321add5e2db2cb75fe2ce53db78869172b38d00c` |
| 5 | Bob の :0（10 KAS）と Alice の :1（89.997964 KAS）を照合する | 宛先の現在 UTXO を wRPC で調べ、Phase 1 で記録した REST の承認と照合 |

~~~mermaid
sequenceDiagram
    actor Alice
    participant UI as Browser / basics.js
    participant App as Devnet API
    participant Node as Kaspa Node
    participant REST as Indexer REST
    Alice->>UI: Preview transfer
    UI->>App: POST preview
    App->>Node: 現在の入力を照会
    App-->>UI: id・金額・釣銭・Fee
    Alice->>UI: Sign
    UI->>App: POST sign / id
    App->>Node: 入力を再照合
    App-->>UI: signed=true
    Alice->>UI: Broadcast / Check acceptance
    UI->>App: POST submit / id
    App->>Node: 署名済み取引を提出
    UI->>App: GET acceptance / TXID
    App->>REST: 承認を照会
    App->>Node: 承認ブロックを照合
    App-->>UI: 観測結果
~~~

期限切れ、署名なし、入力が使われた場合はアプリが拒否します。送信先と金額を確認するのは署名前です。送信応答が途切れた場合は「送信失敗」と断定できないので、`submission-unknown` の TXID を先に調べます。

[JavaScript のフォーム処理](../../examples/01-basics/basics.js#L735) · [転送と成熟の回帰ケース](../../examples/01-basics/tests/devnet.test.mjs) · [入出金・承認の観測記録](../phase-1-verification.md)

## 画面からノードへ

サービスが公開アドレスで支払いを受け取り、受け手自身が送信者の DB に依存せず着金を照会する最小例です。注文番号や商品の引渡しはアプリが別に管理します。取引は金額を残高から引く操作ではなく、出力全体を消費し、受取と釣銭を新しく作る操作です。

~~~mermaid
flowchart LR
    HTML["Transfer フォーム"] --> JS["basics.js"]
    JS --> A["Devnet API"]
    A --> SDK["WASM SDK：作成・署名・提出"]
    SDK --> N["Kaspa Node"]
    A --> I["REST Indexer：承認候補"]
    A --> N
~~~

| ファイル | 読む箇所 |
|---|---|
| [transfer/index.html](../../examples/01-basics/transfer/index.html) | 宛先、金額、プレビュー、署名、提出、承認フォーム |
| [basics.js](../../examples/01-basics/basics.js) | initialize、showDraft、api、perform。フォーム入力を送り、要約と状況を表示 |
| [wallet/devnet.mjs](../../examples/01-basics/wallet/devnet.mjs) | parseAmount、withUtxos、matchesOutputs、preview、updateDraft |
| [server.mjs](../../examples/01-basics/node-connection/server.mjs) | 接続時にネットワークを確認する withNode |
| [Scaffold Read Client](../../examples/scaffold/lib/client.mjs) | REST の所在と wRPC の承認ブロックを照合 |

### 1. 下書きの構築

[initialize](../../examples/01-basics/basics.js#L686) は Wallet セッションを取得して送金元を表示します。フォームから宛先、金額、任意の input を送ります。入力欄を編集するとプレビュー表示を消し、利用者がそのまま以前の下書きに署名しないようにします。

[preview](../../examples/01-basics/wallet/devnet.mjs#L268) は小数8桁までの金額を BigInt の sompi に変換します。1 KAS は100,000,000 sompi です。wRPC で取得した出力を成熟度と Covenant ID で分類し、入力指定があれば outpoint でも絞ります。WASM SDK の createTransactions は利用可能な入力、指定先への出力、釣銭、手数料を決めます。アプリは単一の最終支払であること、入出力の収支、出力の金額と Script の一致を確認してから、下書きをサーバーに保存します。

### 2. 署名と提出

[updateDraft](../../examples/01-basics/wallet/devnet.mjs#L324) は下書き ID と2分の期限を確認し、署名前・提出前の両方で入力を取り直します。署名時はサーバーにある Devnet Wallet の鍵で SDK が署名します。Cookie はセッションを参照する値であり、チェーン上の署名ではありません。秘密鍵は JSON に返りません。

提出の直前に TXID と submission-unknown を保持します。ノードから同じ ID の応答を確認した後に submitted になります。応答不明なら既知の TXID を先に照会します。別の入力でやり直すと同じ代金が二度支払われる可能性があります。

### 3. 承認と画面更新

[acceptance](../../examples/scaffold/lib/client.mjs#L20) は Devnet と Indexer の sink を確認します。REST の承認候補ブロックを wRPC でも取得し、chain block と照合できたとき accepted を返します。証跡が未反映なら not-yet-indexed、照会失敗なら indexer-unavailable です。Check acceptance は照会を再実行し、表示を更新します。

| HTTP 経路（共通接頭辞 /api/devnet/） | Request | 正常 Response |
|---|---|---|
| GET wallet | 本文なし | セッションがなければ null。あれば address、expiresAt、draft、lastTransfer の公開情報 |
| POST preview | destination: Devnet アドレス、amount: KAS 文字列、input: 任意の outpoint | id、to、amount、inputs、fee、change、signed: false。金額は sompi 文字列 |
| POST sign | id: プレビュー ID | 下書きの要約、signed: true |
| POST submit | id: 署名済み下書き ID | txid、state: submitted |
| GET acceptance?txid=… | 64桁の小文字16進 TXID | txid、state。accepted のとき block と source |

POST では HTTP の Origin と Wallet セッションを検査します。通常送金は SDK がアドレスに対応する Script Public Key を作り、ノードが既存出力、署名、収支などを検証します。この例では独自の Silverscript や状態を引き継ぐ Covenant を使いません。

| 異常条件 | 判定箇所 |
|---|---|
| 金額精度、自己アドレス、宛先形式やネットワーク不正 | API 入力検査の400 |
| 資金不足、期限切れ、未署名、入力消費済み | API の409 |
| SDK が単一の標準支払を構築できない | API の422 |
| 提出結果が確認できない | API の502。結果不明の TXID を照会する |
| Indexer 未反映 | HTTP は成功しても state は not-yet-indexed。支払失敗とは判定しない |

### Rails と比較する

フォーム、HTTP の振り分け、preview と updateDraft は、Rails の View、Controller、Service に近い役割です。ただし下書きや Cookie を保存しただけで資金は移動しません。Rails が DB の残高カラムを更新する設計とは異なり、Kaspa では各ノードが公開取引の入力と署名を検証し、正規の UTXO を決めます。

## 実践課題と理解度確認

1. 実測例の100 KASを入力、10 KASを受取として、Fee が0.003 KASなら釣銭がいくらか求めます。新規の送金は不要です。
2. なぜ sign の Request に宛先が含まれないか、preview の保存処理と照らして説明します。
3. [ローカルテスト](../../examples/01-basics/tests/devnet.test.mjs)で、未署名の送信がどこで拒否されるか説明します。

**確認**　署名済み、submitted、accepted はどう違いますか。提出応答が不明なら、何を調べますか。

**解答例**　署名済みは取引に支出認可が付いた状態、submitted はノードの提出応答を受けた状態、accepted は REST の承認候補を wRPC と照合した状態です。応答が不明なら、TXID と入力の状態を調べます。課題1の釣銭は89.997 KASです。

## 入力と出力を読み解く

下図は Phase 1 の公開実測値です。入力を送ったあとの元の出力は使用済みになり、受取と釣銭はそれぞれ別の outpoint を持ちます。outpoint とは「TXID と出力番号の組」です。

~~~mermaid
flowchart LR
    P["元の取引の出力 0：Alice 100 KAS"] -->|"消費する入力"| T["Alice から Bob への取引"]
    T --> R["新しい出力 0：Bob 10 KAS"]
    T --> C["新しい出力 1：Alice 89.997964 KAS"]
    T -.-> F["手数料 0.002036 KAS（入出力の差）"]
~~~

| どこで保持されるか | 何を確認するか |
|---|---|
| オフチェーン・アプリ | プレビュー ID、期限と署名の進行。フォームが変わると表示は消えるが、支出は起こらない |
| ノードの処理・承認後のチェーン | 旧 outpoint の消費、新出力の金額と支出条件。ノードに提出した時点で承認済みとは限らない |
| オフチェーン・Indexer | チェーンを取り込んで承認候補を検索可能にする。アプリは候補を wRPC と照合して表示する |

**コードを変更する練習**　独立した作業領域で [Transfer の HTML](../../examples/01-basics/transfer/index.html) の Amount のラベルに「KAS」と単位を明示する別表現を試し、id=amount を維持した場合と変えた場合を比較してください。[フォーム側の参照](../../examples/01-basics/basics.js#L736)が同じ ID に依存するため、ラベルだけなら取得する値は同じです。送金を行わずに HTML と JavaScript の対応を確認できます。
