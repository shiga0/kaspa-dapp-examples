# Hash Authorization

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/hash-authorization) · [画面操作の完全な手順](../../examples/09-cryptography/hash-authorization/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 正規の Merkle 証明、コミットした秘密値と、対象の鍵・回収待機条件を使います。 |
| 実行できる状態 | ロック出力が未使用であること。通常の解除は指定した証明と署名、回収には所有者と時間条件が必要です。 |
| 操作後の結果 | 固定先への解除、または所有者への時間条件付き回収を行います。ローカル証明の検証は取引を作りません。 |
| 主な拒否・エラー | 根が不一致の Merkle 経路、不正な preimage・署名、古い出力、条件成立前の回収では支出できません。 |

## 01–05｜何を学ぶか

Merkle の所属証明、Preimage と Schnorr を組み合わせて支出を制限する。大きな許可集合をルートで固定し、個別の許可だけを提示する。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Hash Authorization の初期画面](images/hash-authorization/01-initial.png)

初期状態から手順を追うときは、セットアップ → ロック → Redeem または Recover。構造と検証結果を照合します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Verify Proof Locally** | 葉とハッシュ経路から Merkle root を再計算し、ローカルで照合します。 |
| **Recovery delay (DAA units)** | 回収経路を使えるようになるまでの DAA Score の差を設定します。 |
| **Generate Secret and Commit** | 秘密値を生成し、そのコミットメントを使うロック出力を作ります。 |
| **Redeem to Fixed Recipient** | 必要な証明と署名を使い、契約に固定された受取先へ資金を移します。 |
| **Recover to Owner** | 条件成立後に所有者の回収経路を使います。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |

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

[HTML と入力項目](../../examples/09-cryptography/hash-authorization/index.html) → [画面 JavaScript](../../examples/09-cryptography/hash-authorization/scripts/browser.js) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/09-cryptography/hash-authorization/scripts/authorization.mjs#L14)

GET `/api/devnet/hash-authorization/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createAuthorization({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
~~~

createAuthorization の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

ハッシュ条件でロックした入力 → 許可された出力または回収出力。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [authorization.sil](../../examples/09-cryptography/hash-authorization/contracts/authorization.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

葉の順序と経路を検査する。Preimage の一致だけで任意の取引を認可しない。

**検証区分 Verified**。

テストソース　[live.py](../../examples/09-cryptography/hash-authorization/tests/live.py) · [policy.py](../../examples/09-cryptography/hash-authorization/tests/policy.py) · [pq-benchmark.mjs](../../examples/09-cryptography/hash-authorization/tests/pq-benchmark.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 31 の検証記録](../phase-31-cryptography-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　Merkle の証明が正しくても所有者でない人が支出できない理由を説明します。

[処理のソース](../../examples/09-cryptography/hash-authorization/scripts/authorization.mjs#L14)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　証明と preimage の公開だけでは足りず、固定された支出条件が対応する署名も要求します。

### 解答例

葉の順序と経路を検査する。Preimage の一致だけで任意の取引を認可しない。追跡する状態の例は「ハッシュ条件でロックした入力 → 許可された出力または回収出力」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](commit-reveal.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
