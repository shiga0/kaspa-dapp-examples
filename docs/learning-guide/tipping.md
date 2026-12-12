# Tipping

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/tipping) · [画面操作の完全な手順](../../examples/02-payments/tipping/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 送信者役と正の KAS 金額を指定します。定額ボタンは金額欄を変更します。 |
| 実行できる状態 | 役を準備し、送信者に手数料込みの資金が必要です。プレビューを作ってから送信します。 |
| 操作後の結果 | Creator 向けの通常 KAS 取引を署名・提出します。承認とこのセッションの投げ銭履歴を確認できます。 |
| 主な拒否・エラー | 残高不足、使えなくなった入力、古いプレビューでは進めません。見積手数料がデモ上限を超える候補は拒否します。 |

## 01–05｜何を学ぶか

コンテンツの作者への投げ銭を、独立した送信者の取引として記録する。寄付者と制作者で着金を照合する。コメントや名義はサービス側で管理できる。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Tipping の初期画面](images/tipping/01-initial.png)

初期状態から手順を追うときは、送信者と金額を選び、プレビュー・送信後に受取を確認します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Sender wallet** | 投げ銭を送るウォレットを選びます。 |
| **0.01 KAS / 0.1 KAS / 1 KAS** | 選んだ定額を投げ銭の金額欄に入れます。 |
| **Payment amount (KAS)** | 投げ銭の金額を KAS で設定します。定額ボタンで設定した値もここに表示されます。 |
| **Preview Transaction** | 署名前に入力、宛先、金額、手数料、釣銭を確認する取引候補を作ります。 |
| **Sign and Send Tip** | プレビューを選択済み送信者の鍵で署名して Devnet に提出します。 |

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

[HTML と入力項目](../../examples/02-payments/tipping/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1754) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/02-payments/payment/suite.mjs#L29)

GET `/api/devnet/payments/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/payments/invoice`、`/api/devnet/payments/measure`、`/api/devnet/payments/preview`、`/api/devnet/payments/setup`、`/api/devnet/payments/status`、`/api/devnet/payments/submit`、`/api/devnet/payments/verify`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createPaymentSuite({ sdk, RequestError, makeWallet, parseAmount, address, inputId, withUtxos,
~~~

createPaymentSuite の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

送信者入力 → 作者の受取出力と釣銭。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

この手順に専用の Silverscript はありません。通常取引は既存の KAS 支出条件を使います。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

履歴はアプリのセッションに依存する。通常の KAS 送金はノードで検証する。

**検証区分 Verified**。

テストソース　[live.py](../../examples/02-payments/payment/tests/live.py) · [payment.test.mjs](../../examples/02-payments/payment/tests/payment.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 20 の検証記録](../phase-20-payment-suite-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　投げ銭のプレビューが成功した段階で、Creator の残高が増えたと判断できるか説明します。

[処理のソース](../../examples/02-payments/payment/suite.mjs#L29)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　プレビューは取引構築です。署名・提出を経て、承認結果と受取出力を照合します。

### 解答例

履歴はアプリのセッションに依存する。通常の KAS 送金はノードで検証する。追跡する状態の例は「送信者入力 → 作者の受取出力と釣銭」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
