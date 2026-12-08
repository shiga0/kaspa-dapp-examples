# Native ZK Verification

Native ZK は実現性の調査段階です。固有のアプリ画面と操作ボタンは未実装です。現在の検証範囲と候補を以下に記載します。

v2.1.0 の OpZkPrecompile はタグ付き proof 検証と script units の課金を持つ。汎用 BN254 Groth16 はタグ 0x20 で検証鍵・公開入力・proof を取る。整数・ハッシュ・Schnorr 命令は任意の有限体演算、ペアリング、PLONK や STARK の汎用検証 API ではない。固定 Python SDK の ZkScriptBuilder は append_r0_groth16_verifier 等を公開している。現行 Silverscript の g16.verify の説明は、固定 SDK におけるアプリ proof の通過を保証しない。RISC Zero 勧告のため旧 helper で新規展開せず、非推奨の 0x21 は使用しない。 [Kaspa Inline ZK](https://docs.kaspa.org/programmability/inline-zk) · [KIP-16](https://github.com/kaspanet/kips/blob/master/kip-0016.md) · [Python SDK](https://github.com/kaspanet/kaspa-python-sdk/releases)

| 候補 | 比較 |
|---|---|
| Circom / snarkjs（iden3） | ローカル JS／WASM、snarkjs は GPL-3.0。Groth16 に回路用セットアップ、PLONK に汎用セットアップ構成 |
| Semaphore（PSE） | Merkle membership と scope/nullifier の既存回路。実装版と監査対象版の照合、Kaspa ABI 変換が必要 |
| RISC Zero / SP1 | ローカル Rust zkVM。ネイティブ proof と圧縮 Groth16 は別経路。依存、ライセンス、監査、セットアップは選んだ版ごとに確認 |
| STARK | ハッシュ主体で透明セットアップを取れる。証明サイズと検証費用は構成依存。現在の専用タグは汎用 verifier ではない |

外部 Prover は今回導入していない。最小回路では root、Context ID、Challenge、nullifier、必要なら Ballot Commitment を公開入力、秘密資格・Merkle path・乱数を witness に置く。認証ではセッションごとの Challenge を消費する。投票では Proposal ごとに nullifier を消費し、票の範囲、暗号化、正当な集計を別に束縛する。Proof 生成と正負の検証、サイズ、時間、stack、計算予算、mass は未測定。Proof hash の保持や外部 verifier の署名を Native 検証と扱わない。vProgs は研究候補。 [Semaphore](https://docs.semaphore.pse.dev/) · [snarkjs](https://github.com/iden3/snarkjs) · [RISC Zero](https://github.com/risc0/risc0) · [SP1](https://github.com/succinctlabs/sp1) · [Kaspa Based Apps](https://docs.kaspa.org/programmability/based-apps)
