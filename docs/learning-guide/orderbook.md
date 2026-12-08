# Orderbook

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/orderbook) · [画面操作の完全な手順](../../examples/04-defi/orderbook/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | トークン・注文出力、参加者、数量、1 KET 当たりの指値を指定します。売値は1 sompi〜100 KASです。 |
| 実行できる状態 | 売りには保有トークン、約定には未使用の注文と代金、取消には所有者の権限が必要です。固定 Buy は特定の売り出力を対象にします。 |
| 操作後の結果 | 全量約定または一部約定を行い、部分約定で残余注文を生成します。固定 Buy の約定・取消も扱います。 |
| 主な拒否・エラー | 価格範囲外は400。代金不足、古い出力、条件に合わない約定を拒否します。汎用の買い板と価格時間優先は提供していません。 |

## 01–05｜何を学ぶか

売り注文を UTXO にして全部・一部の約定や取消を試す。固定値で売りたい注文を公開する売買画面。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Orderbook の初期画面](images/orderbook/01-initial.png)

初期状態から手順を追うときは、Place → Fill または Cancel。部分約定なら残りの注文出力を比較します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Issue 1,000 KET** | 注文に使う1,000 KET を発行します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Token or order UTXO** | 分配するトークン、または約定・取消する注文出力を選びます。 |
| **Recipient, taker or wallet for KAS return** | 分配先、注文の買い手、または回収するウォレットを選びます。 |
| **Limit price (KAS/KET)** | 1 KET 当たりの売値を KAS で入力します。 |
| **Quantity to distribute or fill** | 分配または部分約定に使う KET 数量を指定します。 |
| **Distribute KET** | 発行済み KET を選んだ参加者へ分配します。 |
| **Place Sell Order** | トークンを売り注文の条件でロックします。 |
| **Fill Sell Order** | 指定数量を購入します。部分約定なら残量の注文が後継として作られます。 |
| **Cancel Order** | 売り手として未約定分を回収します。 |
| **Verify Order** | 注文に関係する取引の承認と出力を確認します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Invalid transaction** | 不正な注文・約定候補の種類を選びます。 |
| **Test Invalid Order** | 選択した候補が拒否される理由を確認します。 |
| **Lock Buy Order** | 対象の売り注文を指定した買い注文に KAS をロックします。 |
| **Execute Match** | 選択した売りと買いの出力を同じ取引で決済します。 |
| **Cancel Buy Order** | 買い注文を取り消し、ロックしていた KAS を回収します。 |
| **Buy order** | 約定・取消の対象とする買い注文を選びます。 |
| **Filter live orders by outpoint or role** | 表示中の注文を outpoint または参加者名で絞り込みます。 |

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

[HTML と入力項目](../../examples/04-defi/orderbook/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1358) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/04-defi/orderbook/scripts/orderbook.mjs#L12)

GET `/api/devnet/orderbook/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createOrderbook({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
~~~

createOrderbook の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

旧注文 → 約定資産・代金・残余注文、または取消。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [bid.sil](../../examples/04-defi/orderbook/contracts/bid.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 1);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

Phase 22 の Buy は特定売り出力に結び付く。一般的な買い板や価格時間優先は別課題。

**検証区分 Partial**。

テストソース　[advanced.py](../../examples/04-defi/orderbook/tests/advanced.py) · [live.py](../../examples/04-defi/orderbook/tests/live.py) · [policy.py](../../examples/04-defi/orderbook/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 14 の検証記録](../phase-14-orderbook-verification.md) · [追加の固定 Buy 検証](../phase-22-advanced-orderbook-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　売り100のうち30だけ約定した場合、70の状態と旧注文の識別子をどう扱うか答えます。

[処理のソース](../../examples/04-defi/orderbook/scripts/orderbook.mjs#L12)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　旧注文を消費し、約定分と残余70の後継を区別します。出力番号を含め新しく得た outpoint を追います。

### 解答例

Phase 22 の Buy は特定売り出力に結び付く。一般的な買い板や価格時間優先は別課題。追跡する状態の例は「旧注文 → 約定資産・代金・残余注文、または取消」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
