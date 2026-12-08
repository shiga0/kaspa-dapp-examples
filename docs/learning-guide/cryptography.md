# Cryptography Lab

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/cryptography) · [サンプルの説明](../../examples/09-cryptography/hash/README.md)

## 01–05｜何を学ぶか

SHA-256 と Lamport ワンタイム署名をブラウザで試す。データの完全性と一度だけ使う署名の性質を学ぶ。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Cryptography Lab の初期画面](images/cryptography/01-initial.png)

初期状態から手順を追うときは、公開文字列 abc のハッシュを計算し、1文字変えた結果と比較する。

![公開入力の SHA-256](images/cryptography/02-public-hash.png)

公開文字列 abc を入力した計算結果です。Lamport の一時鍵や署名は操作していません。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **UTF-8 input** | SHA-256 に渡す文字列です。文字を1つ変えて結果を見比べられます。 |
| **Optional UTF-8 domain** | 同じ文字列を別用途のハッシュとして区別するための任意の名前です。 |
| **Calculate SHA-256** | 入力と任意のドメインからブラウザ内でハッシュを計算します。 |
| **Message to sign or verify** | Lamport 署名の対象または照合対象の文字列です。 |
| **Generate One-Time Key** | ブラウザ内で新しい Lamport ワンタイム鍵を作ります。別のメッセージに署名するときは新規作成します。 |
| **Sign Once** | 現在の文字列に一度だけ署名します。 |
| **Verify Against Current Message** | 手元の公開鍵と署名が現在の文字列に対応するかを照合します。 |

資金を伴う続きの画面は、上の操作手順と公開検証記録を併用してください。[撮影範囲](screenshots.md)

## 08–12｜画面操作から実装へ

~~~mermaid
flowchart LR
  Input["公開入力"] --> JS["画面 JavaScript"] --> Output["計算結果"]
~~~

[HTML と入力項目](../../examples/09-cryptography/hash/index.html) → [画面 JavaScript](../../examples/09-cryptography/hash/browser.js) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs)

取引や署名のための HTTP API はありません。静的モジュールの読み込み後、入力はブラウザ内で計算されます。

フォームの入力をイベントハンドラで読み、ブラウザの計算結果を表示欄に反映します。通信の有無は開発者ツールの Network と画面モジュールで確認できます。

## 13–16｜取引・UTXO・契約

取引なし。この操作で消費される入力と生成される出力はありません。

この手順に専用の Silverscript はありません。ここで扱う処理の範囲は上の API と画面フローで確認できます。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

Lamport では署名時に秘密の一部を公開するため鍵を使い回さない。検証はローカル実験。

**検証区分 Experimental**。SHA-256 と Lamport のブラウザ実験。実ノード検証の対象は別の Hash Authorization です。

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 31 の検証記録](../phase-31-cryptography-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

この画面を Solidity の本番コントラクトと比較する場合、ブラウザや OpenSSL の検証・教材判定と、チェーンの全検証ノードが執行する条件を分けます。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### 解答例

Lamport では署名時に秘密の一部を公開するため鍵を使い回さない。検証はローカル実験。追跡する状態の例は「取引なし」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](hash-authorization.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
