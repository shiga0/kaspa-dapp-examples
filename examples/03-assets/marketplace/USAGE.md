# Native NFT Marketplace の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/marketplace)
- このガイドの専用起動コマンドを実行した場合 · [サンプル（8796）](http://127.0.0.1:8796/marketplace)

既存の kaspa-dev-lab を起動し、別ポートでアプリを動かします。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8796:8787 --name kaspa-marketplace-verification node-connection
```

```mermaid
flowchart LR
    Seller["Seller の NFT"] -->|Create Listing| Listed["出品 UTXO"]
    Listed -->|Buy NFT| Buyer["Buyer に NFT"]
    Listed -->|購入と同じ取引| Payment["Seller に代金"]
    Listed -->|Cancel Listing| Seller
```

1. ポート8796の **Wallet** で Issuer を作ります。**Assets → NFT Marketplace → Generate Participants** で Seller、Buyer、Buyer2 を生成します。
2. **Fund** から Issuer と Seller にそれぞれ5 KAS、Buyer に100 KASと手数料を十分に賄う額を払い出します。払い出しは順番に行い、承認を待ちます。
3. **Compile → Mint NFT**。承認後、Recipient を Seller にして **Transfer NFT**。次に価格100 KASで **Create Listing**。各取引後に **Refresh** で承認を確認します。
4. **Verify Listing** で出品状態とメタデータを照合し、Buyer を選択して **Buy NFT**。履歴に NFT 出力0、Seller 支払出力1、手数料と mass が出ます。
5. 取消は別 NFT を発行・出品して **Cancel Listing** を選択します。異常系のボタンでは支払い不足、支払先差し替え、複製、第三者による取消などを試せます。
6. 検証後に役を選び **Return Selected Wallet KAS** で通常 KAS を1 UTXOずつ返します。承認を待ち、残高がゼロになるまで繰り返します。NFT 自体は各1 KASを保持します。

Phase 10 の既存 NFT はこの販売機能に移行できません。セッションを終了する前に売却または取消、通常 KAS の返却を完了してください。
