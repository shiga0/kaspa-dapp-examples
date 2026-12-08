# Native Stablecoin

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/stablecoin) · [画面操作の完全な手順](../../examples/04-defi/stablecoin/USAGE.md)

## 01–05｜何を学ぶか

担保に対して発行し、同じ資産 ID の焼却と引き換えに担保を回収する。担保に支えられた単位をアプリ間で扱う設計の練習。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Native Stablecoin の初期画面](images/stablecoin/01-initial.png)

初期状態から手順を追うときは、ゼロ供給 genesis → Mint → Repay。担保と供給の変化を読みます。

HTML の主な入力ラベルとボタンは **Generate Participants**、**Refresh**、**Initialize Zero-Supply Authority**、**Collateral owner**、**Collateral (sompi)**、**Mint quantity (integer units, 100 units per KUSD-LAB)**、**Lock Collateral and Mint**、**Active position**、**Additional collateral (sompi)**、**Add Collateral**、**Burn Selected Lot and Repay**、**Token lot**、**Second lot**、**Transfer recipient**、**Transfer units**、**Transfer or Split**、**Merge Lots**、**Close Zero-Supply Authority**、**Wallet**、**Return KAS to Faucet**。自分が操作する項目が画面に出ない場合は、先行ステップとセッションを確認してください。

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

### 解答例

Oracle 認証と同じ ID の焼却が必要。市場清算と価格維持は未達。追跡する状態の例は「発行で担保と資産の出力。返済で同一系列の資産を焼却し担保を解放」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
