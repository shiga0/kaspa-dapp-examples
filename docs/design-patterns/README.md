# DApp Design Patterns

各行は現行実装の最小の取引構造を示します。通常の釣銭やスポンサー入力を省略した模式表です。拒否したテストの層と範囲は [検証記録の索引](../sample-inventory.md) を参照してください。

| パターン・課題 | 取引構造／利用機能 | 確認した不変条件 | 適用上の境界 | 実装 |
|---|---|---|---|---|
| Stateful UTXO・永続状態 | 資金入力 → P2SH genesis、以後状態入力 → 後継 | 現行 outpoint と生成 Script を照合 | DB の自由更新や同じ状態への並列書き込みには使えない | [Counter](../../examples/01-basics/counter/counter.sil) |
| State Transition・合法な更新 | 旧 Counter → count +1 の単一後継、auth binding | 増分と出力形状を Script が検証 | 旧入力を維持する読み取り専用操作とは異なる | [Counter](../../examples/01-basics/counter/counter.sil) |
| Owner Authorization・所有者認証 | Timelock の P2SH → 所有者署名付き支出 | DAA 条件と所有者 Schnorr を両方満たす | 署名鍵の保管・紛失は別途扱う | [Timelock](../../examples/06-security/timelock/contracts/timelock.sil) |
| Multisig Authorization・複数承認 | 2-of-3 ロック → 登録済みの異なる2署名 | 同一役割の重複を拒否 | 同一サーバー内の役割切り替えは分散鍵管理と異なる | [Multisig](../../examples/06-security/multisig/contracts/multisig.sil) |
| Timelock・早期支出防止 | 絶対 DAA は Timelock、相対 DAA は Vault Pending | Locktime または sequence の下限を支出時に強制 | 厳密な壁時計や期限上限には直接適用できない | [Timelock](../../examples/06-security/timelock/contracts/timelock.sil) · [Vault](../../examples/06-security/vault/contracts/vault.sil) |
| Conditional Payment・条件別支出 | Escrow 入力 → Release／Refund／Arbitration 出力 | 経路ごとに異なる役割署名 | 配送・品質をコンセンサスで判定しない | [Escrow](../../examples/02-payments/escrow/contracts/escrow.sil) |
| Fixed Destination・宛先の拘束 | Escrow → 登録 Seller または Buyer | Script が所定出力の支払先を比較 | 任意目的地承認には別のポリシーが必要 | [Escrow](../../examples/02-payments/escrow/contracts/escrow.sil) |
| Principal Preservation・資金減額防止 | 保護入力＋費用入力 → 同額の保護出力または固定先 | 預託・待機元本を減額しない | 通常送金費用を元本から引く要件には合わない | [Vault](../../examples/06-security/vault/contracts/vault.sil) |
| Separate Fee Input・元本と費用の分離 | 保護入力＋スポンサーの通常入力 → 元本＋釣銭 | 保護額が費用に吸収されない | スポンサー資金残高と競合を別に管理 | [Escrow builder](../../examples/02-payments/escrow/scripts/escrow.mjs) |
| Asset Conservation・増減防止 | Token 入力群 → 移転・分割・結合出力群 | 数量合計と正の数量 | Mint/Burn ポリシーは別 | [Token](../../examples/03-assets/token/contracts/fixed-supply.sil) |
| Unique Asset Identity・複製防止 | NFT genesis → 唯一の移転出力 | Covenant ID、単一後継、メタデータの継続 | 文字列名の一致では外部系譜を信頼できない | [NFT](../../examples/03-assets/nft/contracts/singleton.sil) |
| Single-use Right・引換の一回性 | Ticket → redeemed 後継 | 使用状態、所有者と Validator 認証 | イベントの現実世界での利用管理は別 | [Ticket](../../examples/03-assets/ticket/contracts/ticket.sil) |
| Atomic Settlement・片払い防止 | Token＋KAS 入力 → 相互の支払出力を一括生成 | 両方の資産移動を同じ取引に結合 | 他チェーンの原子的決済を保証しない | [Atomic Swap](../../examples/04-defi/atomic-swap/contracts/token.sil) |
| Partial Fill・注文の一部を約定 | 注文＋買手資金 → 購入分、支払、残注文 | 残量と同じ価格条件を検証 | 板全体の価格時間優先は別 | [Orderbook](../../examples/04-defi/orderbook/contracts/order.sil) |
| Shared State・整合した一つのプール | pool 入力＋取引者入力 → pool 後継 | Reserve の実額と計算結果を拘束 | 同一 pool の複数更新が競合する | [AMM](../../examples/04-defi/amm/contracts/pool.sil) |
| Independent State・干渉しない提案 | 提案 A は A の入力、B は B の入力を消費 | 投票履歴と Covenant ID は提案単位 | 違う状態でも手数料入力を共有すると競合する | [DAO builder](../../examples/05-governance/dao/scripts/dao.mjs) |
| Governance State・投票権管理 | 提案 → ビットマップと票数更新 | 登録鍵ごとに1票、可否確定後の更新禁止 | 人の一意性と Treasury 権限は別 | [DAO](../../examples/05-governance/dao/contracts/proposal.sil) |
| Replay Protection・古い操作の再送防止 | 消費済み outpoint を同じ入力として再利用 | 同一 UTXO を再消費できない | API の再試行、別提案・別ドメインの署名結合も要検証 | [Ticket](../../examples/03-assets/ticket/contracts/ticket.sil) |
| Recovery・異常時の退避 | Pending → 固定 Cold、Recovery 署名 | Cold 宛先と元本を維持 | 鍵紛失からの無条件回収は提供しない | [Vault](../../examples/06-security/vault/contracts/vault.sil) |
| Hash Commitment・変更検知 | NFT 後継に metadata hash を維持 | ハッシュの差し替えを拒否 | 原文の保管・取得可能性や真実性を保証しない | [NFT](../../examples/03-assets/nft/contracts/singleton.sil) |
