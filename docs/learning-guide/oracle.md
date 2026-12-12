# Native Oracle

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/oracle) · [画面操作の完全な手順](../../examples/04-defi/oracle/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 発行者、1億倍した整数価格、報告ラウンド、公開時の承認者ペアを指定します。条件付き支払いは価格上限と最小ラウンドも指定します。 |
| 実行できる状態 | 価格公開には正規 feed の未使用出力と固定3人中2人の承認が必要です。消費側は認証済みの feed を参照します。 |
| 操作後の結果 | 署名済み報告を照合して中央値を確認し、価格系列を更新します。条件一致時に支払う経路と返金経路があります。 |
| 主な拒否・エラー | 承認不足、系列の不一致、価格やラウンドの条件不成立では実行できません。厳密な鮮度上限は実装済み範囲に含みません。 |

## 01–05｜何を学ぶか

外部価格を模した値を、固定発行者の合意で更新する。担保評価に外部情報を持ち込む。価格の真実性は発行者と情報源に依存する。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Native Oracle の初期画面](images/oracle/01-initial.png)

初期状態から手順を追うときは、発行者準備 → メッセージと署名 → 集約・公開 → 消費する側で照合。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Publisher** | 価格レポートに署名する発行者を選びます。 |
| **Price (scale 100,000,000)** | 価格を1億倍した整数で入力します。 |
| **Report round** | 価格の報告回を指定します。異なる回の署名は同じ集計に混ぜません。 |
| **Create Price Message** | 価格とラウンドを含む署名前のメッセージを作ります。 |
| **Sign Report** | 選択した発行者でその価格メッセージに署名します。 |
| **Verify Signed Report** | 保存したレポートと発行者の署名を照合します。 |
| **Verify Reports and Calculate Median** | 有効な報告を確認し、対象ラウンドの価格の中央値を求めます。 |
| **Publish approvals** | 価格更新を承認する発行者を選びます。 |
| **Initialize Feed · lock 1 KAS** | 1 KAS をロックして価格系列の初期出力を作ります。 |
| **Publish Price** | 必要な承認を使って価格を後継の feed 出力に反映します。 |
| **Close Feed** | 価格系列を終了してロックした資金を回収します。 |
| **Maximum price (scale 100,000,000)** | 条件付き支払いを許可する価格の上限を1億倍の整数で入力します。 |
| **Minimum Oracle round** | 条件付き支払いに使える最小の価格報告回を入力します。 |
| **Lock 1 KAS for Payment** | 価格条件を満たした場合に支払う1 KAS をロックします。 |
| **Active payment** | 決済または返金する未使用の支払い出力を選びます。 |
| **Execute Conditional Payment** | 正規の feed と価格条件を確認して支払いを実行します。 |
| **Refund Payment** | 返金経路で、選んだ支払いにロックした KAS を戻します。 |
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

[HTML と入力項目](../../examples/04-defi/oracle/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L2000) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/04-defi/oracle/scripts/oracle.mjs#L13)

GET `/api/devnet/oracle/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createOracle({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode },
~~~

createOracle の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

旧 feed → 認証された feed 後継。消費側は正規 feed を参照。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [feed.sil](../../examples/04-defi/oracle/contracts/feed.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

固定3人中2人と正規の系譜を要求する。厳密な freshness 上限は未達。

**検証区分 Partial**。署名付き feed と価格通知の基本経路は Phase 24 で確認。最近の使用手順再試験の 502 は別件として記録されています。

テストソース　[live.py](../../examples/04-defi/oracle/tests/live.py) · [messages.test.mjs](../../examples/04-defi/oracle/tests/messages.test.mjs) · [最近の手順検証](../usage-verification.md)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 24 の検証記録](../phase-24-oracle-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　2人の署名が正しくても、価格情報を無期限に信頼してはいけない理由を説明します。

[処理のソース](../../examples/04-defi/oracle/scripts/oracle.mjs#L13)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　署名で発行者を確認できても値の正しさや厳密な鮮度上限を自動で保証しません。利用側は対応する系列と条件を照合します。

### 解答例

固定3人中2人と正規の系譜を要求する。厳密な freshness 上限は未達。追跡する状態の例は「旧 feed → 認証された feed 後継。消費側は正規 feed を参照」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](lending.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
