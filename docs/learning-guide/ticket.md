# Native Ticket

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/ticket) · [画面操作の完全な手順](../../examples/03-assets/ticket/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 作成したイベントのチケットと操作する役を選びます。譲渡では受取役を指定します。 |
| 実行できる状態 | 発行にはイベントが必要です。譲渡には所有者の承認、引換には所有者と Validator の署名が必要です。 |
| 操作後の結果 | 未使用チケットを譲渡し、引換で redeemed に進めます。 |
| 主な拒否・エラー | イベント未作成では発行できません。無権限の引換や引換済み出力の再使用は成立しません。 |

## 01–05｜何を学ぶか

譲渡でき、引換後は再利用できないチケット。イベント入場時、オンラインで未使用か確認する。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Native Ticket の初期画面](images/ticket/01-initial.png)

初期状態から手順を追うときは、発行 → 譲渡 → 所有者と Validator が署名 → 引換を確認。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Create Event** | 引換対象となるイベントを準備します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Issue Ticket** | イベントに対応する未使用チケットを発行します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Ticket** | 譲渡または引換の対象チケット出力を選びます。 |
| **Transfer recipient or wallet for KAS return** | チケットの譲渡先、または KAS を返却する役を選びます。 |
| **Transfer Ticket** | 未使用チケットの所有者を変更します。 |
| **Verify Ticket** | チケットの現在出力と、移転・引換の承認を確認します。 |
| **Sign as Owner** | チケット所有者として現在の引換案に署名します。 |
| **Sign as Validator** | 引換を承認する Validator として署名します。 |
| **Redeem Ticket** | 必要な署名を使ってチケットを引換済み状態に進めます。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Test Unauthorized Redemption** | 必要な署名や権限を欠く引換が拒否されるか確認します。 |
| **Test Double Redemption** | 引換済みチケットの再引換が拒否されることを確認します。 |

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

[HTML と入力項目](../../examples/03-assets/ticket/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1202) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/03-assets/ticket/scripts/ticket.mjs#L12)

GET `/api/devnet/ticket/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createTicket({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
~~~

createTicket の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

有効なチケット出力 → redeemed 状態。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [ticket.sil](../../examples/03-assets/ticket/contracts/ticket.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(used == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

所有者署名と Validator の署名に役割があり、引換済みを未使用に戻す経路がない。

**検証区分 Verified**。

テストソース　[live.py](../../examples/03-assets/ticket/tests/live.py) · [policy.py](../../examples/03-assets/ticket/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 11 の検証記録](../phase-11-ticket-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　引換済みチケットを再度提示すると、所有者の署名が正しくても通らない理由を説明します。

[処理のソース](../../examples/03-assets/ticket/scripts/ticket.mjs#L12)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　正規の未引換 outpoint を消費して redeemed へ進むため、古い出力を再度使えません。

### 解答例

所有者署名と Validator の署名に役割があり、引換済みを未使用に戻す経路がない。追跡する状態の例は「有効なチケット出力 → redeemed 状態」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
