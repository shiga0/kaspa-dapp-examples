# Commit-Reveal

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/commit-reveal) · [画面操作の完全な手順](../../examples/07-privacy/commit-reveal/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 1バイトの値（16進数2桁）、32バイトの salt、DAA 待機条件を指定します。 |
| 実行できる状態 | 参加者と費用を用意し、開示・取消は現在の未使用 Covenant に対し、その経路の条件を満たす必要があります。 |
| 操作後の結果 | コミット時はダイジェストを記録し、開示で値と salt の一致を確かめます。取消・回収経路もあります。 |
| 主な拒否・エラー | 16進表記の桁数・文字種の不正は400。古い outpoint は409。誤った開示値、権限不足や早すぎる取消は契約を満たしません。 |

## 01–05｜何を学ぶか

先に値のコミットメントを固定し、後で値を開示する。入札や抽選で、後出しをしにくくする。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Commit-Reveal の初期画面](images/commit-reveal/01-initial.png)

初期状態から手順を追うときは、Commit → Reveal を追い、公開済みハッシュと開示時の照合を確認します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Reveal delay (DAA score units)** | 開示の契約に使う DAA Score の待機条件を指定します。 |
| **Message (one hexadecimal byte)** | コミットする1バイトの値を、16進数2桁で入力します。 |
| **Private salt (32 bytes, hexadecimal)** | コミットする値を推測されにくくする32バイトの秘密乱数です。開示前は共有しません。 |
| **Generate Salt** | 開示時に必要になるランダムな salt を生成します。 |
| **Calculate / Verify Commitment** | 値と salt からコミットメントを計算し、必要に応じて既存の値と照合します。 |
| **Export Opening** | 開示に必要なローカルデータを保存します。開示前の秘密が含まれるため共有しません。 |
| **Restore Opening** | 自分が保存した開示データをブラウザに復元します。 |
| **Forget Local Opening** | ブラウザに保存された開示データを消します。復元に使う控えがなければ開示できなくなります。 |
| **Commit** | 計算したコミットメントを状態出力に記録します。 |
| **Reveal and Close** | 値と salt を開示してコミットメントを検証し、契約を終了します。 |
| **Cancel and Recover Principal** | 取消の時間・権限条件を満たした場合に元本を戻します。 |
| **Test** | 試す改変や無効な操作の種類を選びます。 |
| **Submit Invalid Transaction** | 選択した不正候補を検証用に提出して、拒否結果を調べます。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
| **Private opening backup** | Export Opening の結果を確認し、再利用時に自分の開示データを貼り付ける欄です。開示前の値や salt を含むため共有しません。 |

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

[HTML と入力項目](../../examples/07-privacy/commit-reveal/index.html) → [画面 JavaScript](../../examples/07-privacy/commit-reveal/scripts/privacy.js) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/07-privacy/commit-reveal/scripts/privacy.mjs#L14)

GET `/api/devnet/commit-reveal/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createPrivacy({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
~~~

createPrivacy の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

コミット済み出力 → 開示または契約が認める終了経路。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [commit-reveal.sil](../../examples/07-privacy/commit-reveal/contracts/commit-reveal.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

開示前の内容秘匿と、開示後の照合を区別する。送信元の匿名性は保証しない。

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

**課題**　Commit の後、元の値と salt を開示前にバックアップ共有するとどんな性質を失うか説明します。

[処理のソース](../../examples/07-privacy/commit-reveal/scripts/privacy.mjs#L14)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　コミットメントだけでは推測しにくい内容を開示することになり、開示前の秘匿性を失います。

### 解答例

開示前の内容秘匿と、開示後の照合を区別する。送信元の匿名性は保証しない。追跡する状態の例は「コミット済み出力 → 開示または契約が認める終了経路」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)

## Commit と Reveal で何が変わるか

1. 作成時は待機条件とダイジェストを渡します。サーバーはダイジェストが32バイトの16進表記か調べます。
2. 開示では画面が現在の outpoint に加えて message と salt を提出します。サーバー側は outpoint とデータ形式を検査し、Script に評価させる取引を構成します。
3. 一致検証の基準は元の UTXO とそこに拘束されたダイジェストです。同じダイジェストを別の人が使えるかは所有者の署名条件も確認します。

~~~mermaid
flowchart LR
  A["私的な値と salt"] --> B["ダイジェスト"]
  B --> C["Commit の UTXO"]
  C --> D["Reveal：値を照合"]
  C --> E["取消：時間と権限を照合"]
~~~

公開報告の値から未公開の salt を推測する課題は扱いません。Phase 29 で記録された12 KASは既存セッション喪失時の資金で、今回の撮影や資料作成の対象には含めません。

[実装の入力検査](../../examples/07-privacy/commit-reveal/scripts/privacy.mjs#L152) · [契約の支出経路](../../examples/07-privacy/commit-reveal/contracts/commit-reveal.sil)
