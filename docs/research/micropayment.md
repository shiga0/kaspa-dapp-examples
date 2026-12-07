# Micropayment の測定設計

1 KAS = 100,000,000 sompi。金額の入力と取引生成は整数 sompi で行い、費用率の表示にだけ (Fee / Payment × 100) の換算を用います。最小通貨単位は SDK 構築の可否や、ノードの受入下限と異なります。

## Kaspa の条件

- WASM SDK v2.1.0 の `createTransactions` を使い、成熟した通常 UTXO を選び、必要に応じて支払者への釣銭を作ります。既存 Transfer と同様に、単一取引で宛先・金額と釣銭が合う出力だけを利用します。[v2.1.0 SDK](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0)
- KIP-9 の storage mass は入出力の値と形状に依存します。小さい出力や出力分割は費用の挙動を変え得ます。ノードの最低 relay 手数料や dust 判定、SDK の構築制限と、アプリの費用キャップは別の条件です。記録は SDK の集約 mass です。[KIP-9](https://github.com/kaspanet/kips/blob/master/kip-0009.md) · [v2.1.0 Standard Policy](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/mining/src/mempool/check_transaction_standard.rs)
- acceptance は REST が報告する承認ブロックを wRPC の仮想チェーンで照合し、支払出力は所在ブロックの取引を使って照合します。送信応答と承認は分けます。同じ出力を使い切ると以前のプレビューでは再送できません。[wRPC リファレンス](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/README.md#wrpc)
- 取引 Payload を追加せず、請求書の情報はオフチェーンで保管します。独自の公開 JSON QR は URL scheme や公式な決済標準を主張するものではありません。[URI の提案・議論](https://github.com/kaspanet/rusty-kaspa/issues/127)

## 他の決済方式

| 方式 | 単位と費用の要因 | 承認・保管と少額決済 |
|---|---|---|
| Kaspa L1 | sompi。取引の mass、入出力構成とネットワーク条件 | UTXO を L1 で消費。承認照合が必要。少額の出力は費用比率と消費時の費用を評価 |
| Bitcoin L1 | satoshi。仮想サイズと fee rate、dust ポリシー | UTXO とブロック承認。容量や dust により実用額が変化 |
| Lightning | millisatoshi を支払いプロトコルで表現。経路とチャネル条件による費用 | チャネル残高と経路流動性に依存。通常 L1 送金の出力制約と異なる |
| Ethereum L1 | wei。gas と費用市場 | Account 残高。実行層受理と finality、ガス負担を分析 |
| Ethereum L2 | 対象ネットワークの最小単位。実行費用や L1 データ費用 | L2 の順序決定と L1 への確定・引出条件を分ける |
| Solana | lamport。署名費用と任意の priority fee | Account モデルと commitment。使用勘定・手数料負担の違いが実用下限に影響 |
| Stablecoin | 発行契約の decimals。手数料はチェーンやスポンサー方式による | コントラクトまたは Token Account。発行体・凍結・償還条件も必要 |
| 従来の Payment API | 通貨に対応した最小単位と事業者の費用規則 | 通常は事業者台帳、認可・売上確定・返金。信頼関係とリスク配分が異なる |

この比較は仕組みの違いです。今回の Devnet 値を他チェーンの Mainnet 最小値として並べていません。[Bitcoin](https://developer.bitcoin.org/devguide/transactions.html) · [Lightning BOLTs](https://github.com/lightning/bolts) · [Ethereum](https://ethereum.org/en/developers/docs/transactions/) · [Ethereum L2](https://ethereum.org/en/layer-2/) · [Solana fees](https://solana.com/docs/core/fees) · [ERC-20](https://eips.ethereum.org/EIPS/eip-20) · [Stripe amounts](https://docs.stripe.com/currencies)

[測定表・資金返却](../phase-20-payment-suite-verification.md)
