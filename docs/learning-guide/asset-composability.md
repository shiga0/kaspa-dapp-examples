# Asset Composability

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/asset-composability) · [画面操作の完全な手順](../../examples/03-assets/composability/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 移転等に使う資産出力と、交換の場合は Carol の所定金額の KAS 出力を選びます。 |
| 実行できる状態 | 発行済みの同じ資産系列を使います。交換には有効な所有者と費用を含む利用可能入力が必要です。 |
| 操作後の結果 | 同じ資産系列で通常の移転・分割・結合と KAS との原子的な交換を試せます。 |
| 主な拒否・エラー | 代金や宛先の署名後改変、数量減少、系譜の変更を拒否します。Orderbook・AMM・Marketplace との共通化は研究範囲です。 |

## 01–05｜何を学ぶか

普通の移転と交換で同じ資産の系譜を使えるか確かめる。同一ポイントを複数の決済操作で使う設計。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Asset Composability の初期画面](images/asset-composability/01-initial.png)

初期状態から手順を追うときは、同じ資産を移転・分割後、Swap を行う経路で ID と数量を見ます。

### 入力欄とボタンの意味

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
| **Quantity (KET)** | 移転または分割する数量を KET の整数で指定します。 |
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

[HTML と入力項目](../../examples/03-assets/token/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L914) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/03-assets/token/scripts/token.mjs#L11)

GET `/api/devnet/composability/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createToken({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }, { composable = false } = {}) {
~~~

createToken の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

同じ資産系列の入力 → 移転または交換後の出力。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [fixed-supply.sil](../../examples/03-assets/token/contracts/fixed-supply.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(next.length > 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

同名の資産の互換性は仮定しない。Orderbook・AMM・Marketplace 接続は研究範囲。

**検証区分 Partial**。

テストソース　[live.py](../../examples/03-assets/composability/tests/live.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 19 の検証記録](../phase-19-asset-composability-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　同一トークンを通常移転と交換に使える根拠と、名称だけが同じ別資産を除外する根拠を区別します。

[処理のソース](../../examples/03-assets/token/scripts/token.mjs#L11)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　出力が正規の資産系列に属することと数量保存を照合します。名前の一致は同じ系列の証明ではありません。

### 解答例

同名の資産の互換性は仮定しない。Orderbook・AMM・Marketplace 接続は研究範囲。追跡する状態の例は「同じ資産系列の入力 → 移転または交換後の出力」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
