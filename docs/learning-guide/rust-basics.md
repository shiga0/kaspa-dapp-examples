# Kaspa の実装を読むための Rust 入門

Rust は、Rusty Kaspa ノードや Silverscript コンパイラの実装を読むときに役立ちます。この DApp のブラウザとサーバーは主に JavaScript で動き、契約のコンパイルには Python SDK を呼び出します。サンプルを動かすために Rust を学ぶ必要はありません。[Rusty Kaspa v2.1.0](https://github.com/kaspanet/rusty-kaspa/tree/v2.1.0) · [Silverscript コンパイラの参照コミット](https://github.com/kaspanet/silverscript/tree/3ed973335b59269293564805cc2c58a14595ec03)

## コードに出てくる記号

| 構文 | 何を表しているか |
|---|---|
| let、let mut | 値を変数に束縛する。代入し直す変数は mut を付ける |
| `fn`、`->` | 関数の定義と戻り値の型 |
| u64、i64、bool、Vec<T> | 符号なし／符号付き64ビット整数、真偽値、伸長可能な配列 |
| struct、enum、match | フィールドを持つ構造体、種類を持つ列挙型、種類ごとの分岐 |
| &T、&mut T、&[T] | 共有参照、排他的な可変参照、連続した要素の参照 |
| Option<T>、Result<T, E> | 値の有無、成功値かエラーか |
| ? | Result のエラーなどを呼び出し元へ返す、省略された分岐 |
| impl、trait | 型の機能を実装する場所、共通の振る舞いを表す規約 |
| pub、use、:: | 公開範囲、名前の取り込み、型やモジュールを辿るパス |

所有権は「誰が値を持ち、いつ解放するか」の規則です。たとえば String を値のまま渡すと所有権が移ることがあり、参照を渡す場合は借用になります。u64 など Copy を実装した型では代入時に値がコピーされます。[Rust Book](https://doc.rust-lang.org/book/) · [The Rust Reference](https://doc.rust-lang.org/reference/)

### 迷いやすい型の違い

| 型 | 注目する点 |
|---|---|
| `u64`、`i64`、`usize` | `u64` は負の値を持たない64ビット整数、`i64` は負の値も持つ64ビット整数。件数や添字には実行環境のポインタ幅に合わせた `usize` が使われます。 |
| `String`、`&str` | `String` は文字列を所有し、`&str` は文字列の範囲を借ります。読むだけの関数には `&str` を渡せます。 |
| `[T; N]`、`Vec<T>`、`&[T]` | `[T; N]` は長さが型に含まれる配列、`Vec<T>` は伸縮できる所有コレクション、`&[T]` は要素の連続した範囲を借りるスライスです。`&[u8]` ならバイト列を借りて読みます。 |
| `Option<T>`、`Result<T, E>` | 値がないことだけを表すなら `Option`、失敗の理由も渡すなら `Result` を読みます。`T` は値の型、`E` はエラーの型です。 |

~~~rust
let label = String::from("input");
fn print_label(label: &str) {
    println!("{label}");
}
print_label(&label); // 文字列を借りて表示する
println!("{label}"); // 呼び出し元は引き続き使える
~~~

`&str` は文字列の借用されたビューです。ここで関数に `String` を値のまま渡す設計にすると、所有権が関数に移り、呼び出し元はその変数を引き続き使えません。

## 標準ライブラリのメソッド早見表

| 型 | 関数・メソッド | 何に使うか |
|---|---|---|
| `u64` などの整数 | `checked_sub`、`checked_add` | 型の範囲に収まらない計算を `None` として扱う |
| `Option<T>` | `ok_or`、`unwrap_or` | `None` にエラー理由または既定値を与える |
| `Result<T, E>` | `map`、`map_err` | 成功値だけ、またはエラー値だけを別の型や値に変換する |
| `Vec<T>` | `Vec::new()`、`push`、`len` | 空の配列を作る、末尾に追加する、要素数を調べる |
| `&[T]` | `get(i)`、`iter()` | `get(i)` は `Option<&T>` を返し、範囲外なら `None`。`iter()` は要素を参照で順に読みます。 |
| `String`、`&str` | `String::from`、`as_str`、`trim` | 所有する文字列を作る、文字列を借りる、前後の空白を除いた参照を得る |

`value.method(...)` は値に対するメソッド呼び出しです。`Vec::new()` のように型名から呼ぶものは関連関数です。言語の文法は [Rust Reference](https://doc.rust-lang.org/reference/)、型ごとの操作は標準ライブラリの [Option](https://doc.rust-lang.org/std/option/enum.Option.html)・[Result](https://doc.rust-lang.org/std/result/enum.Result.html)・[スライス](https://doc.rust-lang.org/std/primitive.slice.html) などで調べられます。

たとえば `outputs.get(index).ok_or("missing output")?` は、出力があればその参照を得て、なければ理由付きのエラーを呼び出し元へ返します。添字の `outputs[index]` は範囲外でパニックするため、入力として受け取った番号を扱うコードではこの違いが重要です。

## 取引の金額を題材にした小例

下は Rust の構文を読むための例です。単位は sompi で、ノードの取引検証や署名は含みません。

~~~rust
fn change(input: u64, payment: u64, fee: u64) -> Result<u64, &'static str> {
    let remaining = input.checked_sub(payment).ok_or("payment exceeds input")?;
    remaining.checked_sub(fee).ok_or("fee exceeds remainder")
}

fn main() {
    match change(1_000, 700, 20) {
        Ok(value) => println!("change: {value}"),
        Err(error) => println!("error: {error}"),
    }
}
~~~

checked_sub は引けない金額の場合に None を返し、ok_or が理由付きの Err に変えます。最初の計算でエラーなら ? で戻り、最後の式が結果になります。上の入力での釣銭は280です。支払額を入力より大きくすると、エラー分岐を確認できます。

Rust のコマンドを試すときは独立した作業場所にコードを main.rs として保存し、rustc main.rs でコンパイルします。パッケージ、依存関係、ビルドやテストを管理する場合は [Cargo Book](https://doc.rust-lang.org/cargo/) を参照してください。契約の型や require の意味は [Silverscript ガイド](silverscript.md)へ戻ります。
