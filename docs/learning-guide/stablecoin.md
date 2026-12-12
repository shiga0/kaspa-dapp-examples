# Native Stablecoin

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/stablecoin) · [画面操作の完全な手順](../../examples/04-defi/stablecoin/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | KAS 担保を sompi、発行量を整数単位（100単位＝1 KUSD-LAB）で指定します。返済時は同一系列の資産を選びます。 |
| 実行できる状態 | ゼロ供給の発行権限と正規の価格 feed、適合する担保・手数料入力が必要です。 |
| 操作後の結果 | 担保を入れて発行し、同じ資産系列の焼却によって返済・担保回収を行います。ゼロ供給時の権限終了も扱います。 |
| 主な拒否・エラー | 古い出力、別系列の返済、資金不足や担保条件違反を拒否します。市場清算と価格維持は未達です。 |

## 01–05｜何を学ぶか

担保に対して発行し、同じ資産 ID の焼却と引き換えに担保を回収する。担保に支えられた単位をアプリ間で扱う設計の練習。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Native Stablecoin の初期画面](images/stablecoin/01-initial.png)

初期状態から手順を追うときは、ゼロ供給 genesis → Mint → Repay。担保と供給の変化を読みます。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Initialize Zero-Supply Authority** | 供給量0から始める発行用の権限出力を作ります。 |
| **Collateral owner** | 担保を預ける開発ウォレットを選びます。 |
| **Collateral (sompi)** | 担保に入れる KAS を sompi の整数で指定します。 |
| **Mint quantity (integer units, 100 units per KUSD-LAB)** | 発行数量を最小整数単位で入力します。100単位が1 KUSD-LABです。 |
| **Lock Collateral and Mint** | KAS を担保にロックし、条件に合う数量を発行します。 |
| **Active position** | 担保追加や返済の対象となるポジションを選びます。 |
| **Additional collateral (sompi)** | 現在の担保に追加する KAS を sompi で指定します。 |
| **Add Collateral** | 選んだ融資またはポジションに担保を追加します。 |
| **Burn Selected Lot and Repay** | 選んだ正規資産を焼却して返済し、条件に合う担保を回収します。 |
| **Token lot** | 配分・返済・移転・結合などに使うトークン出力を選びます。 |
| **Second lot** | 結合に使う2番目のトークン出力を選びます。 |
| **Transfer recipient** | 資産の譲渡先を指定します。 |
| **Transfer units** | 選択した出力から移す最小単位の数量を入力します。 |
| **Transfer or Split** | 指定数量を移し、余りがあれば同じ資産系列の分割出力として残します。 |
| **Merge Lots** | 選んだ2つの出力を消費し、合計単位を持つ1つの出力にまとめます。 |
| **Close Zero-Supply Authority** | 供給量が0の場合の発行権限終了経路を実行します。 |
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

[HTML と入力項目](../../examples/04-defi/stablecoin/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L2195) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/04-defi/stablecoin/scripts/stablecoin.mjs#L26)

GET `/api/devnet/stablecoin/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/stablecoin/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createStablecoin({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet, runOracle }) {
~~~

createStablecoin の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

発行で担保と資産の出力。返済で同一系列の資産を焼却し担保を解放。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [feed.sil](../../examples/04-defi/stablecoin/contracts/feed.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

Oracle 認証と同じ ID の焼却が必要。市場清算と価格維持は未達。

**検証区分 Partial**。

テストソース　[live.py](../../examples/04-defi/stablecoin/tests/live.py) · [ratio.test.mjs](../../examples/04-defi/stablecoin/tests/ratio.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 26 の検証記録](../phase-26-stablecoin-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　表示名が一致する別トークンで返済を試した場合、どの制約が意味を持つか答えます。

[処理のソース](../../examples/04-defi/stablecoin/scripts/stablecoin.mjs#L26)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　同じ資産系列の正当な数量の焼却を条件に担保を戻します。名前ではなく系列を照合します。

### 解答例

Oracle 認証と同じ ID の焼却が必要。市場清算と価格維持は未達。追跡する状態の例は「発行で担保と資産の出力。返済で同一系列の資産を焼却し担保を解放」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
