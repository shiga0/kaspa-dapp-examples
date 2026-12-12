# Speedrun Kaspa

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/speedrun) · [画面操作の完全な手順](../../docs/speedrun-kaspa/README.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 実践する課題を選び、Check Current Session でブラウザセッションの証跡を確認します。 |
| 実行できる状態 | Hello は接続確認、Transfer と Counter は各実践操作の証跡が必要です。Starter の実装とテスト判定は学習者用ビルドを使います。 |
| 操作後の結果 | 課題の状態、公開 TXID・現在の証跡、案内を表示します。チェック自体は取引を提出しません。 |
| 主な拒否・エラー | 異なるセッション、未承認や不足している証跡では条件を満たしません。実行課題は00〜02で、03以降は教材案です。 |

## 01–05｜何を学ぶか

課題、Starter、検証機能を順に使う演習環境。新メンバーが読んだ知識を手を動かして説明できるようにする。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Speedrun Kaspa の初期画面](images/speedrun/01-initial.png)

初期状態から手順を追うときは、Hello → Wallet Transfer → Counter。課題の Check と Starter のテストを照合します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Check Current Session** | 同じブラウザセッションの公開証跡を読み、Speedrun の各課題で達成した条件を照合します。 |
| **Start learning** | その課題を「学習開始済み」としてブラウザに記録します。実践画面は Open practice workspace、Starter の手順は Starter instructions、完成例は Completed reference から開きます。Hints を展開するとヒントを確認できます。 |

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

[HTML と入力項目](../../examples/speedrun/index.html) → [画面 JavaScript](../../examples/speedrun/browser.js) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/speedrun/evidence.mjs#L3)

GET `/api/devnet/speedrun/status` は接続状態を読み、POST `/api/devnet/speedrun/check` はセッション・公開証跡を確認します。チェック自体は取引を提出しません。

~~~js
export async function readChallengeEvidence({ wallet, rpc, info, signal, acceptance, indexer, withUtxos, getFaucet, runWorkspace }) {
~~~

readChallengeEvidence の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

教材画面自体では取引を送らない。学習者が対応 DApp で行った操作を検証する。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

この手順に専用の Silverscript はありません。ここで扱う処理の範囲は上の API と画面フローで確認できます。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

課題の合格は証跡の検証。未完成 Starter は意図した失敗を持つ。

**検証区分 Verified**。

テストソース　[counter.py](../../examples/speedrun/tests/counter.py) · [live.py](../../examples/speedrun/tests/live.py) · [starter.test.mjs](../../examples/speedrun/tests/starter.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 33 の検証記録](../phase-33-speedrun-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

この画面を Solidity の本番コントラクトと比較する場合、ブラウザや OpenSSL の検証・教材判定と、チェーンの全検証ノードが執行する条件を分けます。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　Starter がローカルテストに通過したことと、Check Current Session が完了を返すことの違いを説明します。

[処理のソース](../../examples/speedrun/evidence.mjs#L3)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　ローカルテストは実装の性質、セッションのチェックは必要な実証と公開証跡を検査します。

### 解答例

課題の合格は証跡の検証。未完成 Starter は意図した失敗を持つ。追跡する状態の例は「教材画面自体では取引を送らない。学習者が対応 DApp で行った操作を検証する」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](scaffold.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
