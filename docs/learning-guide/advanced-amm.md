# Advanced Native AMM

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/advanced-amm) · [画面操作の完全な手順](../../examples/04-defi/amm/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 交換条件に加え、固定 LP の Alice または Bob、追加する KET 出力、回収に使う持分数を指定します。 |
| 実行できる状態 | 現在の未使用プールと資金が必要です。回収には十分な保有持分が必要です。 |
| 操作後の結果 | 双方向交換と0.3%の交換手数料、提供・部分回収・プール終了を扱います。交換手数料は準備金に残り、ネットワーク手数料は別です。 |
| 主な拒否・エラー | 古い outpoint、持分超過、残る参加者の最低回収条件を満たせない変更を拒否します。持分を別の利用者へ移転する機能はありません。 |

## 01–05｜何を学ぶか

固定参加者の LP 持分、手数料、回収を加えたプール。共同で流動性を出し入れする市場。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Advanced Native AMM の初期画面](images/advanced-amm/01-initial.png)

初期状態から手順を追うときは、割当、拠出、Swap、部分回収と終了で LP と準備金を比較します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Issue 10,000 KET** | この AMM 用のデモ KET を発行します。 |
| **Initialize 1,000 KET / 10 KAS** | 1,000 KET と10 KAS を初期準備金としてプールを作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Direction** | KAS→KET の買い、または KET→KAS の売りを選びます。 |
| **Trader or wallet for KAS return** | 交換を行う参加者、または KAS を Faucet へ戻す役を選びます。 |
| **KAS input (sompi)** | 買いに投入する KAS を sompi の整数で入力します。1 KAS は1億 sompi です。 |
| **KET input for a sell** | 売りで消費する KET 出力を選びます。 |
| **Minimum output (KET or sompi)** | 許容する最低受取額。買いは KET、売りは KAS の sompi で指定します。 |
| **Get Quote** | 現在の準備金から想定受取額と交換後の準備金を見積もります。 |
| **Execute Swap** | 画面で確認した条件で交換取引を提出します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Issuer KET to allocate to Bob** | 発行者が保有する KET から Bob に割り当てる数量を入力します。 |
| **Allocate KET to Bob** | 指定した KET を Bob に割り当て、流動性追加に使えるようにします。 |
| **Liquidity provider** | 持分を追加・回収する提供者を Alice または Bob から選びます。 |
| **KET lot to add** | 流動性の追加に使う KET 出力を選びます。 |
| **Add Liquidity** | 選択した KET と必要な KAS を準備金に加え、選んだ提供者の持分を更新します。 |
| **Shares to burn** | 回収と引き換えに削除する LP 持分の数量を入力します。 |
| **Remove Liquidity** | 指定持分に応じた KET と KAS を回収します。 |
| **Invalid withdrawal** | 不正な署名者、受取先、減額から回収のテストケースを選びます。 |
| **Test Invalid Withdrawal** | 選択した不正回収が拒否されることを確認します。 |
| **Invalid KAS-to-KET swap** | 数量の水増し、準備金や ID の変更、最低受取額違反などを選びます。 |
| **Test Invalid Swap** | 不正な交換候補の拒否を確認します。 |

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

[HTML と入力項目](../../examples/04-defi/amm/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1466) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/04-defi/amm/scripts/amm.mjs#L7)

GET `/api/devnet/advancedamm/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createAmm({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }, { advanced = false } = {}) {
~~~

createAmm の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

旧 Pool → 交換・拠出・回収後の Pool、または終了時の配分。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [advanced.sil](../../examples/04-defi/amm/contracts/advanced.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(total > 0 && total <= 10000);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

固定2 LP を扱う。移転可能 LP Token と共通資産は未達。

**検証区分 Partial**。

テストソース　[advanced_policy.py](../../examples/04-defi/amm/tests/advanced_policy.py) · [live.py](../../examples/04-defi/amm/tests/live.py) · [policy.py](../../examples/04-defi/amm/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 23 の検証記録](../phase-23-advanced-amm-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　交換手数料とネットワーク Fee がそれぞれどこへ行くか説明します。

[処理のソース](../../examples/04-defi/amm/scripts/amm.mjs#L7)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　交換手数料は準備金に残ります。ネットワーク Fee は取引の入出力差として扱います。

### 解答例

固定2 LP を扱う。移転可能 LP Token と共通資産は未達。追跡する状態の例は「旧 Pool → 交換・拠出・回収後の Pool、または終了時の配分」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)

## Quote から Swap までの境界

画面は現在の Pool outpoint、方向、参加者、最低受取額、売り手の Token 入力または買い手の金額を送ります。Quote は次の Reserve を見積もる段階です。画面は見積時のパラメータを保持し、方向や最低受取額が変わると見積を取り消します。サーバーは Swap でも送られた outpoint が現行の Pool と一致することを検査します。別の約定を挟んだ旧 outpoint なら HTTP 409 です。

Phase 23 では売買の 0.3% の手数料を Reserve に残します。ノードへ払うネットワーク Fee は履歴の別項目です。Alice／Bob の持分変更、部分回収、全持分焼却時の終了を、Total shares と Reserve の推移で照合します。

[画面の Quote と Swap](../../examples/01-basics/basics.js#L1466) · [現在の Pool と入力検査](../../examples/04-defi/amm/scripts/amm.mjs#L257) · [専用の LP 検証](../../examples/04-defi/amm/tests/advanced_policy.py)
