# Scaffold Kaspa

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/scaffold) · [画面操作の完全な手順](../../docs/scaffold-kaspa/README.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Counter または Relative Timelock と、初期値・増分または DAA 待機を指定します。 |
| 実行できる状態 | 契約操作には開発ウォレットが必要です。更新・終了には現在の未使用出力と費用が必要で、送信は署名後に行います。 |
| 操作後の結果 | Compile、プレビュー、署名、提出を区別して表示します。承認済み Genesis と後継を追い、固定テンプレートの終了・回収を行えます。 |
| 主な拒否・エラー | 古い入力や下書き、契約に合わない後継、Covenant ID 差し替え・元本減額などを拒否します。 |

## 01–05｜何を学ぶか

Devnet 向けの取引と契約操作を再利用する開発用ワークスペース。新規 Covenant のプロトタイプで署名、承認、検査の足場を揃える。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Scaffold Kaspa の初期画面](images/scaffold/01-initial.png)

初期状態から手順を追うときは、テンプレート選択 → Compile → Preview → Sign → Submit。承認後に Current を確認。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Starter** | 使用する契約テンプレートを Counter または Relative Timelock から選びます。 |
| **Initial count** | 新しく作る Counter の初期値です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Preview Genesis** | 最初のロック出力を作る取引の下書きを生成します。 |
| **Increment amount** | Counter に渡す増分です。正常経路は1です。 |
| **Preview Increment** | Counter の現在出力を消費して後継を作る取引を確認します。Counter テンプレートを選んだ場合の操作です。 |
| **Preview Close** | 契約を閉じ、資金を戻す下書きを確認します。Relative Timelock では解除条件を満たす必要があります。 |
| **Sign Preview** | 表示中の下書きの内容で署名します。 |
| **Submit Signed Transaction** | 署名済みの下書きを Devnet ノードへ提出します。 |
| **Discard Preview** | 作業中の下書きを破棄します。 |
| **Devnet rejection test** | 不正署名、予期しない後継、Covenant ID 差し替え、元本減額から拒否テストを選びます。 |
| **Run Rejection Test** | 選択した不正候補を検証し、拒否の理由を表示します。 |
| **Return Test KAS to Faucet** | 対象ウォレットから回収可能なテスト KAS を Faucet へ戻します。 |
| **Delay (DAA)** | Relative Timelock を選ぶと Initial count の代わりに現れます。解除に必要な DAA Score の差を指定します。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Node / RPC** | Devnet ID、ノード版、同期状態と DAA Score の表示です。 |
| **REST / Indexer** | REST 側の索引がノードと照合できたかを表示します。 |
| **Wallet / UTXOs** | 使用中の公開アドレス、利用可能な sompi、UTXO 件数を表示します。 |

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

[HTML と入力項目](../../examples/scaffold/index.html) → [画面 JavaScript](../../examples/scaffold/browser.js) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/scaffold/lib/workspace.mjs#L22)

GET `/api/devnet/scaffold/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createWorkspace({ sdk, RequestError, withNode, withUtxos, inputId, acceptance, indexer, accountInfo, getFaucet }) {
~~~

createWorkspace の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

テンプレートで異なる。Counter は更新時に元本を維持する。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [counter.sil](../../examples/scaffold/templates/counter.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

Preview と承認済み後継を分ける。Scaffold Counter は専用の費用入力と回収経路を持つ。

**検証区分 Verified**。

テストソース　[client.test.mjs](../../examples/scaffold/tests/client.test.mjs) · [live.py](../../examples/scaffold/tests/live.py) · [policy.py](../../examples/scaffold/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 32 の検証記録](../phase-32-scaffold-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　Compile の結果、現在の UTXO、署名済みプレビューを区別し、どこでノードが関わるか説明します。

[処理のソース](../../examples/scaffold/lib/workspace.mjs#L22)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　Compiler は成果物を作ります。プレビューと署名は候補を確定し、提出後にノードと REST を照合して現在状態を確認します。

### 解答例

Preview と承認済み後継を分ける。Scaffold Counter は専用の費用入力と回収経路を持つ。追跡する状態の例は「テンプレートで異なる。Counter は更新時に元本を維持する」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](speedrun.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
