# Lamport One-Time Signature

ブラウザ Lab は SHA-256 の 256-bit digest、ビットごとに0／1の独立した32 bytes の秘密値を使う。公開鍵と秘密鍵は各16,384 bytes、署名は8,192 bytes。実用安全性と side-channel の監査は実施していない。

公式 VM では固定 digest 接頭辞の **8-bit fixture** を使用し、377-byte Script／269-byte call で正しい開示を受理し改変を拒否した。この fixture は任意の取引ダイジェストを署名しない。v2.1.0 の stack 上限は244。256個の値を別々に積む素朴な方法は上限に抵触する。連結 witness の分割、選択条件、署名ダイジェストの拘束、Script・witness サイズ、compute budget と transient／storage mass、リレー費用の検証が必要。Full-size Native 検証と鍵更新は未確認。 [Lamport 原論文](https://www.microsoft.com/en-us/research/publication/constructing-digital-signatures-one-way-function/) · [v2.1.0 Script](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/lib.rs)

秘密鍵で異なる2メッセージに署名すると、値が異なるビットでは両方の秘密値が漏洩する。UTXO の消費ではオフチェーンの二重署名を防げない。Lab は署名後に鍵の保持参照を破棄して再署名を無効化する。ランタイムメモリの完全消去、複数端末やバックアップの状態同期は保証しない。Covenant の更新経路には次の公開鍵の認可、アウトポイントと資格の拘束、旧鍵の失効、回収経路が必要。

W-OTS+ はハッシュ鎖で署名サイズと演算量を調整し、XMSS は Merkle Tree を使う状態付き署名。SLH-DSA は標準化された stateless 系。 [RFC 8391](https://datatracker.ietf.org/doc/html/rfc8391) · [FIPS 205](https://doi.org/10.6028/NIST.FIPS.205)
