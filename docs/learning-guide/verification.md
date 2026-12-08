# Stage 1｜検証レイヤーと性能値

| 判断した層 | 結果から読み取れること |
|---|---|
| UI／HTTP | 入力形式・セッション・手順をそのアプリで拒否できた |
| SDK／Builder | 取引を選択・構築・署名できたか |
| ローカル VM | 与えた取引と UTXO の組が Script 条件を満たすか |
| 実ノードへの提出 | ノードが受付または拒否した。受付後に承認を照会する |
| wRPC／REST | ノードの状態と Indexer の観測を照合できたか |

承認がまだ検索できないときは、既知 TXID と入力 outpoint を先に読み直します。再送で曖昧さを解消しようとすると、結果が異なる別取引を作る可能性があります。

現行手順の回帰記録は JavaScript 29 件、Python／VM／共通基盤 61 件、Speedrun JavaScript 3 件と Counter VM 9 件です。このガイドでは過去の回帰結果と新規の画面撮影結果を分けます。性能表では同じケースの取引 Mass、Script Size、Fee、Compute Budget、入力数を照合します。承認時間には採掘・ポーリング・Indexer 遅延が含まれ得ます。報告書に値がない場合は未計測です。

[使用手順検証](../usage-verification.md) · [共通検証](../verification-framework.md) · [検証サマリー](../release/verification-summary.md)

## 承認表示の分岐をコードで読む

Read Client は REST の network と sink を検査し、sink を wRPC で照会します。そのあと REST が返した承認ブロックを wRPC で引き、chain block と確認できたときだけ `accepted` を返します。承認の確認がまだ取れなければ `not-yet-indexed`、照会失敗なら `indexer-unavailable` です。UX では利用者に次に取るべき照会が分かるように、この区別を残します。

[承認照会の実装](../../examples/scaffold/lib/client.mjs) · [承認と REST の単体テスト](../../examples/scaffold/tests/client.test.mjs) · [実測性能の索引](../performance/README.md)
