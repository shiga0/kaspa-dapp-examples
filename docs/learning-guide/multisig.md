# Multisig

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/multisig) · [画面操作の完全な手順](../../examples/06-security/multisig/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Alice、Bob、Carol の鍵を準備し、支払先と任意の金額を指定します。金額省略時は手数料を除いた全額を使います。 |
| 実行できる状態 | 10 KAS のロック出力が未使用で、同じ案に登録済みの異なる2人の署名が必要です。 |
| 操作後の結果 | 署名済み取引を提出し、ロックした入力から受取出力を作ります。 |
| 主な拒否・エラー | 同じ署名者を二重に数えません。署名不足、署名後の取引改変、使用済み入力は成立しません。 |

## 01–05｜何を学ぶか

異なる2人が承認した時だけ3人共同の資金を動かす。共同予算で担当者一人の承認や鍵漏洩の影響を抑える。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Multisig の初期画面](images/multisig/01-initial.png)

初期状態から手順を追うときは、3人を生成し、支出案に2人が個別署名して Submit。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Signers** | Alice、Bob、Carol に独立した開発用署名鍵を作ります。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Multisig · lock 10 KAS** | 3人中2人の署名が必要な出力に10 KAS をロックします。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Recipient Devnet address** | 受取先の公開 Devnet アドレス（kaspadev:…）を入力します。 |
| **Amount (KAS, blank to spend all after fees)** | KAS の支払額を入力します。空欄は手数料を引いた残り全額です。 |
| **Create Transaction** | ロック出力と宛先を使って、複数人が署名する取引案を作ります。 |
| **Sign as Alice** | Alice の署名を現在の送金案に追加します。同じ役が複数回署名しても別々の署名者としては数えません。 |
| **Sign as Bob** | Bob の鍵で現在の案に署名します。 |
| **Sign as Carol** | Carol の鍵で現在の案に署名します。 |
| **Submit Transaction** | 必要な署名がそろった取引をノードへ提出します。 |
| **Test Invalid Signature** | 不足・破損などの署名条件を満たさない候補の拒否を確認します。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Required signatures** | 支出に必要な、異なる登録署名者の人数です。 |
| **Locked KAS** | 契約出力にロックされた KAS です。 |
| **Multisig address** | 複数署名の Script に対応する公開アドレスです。 |
| **Lock outpoint** | 複数署名で資金を保護している出力です。 |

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

[HTML と入力項目](../../examples/06-security/multisig/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L451) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/06-security/multisig/scripts/multisig.mjs#L44)

GET `/api/devnet/multisig/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/multisig/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createMultisig({ sdk, RequestError, withUtxos, inputId, acceptance, preview, updateDraft,
~~~

createMultisig の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

2-of-3 出力 → 指定した受取出力。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [multisig.sil](../../examples/06-security/multisig/contracts/multisig.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(alice != bob);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

重複公開鍵・同一署名の二重カウントを防ぐ。ブラウザは役割を演じる学習環境。

**検証区分 Verified**。

テストソース　[multisig.test.mjs](../../examples/06-security/multisig/tests/multisig.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 5 の検証記録](../phase-5-multisig-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　Alice の有効な署名を同じ案に2つ置いても要件を満たさない理由を説明します。

[処理のソース](../../examples/06-security/multisig/scripts/multisig.mjs#L44)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　検査する対象は個数だけでなく、登録された異なる2人の署名です。

### 解答例

重複公開鍵・同一署名の二重カウントを防ぐ。ブラウザは役割を演じる学習環境。追跡する状態の例は「2-of-3 出力 → 指定した受取出力」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](vault.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
