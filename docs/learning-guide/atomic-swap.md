# Atomic Swap

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/atomic-swap) · [画面操作の完全な手順](../../examples/04-defi/atomic-swap/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | KET/KAS または KET/KEU、交換相手、対象取引を選択します。交換比率は画面の固定デモ条件です。 |
| 実行できる状態 | 双方の必要な資産出力と費用があり、同じ下書きに Alice と相手の署名がそろうこと。 |
| 操作後の結果 | 双方の受取を同一 Devnet の1取引で成立させ、入力と後継、承認を照合できます。 |
| 主な拒否・エラー | 資金不足、署名不足、既に使用された出力、拘束した対価や宛先の改変では成立しません。 |

## 01–05｜何を学ぶか

同じ取引で2種類の資産を交換する。相対取引で先に払った側だけが失う問題を防ぐ。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Atomic Swap の初期画面](images/atomic-swap/01-initial.png)

初期状態から手順を追うときは、Plan → Alice と Bob の署名 → Execute。両方の資産の出力を確認します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Token** | 発行・分配するデモ資産を選びます。 |
| **Deploy Token** | 指定資産の発行用 Covenant を準備します。 |
| **Distribute Token** | 交換に必要なトークンをデモ参加者へ分配します。 |
| **Exchange** | KET/KAS または KET/KEU の交換ペアを選びます。 |
| **Taker or wallet to return KAS** | 交換に応じる役、または Faucet に KAS を戻すウォレットを選びます。 |
| **Create Swap** | 参加者と交換ペアを使って双方の入出力を含む交換案を作ります。 |
| **Preview Swap** | 作成済みの下書き欄へ移動して、入出力、対価、手数料を確認します。 |
| **Sign as Alice** | Alice の鍵で現在の案に署名します。 |
| **Sign as Bob / Sign as Carol** | 交換相手に選んだ Bob または Carol の鍵で下書きに署名します。 |
| **Execute Swap** | 画面で確認した条件で交換取引を提出します。 |
| **Verify Swap** | 交換取引の公開データと承認結果を照合します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Invalid swap** | 対価省略や出力改変などの交換テストを選択します。 |
| **Test Invalid Swap** | 不正な交換候補の拒否を確認します。 |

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

[HTML と入力項目](../../examples/04-defi/atomic-swap/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1285) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/04-defi/atomic-swap/scripts/swap.mjs#L10)

GET `/api/devnet/swap/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createSwap({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
~~~

createSwap の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

双方の入力 → 双方の対価と釣銭。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [token.sil](../../examples/04-defi/atomic-swap/contracts/token.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(OpCovInputCount(id) == 1);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

署名後の出力変更は問題になる。同一 Devnet 内の交換で、クロスチェーン実験は含まない。

**検証区分 Verified**。

テストソース　[live.py](../../examples/04-defi/atomic-swap/tests/live.py) · [policy.py](../../examples/04-defi/atomic-swap/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 13 の検証記録](../phase-13-atomic-swap-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　Alice の署名後に Bob の受取額を変えた場合、どの証拠が無効になるか答えます。

[処理のソース](../../examples/04-defi/atomic-swap/scripts/swap.mjs#L10)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　同じ署名対象に対する双方の署名が必要です。変更後の取引は元の署名・契約条件をそのまま使えません。

### 解答例

署名後の出力変更は問題になる。同一 Devnet 内の交換で、クロスチェーン実験は含まない。追跡する状態の例は「双方の入力 → 双方の対価と釣銭」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
