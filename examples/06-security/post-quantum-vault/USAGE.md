# Post-Quantum Vault 暗号ラボの使い方

[画面を開く（8787）](http://127.0.0.1:8787/post-quantum-vault) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/post-quantum-vault.md)

## 操作手順

1. ローカルアプリの **Wallet** で開発用ウォレットを生成します。残高は不要です。
2. トップページの **Security → Post-Quantum Vault** を開きます。
3. **ML-DSA-44** または **SLH-DSA-SHA2-128s** を選び、**Generate Key** を押します。
4. 公開してよいメッセージを入力し、**Sign Message** を押します。SHA-256、バイト数、署名時間を確認できます。
5. **Verify Signature** で現在の入力と最後の署名を照合します。入力を編集してもう一度検証すると、署名が拒否されます。
6. **Test Invalid Signature** は署名済みメッセージを基準に、改変メッセージ、破損署名、署名なし、別公開鍵、別の署名コンテキストの5件を試します。
7. もう一方の方式を選んで鍵を生成し、サイズと処理時間を比較します。生成し直すと前の鍵と署名は置き換わります。同一セッションの再読み込みでは結果の確認を再開できます。

表示される時間はサーバー内で測った単発の処理時間です。ネットワークの承認速度や処理能力は反映しません。Faucet、KAS ロック、支出の操作は不要です。

## 署名と検証で使うデータ

このラボでは、サーバー内で公開メッセージに署名し、公開鍵で照合します。最初は署名時と同じ入力で検証し、そのあと1文字変えて結果を比較できます。

```mermaid
flowchart TB
    message["元の公開メッセージ"] --> signer["実験用秘密鍵で署名"]
    signer --> signature["署名"]
    signature --> verify{"現在の入力を公開鍵で検証"}
    key["対応する公開鍵"] --> verify
    current["現在の公開メッセージ入力"] --> verify
    verify -->|署名と一致| valid["検証成功"]
    verify -->|入力や署名が改変された| rejected["検証失敗"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef state fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef result fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    classDef failure fill:#ffe4e6,stroke:#e11d48,color:#881337
    class message,key,current input
    class signer,signature state
    class valid result
    class rejected failure
```

## 操作のシーケンス

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Crypto as サーバー内の署名実装
    Learner->>UI: 方式を選んで Generate Key
    UI->>App: POST /api/devnet/pq-lab/generate
    App->>Crypto: 選んだ方式で実験用鍵を生成
    Learner->>UI: 公開メッセージを入力し Sign Message
    UI->>App: POST /api/devnet/pq-lab/sign
    App->>Crypto: メッセージに署名
    App-->>UI: 署名結果・サイズ・処理時間
    Learner->>UI: Verify Signature
    UI->>App: POST /api/devnet/pq-lab/verify
    App->>Crypto: 現在の入力と最後の署名を照合
    alt 元の入力のまま
        App-->>UI: 検証成功
    else 署名後に入力を変更
        App-->>UI: 検証失敗
    end
```

## 画面・仕様・ボタン

![Post-Quantum Lab の初期画面](../../../docs/learning-guide/images/post-quantum-vault/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 実装済みの ML-DSA または SLH-DSA の方式と、UTF-8で1〜2,048バイトの公開メッセージを使います。 |
| 実行できる状態 | 開発ウォレットのセッションで鍵を生成し、対象メッセージを署名してから検証します。 |
| 操作後の結果 | サーバーの署名ラボで署名結果と検証結果を表示します。この操作に KAS 支出はありません。 |
| 主な拒否・エラー | 不正な方式や入力長は400、未生成鍵や未署名は409。改変したメッセージや署名は検証に失敗します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Algorithm** | 署名実験で使う ML-DSA または SLH-DSA の方式を選びます。 |
| **Public message** | 署名や検証で使う公開メッセージです。秘密情報は入力しないでください。 |
| **Generate Key** | 選択した方式の実験用署名鍵を作ります。 |
| **Sign Message** | 実験鍵で公開メッセージに署名します。 |
| **Verify Signature** | 公開鍵で現在のメッセージと出力された署名を検証します。 |
| **Test Invalid Signature** | 公開メッセージや署名を改変した場合の拒否をラボの検証器で確認します。 |
