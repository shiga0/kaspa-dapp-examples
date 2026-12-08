# Counter

[学習ガイド一覧](README.md) · [ブラウザで開く](http://127.0.0.1:8860/counter) · [画面操作の完全な手順](../../examples/01-basics/counter/USAGE.md)

## 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 作成時は1 KAS をロックします。更新操作の増分は1で、現在表示している outpoint を使います。 |
| 実行できる状態 | Compile は読取操作です。Genesis には入金済みウォレットと手数料、更新には未使用の現在出力が必要です。 |
| 操作後の結果 | Genesis で count 0、Add 1 で同じ Covenant ID の後継を作ります。更新 Fee はロック額から差し引かれます。 |
| 主な拒否・エラー | 古い outpoint や残高不足は API で409。増分2の候補はローカル VM で拒否します。 |

## 01–05｜何を学ぶか

1つの UTXO に結び付いた整数を、1ずつ増やす Covenant。共有カウンターや順序番号の最小例。単一組織の採番なら DB のほうが単純。

前提は[共通基礎](foundations.md)です。ブラウザで見える値は、チェーンの状態・セッション状態・ローカル計算のどれかを識別しながら読みます。

## 06–07｜画面と操作

![Counter の初期画面](images/counter/01-initial.png)

初期状態から手順を追うときは、Compile → Create Counter。承認後に count 0 と outpoint を記録し、Test invalid +2 locally と Add 1 を区別して実行する。

![コンパイル結果](images/counter/02-compile.png)

Compile がソースを評価し、バイト数・アドレス・bytecode を返した画面です。ここで得たアドレスに取引を作る段階とは分かれています。

### 入力欄とボタンの意味

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Counter · lock 1 KAS** | 1 KAS をロックして count 0 の最初の出力を作ります。 |
| **Add 1** | 現在の Counter 出力を消費し、count が1多い後継を作ります。 |
| **Test invalid +2 locally** | 増分2の候補をローカル Script VM で検証します。取引は送信しません。 |
| **Refresh state and acceptance** | 現在の Counter、outpoint、履歴、承認表示を読み直します。 |

### 表示項目の意味

| 画面の表示 | 読み方 |
|---|---|
| **Count** | 現在の Counter 状態の値です。 |
| **Locked value** | 現在の Counter 出力でロックされている KAS です。 |
| **Outpoint** | 出力を特定する元の TXID と出力番号の組です。 |
| **Covenant ID** | 契約の系譜を示す識別子です。同じ系譜の状態更新では出力の outpoint と区別します。 |
| **Script address** | 現在の Counter の Script に対応する支出条件付きアドレスです。 |

資金を伴う続きの画面は、上の操作手順と公開検証記録を併用してください。[撮影範囲](screenshots.md)

## 実測の outpoint と Script を照合する

| 観測対象 | Genesis | Add 1 |
|---|---|---|
| count | 0 | 1 |
| 出力番号 | 0 | 0 |
| ロックされた KAS | 1 | 0.997751 |
| 手数料 KAS | 0.042026 | 0.002249 |
| TXID | `cc732da13cec8ba3d62963c0327a8e116a37e9442a51186563c74f505c5d81ca` | `413c6153b16371a7056465bfb5df3e5106c30743f94b418253944b0278e89e6e` |

Covenant ID は両方で `52edd5c970cdf2722b94359ad97233b77361a318b5c6e21a541300b26b8b3c23`。Genesis の :0 が消費され、Add 1 の :0 が新しい状態になります。更新時は状態出力から費用を引く設計です。同じ「Counter」でも Scaffold は外部費用入力と回収経路を持ちます。

~~~mermaid
flowchart LR
    W["ウォレットの支出可能 UTXO"] --> G["Genesis"]
    G --> A["先祖 :0 / count 0 / 1 KAS"]
    A --> U["add(1) / Fee 0.002249 KAS"]
    U --> B["後継 :0 / count 1 / 0.997751 KAS"]
    G --> C["ウォレットへ釣銭"]
~~~

1. 初期のパラメータ `initial_count` をコンストラクタに与えると、対応する出力の Script が決まります。Phase 2 の初期コンパイル記録は106バイトです。
2. `contractInput` は編集中の outpoint、Covenant ID、金額が wRPC の出力行と一致することを確認します。
3. `fundTx` は後継 Script と binding を付けた出力を用意し、Mass を評価して必要手数料に合わせます。初期化にはウォレットへの釣銭も入ります。
4. ローカルで `add(1)` を評価してから送信します。+2 を試した場合は `require(amount == 1)` で拒否され、取引は送信しません。古い outpoint の更新はアプリが HTTP 409 で止めます。
5. REST が見つけた承認ブロック、wRPC の後継出力、画面の count と Covenant ID を照合します。ブラウザに表示された count だけで正規の状態とは判断できません。

[コンパイラ呼び出し・Builder・承認照会](../../examples/01-basics/counter/counter.mjs) · [Counter 回帰テスト](../../examples/01-basics/tests/counter.test.mjs) · [Phase 2 の実ノード証跡](../phase-2-counter-verification.md)

## 画面・契約・ノードの分担

Counter は、複数の参加者が共有の番号や処理の版を前の状態から一つずつ進めたい場合の最小例です。後継が1段だけ進むことを契約で制約します。業務上の役割や特定の人だけに更新を許す規則は、このサンプルの契約に加えて設計する必要があります。

~~~mermaid
flowchart LR
    UI["Counter の操作・履歴"] --> API["Devnet API：counter/*"]
    API --> B["counter.mjs：現行状態と取引構築"]
    B --> P["silverscript.py：Compiler / debug_call"]
    P --> S["counter.sil：増分1・後継状態"]
    B -->|"WASM SDK：署名・提出・UTXO 照会"| N["Devnet Node"]
    API --> R["REST + wRPC：承認照会"]
~~~

| ファイル | 責務 |
|---|---|
| [counter/index.html](../../examples/01-basics/counter/index.html) と [basics.js](../../examples/01-basics/basics.js#L157) | Compile、Create、Add 1、Test invalid +2、Refresh。数値・操作可否・履歴を更新 |
| [wallet/devnet.mjs](../../examples/01-basics/wallet/devnet.mjs#L621) | メソッド、Wallet、セッションの同時実行と action を確認 |
| [counter/counter.mjs](../../examples/01-basics/counter/counter.mjs) | createCounter と createStateCovenant で Compiler、Builder、Node をつなぐ |
| [counter/silverscript.py](../../examples/01-basics/counter/silverscript.py) と [counter.sil](../../examples/01-basics/counter/counter.sil) | バイトコードと解錠データを生成し、ローカル VM で遷移を評価 |
| [Scaffold Read Client](../../examples/scaffold/lib/client.mjs) | REST の承認候補ブロックを wRPC と照合 |

### 1. Compile と Genesis

[createCounter](../../examples/01-basics/counter/counter.mjs#L43) が、初期状態 count 0、正常更新 +1、不正試験 +2 のモデルを共通実装に渡します。[compile](../../examples/01-basics/counter/counter.mjs#L57) は Python の子プロセスに JSON で count を渡し、Python SDK でバイトコードと add(1) の呼び出しデータを生成します。WASM SDK はバイトコードから P2SH の Script と対応する Devnet アドレスを作ります。Compile で UTXO は作りません。

Create は Wallet の1 KASより大きい利用可能入力を選びます。[buildTx と fundTx](../../examples/01-basics/counter/counter.mjs#L75) は Version 1 の取引と、入力0が出力0を認可する Genesis group を使います。出力0には1 KASをロックし、出力1は Wallet への釣銭です。手数料はノードの見積と取引 Mass、compute budget の余裕を使って決めます。Genesis では通常入力を Wallet の鍵で署名します。

### 2. Add 1 とノードの検証

[run](../../examples/01-basics/counter/counter.mjs#L225) は画面から渡された outpoint がセッション履歴の末尾に一致し、承認済み・未使用かを確認します。[contractInput](../../examples/01-basics/counter/counter.mjs#L121) は wRPC から対象を取り直し、outpoint、Covenant ID、金額、Coinbase フラグを照合します。

Silverscript の transition は1つの状態入力と1つの状態出力を扱います。add(1) では前の count に1を加えた状態を後継に要求します。更新時の解錠データは前状態の P2SH と add(1) の呼び出しです。通常の Wallet 署名を毎回追加する経路ではありません。出力0に同じ Covenant ID を結び、更新手数料はロック額から差し引きます。

[submit](../../examples/01-basics/counter/counter.mjs#L156) はローカルで遷移を評価し、通った候補を finalize して TXID を保持したうえでノードへ提出します。ノードは参照入力が未使用か、支出 Script と契約が成立するか検証します。Test invalid +2 は add の引数を2にするのではなく、add(1) では認可できない count + 2 の後継をローカル VM に渡す試験です。取引を提出しません。

### 3. Refresh で確認すること

[acceptedState](../../examples/01-basics/counter/counter.mjs#L130) は履歴末尾の TXID を REST と wRPC で照合します。承認後、後継 count から Script とアドレスを再計算し、wRPC で取得した live UTXO の outpoint・Covenant ID・金額・Script と比べます。履歴はセッション内にあり、Refresh は全チェーンから Counter を探して復元する操作ではありません。

[initializeCounter](../../examples/01-basics/basics.js#L157) は source、current、history から画面の数値やボタンを再描画します。履歴では消費した入力、後継と釣銭、費用、ローカル検査の結果が別々に表示されます。

### HTTP の入出力

接頭辞は /api/devnet/counter/ です。status と compile は GET、残りは同一オリジンの Wallet セッションからの POST です。

| メソッドと経路 | Request | 正常 Response |
|---|---|---|
| GET status | 本文なし | source、history、current。current は count、outpoint、amount、covenantId、unspent、confirmation など |
| GET compile | 本文なし | source、bytes、bytecode、address |
| POST create | 空オブジェクト | txid、state、before: null、spent、inputAmount、fee、change、after |
| POST add | outpoint: 表示中の状態入力 | 取引要約と before／after |
| POST check | 空オブジェクト。セッション上の現在出力で検査 | valid、before、proposed。不正遷移試験では valid: false |

| 状況 | 判定と結果 |
|---|---|
| Wallet や費用がない、古い出力、未承認・使用済み | API が409で更新を拒否 |
| +2 の候補を試す | ローカル VM が false を返し、取引提出は行わない |
| Mass 超過、ローカル検査失敗、ノードの明示拒否 | API が422を通知する |
| 提出したか分からない | submission-unknown が履歴に残る場合がある。Refresh で TXID を照会する |

### Rails と比較する

Rails の count は1行を UPDATE し、DB のトランザクションや楽観ロックで競合を扱えます。Counter では2人が同じ outpoint を消費しようとすると、片方がその出力を使った後で他方は同じ入力を消費できません。履歴は View の材料であり、正規の状態はノードが確認する出力の支出条件と UTXO セットに依存します。

## 実践課題と理解度確認

1. 実測表の両方の TXID に出力番号 :0 を付け、変わる値と変わらない値を答えます。
2. [ローカルテスト](../../examples/01-basics/tests/counter.test.mjs)で add(1) の正常候補と +2 の後継候補を比較します。
3. 費用を Wallet の別入力で払うならどんな入力と釣銭が増えるか、[Scaffold Counter](scaffold.md)と比べます。新規送金は不要です。

**確認**　履歴に count 1 が表示されただけで、正規の現在状態と断定できますか。

**解答例**　履歴には提出候補も入ります。承認候補を REST と wRPC で照合し、現在の live UTXO が再計算した Script、Covenant ID、金額、outpoint と一致することを確認します。更新で outpoint は変わり、Covenant ID は維持されます。

## 状態の意味をソースで確認する

Covenant ID は状態の系譜を追う識別子、outpoint は取引の個別出力を指す参照です。count が変わるたびに出力は新しくなりますが、系譜は続きます。[実測値と UTXO の図](#実測の-outpoint-と-script-を照合する)で、この2つの値を別々の列として読んでください。

[契約](../../examples/01-basics/counter/counter.sil)の add は「引数 amount が1であること」と「後継の count が previous.count + amount であること」を要求します。ブラウザの Add 1 を無効化する処理とは別に、ノードが出力の条件を検証できます。

| どこで保持されるか | 何を確認するか |
|---|---|
| オフチェーン・アプリ | コンパイルの成果物、提出候補の履歴、表示される count。最後に記録した TXID は承認前でも残り得る |
| ノードの処理・承認後のチェーン | 旧 Counter 出力の消費、後継出力の金額・Covenant ID・Script。アプリは count を使い Script を再計算して一致を確認する |
| オフチェーン・Indexer | 取引の承認候補を返す。表示を更新する前に wRPC の承認ブロックと未使用の後継を照合する |

**コードを変更する練習**　独立した作業領域で [Counter のテスト](../../examples/01-basics/tests/counter.test.mjs)を読み、ローカル評価に渡す候補を count + 1 と count + 2 で比較します。契約の require に手を入れず、後継側だけが変わることを確かめてください。ローカル VM の出力だけで、どの条件が崩れたか説明できます。
