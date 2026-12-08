# UTXO Management

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/utxo-management) · [画面操作の完全な手順](../../examples/01-basics/utxo-management/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Devnet アドレスとページ番号を指定します。ページは1からで、1ページは最大100件です。 |
| 実行できる状態 | UTXO Index が有効であること。Use input は自分のウォレットの利用可能な出力で表示されます。 |
| 操作後の結果 | outpoint、金額、DAA、利用可否を表示します。Use input は選択した outpoint を Transfer に引き継ぎます。 |
| 主な拒否・エラー | 不正なアドレスやページ番号は400。照会後に別取引で使われた出力は、送金時の再照会で利用できなくなります。 |

## 01–05｜何を学ぶか

残高を構成する支出候補を1件ずつ見る。複数の支出候補から入力を指定するウォレットや、送金前後の照合。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![UTXO Management の初期画面](images/utxo-management/01-initial.png)

初期状態から手順を追うときは、アドレスを照会し、一覧の TXID と出力番号、金額、Coinbase と成熟度を比較します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Devnet address** | 残高や UTXO を調べたい公開アドレス（kaspadev:…）を入力します。 |
| **Check utxo management** | 指定アドレスの未使用出力を取得して、outpoint、金額、成熟度を一覧にします。 |
| **Previous** | UTXO 一覧を前のページに戻します。 |
| **Next** | UTXO 一覧を次のページに進めます。 |
| **Use input** | 対象 outpoint を入力候補として引き継ぎ、Transfer 画面へ移動します。送金はまだ行いません。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Total** | 照会結果の UTXO を合計した金額です。 |
| **Spendable** | 通常の送金で使用できると判定された金額です。未成熟な採掘報酬や Covenant 付き出力は除かれます。 |
| **UTXOs** | 照会で見つかった未使用出力数です。 |
| **Virtual DAA score** | ノードが現在見ている仮想状態の DAA Score。時間条件や Coinbase 成熟度を比較する基準です。 |
| **Outpoint** | 出力を特定する元の TXID と出力番号の組です。 |
| **KAS** | 1件の出力の金額を KAS で表示します。 |
| **DAA score** | その出力に記録されたブロックの DAA Score です。 |
| **Status** | 利用可能なら Spendable、未成熟な Coinbase なら残り DAA、Covenant 付きならその ID を表示します。 |
| **Action** | 自分の利用可能な出力を選んだ場合に Use input で Transfer へ移れます。 |

資金を伴う続きの画面は、上の操作手順と公開検証記録を併用してください。[撮影範囲](screenshots.md)

## 08–12｜画面操作から実装へ

~~~mermaid
flowchart LR
  UI["画面"] --> API["Node.js HTTP API"] --> SDK["WASM SDK"] --> Node["Devnet ノード"]
  Node --> API
  API --> UI
~~~

[HTML と入力項目](../../examples/01-basics/utxo-management/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L686) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs)

GET `/api/devnet/account?address=…&page=1` が utxos、page、pages を返します。ページ番号は正の整数。100件ずつ返し、上限より大きいページは最終ページに合わせます。

[該当箇所](../../examples/01-basics/wallet/devnet.mjs#L245)

~~~js
const { entries } = await rpc.getUtxosByAddresses([account]);
~~~

withUtxos は指定アドレスの RPC 結果を取得し、現在の DAA Score と合わせて表示用の行にします。コールバックが終わったら WASM の各 entry を解放します。

## 13–16｜取引・UTXO・契約

読み取り。この操作で消費される入力と生成される出力はありません。

この手順に専用の Silverscript はありません。ここで扱う処理の範囲は上の API と画面フローで確認できます。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

古い一覧で未使用に見えても、別取引が同じ outpoint を消費すると利用できない。

**検証区分 Verified**。Alice の入金 :0 を送金に使い、Bob の :0 と Alice の :1 が生成されました。無効ページは HTTP で拒否します。

テストソース　[devnet.test.mjs](../../examples/01-basics/tests/devnet.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 1 の検証記録](../phase-1-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum にも JSON-RPC と Indexer があります。ETH 残高は Account の状態を取得し、Kaspa のように outpoint の集合を列挙して合計する操作とは異なります。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　同じ TXID から2出力ができたとき、Transfer に片方だけを渡すために必要な値を答えます。

[処理のソース](../../examples/01-basics/basics.js#L686)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　出力番号を加えた outpoint が必要です。TXID だけでは受取と釣銭を識別できません。

### 解答例

古い一覧で未使用に見えても、別取引が同じ outpoint を消費すると利用できない。追跡する状態の例は「読み取り」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)

## 入力、出力番号、成熟

画面では TXID と番号をセットで読みます。Phase 1 の Alice → Bob では出力 :0 が Bob、:1 が Alice の釣銭です。どちらも TXID は同じなので、TXID だけを記録してもどちらの資金を指すか分かりません。Coinbase の成熟は `utxoRow` が入力の DAA と現在値を使って比較し、送金の入力選択は `spendable` を使います。[表示と成熟の回帰](../../examples/01-basics/tests/devnet.test.mjs)
