# Social Recovery

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/recovery) · [画面操作の完全な手順](../../examples/06-security/recovery/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 回収待機幅（DAA）、候補の新所有者、承認する Guardian の組を指定します。通常支払額や入金額は sompi です。 |
| 実行できる状態 | 未使用の Recovery UTXO、登録済み Guardian の閾値承認、候補鍵の証明が必要です。確定は相対待機条件に従います。 |
| 操作後の結果 | 回収を待機状態へ移し、条件に沿って現所有者による取消、または新所有者への交代を行います。 |
| 主な拒否・エラー | 古い outpoint、承認不足、範囲外の数値、費用不足、早期確定を拒否します。 |

## 01–05｜何を学ぶか

登録した Guardian で所有鍵の交代を承認・待機する。通常鍵の喪失に備え、本人以外が単独で引き出せない設計。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Social Recovery の初期画面](images/recovery/01-initial.png)

初期状態から手順を追うときは、候補鍵を準備し、複数承認 → 提出 → DAA を確認し取消または確定。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Recovery delay (DAA score units)** | 回収経路を使えるようになるまでの DAA Score の差を設定します。 |
| **Deposit or payment (sompi)** | 入金または支払に使う KAS を sompi の整数で入力します。 |
| **Payment recipient** | 現所有者が支払う資金の受取先を指定します。 |
| **Create Wallet** | 所有者と Guardian による回収条件を持つ保管用ウォレットを設定します。 |
| **Deposit** | 設定した保管先に Deposit or payment (sompi) の金額を入金します。 |
| **Pay as Current Owner** | 登録済みの現所有者として通常の支払いを行います。 |
| **Close to Current Owner** | 保管状態を閉じ、資金を現所有者へ戻します。 |
| **Replacement owner** | 回収後に新しい所有者となる候補鍵を選びます。 |
| **Guardian pair** | 回収承認に使う登録済み Guardian の2人を選びます。 |
| **Prepare Recovery** | 所有者の交代を申請する取引案を準備します。 |
| **Approve as Alice / Approve as Bob / Approve as Carol** | 該当する Guardian として現在の回収案に署名します。 |
| **Submit Recovery Request** | 承認がそろった回収要求を提出し、待機状態に進めます。 |
| **Cancel as Current Owner** | 待機中の回収要求を現所有者の権限で取り消します。 |
| **Finalize as Executor** | 待機条件成立後に実行者役で所有者交代を確定します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Rejection scenario** | 権限・待機・出力条件などを変えた拒否ケースを選びます。 |
| **Test Invalid Transaction** | 選んだ異常候補の拒否を検証します。 |
| **Competing transactions** | 同じ入力を使うどの操作を競合させるか選びます。 |
| **Submit Competing Transactions** | 同じ現在出力を参照するテスト取引を提出し、どの経路が採用されるかを確認します。 |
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

[HTML と入力項目](../../examples/06-security/recovery/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L2395) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/06-security/recovery/scripts/recovery.mjs#L19)

GET `/api/devnet/recovery/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。画面に現れる呼び出し先は `/api/devnet/recovery/status`。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createRecovery({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
~~~

createRecovery の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

旧所有出力 → 回収待機の出力 → 新所有鍵の出力または取消。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [recovery.sil](../../examples/06-security/recovery/contracts/recovery.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

Guardian 閾値、候補鍵の証明、相対待機を検査する。

**検証区分 Verified**。

テストソース　[live.py](../../examples/06-security/recovery/tests/live.py) · [policy.py](../../examples/06-security/recovery/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 28 の検証記録](../phase-28-recovery-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　Guardian の承認が揃っても、候補鍵の証明と時間条件を残す理由を説明します。

[処理のソース](../../examples/06-security/recovery/scripts/recovery.mjs#L19)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　承認だけでなく新所有者の認証と、現所有者が取消できる待機経路を拘束するためです。

### 解答例

Guardian 閾値、候補鍵の証明、相対待機を検査する。追跡する状態の例は「旧所有出力 → 回収待機の出力 → 新所有鍵の出力または取消」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
