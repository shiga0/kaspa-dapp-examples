# Commit-Reveal による乱数の境界

Dice・Lottery の入力は、8-byte ASCII ドメイン `KASPA-DI` または `KASPA-LO`、バージョン1 byte、Round ID と署名者の x-only 公開鍵を各32 bytes、Share 1 byte、Salt 32 bytes の順に連結して SHA-256 でハッシュする。タブ内 Web Crypto から独立した乱数を生成する。Share の候補 byte のうち、6面では 252〜255、3枚では 255 を捨てて引き直す。

256通りに直接剰余を適用すると、6面では4つの値に43通り、残り2値に42通り対応する。採用方式は252通りに絞り、各面を42通りにする。3枚は255通りで各85通り。各人が開示した Share の和を法として計算する。少なくとも一つの Share が他の Share から独立に一様で、全員が必ず開示する条件では最終値も一様になる。Covenant が検証するのは Share の範囲、署名、Commitment と決定論的な計算。入力が正しい RNG で生成されたことや必ず開示されることはコンセンサスから分からない。

短い Salt、固定 Salt、予測可能な生成器、使い回しは小さな Share 集合の総当たりを容易にする。最後の開示者は結果を先に計算でき、気に入らない結果を開示せずに止められる。共謀、Tx の順序操作、フロントラン、手数料スポンサーの不足、Miner による遅延を排除しない。TXID、Block Hash、DAA を乱数源として使わない。Refund は Selective Reveal による停止時の回収経路であり、偏りを除去する手段ではない。

候補として、しきい値署名を利用する公開 Beacon や、秘密鍵保有者だけが出力を計算し第三者が証明を検証する VRF がある。Beacon の開始・配信・閾値、VRF 鍵の事前拘束、運営者による結果の出し惜しみ、Kaspa の検証コストを別々に評価する。今回はこれらを接続していない。 [drand の暗号設計](https://docs.drand.love/docs/cryptography/) · [VRF RFC 9381](https://www.rfc-editor.org/rfc/rfc9381)
