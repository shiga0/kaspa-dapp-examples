# Balance

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/balance) · [画面操作の完全な手順](../../examples/01-basics/balance/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 公開 Devnet アドレス（kaspadev:…）を指定します。 |
| 実行できる状態 | 接続先の UTXO Index が有効であること。自分のウォレットの生成や入金なしでも公開アドレスを照会できます。 |
| 操作後の結果 | 合計、通常送金に使える金額、UTXO 件数、現在の DAA Score を表示します。未成熟の Coinbase や Covenant 付き出力は利用可能額から除きます。 |
| 主な拒否・エラー | 無効なアドレスは400、UTXO Index が無効なら503です。残高0は正常です。 |

## 01–05｜何を学ぶか

現在の UTXO から合計と利用可能額を集計する。入金確認や送金可否の確認。Rails の残高カラムとは更新主体が違う。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Balance の初期画面](images/balance/01-initial.png)

初期状態から手順を追うときは、公開 Devnet アドレスを入力して Check balance。Total と Spendable の差を見ます。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Devnet address** | 残高や UTXO を調べたい公開アドレス（kaspadev:…）を入力します。 |
| **Check balance** | 指定アドレスの合計残高と利用可能な残高を読み出します。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Total** | 照会結果の UTXO を合計した金額です。 |
| **Spendable** | 通常の送金で使用できると判定された金額です。未成熟な採掘報酬や Covenant 付き出力は除かれます。 |
| **UTXOs** | 照会で見つかった未使用出力数です。 |
| **Virtual DAA score** | ノードが現在見ている仮想状態の DAA Score。時間条件や Coinbase 成熟度を比較する基準です。 |

資金を伴う続きの画面は、上の操作手順と公開検証記録を併用してください。[撮影範囲](screenshots.md)

## 08–12｜画面操作から実装へ

~~~mermaid
flowchart LR
  UI["画面"] --> API["Node.js HTTP API"] --> SDK["WASM SDK"] --> Node["Devnet ノード"]
  Node --> API
  API --> UI
~~~

[HTML と入力項目](../../examples/01-basics/balance/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L686) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs)

GET `/api/devnet/account?address=…` はアドレスを検証し、total、spendable、utxoCount、virtualDaaScore を返します。金額は sompi の十進文字列です。UTXO Index が無効なら 503 を返します。

[該当箇所](../../examples/01-basics/wallet/devnet.mjs#L256)

~~~js
const spendable = rows.reduce((sum, row) => sum + (row.spendable ? BigInt(row.amount) : 0n), 0n);
~~~

accountInfo は RPC 情報、アドレス、ページを受け取り、UTXO の金額を BigInt で加算します。公開 JSON へ返す直前に文字列にするため、大きな整数を浮動小数点へ丸めません。

## 13–16｜取引・UTXO・契約

読み取り。この操作で消費される入力と生成される出力はありません。

この手順に専用の Silverscript はありません。ここで扱う処理の範囲は上の API と画面フローで確認できます。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

未成熟 Coinbase や Covenant ID 付き出力は Total に含まれても、通常送金の Spendable には入りません。

**検証区分 Verified**。入金後100 KAS の実残高を確認し、合成 UTXO のテストでは成熟境界を確認しました。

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

**課題**　同じアドレスに未成熟の報酬と通常出力があるとき、Total と Spendable がどうなるか説明します。

[処理のソース](../../examples/01-basics/basics.js#L686)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　Total は両方を集計します。通常送金に利用できない行を Spendable から除外します。

### 解答例

未成熟 Coinbase や Covenant ID 付き出力は Total に含まれても、通常送金の Spendable には入りません。追跡する状態の例は「読み取り」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](utxo-management.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)

## 数字を手で確認する

Phase 1 の Alice の残高は、Faucet の承認後に 100 KAS、Bob に10 KASを送り手数料が0.002036 KASかかった後に 89.997964 KAS です。どちらも Alice の UTXO は1件ですが、出力を指す TXID と番号は変わります。件数が同じという理由で残高も同じと考えないよう、[UTXO Management](utxo-management.md) を横に開いて比較します。[実測記録](../phase-1-verification.md)
