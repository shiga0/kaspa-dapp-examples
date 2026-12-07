# Escrow の操作手順

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/escrow)

```mermaid
flowchart LR
    Buyer["Buyer"] -->|Deposit| Funded["Escrow UTXO · Funded"]
    Funded -->|支払いを承認| Seller["Seller に 10 KAS"]
    Funded -->|返金に合意| Refund["Buyer に 10 KAS"]
    Funded -->|仲裁| Seller
    Funded -->|仲裁| Refund
```

起動が必要な場合は [起動手順](../../../docs/getting-started.md) を参照してください。

1. Wallet で Buyer を作成します。Faucet で Buyer に10 KASより多く入金し、承認を待ちます。4経路を続けて試す場合は、手数料分を含めて45 KASが目安です。
2. トップページの **Payments → Escrow** を開き、**Generate Participants** で Seller と Arbiter を生成します。**Compile** でソースとバイトコードを確認できます。
3. 必要なら商品名を入力し、**Create Escrow → Deposit** を押します。**Refresh** で Funded と承認済みになり、入金 TXID、Covenant ID、outpoint が表示されるまで待ちます。
4. 決済経路を選びます。下の表の各役を **Sign as** で選び、**Sign Transaction** を押します。合意返金では **Approve Refund as Seller** で Seller の署名を追加できます。
5. **Submit Transaction → Refresh** で承認を確認します。履歴で入力として消費した Escrow outpoint と、決済先の新しい10 KAS出力を照合できます。
6. ほかの経路を試すには **Create Escrow → Deposit** から繰り返します。各回に異なる預託 UTXO を使います。
7. 最後に **Return Buyer Funds**、**Return Seller Funds** で残余資金を Faucet へ返します。1回で1 UTXOを返すので、承認を待ちながら残りの UTXO ごとに繰り返します。

| 操作 | 署名する役 | 受取先 |
|---|---|---|
| Release Payment | Buyer | Seller |
| Request Refund | Buyer と Seller | Buyer |
| Arbitrate to Buyer | Buyer と Arbiter | Buyer |
| Arbitrate to Seller | Seller と Arbiter | Seller |

預託中に **Test Unauthorized Spend** を押すと、破損した署名の決済をローカル Devnet ノードへ送信して拒否を確認できます。取引説明はオフチェーンです。一時鍵の有効期限は画面に表示されます。有効期限やアプリの再起動までに決済と資金返却を終えてください。

入金・決済が HTTP 502 などで結果不明になったら、同じブラウザで **Refresh** し、履歴の TXID と現在の Escrow UTXO を先に確認します。次の預託は、前の決済が承認され、対象出力が消費済みと確認してから作ります。
