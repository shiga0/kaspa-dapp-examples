# Hash Authorization の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/hash-authorization)

```mermaid
flowchart LR
    Proof["公開 Merkle 証明を確認"] --> Commit["Commit UTXO"]
    Commit -->|証明・Preimage・署名| Redeem["固定の受取先に支出"]
    Commit -->|待機後・Owner 署名| Recover["Owner に回収"]
```

1. Wallet で開発用ウォレットを作り、**Cryptography → Hash Authorization** を開きます。
2. 参加者を生成し、Owner と Executor を Faucet で入金します。Owner には元本 3 KAS と手数料を上回る単独入力が必要です。
3. **Verify Proof Locally** で公開 Tree を確認し、**Generate Secret and Commit** を押します。Preimage は同じブラウザタブに保存されます。
4. **Refresh** で承認を確認して **Redeem to Fixed Recipient** を押します。開示をやめる場合は待機下限後に **Recover to Owner** を押します。
5. 承認後、**Return to Faucet** で Owner、Executor、着金した Recipient を返します。アプリを再起動する前に回収してください。
