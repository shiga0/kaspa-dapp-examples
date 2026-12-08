# Prediction Market

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/prediction-market) · [画面操作の完全な手順](../../examples/08-games/prediction-market/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 模擬 Oracle 価格を1 USD＝1億単位で入力し、参加者と予測内容を指定します。 |
| 実行できる状態 | 予測は登録中の市場を対象にします。結果確定では受付を締め、条件に合う正規 Oracle の報告が必要です。 |
| 操作後の結果 | 賭け金なしの予測を記録し、模擬 Oracle の結果で市場を終了・精算します。 |
| 主な拒否・エラー | 古い状態、未承認の前回更新、模擬 Oracle の不一致、費用不足では進めません。現実の価格の正しさは検証対象外です。 |

## 01–05｜何を学ぶか

参加者の予想を集め、模擬 Oracle の結果で状態を確定する。サンプルの予想には賭け金を付けません。現実の結果を伝える情報源の信頼が必要。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Prediction Market の初期画面](images/prediction-market/01-initial.png)

初期状態から手順を追うときは、Feed 準備 → Predict → Seal → Resolve。回収経路も確認する。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Mock price in units of 10⁻⁸ USD** | 模擬 Oracle の価格を1 USD＝1億単位の整数で入力します。 |
| **Initialize Oracle Round 1** | 市場が参照する模擬 Oracle の最初のラウンドを作ります。 |
| **Publish as Two Mock Publishers** | 2人の模擬発行者による承認で価格を公開します。 |
| **Close Oracle** | 模擬価格系列を終了し、ロック資金を回収します。 |
| **Create Market** | 予測を登録する市場出力を作ります。 |
| **Participant** | 登録、コミット、開示などを行う参加者を選びます。 |
| **Prediction** | 参加者が市場に登録する予測内容を選びます。 |
| **Register Prediction** | 選択した参加者の予測を市場に登録します。 |
| **Close Registration** | 新規参加の受付を閉じ、次の段階へ進めます。 |
| **Resolve With Oracle** | 正規の模擬 Oracle が公開した価格を使って結果を確定します。 |
| **Recover Principal** | 終了後に市場へロックしていた元本を回収します。 |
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

[HTML と入力項目](../../examples/08-games/prediction-market/index.html) → [画面 JavaScript](../../examples/08-games/prediction-market/scripts/prediction.js) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/08-games/prediction-market/scripts/market.mjs#L16)

GET `/api/devnet/prediction-market/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createMarket(dependencies) {
~~~

createMarket の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

市場の集計出力と正規 feed → 決済出力。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [prediction.sil](../../examples/08-games/prediction-market/contracts/prediction.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == index);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

市場が採用する feed の系譜を認証する。実世界の結果の正しさは別。

**検証区分 Verified**。

テストソース　[live.py](../../examples/08-games/prediction-market/tests/live.py) · [policy.py](../../examples/08-games/prediction-market/tests/policy.py)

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

**課題**　予測者全員が結果を受理するために、模擬 feed にどんな確認が必要か説明します。

[処理のソース](../../examples/08-games/prediction-market/scripts/market.mjs#L16)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　市場が拘束する正規系列の価格とラウンドを使います。模擬価格の採否と、現実の結果の真偽は別です。

### 解答例

市場が採用する feed の系譜を認証する。実世界の結果の正しさは別。追跡する状態の例は「市場の集計出力と正規 feed → 決済出力」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
