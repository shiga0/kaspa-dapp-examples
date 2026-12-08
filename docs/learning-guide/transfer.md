# Transfer

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/transfer) · [画面操作の完全な手順](../../examples/01-basics/transfer/USAGE.md)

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

## 08–12｜画面操作から実装へ

~~~mermaid
flowchart LR
  UI["操作・表示"] --> API["Devnet HTTP API"] --> Logic["サンプルの処理・SDK"]
  Logic --> Node["ノード：提出／照会"]
  Node --> Index["Indexer REST：履歴・承認"]
  Index --> Logic
  Logic --> UI
~~~

[HTML と入力項目](../../examples/01-basics/transfer/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L686) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs)

POST `/api/devnet/preview` に destination、amount、任意の input を渡します。応答の id を POST `/api/devnet/sign` と POST `/api/devnet/submit` に渡すため、署名ステップで宛先を再入力しません。GET `/api/devnet/acceptance?txid=…` で承認を照会します。下書きの期限切れ・入力変更は 409、SDK が標準の単一取引を作れなければ 422。

[該当箇所](../../examples/01-basics/wallet/devnet.mjs#L285)

~~~js
result = await sdk.createTransactions({
~~~

preview は RPC、ノード情報、タイムアウト用 signal、wallet、入力 JSON を受け取ります。成熟・入力指定で絞り、受取・手数料・釣銭の収支を照合してから下書きを返します。updateDraft は下書き ID と未使用入力を再確認して署名または送信します。

## 13–16｜取引・UTXO・契約

Alice の100 KASを消費 → Bob 10 KASとAliceの釣銭89.997964 KAS。手数料0.002036 KAS。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

この手順に専用の Silverscript はありません。通常取引は既存の KAS 支出条件を使います。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

署名前に宛先と手数料を確認し、署名と送信それぞれで入力がまだ未使用か照合する。

**検証区分 Verified**。異なる送信先へ10 KASを実送信し照合しました。署名を飛ばした場合や入力が消費済みの場合はアプリが拒否しました。

テストソース　[devnet.test.mjs](../../examples/01-basics/tests/devnet.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 1 の検証記録](../phase-1-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum の ETH 送金は Account の残高と nonce を更新します。Kaspa の送金では具体的な UTXO を消費し、必要に応じて釣銭出力を作ります。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### 解答例

署名前に宛先と手数料を確認し、署名と送信それぞれで入力がまだ未使用か照合する。追跡する状態の例は「Alice の100 KASを消費 → Bob 10 KASとAliceの釣銭89.997964 KAS。手数料0.002036 KAS」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](counter.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)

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
