# カリキュラム

00〜02 が実行できます。03〜17 は設計案です。数字は前提課題または [Mastering Kaspa の確認済み章](../mastering-kaspa-map.md) を示します。

| 課題 | 難易度／前提 | 学習・実装課題 | 正常系、異常系、実ノード確認と回収 |
|---|---|---|---|
| [00 Hello Kaspa](../../speedrun/challenges/00-hello-kaspa/README.md) | 入門／なし | RPC と索引の表示。理論 07、10、22 | version、network、sync を照合。未同期を区別。資金不要 |
| [01 Wallet & Transfer](../../speedrun/challenges/01-wallet-transfer/README.md) | 入門／00 | UTXO、鍵、釣銭、手数料。理論 15、16、24 | 入力と出力を照合。誤宛先・資金不足・消費済み入力を拒否。Sweep |
| [02 Build a Counter](../../speedrun/challenges/02-counter/README.md) | 中級／01 | Covenant の 1:1 継承、ABI、整数ガード。理論 31、32 | 0→1、ID 不変、改変後継拒否。Close・Sweep |
| [03 Build a Payment App](../phase-20-payment-suite-verification.md) | 入門／01 | 請求専用受取先と整数金額照合。期限はアプリ状態 | 正額と過少額の違い、受取 UTXO と承認を照合。受取側から返却 |
| [04 Build a Timelock](../phase-32-scaffold-verification.md) | 中級／02 | 所有者署名と相対 DAA の Close。理論 13、16 | 境界直前、短縮 sequence を拒否。満了後 Close・Sweep。DAA は壁時計ではない |
| [05 Build a Multisig](../phase-5-multisig-verification.md) | 中級／01 | 2-of-3 の鍵識別と部分署名の照合 | 3ペアで独立出力、重複・不足拒否。全出力を受取側から返却 |
| [06 Build an Escrow](../phase-7-escrow-verification.md) | 中級／05 | 役割別署名、固定の宛先と元本、外部手数料 | 4経路、単独仲裁と改変元本の拒否。各経路の受取側から返却。オフチェーンの紛争は教材外 |
| [07 Create a Token](../phase-9-token-verification.md) | 上級／02 | 固定供給の Genesis、分割と結合で数量保存 | 供給・ID と出力、増量拒否。回収は教材用の元本返還経路を先行設計し検証 |
| [08 Create an NFT](../phase-10-nft-verification.md) | 上級／02 | Singleton、メタデータハッシュ、署名 | 所有者更新、複製拒否、ID と出力を照合。回収可能な fixture を要求 |
| [09 Build a Marketplace](../phase-12-marketplace-verification.md) | 上級／08 | 専用 NFT の一覧、固定額と原子的決済 | 購入と取消、支払い省略拒否。未約定は取消、残余 Sweep。共通 NFT 対応は教材外 |
| [10 Build an Atomic Swap](../phase-13-atomic-swap-verification.md) | 上級／07 | KAS と専用 Token を単一取引で交換 | 資産両側と片側置換拒否、競合。未約定を取消し各参加者へ |
| [11 Build an Orderbook](../phase-22-advanced-orderbook-verification.md) | 上級／10 | 固定された売り入力の約定と残注文 | 部分約定、取消競合と端数を確認。残注文を取消。汎用 Buy は教材外 |
| [12 Build an AMM](../phase-23-advanced-amm-verification.md) | 上級／11 | 専用 Pool の定積と整数丸め | 双方向と過大出力拒否。固定 LP の回収経路で終了。汎用 LP トークンは教材外 |
| [13 Build an Oracle](../phase-24-oracle-verification.md) | 上級／05 | 模擬報告、2-of-3 と正規の系譜 | 承認済み報告と偽系譜拒否を照合。資金を使用する場合は報告終了時に返却。厳密な期限上限は教材外 |
| [14 Build a DAO](../phase-16-dao-verification.md) | 上級／02、05 | 登録済み鍵と投票済みビット | 可決・否決・二重票拒否。提案終了後に fixture の回収を確認。汎用 Treasury は教材外 |
| [15 Build a Vault](../phase-6-vault-verification.md) | 上級／04、05 | Pending、相対 DAA、固定回収先と外部費用 | 早期拒否、通常出金と緊急回収。独立 fixture で両経路の残余を返却 |
| [16 Build a Game](../phase-30-games-verification.md) | 上級／02、04 | 手番、固定参加者の状態遷移と競合 | 正規手と無効手、一方の入力のみ受理。終了・返金経路を個別検証 |
| [17 Build a Merkle Proof](../phase-31-cryptography-verification.md) | 上級／02 | 順序付き葉・兄弟・root。理論 03 | 既知の葉と改変パスを比較。符号化と Script budget を先に測り、実ノード採用時のみ回収を検証 |

実ノードにロックする将来課題は、正常な終端と中断時の回収を両方設計してから有効化します。Stablecoin の清算や Peg、Oracle の価格真実性のような研究項目は達成条件に含めません。
