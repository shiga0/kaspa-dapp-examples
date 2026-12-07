# Micropayment 操作手順

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/micropayment)

1. **Payments → Micropayment** で参加者を生成します。Faucet から Customer に入金し、**UTXO Management** で承認済み outpoint を取得します。
2. **Customer funding outpoint** に `TXID:index` を入力し、**Run Minimum Payment Experiment** を押します。8金額の SDK 構築結果を確認します。このボタンは署名送信を実行しません。
3. 単一金額の **Preview Transaction** を実行し、入力・出力と手数料、手数料比率を確認します。Creator 以外へ送るときは有効な Devnet アドレスを指定します。
4. 構築できた少額の **Sign and Send Micro Payment** を押し、**Refresh** で承認を照合します。送信できなかった候補を承認済みと数えないでください。
5. 同じ入力を消費した後は別の outpoint を選びます。多数の小口出力を作る必要はありません。
