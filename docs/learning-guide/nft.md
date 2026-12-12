# Native NFT

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8787/nft) · [画面操作の完全な手順](../../examples/03-assets/nft/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 発行後、対象 NFT と譲渡先の役を選びます。 |
| 実行できる状態 | 参加者の準備、発行や移転の費用、譲渡時には未使用 NFT と所有者署名が必要です。 |
| 操作後の結果 | 1つの NFT に対し後継を1つに制約し、所有者を変更します。Covenant ID とメタデータハッシュを照合できます。 |
| 主な拒否・エラー | 費用入力不足で構築を拒否します。複製、別の所有者の鍵、メタデータや ID の改変は契約を満たしません。 |

## 01–05｜何を学ぶか

単一の後継を持つ資産に所有者とメタデータのハッシュを結び付ける。収集品の所有履歴の照合。画像の権利や配布許可は別契約。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Native NFT の初期画面](images/nft/01-initial.png)

初期状態から手順を追うときは、発行後に所有者を変え、outpoint、ID、メタデータを比較します。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Mint NFT** | 新しい NFT の初回出力を作ります。 |
| **Verify NFT** | NFT の承認、所有者、メタデータのハッシュを照合します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Asset** | 譲渡や検証の対象 NFT を選びます。 |
| **Recipient or wallet for KAS return** | NFT の譲渡先または回収対象のウォレットを選びます。 |
| **Transfer NFT** | 選んだ NFT を指定の譲渡先へ移します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Test Duplicate NFT** | 1つの NFT を複数の後継に複製する候補が拒否されるか確認します。 |
| **Test Unauthorized Transfer** | 所有権を持たない署名者による譲渡を拒否するか確認します。 |
| **Test Metadata Tampering** | メタデータハッシュを改変した移転を拒否するか確認します。 |
| **Test Changed Covenant ID** | 異なる Covenant ID に置き換えた出力が拒否されるか確認します。 |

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

[HTML と入力項目](../../examples/03-assets/nft/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1020) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/03-assets/nft/scripts/nft.mjs#L12)

GET `/api/devnet/nft/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createNft({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }) {
~~~

createNft の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

旧所有者の単一出力 → 新所有者の単一出力。同じ Covenant ID。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [singleton.sil](../../examples/03-assets/nft/contracts/singleton.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(this.activeInputIndex == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

複製、ID やメタデータの差し替えを禁止する。

**検証区分 Verified**。

テストソース　[policy.py](../../examples/03-assets/nft/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 10 の検証記録](../phase-10-nft-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　同じ画像を使った2個の NFT を同一の資産と扱えない理由を説明します。

[処理のソース](../../examples/03-assets/nft/scripts/nft.mjs#L12)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　メタデータのハッシュ以外に発行された系列があり、Covenant ID と現在の単一出力を確認する必要があります。

### 解答例

複製、ID やメタデータの差し替えを禁止する。追跡する状態の例は「旧所有者の単一出力 → 新所有者の単一出力。同じ Covenant ID」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
