# Known Limitations

| 未達領域 | 現在の根拠と制約 | 仮説・解決候補・必要な追加検証 |
|---|---|---|
| Crowdfunding の厳密な募集上限／期限後 Contribution vs Refund | CLTV/CSV の下限は使用可能。実装は最初の返金以降の拠出を禁じる。期限到達と返金が同時には成立しない | 高さの上限を拘束する方法と状態分離を検討。期限過ぎ・返金前、別の wRPC から拠出と返金の順序を検証。[検証](phase-8-crowdfunding-verification.md) · [v2.1.0 Opcode](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs) |
| Orderbook の Buy Order、Cross-order Matching、Price-Time Priority、注文検索 | 専用 Token の sell を検証。買い注文の KAS と別資産の系譜、板全体の順序は現行 Script が保証しない。表示はセッションの注文履歴に依存 | 正規の売買両 genesis、資産と価格の拘束、複数注文の順序・妨害を検証。検索用インデックスは約定ルールから分離。[検証](phase-14-orderbook-verification.md) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) |
| AMM の LP ユニバースと通常資産との接続 | Phase 23 は別 Pool を用い、固定 2 LP の持分を状態に保持。回収には別の KAS 入力と LP 鍵が必要。Phase 15 の Pool は流動性回収経路を持たない | 正規の LP 発行・譲渡・焼却と、共通 Token の認証された委任を検証。[Phase 23](phase-23-advanced-amm-verification.md) |
| DAO の Treasury、Proposal Execution、安全な Covenant 連携、Execution Timelock | 固定メンバー投票は動作。正規可決提案と Treasury 残高にまたがる支出は未実装 | 正規 genesis の相互照合、可決状態の一回消費、固定支払額と残高、相対 DAA 下限を合成取引と実ノードで確認。[検証](phase-16-dao-verification.md) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) |
| PQ Vault の公式 KAT、On-chain Authentication、Transaction Binding、Key Rotation、Recovery、Hybrid | オフチェーン標準署名とローカル BLAKE3 のみ。ML-DSA／SLH-DSA 専用 opcode を v2.1.0 で確認できず、KOC の公開値は上流 VM 測定 | 公式ベクトルとの照合、既知方式の Script 移植と取引結合、永続的な鍵の一回性、資金を迂回させない Recovery とハイブリッドの拒否試験。[検証](phase-17-post-quantum-vault-verification.md) · [研究](research/post-quantum-cryptography.md) |

Phase 19 で既存 ExampleToken の通常移転と固定額の原子的決済を追加しました。再署名不要の注文、LP の回収、既存 NFT の出品は未達です。価格拘束を持つ委任や共支出規約の評価が必要です。[調査と互換性マトリクス](research/asset-composability/README.md)

未達の行は現在のリポジトリと検証条件の範囲を示します。資産契約の互換性は[別表](asset-composability.md)、研究候補は[Research Backlog](research/backlog.md)に記載しています。

Payment Suite は通常 P2PK と一時セッションで請求を管理します。公式 Payment URI の互換、複数入金の合算、永続会計、Batch、Native Token Payment は未提供です。少額の SDK 構築結果は入力・出力条件に依存します。[Phase 20](phase-20-payment-suite-verification.md)

Subscription は1期ずつの相対 DAA 支払いと即時解約を採用しました。厳密な実時間上限、遅延分の一括精算、独立 UTXO スケジュール、チャネル、サービス提供の証明は対象外です。[設計](../examples/02-payments/subscription/README.md)

Phase 22 は売り UTXO を固定した全量原子的マッチと Buy の取消を追加しました。独立した汎用 Buy、買い部分約定、価格改善、ネットワーク全体の検索・優先順位、共通資産は未達です。[検証](phase-22-advanced-orderbook-verification.md)

Native Oracle は署名、Covenant ID、テンプレートと価格閾値を検証します。実市場の正確性と厳密なオンチェーン鮮度は未達です。後継 UTXO の DAA は元の観測 DAA として使えません。[設計](research/oracle-design.md)

Native Lending の Oracle 連携は担保評価です。市場価格による清算、期限時刻の上限、移転可能な債務、共通 Pool は未実装です。[設計](research/lending-design.md)

KUSD-LAB は模擬価格に基づく制御付き発行です。Oracle の厳密な鮮度、市場価格による清算、保有者一般の償還、ペッグの安定性は検証範囲外です。[経済設計](research/stablecoin-economics.md)

DAO Treasury は固定メンバーと KAS 専用です。承認時の残高予約・任意参加・多資産は未実装です。期限は相対下限で、DAA は実時間と区別します。[設計](research/treasury-design.md)

Native Social Recovery は固定 Guardian に限定されます。Active の Owner 鍵漏洩、2人の共謀、成熟後の取消競合、セッション失効による鍵消失に注意が必要です。[設計](research/recovery-design.md)

Phase 29 の投票内容は開示時に公開されます。匿名性、強制耐性、厳密な期限上限、ZK 投票・認証は未実装です。全員開示に依存し、不参加時は遅延付き返金を使います。[設計](research/privacy-design.md)

Native Games は非換金の学習用結果のみ。Dice・Lottery は Selective Reveal、Tic-Tac-Toe は Timeout と Move の競合、Prediction は mock Oracle の共謀・可用性に依存します。Phase 29 初回試行の通常 UTXO 12 KAS は未回収です。[設計](research/games-design.md) · [Phase 29 資金記録](phase-29-privacy-verification.md)

Phase 31 の Merkle・Preimage は公開され、Owner の Schnorr に依存する。full-size Native Lamport、Native PQ Vault、実 Proof による ZK 認可は未達。[検証](phase-31-cryptography-verification.md)

Scaffold Kaspa の Prototype は Counter と Relative Timelock の固定テンプレートのみ。任意の Script・外部 Wallet・複数入力の資金集約・reorg 時の履歴再構築は未対応。[検証](phase-32-scaffold-verification.md)

## Phase 33 Speedrun Kaspa

課題は 00〜02 のみ利用可能です。ローカル進捗は自習用で、署名済みの第三者認定はありません。資金保持中の reset や自動再送は提供しません。ローカル Docker Desktop と既存 Devnet が前提で、新規利用者による手動試験は未実施です。[検証](phase-33-speedrun-verification.md)
