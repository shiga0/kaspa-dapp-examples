# Native Social Recovery の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/recovery)

## 準備と通常支払い

1. **Wallet** で開発用ウォレットを作り、Recovery に戻って **Generate Participants** を押します。
2. **Role addresses and public keys** を開いて Owner と Executor のアドレスを確認します。**Faucet** から Owner に 16 KAS、Executor に 4 KAS を払い出します。競合を検証する場合だけ Outsider に 3 KAS を追加します。払い出しが承認されるまで待ちます。
3. **Recovery delay** は既定の 300 DAA のままにします。必要なら **Compile** で P2SH アドレス、スクリプトのサイズとバイトコードを確認します。
4. 金額 `1000000000` sompi（10 KAS）で **Create Wallet** を押します。**Refresh** で承認を確認します。追加で入金する場合は金額を指定して **Deposit** を使います。
5. 送付先ロールと金額を選んで **Pay as Current Owner** を押します。例えば `100000000` sompi は 1 KAS です。支払い後は少なくとも 1 KAS を Covenant に残します。手数料は Executor の別入力から支払われます。

```mermaid
flowchart LR
    Active["現在の Owner · Active"] -->|Guardian 2人と候補鍵で認可| Pending["Pending"]
    Pending -->|待機後に Finalize| New["新しい Owner · Active"]
    Pending -->|Cancel| Active
```

## 鍵の回復

1. **Replacement owner** と **Guardian pair** を選んで **Prepare Recovery** を押します。表示される TXID、現在の状態入力、候補者、後継出力、手数料を確認します。準備し直すと署名を集め直します。
2. 選んだ2人について **Approve as …** をそれぞれ押します。双方が署名すると **Submit Recovery Request** を押せます。候補鍵の保有証明も取引に含まれます。
3. **Refresh** を押して **Pending Recovery** を確認します。Owner、元本、Covenant ID と nonce は維持されます。取消なら **Cancel as Current Owner** を押します。
4. 残り DAA がゼロになったら **Finalize as Executor** を押します。**Refresh** で承認、Owner の変更、nonce の増加、同じ Covenant ID と元本を確認します。DAA の増分は実時間に換算できません。
5. 新 Owner で再び支払いできます。2回目は **Next candidate** を選択できます。**Transaction history** の入力、出力、承認状態でどの UTXO が使われたかを追えます。

## 終了と資金回収

Active に戻った段階で **Close to Current Owner** を押し、承認を確認します。**Return to Faucet** を使い、残高のある各ロールから返却します。残高が複数の UTXO に分かれているロールは、承認を待って繰り返します。ウォレットと鍵は一時セッションに保持されます。返却と残高確認をアプリ再起動やセッション失効の前に済ませてください。

異常系を試す場合は **Devnet rejection and competition tests** を開き、シナリオを選択します。競合試験は実際に状態を更新し、先に受理された取引が承認される場合があります。**Refresh** で最新 outpoint を確認してから次の操作を行います。
