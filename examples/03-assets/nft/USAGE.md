# Native NFT の操作手順

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/nft)
- このガイドの専用起動コマンドを実行した場合 · [サンプル（8794）](http://127.0.0.1:8794/nft)

既存の kaspa-dev-lab を利用します。他のアプリの一時鍵を維持するには別ポートで起動し、Faucet を共有するアプリ間の払い出しは順番に行います。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8794:8787 --name kaspa-nft-verification node-connection
```

1. `http://127.0.0.1:8794/wallet` で Issuer を作成します。**Assets → Native NFT → Generate Participants** で Alice と Bob を作ります。
2. 役ごとの **Fund** リンクから目安5 KASずつ払い出し、承認を待ちます。**Compile** で Silverscript とバイトコードを確認できます。
3. **Mint NFT** を実行し、**Refresh** で genesis が承認されたことを確認します。Gallery の資産選択欄には、所有者と Asset ID が表示されます。
4. **Verify NFT** を押し、genesis、lineage、JSON、画像の照合結果を確認します。Metadata JSON の表示から、ハッシュの対象となる情報を確認できます。
5. Recipient で Alice を選び **Transfer NFT**。承認後に同じ NFT を Bob へ、次に Issuer へ移します。履歴で Asset ID と所有者、消費された出力、手数料、mass を確認します。
6. もう一度 **Mint NFT** を押すと、同じ画像・JSON を使う別資産が発行されます。Gallery で両方を選び、異なる Asset ID を確認してください。
7. **Test Duplicate NFT**、**Test Unauthorized Transfer**、**Test Metadata Tampering**、**Test Changed Covenant ID** の結果は Verification に表示されます。複製テストには所有者の通常 KAS が1 KASと手数料分以上必要です。
8. 終了前に返却する役を選び、**Return Selected Wallet KAS** を押します。1回で1 UTXOを Faucet に戻すため、承認を待ちながら通常残高がゼロになるまで繰り返します。NFT は各1 KASを保持します。

一時鍵の有効期限は画面に表示されます。RPC エラー時は既存アプリとブラウザプロファイルを維持し、Refresh または取引履歴で送信結果を照会してから操作を再開してください。
