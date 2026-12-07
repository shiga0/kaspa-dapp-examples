# Asset Composability

名前、表示用メタデータ、数量の一致だけでは同じ資産と判定できません。各契約の P2SH テンプレート、Covenant ID、正規 genesis の outpoint と、許可された状態遷移を個別に照合します。[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)

| サンプル | 利用する契約 | 同一系譜内で確認 | サンプル横断の境界 |
|---|---|---|---|
| Native Token | [固定供給 Token](../examples/03-assets/token/contracts/fixed-supply.sil) | genesis、移転、分割、結合、数量保存 | Swap・Orderbook・AMM の KET とは別 genesis と Script |
| Native NFT | [単一 NFT](../examples/03-assets/nft/contracts/singleton.sil) | 単一状態の所有者移転、メタデータ・ID 継続 | Marketplace の listing 状態に直接移す経路は未確認 |
| Ticket | [AdmissionTicket](../examples/03-assets/ticket/contracts/ticket.sil) | 同じイベントと NFT 系譜で譲渡、署名による一度の引換 | Marketplace NFT としての入出庫は未確認 |
| Marketplace | [MarketNft](../examples/03-assets/marketplace/contracts/listing.sil) | 専用 NFT の発行→出品→購入または取消、元本・ID 継続 | Phase 10 の既存 NFT を受け付ける変換契約なし |
| Atomic Swap | [SwapToken](../examples/04-defi/atomic-swap/contracts/token.sil) | 同一取引で専用 KET と KAS、または KET と KEU を原子的に決済 | Phase 9 Token の支出条件や別チェーン資産は未確認 |
| Orderbook | [BookToken](../examples/04-defi/orderbook/contracts/order.sil) | 専用 KET の注文・部分約定・残量・取消 | Phase 9 や Swap の系譜は受入実証なし |
| AMM | [NativePool](../examples/04-defi/amm/contracts/pool.sil) | 専用 KET の pool と circulating 状態、Reserve の実 KAS と数量の拘束 | 別 Token 系譜との互換、LP Token、外部送金先への一般化は未確認 |
| DAO | [Proposal](../examples/05-governance/dao/contracts/proposal.sil) | 提案単位の Covenant と公開鍵による投票 | Token 加重、Treasury 資産を支出する相互連携は未実装 |

## Phase 19 の追加経路

ExampleToken をそのまま用いる KCT の一つの genesis に対し、通常移転と取引単位の原子的交換を組み合わせました。Phase 13 の SwapToken と接続するのではなく、既存 ExampleToken の所有者認証と追加 KAS 出力を活用します。Orderbook や Marketplace の委任条件と AMM の Pool 遷移を ExampleToken に追加していません。[詳細な互換性マトリクス](research/asset-composability/README.md) · [検証記録](phase-19-asset-composability-verification.md)

## コンセンサスとアプリの責務

KIP-20 の genesis 検査は、出力に宣言された ID と authorizing input・対象出力から算出した ID の整合性を確認します。第三者が別の正当な genesis を作ることは可能で、利用者が信頼する発行元・シリーズの認証は別です。契約が後継テンプレート、数量、ID、出力先を制約し、アプリは選択対象の Script、Covenant ID、outpoint と承認を読み合わせます。実ノードで偽 ID や不正増量を拒否したケースと、正当な別 genesis を混ぜるケースは個別です。後者を未試験とした AMM・Orderbook の記録を共通保証として扱いません。[Token 検証](phase-9-token-verification.md) · [Orderbook 検証](phase-14-orderbook-verification.md) · [AMM 検証](phase-15-amm-verification.md)

Phase 22 は既存 BookToken と新規 Bid の共支出を確認しました。対象売りの Script と ID を固定し、BookToken の状態後継をそのまま使います。ExampleToken/KCT の再利用は未達です。[注文間連携の設計](research/orderbook-composability.md)

Phase 23 は専用 `AdvancedPool` に固定 LP の状態を加え、回収する KET の Covenant ID を維持します。Phase 19 の KCT と Phase 15 の KET には各々の genesis と支出条件があります。[設計比較](research/amm-liquidity.md)

Phase 25 の KUSD-DEMO は専用 genesis を使い、貸付資産の署名と数量を維持しながら Loan 入力・担保返却・独立の手数料入力を許します。Phase 19 の ExampleToken には入出力数の制約があり、今回の返済形へ直接接続していません。[設計](research/lending-design.md)

KUSD-LAB の直接互換は同一 genesis の移転・分割・結合・返済です。Phase 25 KUSD-DEMO は別系譜で、Swap・Orderbook・AMM などの接続は未実施です。[設計](research/stablecoin-design.md)
