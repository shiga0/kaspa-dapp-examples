# Native DAO

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/dao) · [画面操作の完全な手順](../../examples/05-governance/dao/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 題名と説明、提案、登録済みの参加者と YES/NO を選びます。 |
| 実行できる状態 | 有効な現在の提案出力、登録メンバーの鍵、まだ投票していないこと、手数料入力が必要です。 |
| 操作後の結果 | 提案ごとの集計と投票済みビットを更新し、可決・否決を確認します。 |
| 主な拒否・エラー | 未登録の役や選択肢は400。同じメンバーの2票目、古い提案出力、票数の書き換えは成立しません。 |

## 01–05｜何を学ぶか

固定メンバーの登録、提案、投票済み状態を扱う。作業グループの提案採否を各人が照合する。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Native DAO の初期画面](images/dao/01-initial.png)

初期状態から手順を追うときは、メンバー準備 → 提案 → 各鍵で投票。結果と投票済みビットを見ます。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Title** | 提案の一覧で識別する題名を入力します。 |
| **Description** | この請求や提案を識別するための説明を入力します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Proposal** | 入力した条件で新しい提案を作ります。 |
| **Proposal** | 投票や実行の対象となる提案を選びます。 |
| **Member** | 投票に使用する登録済みメンバーを選びます。 |
| **Vote YES / Vote NO** | 選んだメンバーとして賛成または反対を投じます。 |
| **Invalid vote** | 二重投票など、検証する不正投票の種類を選びます。 |
| **Test Invalid Vote** | Invalid vote で選んだ不正な投票候補を契約で検証します。 |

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

[HTML と入力項目](../../examples/05-governance/dao/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1604) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/05-governance/dao/scripts/dao.mjs#L13)

GET `/api/devnet/dao/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/dao/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createDao({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
~~~

createDao の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

提案出力 → 投票済みビットと集計を更新した提案後継。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [proposal.sil](../../examples/05-governance/dao/contracts/proposal.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(previous.yes < 3 && previous.no < 2);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

署名と投票済みビットを検証する。Phase 16 の画面とは別に Phase 27 に Treasury がある。

**検証区分 Partial**。

テストソース　[live.py](../../examples/05-governance/dao/tests/live.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 16 の検証記録](../phase-16-dao-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### 解答例

署名と投票済みビットを検証する。Phase 16 の画面とは別に Phase 27 に Treasury がある。追跡する状態の例は「提案出力 → 投票済みビットと集計を更新した提案後継」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](treasury.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
