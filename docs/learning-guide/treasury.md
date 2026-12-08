# DAO Treasury

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/treasury) · [画面操作の完全な手順](../../examples/05-governance/treasury/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 提案の題名・説明・受取先・支払額（sompi）・実行遅延（DAA）を指定します。 |
| 実行できる状態 | ガバナンス登録と Treasury を初期化し、支払いには正規の提案・承認・待機条件と未使用の出力が必要です。 |
| 操作後の結果 | 許可済みの支払いを別 Covenant の Treasury から実行します。全残高を払う経路では保管を終了します。 |
| 主な拒否・エラー | 別の Registry や提案、未達の待機条件、使われた出力、費用不足は拒否します。 |

## 01–05｜何を学ぶか

固定投票で許可された支出を、資金保管の別 Covenant に接続する。共同予算の支出承認を投票の結果と結び付ける。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![DAO Treasury の初期画面](images/treasury/01-initial.png)

初期状態から手順を追うときは、Registry と Treasury を準備し、Propose → Vote → Execute の条件を追う。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Initialize Governance** | 登録した投票権限でガバナンスの初期出力を作ります。 |
| **Deposit (sompi)** | Treasury に入れる元本を sompi で入力します。 |
| **Initialize Treasury** | ガバナンスで制御される Treasury の初期出力を作ります。 |
| **Deposit** | 既にある Treasury に Deposit (sompi) の金額を追加します。 |
| **Title** | 提案の一覧で識別する題名を入力します。 |
| **Description** | この請求や提案を識別するための説明を入力します。 |
| **Recipient** | 提案で資金を送るアドレスを指定します。 |
| **Payment (sompi)** | 提案に含める支払額を sompi で指定します。 |
| **Execution delay (DAA scores)** | 投票結果が出てから実行できるまでの待機を DAA Score の差で指定します。 |
| **Propose a full-balance payment and close Treasury** | Treasury の全残高を払って終了する案として提案します。 |
| **Member** | 投票に使用する登録済みメンバーを選びます。 |
| **Create Proposal** | 入力した条件で新しい提案を作ります。 |
| **Proposal** | 投票や実行の対象となる提案を選びます。 |
| **Vote** | 選んだメンバーが賛成または反対のどちらを投じるか指定します。 |
| **Cast Vote** | 選んだメンバーと票の内容で投票更新を行います。 |
| **Execute as Non-member** | 承認条件がそろった提案について、メンバー以外の実行者役で支払いを実行します。 |
| **Return Rejected Proposal Carrier** | 否決済み提案出力の保有に使った KAS を回収します。 |
| **Retire Closed Registry (Alice + Bob)** | 終了済みの登録状態を Alice と Bob の承認で片付けます。 |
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

[HTML と入力項目](../../examples/05-governance/treasury/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L2303) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/05-governance/treasury/scripts/treasury.mjs#L16)

GET `/api/devnet/treasury/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/treasury/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createTreasury({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
~~~

createTreasury の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

提案の決定と Treasury の入力 → 許可済みの支払と後継または終了。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [treasury.sil](../../examples/05-governance/treasury/contracts/treasury.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(OpCovInputCount(treasury) == 1 && OpAuthOutputCount(0) == 1);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

正規提案と待機条件が必要。任意参加・多資産は範囲外。

**検証区分 Partial**。

テストソース　[live.py](../../examples/05-governance/treasury/tests/live.py) · [policy.py](../../examples/05-governance/treasury/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 27 の検証記録](../phase-27-treasury-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　投票が可決した直後に実行条件が成立しない理由を説明します。

[処理のソース](../../examples/05-governance/treasury/scripts/treasury.mjs#L16)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　提案の正規性と承認に加えて、契約が定めた待機条件と未使用の Treasury 出力が必要です。

### 解答例

正規提案と待機条件が必要。任意参加・多資産は範囲外。追跡する状態の例は「提案の決定と Treasury の入力 → 許可済みの支払と後継または終了」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
