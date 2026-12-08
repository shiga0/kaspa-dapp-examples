# Simple Voting

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/voting) · [画面操作の完全な手順](../../examples/05-governance/voting/USAGE.md)

## 01–05｜何を学ぶか

一つの状態 UTXO の YES または NO を1増やす。公開カウンターで更新ルールを全参加者が検証する。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Simple Voting の初期画面](images/voting/01-initial.png)

初期状態から手順を追うときは、Compile → Create Voting → Vote Yes／Vote No。承認後の履歴を比較します。

![コンパイル結果](images/voting/02-compile.png)

投票状態を拘束する成果物を表示しています。コンパイル自体で投票数や UTXO は変化しません。

HTML の主な入力ラベルとボタンは **Vote Yes**、**Vote No**、**Create Voting · lock 1 KAS**、**Refresh**、**Compile**、**Test Invalid Vote**。自分が操作する項目が画面に出ない場合は、先行ステップとセッションを確認してください。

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

[HTML と入力項目](../../examples/05-governance/voting/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L234) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/01-basics/counter/counter.mjs#L54)

GET `/api/devnet/voting/status` と `/compile` で状態と成果物を取得します。POST `/api/devnet/voting/vote` が表示中の outpoint と choice を受け、共通 Covenant 実装に add として渡します。

~~~js
export function createStateCovenant({ sdk, RequestError, withUtxos, inputId, acceptance }, model) {
~~~

createStateCovenant の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

YES/NO の片方だけが増えた後継。同じ Covenant ID。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [simple-voting.sil](../../examples/05-governance/voting/contracts/simple-voting.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(choice >= 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

同一人物の複数票を許容する。票数とオーバーフローを制約する。

**検証区分 Verified**。

テストソース　[live-race.mjs](../../examples/05-governance/voting/tests/live-race.mjs) · [voting.test.mjs](../../examples/05-governance/voting/tests/voting.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 3 の検証記録](../phase-3-voting-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### 解答例

同一人物の複数票を許容する。票数とオーバーフローを制約する。追跡する状態の例は「YES/NO の片方だけが増えた後継。同じ Covenant ID」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](dao.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
