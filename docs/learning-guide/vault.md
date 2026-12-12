# Vault

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/vault) · [画面操作の完全な手順](../../examples/06-security/vault/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 相対待機幅を1〜100,000 DAA 単位で指定します。Hot、Recovery、Cold の各鍵を準備して10 KASを預けます。 |
| 実行できる状態 | 通常出金は Hot Key で Pending に移した後、待機条件が必要です。緊急回収は未使用の Pending と Recovery Key を使います。 |
| 操作後の結果 | 通常宛先または固定の Cold Wallet に元本を移します。手数料は別入力から払います。 |
| 主な拒否・エラー | Hot Key の即時支出、短縮した待機条件、別の回収先や減額は成立しません。確定と回収は同じ Pending を消費するため競合します。 |

## 01–05｜何を学ぶか

通常鍵による出金を待機付きにし、回収鍵で保全できる。日常用の鍵が漏れた場合に回収できる時間を確保する。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Vault の初期画面](images/vault/01-initial.png)

初期状態から手順を追うときは、Deposit → Request → Finalize または Cold Wallet へ Recovery。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Withdrawal delay (DAA score units)** | 出金要求から通常出金までに必要な DAA Score の差を指定します。 |
| **Generate Keys** | Hot、Recovery、Cold の独立した開発鍵を作成します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Vault** | 待機条件と鍵を使って Vault の設定を作ります。 |
| **Deposit · 10 KAS** | 10 KAS を Vault の保管用出力へ入金します。 |
| **Request Withdrawal** | Hot Key の承認で保管出力を Pending 出力へ移します。 |
| **Finalize Withdrawal** | 指定の待機条件を満たした Pending 出力から通常の出金を行います。 |
| **Emergency Recovery** | Recovery Key を使い、固定の Cold Wallet に資金を移します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Test Unauthorized Withdrawal** | 権限のない即時出金が拒否されることを確認します。 |
| **Test Early Withdrawal** | 待機条件より早い通常出金を拒否するか確認します。 |
| **Test Invalid Recovery** | 回収先や金額などが不正な回収候補を検証します。 |
| **Return Cold Funds** | Cold Wallet が受け取った通常 KAS を Faucet に戻します。 |
| **Return Funding Wallet Funds** | 元の資金提供ウォレットに残った通常 KAS を戻します。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Vault state** | 保管中、出金待機中、出金または回収済みなどの現在段階です。 |
| **Protected balance** | 保管または待機の契約出力に残っている元本です。 |
| **Current virtual DAA** | ノードから取得した現在の DAA Score です。 |
| **Remaining DAA units** | 解除や通常出金に必要な残りの DAA Score 差です。残り秒数ではありません。 |
| **Current UTXO** | 画面が追跡している現在の状態出力の outpoint です。承認・使用済み表示も合わせて確認します。 |
| **Covenant ID** | 契約の系譜を示す識別子です。同じ系譜の状態更新では出力の outpoint と区別します。 |
| **Hot public key** | 通常出金を要求する Hot Key の公開鍵です。 |
| **Recovery public key** | 緊急回収を承認する鍵の公開鍵です。 |
| **Cold wallet address** | 緊急回収で資金を受け取る固定の公開アドレスです。 |
| **Normal destination** | 待機条件が成立した後、通常出金で資金を受け取る固定先です。 |
| **Funding wallet balance** | 入金や取引費用に使うウォレットの残高です。 |
| **Cold wallet balance** | 緊急回収先のウォレットにある通常残高です。 |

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

[HTML と入力項目](../../examples/06-security/vault/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L577) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/06-security/vault/scripts/vault.mjs#L41)

GET `/api/devnet/vault/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/vault/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createVault({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }) {
~~~

createVault の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

Vaulted → Pending → 通常宛先または Cold Wallet。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [vault.sil](../../examples/06-security/vault/contracts/vault.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(previous.stage == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

元本を保ち手数料を別入力から取り、宛先を固定する。Finalize と Recovery は同じ入力を取り合う。

**検証区分 Verified**。

テストソース　[vault.test.mjs](../../examples/06-security/vault/tests/vault.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 6 の検証記録](../phase-6-vault-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　通常出金の待機中に Recovery が承認された場合、Finalize はなぜ成立しないか説明します。

[処理のソース](../../examples/06-security/vault/scripts/vault.mjs#L41)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　両経路は同じ Pending outpoint を消費します。先に使われた出力は後の取引で使えません。

### 解答例

元本を保ち手数料を別入力から取り、宛先を固定する。Finalize と Recovery は同じ入力を取り合う。追跡する状態の例は「Vaulted → Pending → 通常宛先または Cold Wallet」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
