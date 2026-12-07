# Subscription の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/subscription)

1. **Wallet** で Devnet ウォレットを作り、**Payments → Subscription** を開きます。
2. **Generate Participants** で Subscriber、Provider、Executor、Attacker を生成します。Subscriber と Executor の **Fund** から既存 Faucet を使えます。Provider が費用を負担する場合は Provider にも入金します。
3. **Create Plan** で名前と Covenant 用の DAA 間隔を登録します。料金は1期2 KAS、計3期です。

## 手動更新と事前払い

**Manual renewal** または **Prepaid** を選んで **Subscribe** を押します。**Generate Invoice / Renew → Preview Payment → Sign and Pay Invoice** の順で送金します。手動は各期2 KAS、事前払いは6 KASです。承認後の **Refresh** で取引、残り期数、利用期限を確認します。**Cancel Future Billing** は将来請求を止め、既存支払いはそのままです。

## Covenant 支払いと返金

```mermaid
flowchart LR
    Deposit["預託 · 6 KAS"] --> State["Covenant UTXO"]
    State -->|DAA 下限後に Execute Payment| Pay["Provider に 2 KAS"]
    Pay -->|残期あり| State
    Pay -->|最終期| End["契約終了"]
    State -->|Cancel and Refund| Refund["Subscriber に残元本"]
```

**Deposit 6 KAS** を押し、承認と現在の UTXO を **Refresh** で確認します。指定 DAA 到達後に **Execute Payment** を押すと、Provider へ2 KASを支払い、残額が次の Covenant 状態になります。手数料支払者は Executor または Provider の通常 UTXO です。最後の支払い後は状態を終了します。途中の **Cancel and Refund** は Subscriber の署名で残元本を Subscriber に戻します。

検証専用アプリを再起動する前に、ロックを終了し通常 KAS を整理してください。再現・返却コマンドは [検証記録](../../../docs/phase-21-subscription-verification.md)にあります。
