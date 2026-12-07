# 担保型 Token と価格安定性

KUSD-LAB は会計上 1 USD を目標単位とする Devnet 資産。担保比率のチェックは貸借状態が所定条件を満たしたことを示す。市場価格・流動性・償還可能性は独立した条件。価格形成には外部市場、取引の厚み、価格が外れたときに裁定を実行できる仕組み、手数料とレイテンシが関係する。本例には市場価格や法定通貨との交換経路がない。

| 経済機能 | 比較と研究課題 |
|---|---|
| 発行・焼却インセンティブ | 発行金利・手数料・償還費用を変更すれば供給の機会費用が変わる。現在は金利なしで元本と供給を照合する |
| Borrower の回収 | 自身の債務を焼却して拘束担保を回収する。全一般保有者の償還権は、独立した担保選択・債務消却・残余配分規則が必要 |
| 償還と価格裁定 | 市場価格が目標を下回るとき、保有者による担保償還が価格差を縮める可能性がある。資産価格、償還遅延、費用、流動性不足で裁定が機能しないことがある |
| 清算と報酬 | 担保を移転するには正規価格と鮮度、債務の消却、報酬上限、余剰返却を一体で強制する。現在は125%の参考比率だけを計算する |
| 不良債権 | 債務3 USDに対し担保2 USDなら、手数料前に1 USD相当不足する。消却できない Token、価格急変、Oracle停止、購入者不在で損失が拡大する |
| 保険・再資本化 | 誰が拠出し、どの不足を補い、費用・優先度をどう決めるかが必要。保険不足、デペッグ時の停止条件、ガバナンスによる乱用への対応が別途必要 |

Sky の Vat は内部債務・担保を記録し、清算モジュールは担保売却で引き継いだ債務を精算する。Liquity V2 の BOLD は Stability Pools と償還経路を持つ。これらは経済上の仕組みを比較するための稼働プロトコルであり、KUSD-LAB の動作範囲は KAS の担保、発行・消却、借り手の回収。AMM の Spot Price は安全な外部 Oracle として使用しない。[Sky Vat](https://developers.skyeco.com/protocol/core/vat/) · [Sky Collateral Liquidation](https://developers.skyeco.com/protocol/vaults/collateral-liquidation/) · [Liquity V2 償還](https://docs.liquity.org/v2-faq/redemptions-and-delegation) · [Liquity V2 清算](https://docs.liquity.org/v2-faq/borrowing-and-liquidations)
