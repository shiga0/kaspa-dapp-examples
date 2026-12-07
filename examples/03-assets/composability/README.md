# Native Asset Composability

既存の [Phase 9 ExampleToken](../token/contracts/fixed-supply.sil) を変更せず、単一の KCT genesis を通常移転と KAS との原子的な交換で使います。KCT は **1,000 単位固定・小数なし**の実験用資産です。アプリ上の Asset ID は作成した KCT genesis の Covenant ID です。

本サンプルは2つの所有者が同一取引に署名する方式です。買い手の KAS の釣り銭が不要になるよう、代金＋費用ちょうどの通常 UTXO を選びます。既存の Atomic Swap、Orderbook、AMM、Marketplace の契約や資産を置換しません。Orderbook・AMM・Marketplace の直接互換は設計調査の範囲です。

[ブラウザ操作](USAGE.md) · [比較と一次資料](../../../docs/research/asset-composability/README.md) · [検証記録](../../../docs/phase-19-asset-composability-verification.md)
