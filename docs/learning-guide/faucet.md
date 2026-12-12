# Faucet

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/faucet) · [画面操作の完全な手順](../../examples/01-basics/faucet/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Devnet 受取アドレスと、設定上限内の正の金額（小数8桁以内）を指定します。未指定なら設定の既定額です。 |
| 実行できる状態 | Faucet がローカル Devnet で有効で、成熟した原資と手数料を供給できること。前回の払い出し中は待ちます。 |
| 操作後の結果 | Faucet が署名・提出し TXID を返します。受取人の残高への反映は承認後に照会します。 |
| 主な拒否・エラー | 上限超過・金額やアドレスの不正は400。処理中や前回送信の Mempool 滞留は409。 |

## 01–05｜何を学ぶか

既存 Devnet の採掘報酬を原資にテスト KAS を配る。学習者が自分で Miner を組まずに送金を試す開発用窓口。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Faucet の初期画面](images/faucet/01-initial.png)

初期状態から手順を追うときは、公開 Devnet アドレスと金額を指定し Request KAS。既定額は設定と画面を確認して必要額だけを申請する。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Recipient Devnet address** | 受取先の公開 Devnet アドレス（kaspadev:…）を入力します。 |
| **Amount (KAS)** | 送金または払い出しの金額を KAS で入力します。手数料は別に確認します。 |
| **Request KAS** | 公開受取先に指定分のテスト KAS の払い出しを依頼します。 |
| **Check acceptance** | TXID から承認状況を照会します。未反映の場合は送金を再実行せず照会を待ちます。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Faucet address** | テスト KAS を配布する元の公開アドレスです。 |
| **Spendable** | 通常の送金で使用できると判定された金額です。未成熟な採掘報酬や Covenant 付き出力は除かれます。 |
| **Total** | 照会結果の UTXO を合計した金額です。 |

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

[HTML と入力項目](../../examples/01-basics/faucet/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L121) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs)

GET `/api/devnet/faucet` が公開アドレス、残高、既定額と上限を返します。POST に destination と任意の amount を渡すと、サーバーが preview・sign・submit を行い TXID と送信状態を返します。上限超過は 400、処理中は 409。承認は TXID で別途照会します。

[該当箇所](../../examples/01-basics/wallet/devnet.mjs#L670)

~~~js
if (pool.entries.some(entry => entry.sending.length)) {
~~~

通常送金の preview と updateDraft を共用します。Faucet の公開鍵に対応する資金を連続で支出して入力が競合しないよう、Mempool に同アドレスからの送信が残る場合は待ちます。

## 13–16｜取引・UTXO・契約

Faucet 入力 → 受取 UTXO と Faucet の釣銭。報告書では100 KAS着金を確認。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

この手順に専用の Silverscript はありません。通常取引は既存の KAS 支出条件を使います。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

上限、宛先のネットワーク、前回送信中の重複、成熟済み入力を検査する。

**検証区分 Verified**。既定値の100 KASと手動設定の5 KASを確認しました。0 KAS、上限超過、Devnet 外形式は API が拒否しました。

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

### このサンプルの設計を説明する

**課題**　前回の払い出しが処理中の場合、Request KAS を繰り返す代わりに何を操作しますか。

[処理のソース](../../examples/01-basics/basics.js#L121)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　既知の TXID で Check acceptance を行います。Faucet の送信用 UTXO が複数要求で競合することを避けます。

### 解答例

上限、宛先のネットワーク、前回送信中の重複、成熟済み入力を検査する。追跡する状態の例は「Faucet 入力 → 受取 UTXO と Faucet の釣銭。報告書では100 KAS着金を確認」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](balance.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)

## 既定額と原資を混同しない

既定額と上限は配布 API の設定です。実際に配れる金額は Faucet の **spendable** を見ます。Phase 1 では報酬が DAA で1,000に達するまで成熟額0を確認しました。Miner の報酬先の変更はこのボタンの処理には含まれません。今回の撮影でも採掘構成の操作は行っていません。

[鍵管理と起動手順](../../examples/01-basics/faucet/README.md) · [異常系の回帰](../../examples/01-basics/tests/devnet.test.mjs)
