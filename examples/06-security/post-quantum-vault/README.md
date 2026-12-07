# Post-Quantum Vault

Level 1 のオフチェーン暗号ラボでは ML-DSA-44 と SLH-DSA-SHA2-128s の鍵を生成し、公開メッセージの署名・検証を試せます。既存の Node.js 24.11.1 の `node:crypto` が提供する OpenSSL 実装を使用します。新しい暗号ライブラリと暗号プリミティブは追加していません。[Node.js 24.11.1 Crypto](https://nodejs.org/download/release/v24.11.1/docs/api/crypto.html)

通常の Kaspa Wallet は Schnorr 署名で UTXO を使用します。Basic Vault は Schnorr に加え、Covenant で支出先・元本・待機条件を強制します。耐量子 Vault を実現する場合、PQ 認証が支出を直接制約し、鍵の更新・回収も同じ条件に従う必要があります。ハッシュベース署名、単純なハッシュコミットメント、Schnorr とのハイブリッド、専用オペコード、Sutton の BLAKE3 ベース研究の比較は調査資料に記載しています。[Basic Vault](../vault/README.md) · [方式比較と一次資料](../../../docs/research/post-quantum-cryptography.md)

秘密鍵は既存の一時 Wallet セッション内の OpenSSL KeyObject に隔離します。表示するデータは公開鍵の DER の SHA-256 フィンガープリント、標準の生公開鍵サイズ、実際の署名サイズ、公開メッセージの SHA-256、処理時間、検証結果です。表示用 SHA-256 と署名アルゴリズム内部のハッシュは用途が異なります。署名は固定のラボ専用コンテキスト付きで元メッセージを処理します。署名データ自体はサーバーセッションに保持します。ラボの鍵は Wallet の Schnorr 鍵と独立です。

| Level | 状態 |
| --- | --- |
| 1 | 標準署名のオフチェーン検証を実装 |
| 2 | 未達。開発ノードで取引に結合された PQ 認証の検証は未実施 |
| 3 | 未実装。入金、支出、回収、鍵更新は Level 2 の検証が前提 |
| 4 | 未実装。オンチェーンでの両署名必須条件と回収経路が未検証 |

[ブラウザ操作手順](USAGE.md) · [検証結果と測定値](../../../docs/phase-17-post-quantum-vault-verification.md)
