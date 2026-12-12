# Crowdfunding

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/crowdfunding) · [画面操作の完全な手順](../../examples/02-payments/crowdfunding/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 名称・説明、目標額、返金までの DAA 待機、拠出額を指定します。KAS は小数8桁以内です。 |
| 実行できる状態 | 拠出には使用可能な資金、請求には目標達成、返金には現在の個別拠出出力と条件成立が必要です。 |
| 操作後の結果 | 共有集計と個別拠出を更新します。目標達成後の請求、または時間条件成立後の個別返金を行えます。 |
| 主な拒否・エラー | 手数料入力不足や無権限の請求・返金は拒否します。拠出期限の厳密な上限と期限後の競合には制約が残ります。 |

## 01–05｜何を学ぶか

共同の集計と個別拠出を使い、目標達成時の受取と個別返金を試す。目標額つき資金募集。事業の遂行は運営上の信頼が必要。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Crowdfunding の初期画面](images/crowdfunding/01-initial.png)

初期状態から手順を追うときは、募集作成 → 拠出 → 目標と DAA を確認 → 請求・返金の条件を見ます。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Campaign name** | 募集を識別する名前を入力します。 |
| **Description (off-chain)** | 募集内容を説明する文です。アプリで管理する表示情報です。 |
| **Goal (KAS)** | 請求経路を使うために必要な募集目標額を KAS で入力します。 |
| **Refund delay from creation (DAA units)** | キャンペーン作成から返金経路を使えるようになるまでの DAA 差を指定します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Campaign** | 目標と返金待機条件を持つ募集を作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Act as** | 拠出・請求・返金などを行う参加者役を選びます。 |
| **Contribution (KAS)** | 参加者がこの募集に拠出する KAS を指定します。 |
| **Contribute** | 指定金額を拠出し、募集の累計と参加者の拠出出力を更新します。 |
| **Claim Funds** | 目標を達成した募集の資金を主催者が請求します。 |
| **Refund** | 返金条件を満たす拠出を元の参加者へ戻します。 |
| **Cancel Empty Campaign** | 拠出前の空の募集を取り消します。 |
| **Return Selected Wallet Funds** | 選んだ役の回収可能なテスト KAS を戻します。 |
| **Test Unauthorized Claim** | 許可されていない募集資金の請求を拒否するか確認します。 |
| **Test Invalid Refund** | 条件や出力を書き換えた返金が拒否されるか確認します。 |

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

[HTML と入力項目](../../examples/02-payments/crowdfunding/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L835) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/02-payments/crowdfunding/scripts/crowdfunding.mjs#L30)

GET `/api/devnet/crowdfunding/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/crowdfunding/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createCrowdfunding({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }) {
~~~

createCrowdfunding の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

集計の後継と個別拠出 → 請求または個別返金。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [crowdfunding.sil](../../examples/02-payments/crowdfunding/contracts/crowdfunding.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

拠出期限の上限の強制と請求・返金競合には制約が残る。

**検証区分 Partial**。

テストソース　[policy.py](../../examples/02-payments/crowdfunding/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 8 の検証記録](../phase-8-crowdfunding-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　募集目標に達した後の請求経路と、拠出者の返金経路が争う理由を説明します。

[処理のソース](../../examples/02-payments/crowdfunding/scripts/crowdfunding.mjs#L30)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　共有集計と個別拠出の参照関係を確認します。期限の上限を厳密に拘束していないため、画面で示す期限だけでは競合を排除できません。

### 解答例

拠出期限の上限の強制と請求・返金競合には制約が残る。追跡する状態の例は「集計の後継と個別拠出 → 請求または個別返金」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
