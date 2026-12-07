# Post-Quantum Vault の移行候補

Phase 17 の既存 Lab をそのまま使用した。Node.js v24.11.1／OpenSSL 3.5.4 で ML-DSA-44 と SLH-DSA-SHA2-128s を再測定した。署名、メッセージ、公開鍵とコンテキストの改変を拒否した。公式 FIPS テストベクトルの投入は未実施。 [FIPS 204](https://doi.org/10.6028/NIST.FIPS.204) · [FIPS 205](https://doi.org/10.6028/NIST.FIPS.205)

| 構成 | Schnorr が破られた場合 |
|---|---|
| Schnorr のみ | 攻撃者は署名権限を得る |
| Hash のみ | 強い未公開秘密であれば署名の破綻と独立。開示の転用には受取先・文脈の制約が必要 |
| Schnorr AND Native PQ | PQ 条件が残る。鍵を一方失うと正規運用も止まりうる |
| Schnorr OR Native PQ | 破られた Schnorr 支出経路から資金を使える |
| PQ Recovery | 通常支出の先取りが可能なら回収条件だけでは保護できない |

外部 Verifier が PQ 署名を確認して通常署名を出す方式は、Verifier の鍵、ソフトウェアと可用性を信頼する。Covenant が直接 PQ 署名を検証する方式とは異なる。鍵ローテーション、回収先、旧鍵の失効と誤置換を検証する必要がある。今回は Native ML-DSA／SLH-DSA や Hybrid Vault を実装せず、そこに資金をロックしていない。
