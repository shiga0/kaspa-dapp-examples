# Native Atomic Swap の操作手順

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/atomic-swap)
- このガイドの専用起動コマンドを実行した場合 · [サンプル（8800）](http://127.0.0.1:8800/atomic-swap)

既存 kaspa-dev-lab を使用し、既存アプリの一時鍵を維持するため別ポートで起動します。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8800:8787 --name kaspa-swap-verification node-connection
```

```mermaid
flowchart LR
    Alice["Alice の KET"] --> Tx["双方が同じ取引に署名"]
    Bob["Bob の KAS または KEU"] --> Tx
    Tx --> OutA["Alice に KAS または KEU"]
    Tx --> OutB["Bob に KET"]
```

1. ポート8800の **Wallet** で Issuer を作り、**DeFi → Native Atomic Swap → Generate Participants** を開きます。
2. **Fund** リンクから、Issuer に数 KAS、Bob に50 KASと手数料を賄える額を順に入金します。
3. KET を選び **Deploy Token → Refresh → Distribute Token**。もう一度 Refresh して Alice の100 KETを確認します。
4. **100 KET for 50 KAS → Create Swap → Preview Swap**。入力、宛先、金額、手数料を確認し、**Sign as Alice → Sign as Bob → Execute Swap**。**Verify Swap** で決済を確認します。
5. Token/Token の例は Alice 向けに KET を再分配し、KEU を発行して Bob へ200 KEUを分配します。**100 KET for 200 KEU** を選び、同じ署名と送信手順を実施します。
6. 終了時は役を選び、**Return Selected Wallet KAS** で通常 KAS を1 UTXOずつ Faucet へ戻します。Token 出力の1 KASは保持されます。

検証ランナーと Chrome は別プロセスです。再開時は同じブラウザ、アプリ、公開ジャーナルを使います。不明な TXID の送信や Faucet 払い出しは公開履歴で照合してから再開します。
