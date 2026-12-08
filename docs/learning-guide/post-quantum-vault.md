# Post-Quantum Lab

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/post-quantum-vault) · [画面操作の完全な手順](../../examples/06-security/post-quantum-vault/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 実装済みの ML-DSA または SLH-DSA の方式と、UTF-8で1〜2,048バイトの公開メッセージを使います。 |
| 実行できる状態 | 開発ウォレットのセッションで鍵を生成し、対象メッセージを署名してから検証します。 |
| 操作後の結果 | サーバーの署名ラボで署名結果と検証結果を表示します。この操作に KAS 支出はありません。 |
| 主な拒否・エラー | 不正な方式や入力長は400、未生成鍵や未署名は409。改変したメッセージや署名は検証に失敗します。 |

## 01–05｜何を学ぶか

ML-DSA と SLH-DSA の署名生成・検証を試す実験。将来の耐量子設計で署名長と検証方式を比較する。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Post-Quantum Lab の初期画面](images/post-quantum-vault/01-initial.png)

初期状態から手順を追うときは、公開メッセージで署名と検証を試し、改変時との違いを見ます。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Algorithm** | 署名実験で使う ML-DSA または SLH-DSA の方式を選びます。 |
| **Public message** | 署名や検証で使う公開メッセージです。秘密情報は入力しないでください。 |
| **Generate Key** | 選択した方式の実験用署名鍵を作ります。 |
| **Sign Message** | 実験鍵で公開メッセージに署名します。 |
| **Verify Signature** | 公開鍵で現在のメッセージと出力された署名を検証します。 |
| **Test Invalid Signature** | 公開メッセージや署名を改変した場合の拒否をラボの検証器で確認します。 |

資金を伴う続きの画面は、上の操作手順と公開検証記録を併用してください。[撮影範囲](screenshots.md)

## 08–12｜画面操作から実装へ

~~~mermaid
flowchart LR
  UI["画面"] --> API["Node.js API"] --> Crypto["OpenSSL で署名・検証"] --> UI
~~~

[HTML と入力項目](../../examples/06-security/post-quantum-vault/index.html) → [画面 JavaScript](../../examples/01-basics/basics.js#L1689) → [HTTP の入口](../../examples/01-basics/wallet/devnet.mjs) · [サンプルの処理](../../examples/06-security/post-quantum-vault/scripts/lab.mjs#L40)

GET `/api/devnet/pq-lab/status`、POST generate、sign、verify、test がラボを動かします。実験操作には Devnet ウォレットセッションが必要です。署名・検証は Node.js/OpenSSL 側で処理します。

~~~js
export async function runLab(wallet, action, body, RequestError) {
~~~

runLab の定義から、各操作の action とデータが振り分けられる箇所を追います。操作に応じて状態の読取り、ローカル試験、取引構築・送信が分かれます。入口の HTTP ステータスだけでは、どの種類の処理が起きたかは判断できません。

## 13–16｜取引・UTXO・契約

KAS 取引なし。この操作で消費される入力と生成される出力はありません。

この手順に専用の Silverscript はありません。ここで扱う処理の範囲は上の API と画面フローで確認できます。

取引を作る場合は、[共通の取引フィールド表](foundations.md#鍵と取引)を横に置き、入力 outpoint・金額・支出先・釣銭を画面（または報告書）から同定します。Locktime、Sequence、取引 Version、署名対象、Mass と実行予算は、一覧表示の有無と実際に取引で使う値を分けてソースから確認します。

## 17–21｜信頼境界、正常系・異常系、性能

Node.js/OpenSSL の署名検証。耐量子署名で KAS を支出する合意ルールの実装ではない。

**検証区分 Experimental**。

テストソース　[browser.py](../../examples/06-security/post-quantum-vault/tests/browser.py) · [lab.test.mjs](../../examples/06-security/post-quantum-vault/tests/lab.test.mjs) · [script_probe.py](../../examples/06-security/post-quantum-vault/tests/script_probe.py)

実際に行った試験、正常・異常系の入力と結果、どの層で拒否したかは[Phase 17 の検証記録](../phase-17-post-quantum-vault-verification.md) · [Phase 31 暗号能力の再検証](../phase-31-cryptography-verification.md)を参照します。性能欄が記録にない場合は未計測です。実ノードを使った検証とアプリ・VM の検査は[検証レイヤー](verification.md)で読み分けます。

## 22–23｜Rails と Ethereum で考える

HTTP の入り口は Rails の Controller、処理の振り分けは Service に似ています。セッションや下書きはアプリ側にあります。取引の状態を変更できる権限は、アプリのログインとは別に、ノードが既存出力の支出条件と照合します。

この画面を Solidity の本番コントラクトと比較する場合、ブラウザや OpenSSL の検証・教材判定と、チェーンの全検証ノードが執行する条件を分けます。

## 24–26｜実践課題と理解度確認

1. **初級**　上の手順を再現し、最初に確認する入力、処理後に確認する表示を1つずつ書き出す。
2. **中級**　ボタンの ID からイベントハンドラへ移り、HTTP 呼び出しの有無とレスポンスを描画する処理を特定する。
3. **上級**　独立 worktree で、上に記した制約を1つ変更した場合にどの層のテストを追加するか考える。[環境](environment.md)
4. **確認問題**　この画面で、本当に確認したい条件は何か。画面に成功が出たことから何を追加で調べるべきか。

### このサンプルの設計を説明する

**課題**　ラボの Verify が成功したとき、どこで検証が行われたか答えます。

[処理のソース](../../examples/06-security/post-quantum-vault/scripts/lab.mjs#L40)とこのページの検証記録を使い、画面の値、構築または照会の結果、ノードの状態を区別して説明してください。

**確認例**　アプリ側の OpenSSL であることをコードで追います。オンチェーンの Vault 支出の検証とは別です。

### 解答例

Node.js/OpenSSL の署名検証。耐量子署名で KAS を支出する合意ルールの実装ではない。追跡する状態の例は「KAS 取引なし」。取引がある場合は受理・承認・出力の有無を分けて確認し、照会や実験では応答がどの層の値か確認します。

[次に読むサンプル](transfer.md) · [書籍の関連章](../mastering-kaspa-map.md) · [性能・検証の読み方](verification.md) · [関連仕様](foundations.md)
