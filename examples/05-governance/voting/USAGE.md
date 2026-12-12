# Voting の使い方

[画面を開く（8787）](http://127.0.0.1:8787/voting) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/voting.md)

Simple Voting は、賛成・反対を Covenant UTXO の状態として更新する学習用サンプルです。同じ人が繰り返し投票できます。

## 1票で集計の UTXO はどう変わるか

**Vote Yes → Vote No → Vote Yes** の順に投票した例です。各矢印で、いまの集計を持つ UTXO（未使用の取引出力）を消費し、選んだ側だけが1増えた出力を作ります。

```mermaid
flowchart TB
    wallet["ウォレットの資金 UTXO"] -->|Create Voting| start["初期出力<br/>YES 0 / NO 0 · 1 KAS をロック"]
    start -->|Vote Yes が承認| first["後継出力 1<br/>YES 1 / NO 0"]
    first -->|Vote No が承認| second["後継出力 2<br/>YES 1 / NO 1"]
    second -->|Vote Yes が承認| third["後継出力 3<br/>YES 2 / NO 1"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef history fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef current fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class wallet input
    class start,first,second history
    class third current
```

画面の **Current UTXO** は新しい出力に変わり、同じ集計の系譜を示す **Covenant ID** は引き継がれます。1 回の投票で賛成と反対を両方増やす取引は、Silverscript のルールで拒否されます。

この画面には投票状態のロック額を回収する操作がありません。作成する場合は Devnet のテスト資金を使ってください。

## 投票ボタンを押せる状態にする

1. **Wallet** で **Generate wallet** を押し、[Faucet](../../01-basics/faucet/USAGE.md) でテスト KAS を受け取ります。取引が承認され、残高を使えるようになったことを確かめます。
2. ソースと bytecode を見たい場合は **Compile** を押します。Vote の作成に必要なコンパイルはアプリ内で行われます。
3. **Create Voting · lock 1 KAS** を押します。初期化には 1 KAS のロック額、手数料、釣り銭を賄える単一の成熟済み UTXO が必要です。
4. **Refresh** を押して **Accepted** と **YES 0 / NO 0** を確認します。この状態で **Vote Yes** と **Vote No** が有効になります。

## 投票して確認する

1. **Vote Yes** を押し、**Refresh** で承認を確認すると **YES 1 / NO 0** になります。
2. **Vote No** を押し、承認を確認すると **YES 1 / NO 1** になります。
3. もう一度 **Vote Yes** を押し、承認を確認すると **YES 2 / NO 1** になります。
4. **Voting history and transaction inspector** で毎回の取引 ID、消費された入力、新しい出力、手数料を確認します。**Current UTXO** は更新ごとに変わり、**Covenant ID** は同じです。
5. **Test Invalid Vote** は両方の票を増やす案がローカルで拒否されることを確認します。チェーン上の票数は変わりません。

## 投票ボタンから承認確認まで

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: Vote Yes
    UI->>App: POST /api/devnet/voting/vote（choice と現在の outpoint）
    App->>Node: 現在の集計出力が使用できるか照会
    alt 出力が古い、または使用済み
        App-->>UI: 投票を拒否
        Note over Learner,UI: Refresh で集計出力の状態を確認
    else 現在の集計出力を使える
        App->>Node: YES を1増やす後継出力を含む取引を提出
        Node-->>App: 提出結果
        App-->>UI: 送信結果
        UI->>App: GET /api/devnet/voting/status
        App-->>UI: 承認状態と追跡中の出力
        alt 承認済みで後継出力を使用できる
            UI-->>Learner: 新しい票数を表示し、次の投票を有効化
        else 承認待ち
            UI-->>Learner: 承認待ちを表示
            Note over Learner,UI: 時間をおいて Refresh し、承認を確認
        end
    end
```

**Vote No** も同じ API を使い、選択に応じて NO が1増えます。**Refresh** は同じ状態照会を行います。

| ボタンを押せない場合 | 次の操作 |
|---|---|
| Wallet 未作成 | 同じブラウザで **Wallet** を開いて生成します。 |
| **Create Voting** が無効で資金不足の表示がある | **Faucet** で入金し、承認後に Voting に戻って **Refresh** を押します。 |
| 作成直後、または投票した直後 | 承認待ちです。時間をおいて **Refresh** を押します。 |
| 出力が使用済み・利用不可 | 別の操作が同じ UTXO を先に使った可能性があります。**Refresh** で確認します。このサンプルは、外部から作成された後続状態を自動追跡しません。 |

更新手数料はロック中の KAS から差し引かれます。一時ウォレットとブラウザ用履歴の保持範囲、投票資格や期限の設計候補は [Voting README](README.ja.md) を参照してください。

## 画面・仕様・ボタン

![Simple Voting の初期画面](../../../docs/learning-guide/images/voting/01-initial.png)

![コンパイル結果](../../../docs/learning-guide/images/voting/02-compile.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 賛成または反対のどちらかを選びます。作成時は1 KAS をロックします。 |
| 実行できる状態 | Genesis の作成には入金済みウォレット、各投票には正規の未使用の集計 UTXO が必要です。 |
| 操作後の結果 | 選んだ側だけが1増えた後継を作ります。同じ利用者が繰り返し投票できます。 |
| 主な拒否・エラー | 不正な選択や票数変更は拒否されます。同じ入力への並行更新では片方の承認後に他方が使えなくなります。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Vote Yes** | 現在の集計 UTXO を入力に、賛成を1増やす更新を提出します。 |
| **Vote No** | 現在の集計 UTXO を入力に、反対を1増やす更新を提出します。 |
| **Create Voting · lock 1 KAS** | 1 KAS をロックし、賛成・反対ともに0の初期集計を作ります。 |
| **Open Wallet / Get test KAS from Faucet** | 一時ウォレットがなければ Wallet、入金が必要なら Faucet へ進みます。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Test Invalid Vote** | 票数の増分が契約に合わない候補をローカルで検証し、拒否結果を表示します。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **YES** | 承認済みの賛成票数です。 |
| **NO** | 承認済みの反対票数です。 |
| **Total votes** | 承認済みの賛成・反対を合計した票数です。 |
| **Locked KAS** | 契約出力にロックされた KAS です。 |
| **Current UTXO** | 画面が追跡している現在の状態出力の outpoint です。承認・使用済み表示も合わせて確認します。 |
| **Covenant ID** | 契約の系譜を示す識別子です。同じ系譜の状態更新では出力の outpoint と区別します。 |
