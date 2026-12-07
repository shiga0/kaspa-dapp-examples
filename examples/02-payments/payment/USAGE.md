# Payment 操作手順

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/payment)

```mermaid
flowchart LR
    Invoice["Create Invoice"] --> Preview["Preview Transaction"]
    Preview --> Pay["Sign and Pay Invoice"]
    Pay --> Accepted["Refresh · 承認と入金額を照合"]
```

1. **Wallet** で Devnet ウォレットを作成し、**Payments → Payment** を開きます。
2. **Generate Participants** で専用の Merchant、Customer、Creator、Supporter を生成します。Customer の **Fund** からテスト KAS を入金します。
3. 説明、金額、期限を入力し **Create Invoice** を押します。Invoice ID、専用の受取アドレス、公開 QR が表示されます。
4. **Preview Transaction** で送金先、実際に支払う金額、ネットワーク、手数料、入出力を確認し、**Sign and Pay Invoice** を押します。承認後に **Refresh** を押します。
5. Underpaid／Overpaid は、別の請求を作り、プレビュー用の支払金額を請求額から変えて検証します。期限超過後に送ると承認時に Late Payment と表示されます。
6. 外部の Devnet Wallet から専用アドレスへ送った場合は **Verify an on-chain output** を開き、その TXID と出力番号を指定します。履歴の再照会は新たな送信を行いません。

一時鍵はセッション終了で失われます。検証用残高の回収手順は [検証記録](../../../docs/phase-20-payment-suite-verification.md)を参照してください。

## コードを読む順番

[請求画面のボタン](index.html#L11) → [Payment のブラウザ処理](../../01-basics/basics.js#L1754) → [Payment API の振り分け](../../01-basics/wallet/devnet.mjs#L434) → [請求・決済・照合の実装](suite.mjs#L29)。
