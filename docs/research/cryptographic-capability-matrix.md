# Cryptographic Capability Matrix

A は調査、B は生成、C はオフチェーン検証、D は公式 Script VM、E は実 Devnet、F は Covenant による認可、G は元本保全と回収。

| 技術 | 到達 | 境界 |
|---|---|---|
| SHA-256 | A–G | ブラウザと VM のベクトル、実 Devnet の Merkle・Preimage 認可 |
| BLAKE3 | A、D | 公式空入力ベクトルと改変。Phase 31 の資金付き試験は対象外 |
| Merkle membership | A–G | 4葉／深度2の公開証明。匿名性や ZK はない |
| Hash authorization + Schnorr | A–G | 固定受取先、元本保全、終端消費と Owner 回収 |
| Lamport SHA-256 | A–C、D は8-bit fixture | full-size ブラウザ署名。VM は固定 digest 接頭辞のみ |
| ML-DSA-44／SLH-DSA-SHA2-128s | A–C | 既存 Node Lab。Native verifier 未実装 |
| Hybrid Vault・Native PQ | A | 通常署名・外部検証・Native の信頼モデルを比較 |
| BN254 Groth16、PLONK、STARK | A | タグと固定 SDK 公開 API を調査。Proof 未生成・未投入 |
| ZK Authentication／Voting、vProgs | A | 設計・研究 |

[検証記録](../phase-31-cryptography-verification.md) · [Native ZK](native-zk-verification.md)
