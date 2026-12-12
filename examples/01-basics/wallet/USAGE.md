# Wallet の使い方

[画面を開く（8787）](http://127.0.0.1:8787/wallet) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/wallet.md)

Wallet で、このブラウザのセッション用の Devnet アドレスを作ります。同じブラウザで Balance、Transfer、Counter、Voting に移動すると、このウォレットを使えます。

## 操作手順

1. **Generate wallet** を押します。
2. **Funding address** に `kaspadev:` で始まるアドレスが表示されます。必要なら **Copy address** でコピーします。
3. **Request Devnet test KAS** を押します。[Faucet](../faucet/USAGE.md) が開き、いま作ったアドレスが宛先に入ります。
4. 入金の承認を確認して Wallet に戻り、**Check test funds** を押します。**spendable** が増えたら、その金額を後続サンプルで使えます。

## アドレス・Cookie・秘密鍵はどこにあるか

```mermaid
flowchart LR
    browser["ブラウザ：公開アドレスを表示"]
    cookie[("ブラウザ：セッション Cookie")]
    subgraph app["DApp サーバー"]
        api["Wallet API"]
        session[("メモリ：セッションと一時秘密鍵")]
        api -->|"Cookie を手掛かりに照会"| session
    end
    node["Kaspa Devnet ノード"]
    browser -->|"HTTP：作成・再表示"| api
    api -->|"公開アドレスと期限を返す"| browser
    api -->|"作成時に Set-Cookie"| cookie
    cookie -->|"次回の同一サイトのリクエスト"| api
    api -->|"wRPC：作成前に接続を確認"| node

    classDef client fill:#dbeafe,stroke:#2563eb,color:#172554,stroke-width:2px;
    classDef service fill:#ccfbf1,stroke:#0d9488,color:#134e4a,stroke-width:2px;
    classDef store fill:#ede9fe,stroke:#7c3aed,color:#3b0764,stroke-width:2px;
    class browser client;
    class api,node service;
    class cookie,session store;
```

公開アドレスは受取先として共有できます。Cookie は同じ一時ウォレットを開くためにアプリが使います。あとで支出に署名する秘密鍵はサーバーのメモリに置き、ブラウザには返しません。

## Generate wallet を押すと何が起きるか

```mermaid
sequenceDiagram
    autonumber
    actor U as 利用者
    participant B as ブラウザ
    participant A as Wallet API
    participant N as Kaspa Devnet ノード
    U->>B: Wallet を開く
    B->>A: GET /api/devnet/wallet
    alt 有効なセッションがある
        A-->>B: 既存の公開アドレスと期限
    else セッションがない
        A-->>B: null
        U->>B: Generate wallet
        B->>A: POST /api/devnet/wallet
        A->>N: Devnet への接続を確認
        alt 接続を確認できた
            A->>A: 鍵を生成し、セッションに保存
            A-->>B: HTTP 201、公開アドレスと期限、Set-Cookie
        else ノードに接続できない
            A-->>B: エラーを返す
        end
    end
```

作成時に行うのは鍵の生成とアドレスの表示です。テスト KAS を受け取るには Faucet へ進み、着金は **Check test funds** で確認します。[画面の表示処理](../basics.js#L45) · [Wallet API](devnet.mjs#L683)

## 送金先用に二つ目のウォレットを作る

通常ウィンドウで Alice、プライベートウィンドウか別のブラウザプロファイルで Bob を作り、それぞれの公開アドレスを控えます。送金時は Alice の通常ウィンドウに戻り、宛先に Bob のアドレスを使います。同じプロファイルの別タブは同じウォレットを共有します。

アプリの一時ウォレットはサーバーのメモリに最大 8 時間保持されます。再起動や期限切れで鍵を失うため、公開アドレスを控えても同じウォレットは復元できません。Faucet の専用ウォレットは別管理です。

## 画面・仕様・ボタン

![Wallet の初期画面](../../../docs/learning-guide/images/wallet/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Generate wallet に入力欄はありません。同じブラウザセッションのウォレットを使用します。 |
| 実行できる状態 | 新規作成には Devnet ノードへの接続が必要です。既存セッションがあればそのウォレットを参照します。 |
| 操作後の結果 | 公開アドレスとセッションの期限を表示します。鍵はサーバーのメモリにあり、有効期間は8時間です。 |
| 主な拒否・エラー | 同時セッション上限で生成を拒否します。期限切れやアプリ再起動後は以前の一時鍵を使えません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate wallet** | 現在のブラウザセッション用の開発ウォレットを作成します。 |
| **Copy address** | 公開受取アドレスをクリップボードにコピーします。 |
| **Check test funds** | このアドレスの現在残高と UTXO を照会し、テスト入金を確認します。 |
