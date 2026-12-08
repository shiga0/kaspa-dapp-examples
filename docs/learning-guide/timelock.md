# Timelock

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/timelock) · [画面操作の完全な手順](../../examples/06-security/timelock/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | ロック額を KAS、待機幅を1〜100,000 DAA 単位で指定します。 |
| 実行できる状態 | 作成には資金が必要です。解除には対象の未使用出力、所有者署名、現在の DAA が設定したしきい値を超えることが必要です。 |
| 操作後の結果 | 絶対 DAA 条件で KAS を保護し、条件成立後に所有者へ戻します。 |
| 主な拒否・エラー | 範囲外の待機幅は400。早期解除は時間条件を満たさず、費用をまかなえない出力からは回収取引を構築できません。 |

## 01–05｜何を学ぶか

絶対 DAA 条件まで鍵の所有者でも使えない出力を作る。将来受け取れる積立や支払いの練習。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Timelock の初期画面](images/timelock/01-initial.png)

初期状態から手順を追うときは、Create Timelock → Test Early Unlock → DAA を確認 → Unlock。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Lock amount (KAS)** | 時間条件を満たすまでロックする KAS を指定します。 |
| **DAA score units to wait** | 解除できるまでの DAA Score の差を設定します。秒数とは異なります。 |
| **Create Timelock** | 指定額と時間条件でロック出力を作ります。 |
| **Test Early Unlock** | 解放条件を満たさない支出候補を作り、早期解除の拒否を確認します。 |
| **Unlock** | 時間条件が成立した資金を所有者の署名で回収します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Owner address** | Timelock を解除して資金を受け取る所有者の公開アドレスです。 |
| **Current virtual DAA** | ノードから取得した現在の DAA Score です。 |
| **Unlock when DAA exceeds** | 解除判定で現在値と比較する DAA のしきい値です。 |
| **Remaining DAA units** | 解除や通常出金に必要な残りの DAA Score 差です。残り秒数ではありません。 |
| **Original locked amount** | Timelock 作成時の元本です。回収する取引の手数料とは別に表示されます。 |
| **Locked outpoint** | Timelock でロックした元の出力です。 |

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

[HTML と入力項目](../../examples/06-security/timelock/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L346) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/06-security/timelock/scripts/timelock.mjs#L40)

GET `/api/devnet/timelock/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/timelock/compile`、`/api/devnet/timelock/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createTimelock({ sdk, RequestError, withUtxos, inputId, acceptance, preview, updateDraft, discardDraft }) {
~~~

createTimelock の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

ロック出力 → 所有者の通常出力。早期支出では消費しない。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [timelock.sil](../../examples/06-security/timelock/contracts/timelock.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(tx.daa >= unlock_daa);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

条件は Script とノードが検証する。DAA は壁時計へ厳密に変換できない。

**検証区分 Verified**。

テストソース　[timelock.test.mjs](../../examples/06-security/timelock/tests/timelock.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 4 の検証記録](../phase-4-timelock-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　DAA Score にあと100必要なとき、解除可能時刻を秒で断定できない理由を説明します。

[処理のソース](../../examples/06-security/timelock/scripts/timelock.mjs#L40)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　DAA Score はチェーン進行の値です。現在値がしきい値を超えることを照合します。

### 解答例

条件は Script とノードが検証する。DAA は壁時計へ厳密に変換できない。追跡する状態の例は「ロック出力 → 所有者の通常出力。早期支出では消費しない」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
