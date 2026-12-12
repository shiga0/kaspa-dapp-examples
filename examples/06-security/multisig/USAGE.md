# Multisig の使い方

[画面を開く（8787）](http://127.0.0.1:8787/multisig) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/multisig.md)

## 操作手順

1. 既存 Devnet とアプリを起動し、**Wallet** を生成して **Faucet** から 10 KAS とロック手数料を超える KAS を受け取ります。3 ペアを続けて試す場合は 40 KAS が目安です。
2. **Security → Multisig → Generate Signers** を押します。Alice、Bob、Carol の三つの公開鍵と各アドレスが表示されます。**Compile** で bytecode と Multisig アドレスを確認できます。
3. **Create Multisig · lock 10 KAS** を押し、**Refresh** で入金の承認とロック outpoint を確認します。
4. 受取人の Devnet アドレスを入力し、**Create Transaction** を押します。Level 1 は単一 UTXO を全額消費します。**Amount** を空欄にすると手数料差引後の最大額が入ります。手入力する場合は表示された手数料差引後の額を指定します。提案に表示される受取先・金額・手数料・入力を確認します。
5. **Sign as Alice** など、異なる二人を選びます。例えば Bob を先に押しても、実際の署名スクリプトは登録順です。送金先を変えたい場合は **Create Transaction** で提案を作り直し、再署名します。
6. **Submit Transaction** を押し、**Refresh** で承認を確認します。**Balance** と **UTXO Management** から受取額、新しい outpoint、元の UTXO の消費を確認できます。
7. 別ペアを試す場合は、送金の承認後にもう一度 **Create Multisig** を押して、同じ三つの公開鍵でも別の 10 KAS UTXO を作ります。

**Test Invalid Signature** は、提案があり、ロック出力が未使用の間に実行できます。ローカル検証と Devnet ノードでの拒否を分けて表示します。テストでは提案の署名カウントを変更しません。

一時鍵と履歴はセッション内だけで保持されます。アプリ再起動やウォレットの期限切れで失われるため、ロックしたテスト KAS の支出が承認されるまで同じセッションを維持してください。

## 同じ取引案に異なる2人が署名

10 KAS のロック UTXO を使う例です。1人目の署名を集めた時点では資金はロックされたままです。署名を集めたあとで宛先や金額を変更する場合は、新しい取引案に署名し直します。

```mermaid
flowchart TB
    locked["Multisig UTXO：10 KAS"] --> draft["送金案：入力・宛先・金額・手数料"]
    alice["Alice の署名"] --> draft
    bob["Bob の署名"] --> draft
    draft --> condition{"同じ案に登録済みの異なる2人が署名？"}
    condition -->|はい| result["ロック UTXO を消費し受取出力を作成"]
    condition -->|いいえ| rejected["提出条件を満たさない"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef state fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef result fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    classDef failure fill:#ffe4e6,stroke:#e11d48,color:#881337
    class alice,bob input
    class locked,draft state
    class result result
    class rejected failure
```

## 操作のシーケンス

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: 受取先を入力し Create Transaction
    UI->>App: POST /api/devnet/multisig/propose
    App-->>UI: 確認する送金案
    loop Alice と Bob がそれぞれ署名
        Learner->>UI: Sign as Alice または Sign as Bob
        UI->>App: POST /api/devnet/multisig/sign
        App-->>UI: 同じ案の署名状態を更新
    end
    Learner->>UI: Submit Transaction
    UI->>App: POST /api/devnet/multisig/submit
    App->>Node: 登録順に署名を組み立てた支出取引を提出
    UI->>App: GET /api/devnet/multisig/status
    App-->>UI: 承認状態と出力を表示
```

## 画面・仕様・ボタン

![Multisig の初期画面](../../../docs/learning-guide/images/multisig/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Alice、Bob、Carol の鍵を準備し、支払先と任意の金額を指定します。金額省略時は手数料を除いた全額を使います。 |
| 実行できる状態 | 10 KAS のロック出力が未使用で、同じ案に登録済みの異なる2人の署名が必要です。 |
| 操作後の結果 | 署名済み取引を提出し、ロックした入力から受取出力を作ります。 |
| 主な拒否・エラー | 同じ署名者を二重に数えません。署名不足、署名後の取引改変、使用済み入力は成立しません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Signers** | Alice、Bob、Carol に独立した開発用署名鍵を作ります。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Create Multisig · lock 10 KAS** | 3人中2人の署名が必要な出力に10 KAS をロックします。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Recipient Devnet address** | 受取先の公開 Devnet アドレス（kaspadev:…）を入力します。 |
| **Amount (KAS, blank to spend all after fees)** | KAS の支払額を入力します。空欄は手数料を引いた残り全額です。 |
| **Create Transaction** | ロック出力と宛先を使って、複数人が署名する取引案を作ります。 |
| **Sign as Alice** | Alice の署名を現在の送金案に追加します。同じ役が複数回署名しても別々の署名者としては数えません。 |
| **Sign as Bob** | Bob の鍵で現在の案に署名します。 |
| **Sign as Carol** | Carol の鍵で現在の案に署名します。 |
| **Submit Transaction** | 必要な署名がそろった取引をノードへ提出します。 |
| **Test Invalid Signature** | 不足・破損などの署名条件を満たさない候補の拒否を確認します。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Required signatures** | 支出に必要な、異なる登録署名者の人数です。 |
| **Locked KAS** | 契約出力にロックされた KAS です。 |
| **Multisig address** | 複数署名の Script に対応する公開アドレスです。 |
| **Lock outpoint** | 複数署名で資金を保護している出力です。 |
