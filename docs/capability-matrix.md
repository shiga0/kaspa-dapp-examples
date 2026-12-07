# Capability Matrix

V は実 Devnet の記録で動作を確認、L はアプリ・合成 UTXO・ローカル VM の確認、I はコードで使用するが当該能力を単独で検証していない、— は対象外または記録なしです。P2PK と Schnorr は通常の資金入力・受取を含みます。複数署名は Script が複数の役割を要求する場合を指し、単に別々の入力に署名する場合とは分けます。Hash Commitment は提案・メタデータ・イベントなど明示的なコミットメントです。状態継承は Covenant の後継出力を対象とします。Covenant は KIP-20 の binding を指します。CLTV は絶対 DAA 下限、CSV 欄は相対 Sequence と ageDaa の検証を含みます。Atomic Settlement は異なる資産または支払と資産移転が一つの取引で成立する場合を指します。Storage Mass は専用の分解測定がない場合 I としています。SDK が集約 mass を返すことと Storage Mass 単独の評価は区別します。

各行の実測・異常系証跡は[棚卸し](sample-inventory.md)へ。例えば PQ ラボの L は BLAKE3 プリミティブの VM 試験です。契約による支出の V を意味しません。

[支出条件と時間制約](#支出条件と時間制約) · [状態、費用、接続](#状態費用接続)

## 支出条件と時間制約

| サンプル | UTXO | P2PK | P2SH | Schnorr | 複数署名 | CLTV | CSV | Covenant |
|---|---|---|---|---|---|---|---|---|
| Node Connection | — | — | — | — | — | — | — | — |
| Wallet | — | — | — | — | — | — | — | — |
| Balance | V | — | — | — | — | — | — | — |
| UTXO Management | V | — | — | — | — | — | — | — |
| Transfer | V | V | — | V | — | — | — | — |
| Payment | V | V | — | V | — | — | — | — |
| Tipping | V | V | — | V | — | — | — | — |
| Micropayment | V | V | — | V | — | — | — | — |
| Faucet | V | V | — | V | — | — | — | — |
| Counter | V | V | V | V | — | — | — | V |
| Voting Level 1 | V | V | V | V | — | — | — | V |
| Timelock | V | V | V | V | — | V | — | — |
| Multisig | V | V | V | V | V | — | — | — |
| Vault | V | V | V | V | — | — | V | V |
| Native Subscription | V | V | V | V | — | — | V | V |
| Escrow | V | V | V | V | V | — | — | V |
| Crowdfunding | V | V | V | V | — | V | — | V |
| Native Token | V | V | V | V | — | — | — | V |
| Asset Composability | V | V | V | V | — | — | — | V |
| Native NFT | V | V | V | V | — | — | — | V |
| Native Ticket | V | V | V | V | V | — | — | V |
| NFT Marketplace | V | V | V | V | — | — | — | V |
| Native Atomic Swap | V | V | V | V | — | — | — | V |
| Native Orderbook | V | V | V | V | — | — | — | V |
| Native AMM | V | V | V | V | — | — | — | V |
| Native DAO | V | V | V | V | — | — | — | V |
| Post-Quantum Vault | — | — | — | — | — | — | — | — |

## 状態、費用、接続

| サンプル | Covenant ID | Genesis | Silverscript | 状態継承 | Transaction Introspection | Hash Commitment | Atomic Settlement | Storage Mass | Borsh wRPC | REST | Indexer |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Node Connection | — | — | — | — | — | — | — | — | V | — | — |
| Wallet | — | — | — | — | — | — | — | — | V | — | — |
| Balance | — | — | — | — | — | — | — | — | V | — | — |
| UTXO Management | — | — | — | — | — | — | — | — | V | — | — |
| Transfer | — | — | — | — | — | — | — | L | V | V | V |
| Payment | — | — | — | — | — | — | — | L | V | V | V |
| Tipping | — | — | — | — | — | — | — | L | V | V | V |
| Micropayment | — | — | — | — | — | — | — | L | V | V | V |
| Faucet | — | — | — | — | — | — | — | L | V | V | V |
| Counter | V | V | V | V | V | — | — | I | V | V | V |
| Voting Level 1 | V | V | V | V | V | — | — | I | V | V | V |
| Timelock | — | — | V | — | V | — | — | I | V | V | V |
| Multisig | — | — | V | — | — | — | — | I | V | V | V |
| Vault | V | V | V | V | V | — | — | I | V | V | V |
| Native Subscription | V | V | V | V | V | — | — | I | V | V | V |
| Escrow | V | V | V | — | V | — | — | I | V | V | V |
| Crowdfunding | V | V | V | V | V | — | — | I | V | V | V |
| Native Token | V | V | V | V | V | — | — | I | V | V | V |
| Native NFT | V | V | V | V | V | V | — | I | V | V | V |
| Native Ticket | V | V | V | V | V | V | — | I | V | V | V |
| NFT Marketplace | V | V | V | V | V | V | V | I | V | V | V |
| Native Atomic Swap | V | V | V | V | V | — | V | I | V | V | V |
| Asset Composability | V | V | V | V | V | — | V | I | V | V | V |
| Native Orderbook | V | V | V | V | V | — | V | I | V | V | V |
| Native AMM | V | V | V | V | V | — | V | I | V | V | V |
| Native DAO | V | V | V | V | V | V | — | I | V | V | V |
| Post-Quantum Vault | — | — | L | — | — | L | — | — | — | — | — |

Phase 19 行の証跡は[同一系譜の移転・決済](phase-19-asset-composability-verification.md)に記載しています。KCT の交換には資産所有者と資金提供者の2入力の署名が必要です。単一入力で複数役割に署名を要求する欄の「複数署名」とは区別しています。

Phase 20 の Payment、Tipping、Micropayment は通常 P2PK 送金を用います。アプリの請求・受取状態は Covenant 状態と区別します。[検証記録](phase-20-payment-suite-verification.md)

Phase 21 は Phase 20 の通常請求と、相対 DAA・固定支払先・固定返金先を持つ Covenant を区別します。[Phase 21 検証](phase-21-subscription-verification.md)

Phase 22 は Native Orderbook 行の機能に加え、KIP-20・入力 Script・outpoint を照合する別 Buy Covenant と同一取引で決済します。[検証記録](phase-22-advanced-orderbook-verification.md)

Phase 23 Advanced Native AMM は別 Covenant 上で価格手数料・固定 LP・全回収を扱います。任意 LP と共通資産は未実装です。[検証記録](phase-23-advanced-amm-verification.md)

Phase 24 はメッセージ署名、定足数承認、別 Covenant との同時消費による状態照合を扱います。厳密な鮮度は未達です。[検証](phase-24-oracle-verification.md)

Phase 25 は固定条件の融資成立・返済・担保追加・期限後処分と、認証 Oracle を同時消費する担保比率評価を扱います。[検証](phase-25-lending-verification.md)

Phase 26 は発行・焼却の累計、独立 Position、同一系譜の移転と返済、Oracle の同時消費を扱います。[検証](phase-26-stablecoin-verification.md)

Phase 27 は独立 Proposal、固定3人中2 YES、別 Treasury の条件付き KAS 支出、相対 DAA 待機と全額終了を扱います。[検証](phase-27-treasury-verification.md)

Phase 28 は単一 KAS Covenant の残額継承、2-of-3 Schnorr 署名と候補者の鍵保有証明、DAA 下限、Owner 取消と独立 Executor による鍵変更を扱います。[検証](phase-28-recovery-verification.md)

Phase 29 は SHA-256 の開示照合、CSV 下限、署名付き固定メンバー投票、Covenant の集計継承を扱います。[検証](phase-29-privacy-verification.md)

Phase 30 は 3×3 盤面の単一セル更新と勝敗、抽選の Commitment と決定論的な集計、Phase 24 Oracle の正規系譜に結び付く予測を扱います。[検証](phase-30-games-verification.md)

Phase 31 の SHA-256 と深度2 Merkle は実 Devnet で元本拘束を確認。Lamport はブラウザと縮小 VM、PQ は既存オフチェーン Lab、ZK は仕様調査。[暗号能力表](research/cryptographic-capability-matrix.md)
