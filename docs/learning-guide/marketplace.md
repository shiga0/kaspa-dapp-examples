# NFT Marketplace

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/marketplace) · [画面操作の完全な手順](../../examples/03-assets/marketplace/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | NFT または出品、参加者、出品価格1〜1,000 KASを指定します。 |
| 実行できる状態 | NFT は所有者が出品し、購入には未使用の出品と代金・費用、取消には売り手の承認が必要です。 |
| 操作後の結果 | 購入では売り手への固定代金と購入者への NFT を同じ取引で成立させます。取消では NFT を売り手に戻します。 |
| 主な拒否・エラー | 範囲外の価格は400。代金や宛先の改変、無権限の取消、既に消費された出品は成立しません。 |

## 01–05｜何を学ぶか

NFT と決済を一緒に移転する固定価格の出品。売り手が管理者に資産を預けず、買い手から料金を得る。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![NFT Marketplace の初期画面](images/marketplace/01-initial.png)

初期状態から手順を追うときは、発行→出品→購入または取消。代金出力と NFT 後継を同時に照合する。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Mint NFT** | 新しい NFT の初回出力を作ります。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **NFT or listing** | 操作対象の NFT または公開中の出品を選択します。 |
| **Recipient, buyer, or wallet for KAS return** | 譲渡先、購入者、または Faucet に KAS を戻すウォレットを選びます。 |
| **Listing price (KAS)** | 売り手が受け取る固定価格を KAS で入力します。 |
| **Transfer NFT** | 選んだ NFT を指定の譲渡先へ移します。 |
| **Create Listing** | 選んだ NFT を指定価格で買える出品出力へ移します。 |
| **Buy NFT** | 代金を支払い、同じ取引で NFT を購入者へ移します。 |
| **Cancel Listing** | 出品を取り消し、NFT を売り手へ戻します。 |
| **Verify Listing** | 選んだ出品の公開取引と承認状況を照合します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Invalid purchase case** | 購入検証で使う代金・支払い先などの不正ケースを選びます。 |
| **Test Invalid Purchase** | 選択した不正購入候補の拒否を確認します。 |
| **Test Unauthorized Cancellation** | 権限のない鍵による出品取消が拒否されることを確認します。 |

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

[HTML と入力項目](../../examples/03-assets/marketplace/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1111) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/03-assets/marketplace/scripts/marketplace.mjs#L12)

GET `/api/devnet/marketplace/status` が現在状態を返します。操作は同じ接頭辞のアクションへ POST し、JSON の引数をサンプルのハンドラが検証します。HTTP 層では未知の操作やメソッドを拒否し、更新に必要なウォレットがない場合や同一セッションで処理が競合する場合は 409 を返します。

~~~js
export function createMarketplace({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
~~~

createMarketplace の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

掲載中 NFT → 購入者の NFT＋売り手代金、または取消で売り手の NFT。出力の金額・所有条件・必要なら Covenant ID を、現在 UTXO と検証記録で照合します。Fee、Mass、Script Size、Compute Budget、承認時間は同じ取引の実測がある項目だけを読み取ります。

契約ソースは [listing.sil](../../examples/03-assets/marketplace/contracts/listing.sil)。定義からコンストラクタ引数、状態のフィールド、支出経路の関数、入力や出力を比較する制約を順に読みます。

~~~text
require(price == 0);
~~~

この比較は Script VM が実行します。条件を満たさない取引では、その支出経路が成立しません。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

出品ごとに価格と受取先の条件を持ち、代金省略や宛先変更を拒否する。

**検証区分 Verified**。

テストソース　[policy.py](../../examples/03-assets/marketplace/tests/policy.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 12 の検証記録](../phase-12-marketplace-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum では Solidity の関数呼び出しでコントラクトのストレージを更新する設計が一般的です。この例では支出する入力、生成する出力、支出条件を取引として含めます。競合を調べるときは共有の outpoint を特定します。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　購入者への NFT の移転と売り手への代金支払いが別取引だと、どんな不一致が起きるか考えます。

[処理のソース](../../examples/03-assets/marketplace/scripts/marketplace.mjs#L12)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　購入では両方の出力が同じ取引に必要です。出品取消では売り手へ戻る別経路を使います。

### 解答例

出品ごとに価格と受取先の条件を持ち、代金省略や宛先変更を拒否する。追跡する状態の例は「掲載中 NFT → 購入者の NFT＋売り手代金、または取消で売り手の NFT」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
