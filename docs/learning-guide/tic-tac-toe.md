# Tic-Tac-Toe

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/tic-tac-toe) · [画面操作の完全な手順](../../examples/08-games/tic-tac-toe/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | プレイヤー X/O、空いているマス、放置時の回収待機（DAA）、合意取消の承認を使います。 |
| 実行できる状態 | 着手は未使用の現在盤面かつ手番のプレイヤー。合意取消は双方の承認、放置回収は時間条件が必要です。 |
| 操作後の結果 | 着手すると盤面を更新し、勝敗・引き分けや、条件に沿った終了・回収を記録します。 |
| 主な拒否・エラー | 手番違反・埋まったマス・古い盤面の再使用・承認不足の取消は成立しません。 |

## 01–05｜何を学ぶか

盤面、手番、終了状態を UTXO に結び付ける三目並べ。ゲーム運営者を介さずに不正な着手を拒否する練習。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Tic-Tac-Toe の初期画面](images/tic-tac-toe/01-initial.png)

初期状態から手順を追うときは、Create → 空きマスで着手を交互に実行 → 勝敗やタイムアウトの状態を確認。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Players** | X と O の開発ウォレットを作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Inactivity timeout (DAA score units)** | 着手が進まないときの回収までの DAA Score 差を指定します。 |
| **Create Game** | 空の盤面と最初の手番を持つ状態出力を作ります。 |
| **Player X approves cancellation / Player O approves cancellation** | 合意取消にそれぞれのプレイヤーが同意するか指定します。 |
| **Cancel Game** | 両者の合意があるゲームを取り消します。 |
| **Recover by Timeout** | 放置時間の条件が成立したゲームを終了し、資金を回収します。 |
| **Close and Recover Principal** | 終了条件を満たした状態を消費し、ロックしていた元本を回収します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
| **盤面の9マス** | 現在の手番で空いているマスを押すと着手します。占有済みのマス、終了後の盤面などは操作できません。 |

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

[HTML と入力項目](../../examples/08-games/tic-tac-toe/index.html) → [画面 JavaScript](../../examples/08-games/tic-tac-toe/scripts/tic-tac-toe.js) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/08-games/tic-tac-toe/scripts/game.mjs#L15)

GET `/api/devnet/tic-tac-toe/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createGame({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
~~~

createGame の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

旧盤面を消費 → 新盤面、または終了時の支払い。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [board.sil](../../examples/08-games/tic-tac-toe/contracts/board.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

署名・手番・着手が可能かを検証し、古い盤面での競合を扱う。

**検証区分 Verified**。

テストソース　[live.py](../../examples/08-games/tic-tac-toe/tests/live.py) · [winner.py](../../examples/08-games/tic-tac-toe/tests/winner.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 30 の検証記録](../phase-30-games-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　見た目が同じ盤面を別ブラウザで開き、同じ手番に別のマスを押した場合の状態を考えます。

[処理のソース](../../examples/08-games/tic-tac-toe/scripts/game.mjs#L15)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　両方は同じ盤面 outpoint を入力にするため競合します。先に採用された後継で盤面を読み直します。

### 解答例

署名・手番・着手が可能かを検証し、古い盤面での競合を扱う。追跡する状態の例は「旧盤面を消費 → 新盤面、または終了時の支払い」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
