# Hash Lab

[画面を開く（8860）](http://127.0.0.1:8860/cryptography) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/cryptography.md)

ハッシュと Lamport 署名をブラウザで試せます。SHA-256 のドメインを指定した場合は、バージョン、ドメインの長さ、ドメイン、入力の順に UTF-8 のバイト列を組み合わせます。Script VM では SHA-256 と BLAKE3 のテストベクターを確認しています。[検証記録](../../../docs/phase-31-cryptography-verification.md)

## 画面・仕様・ボタン

![Cryptography Lab の初期画面](../../../docs/learning-guide/images/cryptography/01-initial.png)

![公開入力の SHA-256](../../../docs/learning-guide/images/cryptography/02-public-hash.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | ハッシュ対象の UTF-8 文字列と任意のドメイン、Lamport 実験の公開メッセージを指定します。 |
| 実行できる状態 | ハッシュはそのまま計算できます。Lamport は鍵生成後に1回署名し、次に署名する場合は新しい鍵が必要です。 |
| 操作後の結果 | ブラウザ内で SHA-256 と Lamport 署名・検証を実行します。チェーンの出力は変更しません。 |
| 主な拒否・エラー | 署名なしでは照合できず、異なるメッセージでは署名の検証結果が変わります。鍵の再利用を学習 UI で防ぎます。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **UTF-8 input** | SHA-256 に渡す文字列です。文字を1つ変えて結果を見比べられます。 |
| **Optional UTF-8 domain** | 同じ文字列を別用途のハッシュとして区別するための任意の名前です。 |
| **Calculate SHA-256** | 入力と任意のドメインからブラウザ内でハッシュを計算します。 |
| **Message to sign or verify** | Lamport 署名の対象または照合対象の文字列です。 |
| **Generate One-Time Key** | ブラウザ内で新しい Lamport ワンタイム鍵を作ります。別のメッセージに署名するときは新規作成します。 |
| **Sign Once** | 現在の文字列に一度だけ署名します。 |
| **Verify Against Current Message** | 手元の公開鍵と署名が現在の文字列に対応するかを照合します。 |
