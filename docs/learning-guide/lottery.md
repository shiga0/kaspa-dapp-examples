# Lottery

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/lottery) · [画面操作の完全な手順](../../examples/08-games/lottery/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 参加者のチケット登録、待機幅（1〜10,000 DAA）、コミットと開示する乱数シェアを使います。 |
| 実行できる状態 | 受付中はチケットを登録でき、締めたラウンドで所定の段階に沿って開示・終了します。 |
| 操作後の結果 | 正規のラウンドで当選者を決め、終了精算や不参加・中断時の回収を行います。 |
| 主な拒否・エラー | 範囲外の待機幅、古いラウンド、無効な参加者や開示を拒否します。開示を妨げられる場合の公平性に制約があります。 |

## 01–05｜何を学ぶか

参加登録と締切操作を経て、開示された値から抽選する。登録者の中から当選者を選び、結果を照合する抽選。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Lottery の初期画面](images/lottery/01-initial.png)

初期状態から手順を追うときは、Register → Seal → Reveal → Resolve。登録と抽選の状態を区別します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Inactivity refund delay (DAA score units)** | 進行しないラウンドで元本を回収できるまでの DAA Score 差を指定します。 |
| **Create Round** | 抽選・ダイス用の初期ラウンド出力を作ります。 |
| **Participant** | 登録、コミット、開示などを行う参加者を選びます。 |
| **Register Ticket** | 選んだ参加者を抽選のチケット枠に登録します。 |
| **Close Registration** | 新規参加の受付を閉じ、次の段階へ進めます。 |
| **Generate Share and Commit** | 参加者の乱数シェアを生成し、コミットメントをラウンドに記録します。 |
| **Open Reveal** | 状態を、参加者が値を開示できる段階に進めます。 |
| **Reveal My Share** | 先に固定した自分のシェアを開示して照合します。 |
| **Finalize Result** | 開示済みの値から最終結果を確定します。 |
| **Close and Recover Principal** | 終了条件を満たした状態を消費し、ロックしていた元本を回収します。 |
| **Recover Incomplete Round** | 参加者が開示しない場合などに、待機条件を満たしたラウンドを回収します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |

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

[HTML と入力項目](../../examples/08-games/lottery/index.html) → [画面 JavaScript](../../examples/08-games/dice/scripts/draw.js) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/08-games/dice/scripts/draw.mjs#L16)

GET `/api/devnet/lottery/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createDraw({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
~~~

createDraw の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

参加枠とラウンド状態 → 賞金または返金。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [draw.sil](../../examples/08-games/dice/contracts/draw.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

参加者とラウンドを結び付ける。乱数の中断耐性と公平性には制約がある。

**検証区分 Verified**。

テストソース　[live.py](../../examples/08-games/dice/tests/live.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 30 の検証記録](../phase-30-games-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### 解答例

参加者とラウンドを結び付ける。乱数の中断耐性と公平性には制約がある。追跡する状態の例は「参加枠とラウンド状態 → 賞金または返金」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
