# Devnet Transfer

[画面操作ガイド（日本語）](USAGE.md)

1. [Wallet](../wallet/README.md) を作成してテスト資金を受け取ります。別の Devnet アドレスを受取先として用意します。
2. `/balance` と `/utxo-management` で送金前の状態を確認します。
3. `/transfer` で受取アドレスと KAS 額を指定します。**Preview transfer** で金額、手数料、釣り銭、入力を確認し、**Sign**、**Broadcast on Devnet** の順に押します。プレビューの有効期間は 2 分です。
4. Miner が新しいブロックを生成した後、**Check acceptance** を押します。REST Indexer が報告した承認ブロックが wRPC でも仮想チェーン上にある場合に承認を表示します。承認はチェーン再編の可能性があります。
5. 送金元と受取先を `/balance`、`/utxo-management` で検索し、入力の消費、釣り銭、受取 UTXO を確認します。

Node.js の公式 SDK で単一の普通送金を構築・署名・送信します。SDK の検証付き署名、署名・送信時の入力再照合、ノード側の検証を適用します。SDK が複数トランザクションを必要とする場合は、金額や入力を調整してください。送信応答が不明な場合は表示された ID の承認を照会してから再操作してください。

[起動手順](../../../docs/getting-started.md) · [セキュリティ](../../../docs/security.md)
