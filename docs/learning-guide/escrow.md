# Escrow

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/escrow) · [画面操作の完全な手順](../../examples/02-payments/escrow/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 取引説明と支出経路を選びます。預託元本は10 KAS。受取先は設定済みの Buyer または Seller です。 |
| 実行できる状態 | 預託済みの未使用出力、経路に必要な署名、元本とは別の手数料入力が必要です。正常支払いは Buyer、合意返金は Buyer と Seller、仲裁は Arbiter と受取側の署名で進めます。 |
| 操作後の結果 | 元本全額を固定先へ移し、承認後に Released または Refunded と表示します。 |
| 主な拒否・エラー | 必要な署名を欠く候補、改変した宛先・元本は契約を満たしません。別入力が手数料を負担できなければ構築時に止まります。 |

## 01–05｜何を学ぶか

預かった代金を、合意または仲裁に応じて固定先へ決済する。売り手と買い手が互いに信用し切れない商品取引。配送の事実は当事者・仲裁者が判断する。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Escrow の初期画面](images/escrow/01-initial.png)

初期状態から手順を追うときは、参加者 → 預託 → 経路別の署名 → Submit → 受取を照合。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Trade description (off-chain)** | 商品の説明や契約を識別する文です。アプリで管理する表示情報です。 |
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Escrow** | 買い手、売り手、仲裁者と決済条件を関連付けて Escrow を準備します。 |
| **Deposit** | 買い手が10 KAS を Escrow の保管出力へ預けます。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Release Payment** | 買い手が売り手への通常支払いの案を選びます。 |
| **Request Refund** | 買い手に返金する合意経路の案を作ります。 |
| **Approve Refund as Seller** | 合意返金案に売り手として承認を加えます。 |
| **Arbitrate to Buyer / Arbitrate to Seller** | 仲裁結果の受取先を買い手または売り手にする経路を選びます。必要な2者の承認をそろえます。 |
| **Sign as** | 現在の取引案に署名する役を選びます。 |
| **Sign Transaction** | 選んだ参加者の鍵で現在の合意案へ署名します。 |
| **Submit Transaction** | 必要な署名がそろった取引をノードへ提出します。 |
| **Test Unauthorized Spend** | 必要な署名や権限を欠く Escrow 支出の拒否を確認します。 |
| **Return Buyer Funds / Return Seller Funds** | 買い手または売り手の通常残高を Faucet に戻します。 |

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

[HTML と入力項目](../../examples/02-payments/escrow/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L760) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/02-payments/escrow/scripts/escrow.mjs#L39)

GET `/api/devnet/escrow/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/escrow/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createEscrow({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }) {
~~~

createEscrow の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

預託10 KAS → 指定先の10 KAS。手数料は別入力。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [escrow.sil](../../examples/02-payments/escrow/contracts/escrow.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(buyer != seller);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

通常支払、双方返金、両方向の仲裁で署名条件を分ける。元本と手数料入力を分離する。

**検証区分 Verified**。Phase 7 の4経路を確認。最近の使用手順再試験では一部が 502 で止まり、初回の証跡と別に記録されています。

テストソース　[escrow_test.py](../../examples/02-payments/escrow/tests/escrow_test.py) · [最近の手順検証](../usage-verification.md)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 7 の検証記録](../phase-7-escrow-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　売り手との合意返金と仲裁返金で誰が署名し、元本の行方がどう同じかを説明します。

[処理のソース](../../examples/02-payments/escrow/scripts/escrow.mjs#L39)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　合意は Buyer と Seller、仲裁返金は Buyer と Arbiter が承認し、どちらも固定 Buyer 宛です。

### 解答例

通常支払、双方返金、両方向の仲裁で署名条件を分ける。元本と手数料入力を分離する。追跡する状態の例は「預託10 KAS → 指定先の10 KAS。手数料は別入力」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
