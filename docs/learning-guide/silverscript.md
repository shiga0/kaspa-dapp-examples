# Silverscript の概要と基本構文

## Covenant と Silverscript

**Covenant** は、ある UTXO を使う取引に「どんな出力を作ってよいか」「次の状態はどう変わるか」といった条件を課す仕組みです。たとえば Counter は、`count = 0` の出力を使うなら、`count = 1` の後継を作るよう要求します。

**Silverscript** は、そのような支出条件を `.sil` ファイルに書くための言語です。署名と待機時間だけを要求する Timelock にも使えます。アプリが取引を組み立て、Kaspa ノードがコンパイル済みの Script を支出時に評価します。[公式チュートリアル（参照コミット固定）](https://github.com/kaspanet/silverscript/blob/3ed973335b59269293564805cc2c58a14595ec03/docs/TUTORIAL.md)

最初は下の **Timelock の2つの `require`** を読み、誰が、いつ資金を使えるかを説明してみてください。型の表は、契約を読んでいて分からない記号が出てきたときに使えます。

~~~mermaid
flowchart LR
    A[".sil と初期パラメータ"] --> B["コンパイラ"]
    B --> C["Script と呼び出し情報"]
    C --> D["アプリがロック出力・支出取引を構築"]
    D --> E["ノードが支出条件を検証"]
~~~

## まず1本読む

このリポジトリの [Timelock](../../examples/06-security/timelock/contracts/timelock.sil) は、指定した DAA Score まで資金をロックします。

~~~solidity
pragma silverscript ^0.1.0;

contract Timelock(pubkey owner, int unlock_daa) {
    entry spend(sig owner_signature) {
        require(tx.daa >= unlock_daa);
        require(checkSig(owner_signature, owner));
    }
}
~~~

| 構文 | 読み方 |
|---|---|
| pragma | ソースが指定する言語バージョン要件。このプロジェクトの Python SDK の版は別に管理 |
| contract | 支出条件と、コンパイル時に渡す初期値。この例では所有者の公開鍵と解除のしきい値 |
| entry | 支出トランザクションから使う入口。この例では署名を受ける spend |
| require | 条件が偽なら検証に失敗。この例では取引の DAA 条件と署名の両方が必要 |
| tx.daa | 取引の DAA ドメインの locktime を検査する構文。現在のノードの時刻を読み取る関数ではない |

DAA Score はチェーンの進行を表す値で、秒数とは異なります。取引の組み立てと解除を含む流れは[Timelock の学習ガイド](timelock.md)を参照してください。

## 型とよく使う構文

| 型・構文 | 用途 |
|---|---|
| int、bool | 符号付き整数と真偽値。金額を整数で扱う場合は sompi と KAS を区別する |
| byte、byte[32]、byte[] | 1バイト、固定長32バイト、可変長バイト列。ハッシュや公開データの表現に使う |
| pubkey、sig、datasig | 公開鍵、取引署名、データ署名。渡す値の種類を区別する |
| string、temporal | 公式チュートリアルにある文字列と時間値。ここで扱う Timelock の解除条件は int の DAA |
| 宣言と定数 | 型と初期値を指定する。変更しない設定は型に続けて constant を書く |
| function と return | 計算や検証を分ける。戻り値の型は関数の引数リストの後のコロンで指定 |
| if と require | if は分岐、require は検証の必須条件。算術や比較、論理演算で条件を作る |
| for | 公式構文では、展開の上限がコンパイル時に分かるループを書く |
| tx.inputs、tx.outputs | 今評価している取引の入出力を検査する。アプリが別の取引を検索する API とは役割が違う |

たとえば `int minimum = 1_000;` で下限を定義し、`require(tx.outputs[0].value >= minimum);` で最初の出力に少なくとも1,000 sompi が入ることを要求できます。受取先も制約したい場合は、出力の支出条件を別に検査します。

公式チュートリアルは指定コミットの構文を説明しています。このリポジトリで使う構文とコンパイル結果は、固定の [Kaspa Python SDK 2.1.0](../../examples/01-basics/counter/requirements.txt) と各サンプルのテストで確認してください。

## 組み込み関数と取引フィールドの早見表

| 調べたいこと | 関数・フィールド | 入力と使い方 | 実例 |
|---|---|---|---|
| 正しい鍵で署名したか | `checkSig(signature, owner)` | `sig` と `pubkey` を渡し、結果を `require` で検査 | [Timelock](../../examples/06-security/timelock/contracts/timelock.sil) |
| 開示した値が事前の約束と一致するか | `sha256(data)` | バイト列をハッシュ化して、保存済みの値と比較 | [Commit-Reveal](../../examples/07-privacy/commit-reveal/contracts/commit-reveal.sil) |
| 入出力の個数・金額は条件どおりか | `tx.inputs.length`、`tx.outputs[i].value` | 要素数や、出力番号 `i` の金額を整数で確認 | [Escrow](../../examples/02-payments/escrow/contracts/escrow.sil) |
| 出力に正しい宛先の支出条件が付くか | `tx.outputs[i].scriptPubKey`、`new ScriptPubKeyP2PK(pk)` | 実際の出力の Script と公開鍵 `pk` から作った期待値を比較 | [Vault](../../examples/06-security/vault/contracts/vault.sil) |
| どの入力の Script を評価中か | `this.activeInputIndex` | 現在評価している入力の番号を確認 | [Vault](../../examples/06-security/vault/contracts/vault.sil) |
| いつ使えるか | `require(tx.daa >= limit)`、`require(this.ageDaa >= delay)` | 前者は絶対 DAA の下限、後者は対象 UTXO の相対 DAA の下限を強制 | [Timelock](../../examples/06-security/timelock/contracts/timelock.sil) · [Vault](../../examples/06-security/vault/contracts/vault.sil) |

全項目を調べるときは、公式チュートリアルの [Built-in Functions](https://github.com/kaspanet/silverscript/blob/3ed973335b59269293564805cc2c58a14595ec03/docs/TUTORIAL.md#built-in-functions) と [Transaction Introspection](https://github.com/kaspanet/silverscript/blob/3ed973335b59269293564805cc2c58a14595ec03/docs/TUTORIAL.md#transaction-introspection) を参照してください。

## Covenant で次の出力を制約する

[Counter の契約](../../examples/01-basics/counter/counter.sil)では、covenant 属性が1個の状態入力と1個の後継出力を指定します。add のルールは、増分が1で、後継の count が前の値にその増分を足した値であることです。count を更新すると消費する outpoint は変わり、同じ系譜を示す Covenant ID は維持されます。[旧出力と後継を実取引で比較する](counter.md)

## このリポジトリで試す

1. [ローカル Devnet の起動手順](../getting-started.md)に沿ってアプリを開きます。
2. [Counter の画面](http://127.0.0.1:8860/counter)で **Compile** を押します。資金は動かず、バイトコード・サイズ・アドレスが表示されます。
3. 既にアプリコンテナが動いていれば、リポジトリのルートで次を実行できます。

~~~sh
printf '%s\n' '{"action":"compile","count":0}' |
  docker compose exec -T node-connection python3 -I /app/counter/silverscript.py
~~~

このコマンドは、コンテナ内の [Python ラッパー](../../examples/01-basics/counter/silverscript.py)を呼び、bytecode と add(1) の呼び出しデータを返します。画面の API はその成果物から P2SH アドレスも求めます。公式の CLI を使う場合は、公式チュートリアルの silverc の節を参照してください。[画面からコンパイラを追う](counter.md)

通常の [Transfer](transfer.md) では SDK が標準の支出条件を組み立てるので、独自の .sil ファイルはありません。コンパイラやノードの実装側を読みたいときは [Rust の読み方](rust-basics.md)へ進みます。
