# Research Backlog

以下は研究課題です。実装時期や採用方式は未決定です。[未達項目](../known-limitations.md)

| 課題 | 既存成果と問題 | 必要な前提・検証方法 |
|---|---|---|
| Covenant Composability | 同一系譜の継承は確認、異種アプリ相互認証は未達 | 正規テンプレート・genesis・入出力を固定。別 ID と正規別 genesis で故障注入 |
| Native Asset Standard | 現在はサンプル専用の資産契約 | 発行と状態スキーマ、burn/transfer、ABI と indexer 表現を明文化し独立実装で確認 |
| Token Interoperability | Phase 19 で ExampleToken 同一系譜の通常移転と原子的決済を実証。専用 KET 間は別系譜 | 異種 Token の明示的な受入・出力保全、価格・数量整合性 |
| NFT Interoperability | Marketplace は専用 NFT | Phase 10 など異なる系譜の出品、取消、所有権継続、メタデータの検証 |
| Shared State Contention | 競合勝者は実測、負荷曲線は未測定 | 独立／共有入力を区別して再構築率、レイテンシ、検証者コストを測る |
| Storage Mass Optimization | 記録は主に集約 mass | 入出力と値の分布を固定したリプレイ。compute と storage の明示的な計測 |
| Deadline Enforcement | Crowdfunding は厳密な上限が未達 | バージョンで利用可能な条件を確認し、前後と競合を直接検証 |
| Permissionless Treasury | DAO の可決と否決のみ | 可決権消費、Covenant 系譜の相互照合、固定額支払いと残高維持 |
| Oracle | 現実のイベントはオフチェーン | 出典・署名、鮮度、故障時の挙動を固定し古い値／改変を試験 |
| Lending | Token と担保遷移が個別に存在 | 正規価格・過少担保・清算と優先順位、競合返済を検証 |
| Stablecoin | KAS とサンプル資産の交換のみ | 外部価値参照と担保・発行・償還ルール、危機時シナリオを検証 |
| Zero-Knowledge Proof | PQ 調査・Covenant サンプルは存在 | 対象 v2.1.0 の検証方式、公開入力の結合、異常 proof と費用を確認 |
| Post-Quantum Authentication | 標準署名ラボと BLAKE3 の VM 試験 | KAT、既知方式の Script、支出意図の拘束、使い捨て鍵状態と回復を検証 |

Phase 21 は相対 DAA、固定元本と固定返金先を検証しました。独立 Timelock UTXO による並列請求と、Channel によるオフチェーン更新は別の資金保管・解約・費用モデルとして比較する候補です。[Subscription](../phase-21-subscription-verification.md)

Phase 22 の対象固定型 Buy を起点に、別資産テンプレートの認証、買い部分約定の後継、価格改善の差額配分、公開注文検索を研究します。[方式比較](orderbook-composability.md)

Advanced AMM の次の研究項目は正規の LP 発行・移転・焼却を Pool の Reserve と結ぶ方法、共通 Token の条件付き委任、および複数 Pool と競合を含む mass 測定です。[設計比較](amm-liquidity.md)

Oracle の研究課題は厳密なオンチェーン鮮度、認証済みの独立レポート集約、分散 Publisher、独立 Attestation UTXO と回収です。Lending と Stablecoin の清算は価格停止・期限・乖離・認証条件に依存します。[設計](oracle-design.md)

Native Lending からの研究課題は、厳密な鮮度込みの市場清算、担保／債務の供給を検証した Mint/Burn、共通資産への委任、Pool の流動性不足時の順序、保険基金です。[設計](lending-design.md)

Native Stablecoin の次の研究項目は、分散型発行と供給の分割、厳密な期限、清算と余剰担保、一般償還、流動性不足・不良債権時の再資本化です。[設計](stablecoin-design.md)

DAO Treasury の次の課題は固定メンバーの変更、委任、予算の分割、多資産、失効や過剰承認に対する回収規則です。[設計](treasury-design.md)

- Native Social Recovery の Level 4–5。Guardian・閾値変更の遅延、旧認可の失効、独立端末の署名連携、監視・バックアップ・履歴再発見。[設計](recovery-design.md)

- Native Privacy の ZK Voting／Authentication。回路、正規 root・nullifier、challenge、実ノードの検証費用を計測する。[実現性](zk-verification-feasibility.md)

- Native Games の候補。Beacon／VRF の検証、状態チャネル、複数の Price Feed と対象 Round の失効処理を調査する。[Games 設計](games-design.md)

- Phase 32 に向け、固定長のエンコード、Merkle path、公開テストベクトル、live outpoint と元本の照合、回収フローを分けて再利用する。Native PQ、ZK のライフサイクルは研究項目。[認可設計](hash-based-authorization.md)
