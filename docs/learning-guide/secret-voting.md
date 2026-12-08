# Secret Voting

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/secret-voting) · [画面操作の完全な手順](../../examples/07-privacy/secret-voting/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 登録投票者、票、32バイトの salt、未完了時の返金待機を指定します。 |
| 実行できる状態 | 現在の提案がコミット・開示の該当段階にあり、投票者ごとの署名と対象 outpoint が必要です。 |
| 操作後の結果 | コミット、開示開始、開示、集計を進めます。条件成立時は未完了の返金が可能です。 |
| 主な拒否・エラー | 二重登録、誤った開示、該当しない段階での操作、古い outpoint を拒否します。投票者の匿名性は保証していません。 |

## 01–05｜何を学ぶか

締める前の投票内容を伏せ、開示された票を集計する。早い投票者の票が後続の判断に影響しにくい投票。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Secret Voting の初期画面](images/secret-voting/01-initial.png)

初期状態から手順を追うときは、作成 → Commit → Open → Reveal → Finalize の順で現在のラウンドを読みます。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Inactive-state refund delay (DAA score units)** | 投票が進まないときの返金成立までの DAA Score 差を指定します。 |
| **Voter** | コミットや開示を行う登録済み投票者を選びます。 |
| **Ballot** | コミットする賛成・反対の内容を指定します。 |
| **Private salt (32 bytes, hexadecimal)** | コミットする値を推測されにくくする32バイトの秘密乱数です。開示前は共有しません。 |
| **Generate Salt** | 開示時に必要になるランダムな salt を生成します。 |
| **Calculate / Verify Commitment** | 値と salt からコミットメントを計算し、必要に応じて既存の値と照合します。 |
| **Export Opening** | 開示に必要なローカルデータを保存します。開示前の秘密が含まれるため共有しません。 |
| **Restore Opening** | 自分が保存した開示データをブラウザに復元します。 |
| **Forget Local Opening** | ブラウザに保存された開示データを消します。復元に使う控えがなければ開示できなくなります。 |
| **Create Proposal** | 入力した条件で新しい提案を作ります。 |
| **Commit Ballot** | 投票者として票のコミットメントを登録します。 |
| **Open Reveal Phase** | 状態を、参加者が値を開示できる段階に進めます。 |
| **Reveal Ballot** | 元の票と salt を提示して、コミットメントと合うことを確認します。 |
| **Finalize Result** | 開示済みの値から最終結果を確定します。 |
| **Close and Recover Principal** | 終了条件を満たした状態を消費し、ロックしていた元本を回収します。 |
| **Refund Incomplete Vote** | 進行しなかった投票を、期限などの条件成立後に返金します。 |
| **Test** | 試す改変や無効な操作の種類を選びます。 |
| **Submit Invalid Transaction** | 選択した不正候補を検証用に提出して、拒否結果を調べます。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
| **Private opening backup** | Export Opening の結果を確認し、復元する投票者の開示データを貼り付ける欄です。開示前の票と salt を含むため共有しません。 |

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

[HTML と入力項目](../../examples/07-privacy/secret-voting/index.html) → [画面 JavaScript](../../examples/07-privacy/commit-reveal/scripts/privacy.js) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/07-privacy/commit-reveal/scripts/privacy.mjs#L14)

GET `/api/devnet/secret-voting/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createPrivacy({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
~~~

createPrivacy の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

コミットされた票と集計 → 開示・集計済みの後継。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [secret-voting.sil](../../examples/07-privacy/secret-voting/contracts/secret-voting.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

投票を伏せる仕組みと参加者の匿名性は別。ZK 投票は研究。

**検証区分 Partial**。

テストソース　[inspect.mjs](../../examples/07-privacy/commit-reveal/tests/inspect.mjs) · [live.py](../../examples/07-privacy/commit-reveal/tests/live.py) · [policy.py](../../examples/07-privacy/commit-reveal/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 29 の検証記録](../phase-29-privacy-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　開示前に票が伏せられていても、投票者の匿名性が保証されない理由を挙げます。

[処理のソース](../../examples/07-privacy/commit-reveal/scripts/privacy.mjs#L14)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　参加者と署名、コミットの取引関係や開示後のデータは識別と結び付く可能性があります。

### 解答例

投票を伏せる仕組みと参加者の匿名性は別。ZK 投票は研究。追跡する状態の例は「コミットされた票と集計 → 開示・集計済みの後継」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
