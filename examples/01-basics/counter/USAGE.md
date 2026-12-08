# Counter の使い方

[画面を開く（8860）](http://127.0.0.1:8860/counter) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/counter.md)

```mermaid
flowchart LR
    Create["Create Counter"] --> Old["状態 UTXO · Count 0"]
    Old -->|Add 1 · 旧出力を消費| New["後継 UTXO · Count 1"]
    Old -.->|Test invalid +2 locally| Reject["ローカルで拒否"]
```

Count と outpoint が変わり、Covenant ID は維持されます。

この画面の Counter にはロック元本を回収する操作がありません。終了時に回収まで試したい場合は、[Scaffold の Counter](../../../docs/scaffold-kaspa/getting-started.md)を使ってください。

## 操作手順

1. [Wallet](../wallet/USAGE.md) を作り、[Faucet](../faucet/USAGE.md) で入金します。初期化には 1 KAS のロック額、手数料、釣り銭を賄える単一の成熟済み UTXO が必要です。
2. **Counter** を開き、**Compile** を押します。ソースから生成された bytecode と初期状態の P2SH アドレスを確認できます。
3. **Create Counter · lock 1 KAS** を押し、**Refresh state and acceptance** で初期状態が承認されるまで確認します。
4. **Test invalid +2 locally** を押すと、`0 → 2` がローカル検証で拒否されることを確認できます。このテストは送信しません。
5. **Add 1** を押し、**Refresh state and acceptance** で承認を確認します。**Count** が 1 になり、**Outpoint** が変わり、**Covenant ID** が同じであることを確かめます。

更新手数料はロック額から引かれます。別の取引で現在の出力が消費されている場合は更新できません。アプリを再起動すると、一時ウォレットと画面で参照する履歴は失効します。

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
