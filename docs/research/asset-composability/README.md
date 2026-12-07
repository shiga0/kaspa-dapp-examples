# Native Asset Composability 調査

資産の同一性は `(network, genesis outpoint, Covenant ID, Script template)` の照合で扱います。KCT の Asset ID 表示は届出済み genesis の Covenant ID です。名前、symbol、decimals は表示メタデータです。正しい別 genesis は新規発行として成立できるので、KIP-20 の有効性確認に加え、信頼する genesis をアプリや利用者が固定します。[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0) · [Silverscript](https://github.com/kaspanet/silverscript/tree/v1.0.0)

## 契約と互換性

行は発行元、列はそのまま渡そうとする宛先機能です。**Compatible** は同一契約の記録済み経路です。**Incompatible** は現行の入力 Script・状態・系譜の想定が異なる組み合わせです。**Requires Adapter** は契約を変えず取引構造を調整する経路、**Requires Contract Redesign** は権限や後継の変更が必要な経路、**Unverified** は既存の試験に根拠がない経路を指します。対角線を除く表の判断は主にソースからです。

| 発行元 ↓ / 利用先 → | Token Transfer | Swap | Orderbook | AMM | NFT Transfer | Marketplace | Ticket |
|---|---|---|---|---|---|---|---|
| Native Token | Compatible | Requires Adapter¹ | Requires Contract Redesign | Requires Contract Redesign | Incompatible | Incompatible | Incompatible |
| Swap Token | Incompatible | Compatible | Incompatible | Incompatible | Incompatible | Incompatible | Incompatible |
| Orderbook Token | Incompatible | Incompatible | Compatible | Incompatible | Incompatible | Incompatible | Incompatible |
| AMM Token | Incompatible | Incompatible | Incompatible | Compatible | Incompatible | Incompatible | Incompatible |
| Native NFT | Incompatible | Unverified | Incompatible | Incompatible | Compatible | Requires Contract Redesign | Incompatible |
| Marketplace NFT | Incompatible | Unverified | Incompatible | Incompatible | Incompatible | Compatible | Incompatible |
| Native Ticket | Incompatible | Unverified | Incompatible | Incompatible | Incompatible | Requires Contract Redesign | Compatible |

¹ Phase 19 の決済アダプターの対象です。Phase 13 の Swap サンプルの入力 ABI は専用 `SwapToken` を前提としています。

| 契約 | genesis と状態 | 認可・保全 | 取引形状／費用入力 |
|---|---|---|---|
| ExampleToken | Covenant ID、数量、所有鍵 | 各所有者署名、1,000 上限、移転・分割・結合で合計保存 | 最大2の同系譜入力／後継、追加 KAS 入出力を各1、carrier は各1 KAS |
| ExampleNft | 単一 NFT、所有鍵、metadata hash | 所有者署名、同系譜の単一後継 | NFT 入力＋費用、NFT 後継＋釣り銭 |
| AdmissionTicket | イベント、metadata、owner、validator、used | 移転は所有鍵、引換は所有者と validator、引換状態を維持 | Ticket と費用入力、後継と釣り銭 |
| MarketNft | Marketplace 専用 genesis、所有鍵、metadata、価格 | Listing と通常状態、固定対価と購入・取消の制約 | NFT と KAS 入力。購入時 NFT、Seller 支払い、釣り銭 |
| SwapToken | KET・KEU の別 genesis、数量・所有鍵 | 各所有者署名と同一系譜の数量制約 | Token と別 Token／KAS を同一取引。費用は通常入力 |
| BookToken | 注文／通常状態、数量・所有鍵・価格 | 注文時は所有者署名、約定では価格・残量・固定支払い先 | 買手 KAS と注文入力、購入分・残注文・売手支払・釣り銭 |
| NativePool | 同一系譜で循環状態と Pool 状態を表現 | 価格、min out、数量保存、Reserve 実額 | Pool＋売買資金／Token、後継 Pool と対応出力、外部費用 |
| Proposal | DAO ID と提案コミットメント、票数と bitmap | 固定公開鍵、一提案につき各鍵1票 | 提案状態とスポンサー入力。Token 保有による権利は未実装 |

比較できるのは既存の集約 mass と手数料までです。Storage Mass の内訳は各測定に明記された範囲で扱います。入力・出力の形、KAS 金額、witness が違う取引の数値を契約の性能順位として扱いません。[既存資料](../../asset-composability.md) · [計測一覧](../../performance/README.md)

## 他チェーンのモデル

- Ethereum ERC-20 はコントラクト内の残高と `transfer`、`approve`、`transferFrom` を標準化し、Allowance が代理支出の上限です。ERC-721 は individual token ID と承認・operator、ERC-1155 は複数種別と一括移転を扱います。アプリは共通インターフェイスを呼び出して組み合わせます。[ERC-20](https://eips.ethereum.org/EIPS/eip-20) · [ERC-721](https://eips.ethereum.org/EIPS/eip-721) · [ERC-1155](https://eips.ethereum.org/EIPS/eip-1155)
- Solana は token program が Mint と Token Account を管理し、owner・delegate 等の権限に従って命令を実行します。Token-2022 は拡張があり、Program 間連携では対象プログラムと勘定・拡張の確認が必要です。[Solana Tokens](https://solana.com/docs/tokens) · [Token Extensions](https://solana.com/docs/tokens/extensions)
- Bitcoin の UTXO/Script は UTXO の消費を強制します。Ordinals のような資産識別は特定の追跡規則を indexer が評価します。追跡規則と UTXO 支出検証の保証を区別します。[Bitcoin Developer Guide](https://developer.bitcoin.org/devguide/transactions.html) · [Ordinals Handbook](https://docs.ordinals.com/)
- Kaspa の KIP-20 は genesis と継承の Covenant ID を検証します。数量、権限、状態テンプレートは Script が決めます。公開済みの KCC-20 reference は KCC-1／KCC-2 に沿う共通資産、状態の検査と共支出の規約を提示しています。Phase 19 の ExampleToken/KCT はその規約を実装・試験したものではありません。[KCC conventions](https://docs.kaspa.org/programmability/kccs) · [KCC-20 と reference implementation](https://docs.kaspa.org/programmability/kccs/kcc20)

[アーキテクチャ比較](architecture.md) · [脅威と信頼境界](security-model.md) · [Phase 19 の検証](../../phase-19-asset-composability-verification.md)
