# Counter の使い方

[画面を開く（8860）](http://127.0.0.1:8860/counter) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/counter.md)

Counter は、値を1ずつ増やすルールを取引の出力に結び付けるサンプルです。現在の値を更新すると、旧出力を消費して次の値を持つ後継出力を作ります。

この画面の Counter にはロック元本を回収する操作がありません。終了時に回収まで試したい場合は、[Scaffold の Counter](../../../docs/scaffold-kaspa/getting-started.md)を使ってください。

## 操作手順

1. [Wallet](../wallet/USAGE.md) を作り、[Faucet](../faucet/USAGE.md) で入金します。初期化には 1 KAS のロック額、手数料、釣り銭を賄える単一の成熟済み UTXO が必要です。
2. **Counter** を開き、**Compile** を押します。ソースから生成された bytecode と初期状態の P2SH アドレスを確認できます。
3. **Create Counter · lock 1 KAS** を押し、**Refresh state and acceptance** で初期状態が承認されるまで確認します。
4. **Test invalid +2 locally** を押すと、`0 → 2` がローカル検証で拒否されることを確認できます。このテストは送信しません。
5. **Add 1** を押し、**Refresh state and acceptance** で承認を確認します。**Count** が 1 になり、**Outpoint** が変わり、**Covenant ID** が同じであることを確かめます。

更新手数料はロック額から引かれます。別の取引で現在の出力が消費されている場合は更新できません。アプリを再起動すると、一時ウォレットと画面で参照する履歴は失効します。

## Count・Outpoint・Covenant ID はどう変わるか

次は実際の Devnet 検証で、**Add 1** を1回実行したときの金額です。

```mermaid
flowchart LR
    old[("旧出力：Count 0、1 KAS")]
    update["Add 1 の取引"]
    next[("後継出力：Count 1、0.997751 KAS")]
    fee["差額：手数料 0.002249 KAS"]
    old -->|"旧 Outpoint を入力として消費"| update
    update -->|"新しい Outpoint、同じ Covenant ID"| next
    update -.-> fee

    classDef output fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    classDef processing fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    class old,next output;
    class update processing;
```

**Outpoint** は個々の出力を指すため変わり、**Covenant ID** は同じ状態の系譜を指すため維持されます。手数料は旧出力と後継出力の金額の差です。[実測の TXID と検証記録](../../../docs/phase-2-counter-verification.md)

## ローカル検証と取引提出はどう違うか

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as ブラウザ
    participant A as Counter API
    participant V as ローカル Script VM
    participant N as Kaspa ノード

    U->>B: Test invalid +2 locally または Add 1
    B->>A: 選んだ操作をリクエスト
    A->>N: 現在の出力が承認済み・未使用か照合
    alt Test invalid +2 locally
        A->>V: 2増えた後継を検証
        V-->>A: 遷移を拒否
        A-->>B: ローカルの拒否結果を表示
    else Add 1
        A->>V: 1増えた後継を検証
        V-->>A: 検証成功
        A->>N: 更新取引を提出
        N-->>A: 提出結果
        A-->>B: 提出後、画面が状態を再取得
    end
```

**Test invalid +2 locally** では候補を検証するだけなので、現在の出力は消費されません。**Add 1** の提出後は **Refresh state and acceptance** で承認を確認し、新しい出力が次の更新に使える状態になったかを読みます。古い出力や承認待ちの出力を使った更新は、提出前に止まります。[画面の操作処理](../basics.js#L215) · [現在の出力の検査と取引提出](counter.mjs#L225)

## 画面・仕様・ボタン

![Counter の初期画面](../../../docs/learning-guide/images/counter/01-initial.png)

![コンパイル結果](../../../docs/learning-guide/images/counter/02-compile.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 作成時は1 KAS をロックします。更新操作の増分は1で、現在表示している outpoint を使います。 |
| 実行できる状態 | Compile は読取操作です。Genesis には入金済みウォレットと手数料、更新には未使用の現在出力が必要です。 |
| 操作後の結果 | Genesis で count 0、Add 1 で同じ Covenant ID の後継を作ります。更新 Fee はロック額から差し引かれます。 |
| 主な拒否・エラー | 古い outpoint や残高不足は API で409。増分2の候補はローカル VM で拒否します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Counter · lock 1 KAS** | 1 KAS をロックして count 0 の最初の出力を作ります。 |
| **Add 1** | 現在の Counter 出力を消費し、count が1多い後継を作ります。 |
| **Test invalid +2 locally** | 増分2の候補をローカル Script VM で検証します。取引は送信しません。 |
| **Refresh state and acceptance** | 現在の Counter、outpoint、履歴、承認表示を読み直します。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Count** | 現在の Counter 状態の値です。 |
| **Locked value** | 現在の Counter 出力でロックされている KAS です。 |
| **Outpoint** | 出力を特定する元の TXID と出力番号の組です。 |
| **Covenant ID** | 契約の系譜を示す識別子です。同じ系譜の状態更新では出力の outpoint と区別します。 |
| **Script address** | 現在の Counter の Script に対応する支出条件付きアドレスです。 |
