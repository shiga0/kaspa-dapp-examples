# Native Lending

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/lending) · [画面操作の完全な手順](../../examples/04-defi/lending/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 借入条件に貸出単位、固定利息、担保額（sompi）、期限（DAA）を指定します。担保認証では正規 Oracle を参照します。 |
| 実行できる状態 | 未使用の融資申込・契約、担保や返済に必要な資産、別の手数料入力が必要です。 |
| 操作後の結果 | 引受・追加担保・返済と担保回収・期限後処理を行えます。Oracle を使った担保率125%以上の認証経路があります。 |
| 主な拒否・エラー | 古い契約、資金不足、認証条件不成立で進めません。期限後処分は市場清算と区別します。 |

## 01–05｜何を学ぶか

個別の担保付き融資で借入・返済・期限後処理を試す。返済時に担保を戻す条件付きの信用取引。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Native Lending の初期画面](images/lending/01-initial.png)

初期状態から手順を追うときは、Offer→Accept→Repay を追い、期限後処理の条件と区別する。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Issue 1,000 Demo Units** | 融資実験に使う1,000単位のデモ資産を発行します。 |
| **Token lot** | 配分・返済・移転・結合などに使うトークン出力を選びます。 |
| **Second token lot to merge** | 結合の2番目の入力出力を選びます。 |
| **Units to allocate** | 選んだ受取役へ配分するデモ資産の数量を指定します。 |
| **Recipient** | 分配するデモ資産を受け取る参加者を選びます。 |
| **Allocate Units** | 指定数量の貸出用デモ資産を受取役へ割り当てます。 |
| **Merge Lots** | 選んだ2つの出力を消費し、合計単位を持つ1つの出力にまとめます。 |
| **Fixed interest (units)** | 返済で元本に上乗せするデモ資産の固定単位数です。 |
| **Collateral (sompi)** | 担保に入れる KAS を sompi の整数で指定します。 |
| **Term (DAA scores)** | 融資の期限を DAA Score の差で指定します。 |
| **Bind this session’s accepted Oracle feed for collateral certification** | このセッションで承認済みの価格 feed を担保評価の参照先として固定します。 |
| **Create Loan Offer** | 貸し出す資産・担保・利息・期限の条件を持つ申込出力を作ります。 |
| **Available offer** | 引き受けまたは取り消す融資申込を選びます。 |
| **Accept Loan and Lock Collateral** | 選んだ条件で融資を引き受け、同じ処理で担保をロックします。 |
| **Cancel Offer** | 未成立の申込を取り消して、貸出用資産を戻します。 |
| **Active loan** | 追加担保、返済、期限後処理の対象とする融資を選びます。 |
| **Additional collateral (sompi)** | 現在の担保に追加する KAS を sompi で指定します。 |
| **Add Collateral** | 選んだ融資またはポジションに担保を追加します。 |
| **Repay and Recover Collateral** | 元本と利息を返し、ロックされた担保を回収します。 |
| **Claim Collateral After Deadline** | 期限条件成立後に契約で定めた担保請求を行います。 |
| **Certify Collateral at 125% or Above** | 指定された価格 feed で担保率が125%以上か検証する経路を実行します。 |
| **Retire Selected Demo Lot and Recover Carrier** | 選択したデモ資産の出力を廃止し、付随する KAS を回収します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return KAS to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |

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

[HTML と入力項目](../../examples/04-defi/lending/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L2092) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/04-defi/lending/scripts/lending.mjs#L22)

GET `/api/devnet/lending/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/lending/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createLending({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode, runOracle }) {
~~~

createLending の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

貸出・担保出力 → 返済と返還、または契約上の期限後処理。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [loan.sil](../../examples/04-defi/lending/contracts/loan.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(OpCovInputCount(loan) == 1 && OpAuthOutputCount(index) == 1);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

正規 Oracle を評価に利用できるが、市場清算・共有 Pool は未実装。

**検証区分 Partial**。

テストソース　[live.py](../../examples/04-defi/lending/tests/live.py) · [valuation.test.mjs](../../examples/04-defi/lending/tests/valuation.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 25 の検証記録](../phase-25-lending-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　担保率125%以上を認証する試験が成功しただけで、市場清算ができたと言えるか説明します。

[処理のソース](../../examples/04-defi/lending/scripts/lending.mjs#L22)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　担保評価の認証と、市場価格による自動清算は別です。返済や期限後処分の経路を検証済み機能と区別します。

### 解答例

正規 Oracle を評価に利用できるが、市場清算・共有 Pool は未実装。追跡する状態の例は「貸出・担保出力 → 返済と返還、または契約上の期限後処理」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
