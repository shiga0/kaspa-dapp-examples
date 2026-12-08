# Subscription

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/subscription) · [画面操作の完全な手順](../../examples/02-payments/subscription/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | プラン名、DAA 間隔、手動更新または前払い方式を指定します。前払いは6 KAS を預託します。 |
| 実行できる状態 | 手動請求の支払には顧客の資金、周期支払いには未使用の Subscription UTXO、時間条件、別の手数料入力が必要です。 |
| 操作後の結果 | 手動では請求・支払・今後の請求停止を管理します。前払いでは周期支払いで後継を作り、取消では残りの元本を返します。 |
| 主な拒否・エラー | 古い契約入力、別入力の資金不足、手数料上限超過で拒否します。DAA 条件を満たさない周期支払いは成立しません。 |

## 01–05｜何を学ぶか

前払い資金から周期的な手動支払いと返金を制御する。利用料の前払い。商品提供そのものはオフチェーンで確認する。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Subscription の初期画面](images/subscription/01-initial.png)

初期状態から手順を追うときは、セットアップ → 前払い → DAA 条件を確認 → 支払いまたは返金。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Plan name** | 購読プランの表示名を入力します。 |
| **Covenant interval (DAA units)** | オンチェーンの支払い間隔を DAA Score の差で指定します。 |
| **Create Plan** | 名前と周期を持つプランを登録します。 |
| **Plan** | 申込対象のプランを選びます。 |
| **Billing mode** | アプリからの手動請求または前払い Covenant の利用方式を選びます。 |
| **Subscribe** | 選んだプランと請求方式で申込みを作成します。 |
| **Subscription** | 請求、更新、取消の対象となる申込みを選びます。 |
| **Generate Invoice / Renew** | 選択した申込みの請求書を作るか、次回分に更新します。 |
| **Preview Payment** | 請求支払いを署名する前に取引の内容を表示します。 |
| **Sign and Pay Invoice** | プレビュー済みの請求支払を署名して提出します。 |
| **Cancel Future Billing** | アプリ上の今後の請求を停止します。 |
| **Deposit 6 KAS** | 前払い方式で6 KAS を契約出力にロックします。 |
| **Subscription UTXO** | 周期支払や返金の対象となる契約出力を選びます。 |
| **Fee payer for scheduled payment** | 周期支払いの手数料を供給する役を選びます。 |
| **Execute Payment** | 周期条件が成立した前払い出力から今回分を支払います。 |
| **Cancel and Refund** | 前払い契約の取消経路を使い、残額を所定の返金先に戻します。 |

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

[HTML と入力項目](../../examples/02-payments/subscription/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1886) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/02-payments/subscription/scripts/subscription.mjs#L12)

GET `/api/devnet/subscription/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/subscription/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createSubscription({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, runPayments }) {
~~~

createSubscription の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

前払い出力 → 支払いと後継、または固定先への返金。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [subscription.sil](../../examples/02-payments/subscription/contracts/subscription.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(previous.remaining > 1 && previous.remaining <= 3);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

相対 DAA の条件と固定返金先を検証する。自動引き落としを前提にしない。

**検証区分 Verified**。

テストソース　[live.py](../../examples/02-payments/subscription/tests/live.py) · [policy.py](../../examples/02-payments/subscription/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 21 の検証記録](../phase-21-subscription-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　Cancel Future Billing と Cancel and Refund が、それぞれどこに状態変化を起こすか説明します。

[処理のソース](../../examples/02-payments/subscription/scripts/subscription.mjs#L12)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　前者はアプリの請求予定、後者は前払い契約出力からの返金です。前払いの出力には支出条件が残ります。

### 解答例

相対 DAA の条件と固定返金先を検証する。自動引き落としを前提にしない。追跡する状態の例は「前払い出力 → 支払いと後継、または固定先への返金」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
