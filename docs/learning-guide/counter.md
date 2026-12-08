# Counter

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/counter) · [画面操作の完全な手順](../../examples/01-basics/counter/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 作成時は1 KAS をロックします。更新操作の増分は1で、現在表示している outpoint を使います。 |
| 実行できる状態 | Compile は読取操作です。Genesis には入金済みウォレットと手数料、更新には未使用の現在出力が必要です。 |
| 操作後の結果 | Genesis で count 0、Add 1 で同じ Covenant ID の後継を作ります。更新 Fee はロック額から差し引かれます。 |
| 主な拒否・エラー | 古い outpoint や残高不足は API で409。増分2の候補はローカル VM で拒否します。 |

## 01–05｜何を学ぶか

1つの UTXO に結び付いた整数を、1ずつ増やす Covenant。共有カウンターや順序番号の最小例。単一組織の採番なら DB のほうが単純。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Counter の初期画面](images/counter/01-initial.png)

初期状態から手順を追うときは、Compile → Create Counter。承認後に count 0 と outpoint を記録し、Test invalid +2 locally と Add 1 を区別して実行する。

![コンパイル結果](images/counter/02-compile.png)

Compile がソースを評価し、バイト数・アドレス・bytecode を返した画面です。ここで得たアドレスに取引を作る段階とは分かれています。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Counter · lock 1 KAS** | 1 KAS をロックして count 0 の最初の出力を作ります。 |
| **Add 1** | 現在の Counter 出力を消費し、count が1多い後継を作ります。 |
| **Test invalid +2 locally** | 増分2の候補をローカル Script VM で検証します。取引は送信しません。 |
| **Refresh state and acceptance** | 現在の Counter、outpoint、履歴、承認表示を読み直します。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Count** | 現在の Counter 状態の値です。 |
| **Locked value** | 現在の Counter 出力でロックされている KAS です。 |
| **Outpoint** | 出力を特定する元の TXID と出力番号の組です。 |
| **Covenant ID** | 契約の系譜を示す識別子です。同じ系譜の状態更新では出力の outpoint と区別します。 |
| **Script address** | 現在の Counter の Script に対応する支出条件付きアドレスです。 |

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

[HTML と入力項目](../../examples/01-basics/counter/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L157) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/01-basics/counter/counter.mjs#L43)

GET `/api/devnet/counter/status` がソース・現在状態・履歴を、GET `/api/devnet/counter/compile` が Script のバイト数・アドレス・bytecode を返します。POST create は初期化、POST add と check は画面で表示した outpoint を送ります。古い outpoint は 409。

~~~js
export function createCounter(dependencies) {
~~~

createCounter の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

旧 count 0 の1 KAS出力 → count 1 の0.997751 KAS出力。同じ Covenant ID、更新手数料0.002249 KAS。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [counter.sil](../../examples/01-basics/counter/counter.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(amount == 1);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

from=1 と to=1 で正規の後継数を制約し、require(amount == 1) で任意の値の注入を拒否する。

**検証区分 Verified**。実 Devnet で 0→1 を確認しました。+2 はローカル VM、古い outpoint は HTTP 409 で拒否しました。

テストソース　[counter.test.mjs](../../examples/01-basics/tests/counter.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 2 の検証記録](../phase-2-counter-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### 解答例

from=1 と to=1 で正規の後継数を制約し、require(amount == 1) で任意の値の注入を拒否する。追跡する状態の例は「旧 count 0 の1 KAS出力 → count 1 の0.997751 KAS出力。同じ Covenant ID、更新手数料0.002249 KAS」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](voting.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)

## 実測の outpoint と Script を照合する

| 観測対象 | Genesis | Add 1 |
|---|---|---|
| count | 0 | 1 |
| 出力番号 | 0 | 0 |
| ロックされた KAS | 1 | 0.997751 |
| 手数料 KAS | 0.042026 | 0.002249 |
| TXID | `cc732da13cec8ba3d62963c0327a8e116a37e9442a51186563c74f505c5d81ca` | `413c6153b16371a7056465bfb5df3e5106c30743f94b418253944b0278e89e6e` |

Covenant ID は両方で `52edd5c970cdf2722b94359ad97233b77361a318b5c6e21a541300b26b8b3c23`。Genesis の :0 が消費され、Add 1 の :0 が新しい状態になります。更新時は状態出力から費用を引く設計です。同じ「Counter」でも Scaffold は外部費用入力と回収経路を持ちます。

~~~mermaid
flowchart LR
    W["ウォレットの支出可能 UTXO"] --> G["Genesis"]
    G --> A["先祖 :0 / count 0 / 1 KAS"]
    A --> U["add(1) / Fee 0.002249 KAS"]
    U --> B["後継 :0 / count 1 / 0.997751 KAS"]
    G --> C["ウォレットへ釣銭"]
~~~

1. 初期のパラメータ `initial_count` をコンストラクタに与えると、対応する出力の Script が決まります。Phase 2 の初期コンパイル記録は106バイトです。
2. `contractInput` は編集中の outpoint、Covenant ID、金額が wRPC の出力行と一致することを確認します。
3. `fundTx` は後継 Script と binding を付けた出力を用意し、Mass を評価して必要手数料に合わせます。初期化にはウォレットへの釣銭も入ります。
4. ローカルで `add(1)` を評価してから送信します。+2 を試した場合は `require(amount == 1)` で拒否され、取引は送信しません。古い outpoint の更新はアプリが HTTP 409 で止めます。
5. REST が見つけた承認ブロック、wRPC の後継出力、画面の count と Covenant ID を照合します。ブラウザに表示された count だけで正規の状態とは判断できません。

[コンパイラ呼び出し・Builder・承認照会](../../examples/01-basics/counter/counter.mjs) · [Counter 回帰テスト](../../examples/01-basics/tests/counter.test.mjs) · [Phase 2 の実ノード証跡](../phase-2-counter-verification.md)
