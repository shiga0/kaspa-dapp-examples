# Hash-based Authorization

4つの葉は SHA256(00 || context32 || x-only publicKey32)、親は SHA256(01 || left32 || right32)。証明は sibling 32 bytes × 2 と下位ビットからの方向 2 bit。Preimage Commitment は SHA256(ASCII("KASPA-HA") || 01 || context32 || secret32)。ブラウザで暗号学的乱数を生成し、Commit 時には digest のみ送る。Reveal で送信した Preimage は、失敗しても秘密として扱えない。

| 条件 | 強制 |
|---|---|
| Root・鍵・文脈 | P2SH に固定し、Script 内の2段 SHA-256 で照合 |
| 受取先と3 KAS | introspection による固定 P2PK と元本金額の照合 |
| outpoint・出力・手数料 | Owner の SIGHASH_ALL と別スポンサーの入力署名 |
| Covenant ID と genesis | アプリは正規 ID と live UTXO を照合。契約は終端で後継を認可しない。同じ P2SH の別 genesis に同じ出所を保証しない |
| ネットワーク・版 | ローカル Devnet ガードと v1 domain。チェーン間全般のリプレイ防止を証明していない |
| 一回限り・nonce | UTXO の消費と新しい Preimage。世代 nonce と鍵更新は研究対象 |
| 回収 | 相対 DAA 下限の後に Owner 署名で3 KAS。Preimage は不要 |

Preimage 単独で受取先や取引の正当性は保証されない。Sponsor の別入力には汎用の手数料上限を設けていない。Phase 32 の再利用候補は固定長エンコード、順序付き Merkle path、正規 outpoint と元本の照合、スポンサーと回収手順。 [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Silverscript](https://docs.kaspa.org/programmability/silverscript)
