# ZK Voting と ZK Authentication の実現性

ZK Authentication と ZK Voting は実現性の調査段階です。アプリ画面と操作ボタンは未実装です。現在の検証範囲とプロトコル候補を以下に記載します。

## Kaspa v2.1.0 で確認した境界

v2.1.0 の Rusty Kaspa に `OpZkPrecompile` がある。タグ解析、タグごとの計算予算、証明検証、資源計測を備える。KIP-16 は汎用 BN254 Groth16 と RISC Zero 系の検証経路を記述する。現行ドキュメントには RISC Zero 経路の勧告がある。固定ノードを更新せずに検証する今回の環境では、投票・認証の採用対象にしない。汎用整数・ハッシュ・Schnorr 命令を任意の有限体演算・楕円曲線演算・ペアリング API と同一視しない。BN254 の検証は定義されたプリコンパイルの引数と検証鍵に従う。 [v2.1.0 Opcode](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs) · [KIP-16](https://github.com/kaspanet/kips/blob/master/kip-0016.md) · [Kaspa 公式参照](https://docs.kaspa.org/programmability/references)

| 段階 | Phase 29 での到達 |
|---|---|
| A オフチェーンの証明生成 | 未実施 |
| B オフチェーンの証明検証 | 未実施 |
| C 公式 Script VM で投票・認証の証明を検証 | 未実施 |
| D 実 Devnet ノードで証明を検証 | 未実施 |
| E 検証済みの証明で Covenant 状態を更新 | 未実施 |

証明サイズ、公開入力のサイズ、検証鍵、スクリプト・スタック制約、計算予算、ストレージを含む mass は、実回路と固定 SDK の ABI が決まってから測定する。証明ハッシュの保存や外部サービスによる署名代行でオンチェーン証明の検証を代用しない。外部 ZK ライブラリや prover は今回導入していない。vProgs のアプリ状態・証明集約は研究資料として扱う。 [Kaspa の Based Apps 資料](https://github.com/kaspanet/docs/blob/main/content/docs/toccata/based-apps.mdx)

## プロトコル候補

- **Semaphore** の公開入力には membership root、スコープに結び付く nullifier、シグナルを含められる。投票ではさらに Proposal ID と有効な暗号化投票または ballot commitment が必要。秘密メンバー鍵、Merkle path、投票と乱数を witness に置く。正規 root、Proposal ごとの nullifier 消費と正しい集計の拘束は別途必要。 [Semaphore V4](https://docs.semaphore.pse.dev/)
- **MACI** は暗号化されたメッセージと検証可能な集計を組み合わせる候補。coordinator の可用性と秘匿、登録、無効メッセージとキー更新、集計回路の信頼境界を評価する。単一 membership proof だけで同じ性質は得られない。 [MACI](https://maci.pse.dev/)
- **Groth16** はコンパクトな証明と回路ごとのセットアップを要する候補。**PLONK** は汎用セットアップ型の方式の候補。**STARK** は透明なセットアップを目指す方式で、サイズと検証方式は構成に依存する。**RISC Zero** と **SP1** は汎用コードを証明する zkVM 候補。各ネイティブ形式やラップ形式の互換性は ABI・曲線・検証鍵ごとに確認する。 [Groth16](https://eprint.iacr.org/2016/260) · [PLONK](https://eprint.iacr.org/2019/953) · [STARK](https://eprint.iacr.org/2018/046) · [RISC Zero](https://github.com/risc0/risc0) · [SP1](https://github.com/succinctlabs/sp1)
- **ZK Authentication** は verifier のドメイン、公開 challenge、セッション、credential root、失効時点を公開命題に含める。秘密 credential／Merkle path は witness に置き、challenge の一度限りの消費または用途限定 nullifier で再使用を制限する。trust model は発行者、失効情報、verifier、証明作成端末を区別する。公開鍵署名の保有証明では公開鍵が識別子になる。ZK 認証の目標は秘密 credential や恒常的な識別子を明かさず条件を満たすことを証明する点にある。
