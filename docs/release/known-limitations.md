# v0.1.0 RC の既知の制約

**未実装**は現行コード範囲、**未検証**は証跡の範囲、**研究**はコストや実現方式の評価が必要な範囲を示します。v2.1.0 で確認した条件に限定します。

| 対象 | 達成範囲と制約 |
|---|---|
| Asset Composability | 通常移転と同一系譜の原子的交換を実証。Orderbook／AMM／Marketplace で任意の既存資産を直接使う経路は未実装 |
| Crowdfunding Deadline | 返金可能になる下限は検証済み。返金前に期限後拠出そのものを拒否する厳密な上限は未達 |
| Generic Buy Order | 特定の売り outpoint、固定価格、全量の Bid を実証。独立した汎用 Buy、部分 Buy、価格改善は未実装 |
| Transferable LP Token | 固定2 LP の入出金と手数料を実証。LP 持分の第三者移転と共通 Token 対応は未実装 |
| Oracle Freshness | 署名・定足数・系譜を照合。現行方式の後継 DAA は観測時点の証明にならず、厳密なオンチェーン鮮度は未達 |
| Lending Liquidation | 満期後処分と Oracle 担保評価を実証。市場価格に連動した清算、共通プール、譲渡可能債務は未実装 |
| Stablecoin Liquidation | 発行、担保、焼却、担保回収を実証。市場清算・一般償還は未実装。ペッグは未検証 |
| Secret Voting Privacy | Commit 後、Reveal までは秘匿。Reveal 時に公開される。匿名性、強制耐性、ZK 認証は未実装 |
| Randomness Fairness | Commit-Reveal と精算を実証。選択的開示、不参加、Oracle 共謀を排除した公平性は保証されない |
| Native Lamport Signature | 短縮ローカル VM 例と実験。full-size の実 Devnet 支出、取引結合、鍵使い捨ては研究 |
| Native PQ Verification | ML-DSA/SLH-DSA はオフチェーン。v2.1.0 で専用 opcode を確認できず、ネイティブ支出と Hybrid Vault は研究 |
| Native ZK Verification | 実 Proof によるオンチェーン認可を実装していない。証明方式、予算、設定を研究 |
| Reorg Handling | 現時点の承認と UTXO を照合。reorg 後に履歴や UI 状態を自動復元する機能は未実装、深い再編成の回帰は未検証 |
| External Wallet Integration | サーバー内の一時鍵を利用。外部・ハードウェア Wallet との署名連携は未実装 |
| Generic Covenant ABI | 固定テンプレートの ABI を表示。任意の ABI で組み立て・状態復元は未実装 |
| Speedrun | 00〜02 を実装。03〜17 は教材案。人間の初学者試験と第三者向け認定は未検証・未実装 |

[個別フェーズの制約](../known-limitations.md) · [研究バックログ](../research/backlog.md) · [暗号能力表](../research/cryptographic-capability-matrix.md)
