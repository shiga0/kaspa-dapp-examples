# Native DAO の使い方

[画面を開く（8787）](http://127.0.0.1:8787/dao) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/dao.md)

## 1つの提案が可決・否決されるまで

**Create Proposal** で、票数と投票済みメンバーを記録する提案 UTXO（未使用の取引出力）を作ります。図の左右は別々の提案で試せる例です。矢印は承認済みの投票による更新を表します。

```mermaid
flowchart TB
    start["Active · YES 0 / NO 0<br/>4人とも未投票"]
    start -->|Alice が YES| yes1["Active · YES 1 / NO 0<br/>投票済み：Alice"]
    yes1 -->|Bob が YES| yes2["Active · YES 2 / NO 0<br/>投票済み：Alice、Bob"]
    yes2 -->|Carol が YES| approved["Approved · YES 3 / NO 0"]
    start -->|Alice が NO| no1["Active · YES 0 / NO 1<br/>投票済み：Alice"]
    no1 -->|Bob が NO| rejected["Rejected · YES 0 / NO 2"]
    classDef active fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef approved fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    classDef rejected fill:#ffe4e6,stroke:#e11d48,color:#881337
    class start,yes1,yes2,no1 active
    class approved approved
    class rejected rejected
```

各投票で直前の出力を消費し、同じ **Covenant ID** と **1 KAS** を引き継ぐ後継出力を作ります。Script は登録済みメンバーの署名を検証し、投票済みの印を照合します。この印は提案ごとに管理されるため、Alice は別の提案でも1票を投じられます。**賛成3票で可決、反対2票で否決**となり、どちらの場合もその提案への投票は終了します。

## 操作手順

1. ローカル Devnet のアプリで **Wallet** を開き、Founder の開発用ウォレットを作成します。
2. **Faucet** で Founder にテスト KAS を入金し、承認を待ちます。提案1件につき1 KASの状態出力とネットワーク手数料が必要です。投票手数料も Founder の通常 UTXO が負担します。
3. **Governance → Native DAO** を開き、**Generate Participants** で参加者を生成します。メンバー欄で Alice、Bob、Carol、Dave の公開鍵を確認します。
4. タイトルと説明を入力し、**Compile** で提案 Script のアドレスとバイトコードを確認します。**Create Proposal** で初期状態を作ります。**Refresh** で承認と有効な提案 UTXO を確認すると投票ボタンが使えます。
5. Alice、Bob、Carol を順に選び、**Vote YES** を押します。各送信後に **Refresh** し、現在の UTXO、投票済み状態、Transaction Inspector の入力・出力を確認してください。YES 3 で Approved になります。
6. 別の提案を作成し、Alice と Bob が **Vote NO** を押すと Rejected になります。同じメンバーでも新しい提案では未投票から始まります。
7. **Security Tests** で拒否ケースとメンバーを選び、**Test Invalid Vote** でローカル Devnet ノードの結果を確認します。Duplicate vote は投票済みメンバーを、Closed proposal は可決・否決済み提案を指定します。

このサンプルでは可決後の実送金は行われません。各提案の状態出力に1 KASが残ります。開発用鍵と提案履歴はサーバーセッションにあり、アプリ再起動やセッション期限で失効します。

## 提案作成から投票の承認確認まで

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: Title と Description を入力し Create Proposal
    UI->>App: POST /api/devnet/dao/create
    App->>Node: 提案の初期出力を作る取引を提出
    Note over Learner,UI: Refresh で承認と現在の提案 UTXO を確認
    Learner->>UI: Proposal と Member を選んで Vote YES または Vote NO
    UI->>App: POST /api/devnet/dao/vote（提案 ID、outpoint、メンバー、票）
    App->>Node: 現在の提案出力と利用状況を照会
    alt 古い outpoint、投票済み、または提案が終了済み
        App-->>UI: 投票を拒否し理由を表示
    else 未投票の登録済みメンバーで提案が有効
        App->>Node: メンバーの署名を付け、後継出力を作る取引を提出
        Node-->>App: 提出結果
        App-->>UI: 投票取引の結果
        UI->>App: GET /api/devnet/dao/status
        App-->>UI: 承認状態、集計、投票済みメンバー
        Note over Learner,UI: 承認待ちなら Refresh してから次の票を入れる
    end
```

**Transaction Inspector** では、今回の入力が直前の提案出力を参照し、新しい出力に更新後の集計が対応していることを確認できます。

## 画面・仕様・ボタン

![Native DAO の初期画面](../../../docs/learning-guide/images/dao/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 題名と説明、提案、登録済みの参加者と YES/NO を選びます。 |
| 実行できる状態 | 有効な現在の提案出力、登録メンバーの鍵、まだ投票していないこと、手数料入力が必要です。 |
| 操作後の結果 | 提案ごとの集計と投票済みビットを更新し、可決・否決を確認します。 |
| 主な拒否・エラー | 未登録の役や選択肢は400。同じメンバーの2票目、古い提案出力、票数の書き換えは成立しません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Title** | 提案の一覧で識別する題名を入力します。 |
| **Description** | この請求や提案を識別するための説明を入力します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Proposal** | 入力した条件で新しい提案を作ります。 |
| **Proposal** | 投票や実行の対象となる提案を選びます。 |
| **Member** | 投票に使用する登録済みメンバーを選びます。 |
| **Vote YES / Vote NO** | 選んだメンバーとして賛成または反対を投じます。 |
| **Invalid vote** | 二重投票など、検証する不正投票の種類を選びます。 |
| **Test Invalid Vote** | Invalid vote で選んだ不正な投票候補を契約で検証します。 |
