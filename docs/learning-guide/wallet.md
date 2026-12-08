# Wallet

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/wallet) · [画面操作の完全な手順](../../examples/01-basics/wallet/USAGE.md)

## 01–05｜何を学ぶか

Devnet の公開受取アドレスと、その支出を許可する鍵を作る。開発時に Alice と Bob の役を分け、同じアドレスの自己送金と混同しない。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Wallet の初期画面](images/wallet/01-initial.png)

初期状態から手順を追うときは、Generate wallet で作成し、Copy address で受取先を控える。Check test funds は公開残高の照会。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate wallet** | 現在のブラウザセッション用の開発ウォレットを作成します。 |
| **Copy address** | 公開受取アドレスをクリップボードにコピーします。 |
| **Check test funds** | このアドレスの現在残高と UTXO を照会し、テスト入金を確認します。 |

資金を伴う続きの画面は、上の操作手順と公開検証記録を併用してください。[撮影範囲](screenshots.md)

## 08–12｜画面操作から実装へ

~~~mermaid
flowchart LR
  UI["画面"] --> API["Node.js HTTP API"] --> SDK["WASM SDK"] --> Node["Devnet ノード"]
  Node --> API
  API --> UI
~~~

[HTML と入力項目](../../examples/01-basics/wallet/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L686) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs)

GET `/api/devnet/wallet` がセッションの公開部分を返し、POST（空オブジェクト）は必要時に生成します。サーバー側のメモリに鍵を保持し、HttpOnly と SameSite=Strict の Cookie でセッションを参照します。

[該当箇所](../../examples/01-basics/wallet/devnet.mjs#L692)

~~~js
const created = makeWallet();
~~~

POST ハンドラが makeWallet を呼びます。セッション ID と作成したウォレットを対応付け、publicWallet の応答で公開情報だけを返します。

## 13–16｜取引・UTXO・契約

取引なし。この操作で消費される入力と生成される出力はありません。

この手順に専用の Silverscript はありません。ここで扱う処理の範囲は上の API と画面フローで確認できます。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

作成は入金を意味しない。鍵の有効期限は8時間で、アプリ再起動でも一時鍵を失う。

**検証区分 Verified**。Chrome で検証し、生成直後に残高 0 KAS を確認。異なる Origin をアプリが拒否しました。

テストソース　[devnet.test.mjs](../../examples/01-basics/tests/devnet.test.mjs)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 1 の検証記録](../phase-1-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

Ethereum の ETH 送金は Account の残高と nonce を更新します。Kaspa の送金では具体的な UTXO を消費し、必要に応じて釣銭出力を作ります。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### 解答例

作成は入金を意味しない。鍵の有効期限は8時間で、アプリ再起動でも一時鍵を失う。追跡する状態の例は「取引なし」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](faucet.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)

## 鍵・アドレス・Cookie を区別する

- 公開アドレスは相手に渡す受取先です。生成直後の0 KASは正常です。
- 一時鍵は支出に署名するため、アプリのメモリに置きます。このキーが失われると公開アドレスを知っていても支出できません。
- Cookie はサーバー側のセッションを参照するトークンです。学習者を識別するアカウントとしては扱いません。同じプロファイルのタブだけを増やしても、別の Alice、Bob を用意したことにはなりません。

[サーバー側の生成と公開応答](../../examples/01-basics/wallet/devnet.mjs#L219)
