# 共通資産と決済アーキテクチャ

| 方式 | 資産と権限 | 取引・費用・競合 | 評価 |
|---|---|---|---|
| A 共通 Asset Covenant | ID、テンプレート、所有者、数量保存を共通化。DApp ごとに正規 genesis を選ぶ | UTXO ごとに並列。共通状態と ABI を維持し、取引の入力・出力制約を各 DApp が満たす | Phase 9 契約の再利用を採用。権限委任やアップグレードは含まない |
| B Asset / Application Covenant 分離 | 相互照合できる共通状態、template hash、認可された共支出が必要 | 決済・注文の追加入力と出力、署名や witness に応じて費用が増える | KCC-1／2／20 を候補にする。正規 genesis の悪用・代替テンプレートを検証してから採用 |
| C 複数状態を同じ契約に内蔵 | Owned/Listed/Escrowed/Pooled ごとに全経路を自契約で管理 | 一つの資産出力への競合。共通 Script と ABI が大きくなりやすい | 専用 Orderbook/AMM で実例あり。新規アプリを追加するたびに貨幣契約変更や移行のリスク |
| D Atomic Multi-input | 普通の所有者署名を維持。両当事者が同一取引を承認 | KCT と KAS 入力を同一取引で消費。固定出力数と外部費用に対応 | Phase 19 採用。追加 Script や別 Token が不要。Permissionless な継続注文ではない |
| E 委任・条件付き経路 | 価格・宛先・数量・期限・取消と系譜を Script に拘束する必要 | 承認済み注文に対する買い手と取消の競合。回収の状態遷移が必要 | 共通 ExampleToken に委任入口なし。再署名なしの部分約定や AMM に進むには契約や共支出ポリシーの検証が必要 |
| F Wrapped Asset | 元の資産と別表示を対応付け、二重発行を防いで redeem | ロック・発行・償還の追加取引。担保と共有状態が必要 | 元の KCT そのものの再利用とは別。未実装 |

## 選択した取引形状

```text
Input 0  Bob の 100 KCT + 1 KAS carrier    → Output 0  Carol の 100 KCT + 1 KAS carrier
Input 1  Carol の 2.08 KAS                → Output 1  Bob へ 2 KAS
                                          → Fee       0.08 KAS
```

Phase 9 `ExampleToken` の `move` は、所有者署名、Covenant ID と状態テンプレートの継承、Token 数量、token 入出力の carrier 各1 KAS、追加の KAS 入出力を各1つとすることを強制します。そのため売り手支払いと買い手釣り銭を別出力として追加できません。Carol が合計額ちょうどの通常 UTXO を選び、Bob と Carol はともに Sighash All で同じ取引を署名します。固定額が手数料見積りを下回る場合は送信を拒否します。代金の2 KAS はアプリで組み立てた取引に対して両者が署名した条件です。資産契約の一般的な売り注文価格ではありません。

Orderbook は所有者再署名なしの約定、残注文、取消を支出条件として持つ必要があり、現行 Phase 9 契約には入口がありません。AMM は同じ資産の Pool 継承、KAS 量、価格、LP 持分と流動性回収を拘束する設計が必要です。NFT の通常移転にも同様の双方署名型決済を検討できますが、Phase 12 Marketplace の状態や権限へ直接移行する実証はありません。[KCC-20](https://docs.kaspa.org/programmability/kccs/kcc20) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)
