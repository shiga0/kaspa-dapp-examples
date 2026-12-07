# UTXO Concurrency

BlockDAG の処理能力と、同じ outpoint を二度消費できない制約は別です。別状態なら同時に有効になり得ますが、通常の手数料入力を共有する場合も競合します。独立クライアント試験の記録から TPS は算出していません。

| サンプル | 競合の範囲 | 確認したこと／再開 |
|---|---|---|
| Counter / Voting Level 1 | インスタンスごとに単一状態入力 | 旧状態の消費／拒否と順次遷移。Voting は同一 wRPC 接続からの並行送信で競合を確認。Counter・Voting の独立接続試験は別途必要 |
| Native Token | 保有 UTXO 単位。結合では複数入力 | 独立した出力の分割／結合。消費済み入力は選択不可。独立接続での競合試験は記録なし |
| Ticket | Ticket ごとの未使用状態 | 引換競合で片側のみ。別 Ticket は別 outpoint |
| Marketplace | Listing 単位 | 同一 Listing の買い手が競合。取消も同じ資産の支出経路 |
| Atomic Swap | 同じ売り手 Token または買い手の資金入力 | 競合の勝者のみ承認。署名済みドラフトを別の入力に流用せず再構築 |
| Orderbook | 注文ごと。部分約定で残注文を作成 | 同じ注文の買い手同士／取消との競合。異なる注文は独立した入力を持てる |
| AMM | 同一 pool が両方向交換で共有 | 別のスポンサーと受取先で並列送信し片側だけ承認。新しい Reserve から quote を再計算 |
| DAO | 提案単位。各提案で全員が同じ状態 UTXO を更新 | 同一メンバーと異なるメンバーの両方で競合。後者は敗者の票を最新状態から再構築して承認 |

既知 TXID の **retry** は照会の再試行です。競合で旧入力が明確に消費された後の **rebuild** は新しい条件・費用・署名を取る操作です。不明な送信結果で再送・再入金を自動実行すると二重操作につながります。[検証基盤](verification-framework.md) · [各サンプルの実測](sample-inventory.md)

Phase 22 の Match は売りと指定 Bid の2 outpoint を消費します。一方が消費されると同じ Match を再実行できません。売りのみが消費されたら残る Buy を取消せます。Phase 22 の独立 wRPC 競合は未実施で、Phase 14 が実施した売りの競合試験と区別しています。[Phase 22](phase-22-advanced-orderbook-verification.md)

Advanced AMM の追加・回収も Swap と同じ Pool outpoint を消費します。アプリは古い outpoint を拒否します。ノード側の競合でどちらかを失った場合は、承認済みの最新状態から見積もり・署名を作り直します。[検証記録](phase-23-advanced-amm-verification.md)

Oracle の更新と Consumer は同じ Feed outpoint を消費します。決済が同じ状態を再生成するため、複数 Consumer が同じラウンドを順番に利用できます。[検証](phase-24-oracle-verification.md)

Native Lending の返済と期限後処分は同一 Loan UTXO と競合し、Oracle 担保評価は Feed と Loan の両方を消費します。異なる Loan でもスポンサーが同じ KAS 入力を使う場合は競合します。[検証](phase-25-lending-verification.md)

KUSD-LAB の発行・焼却は共通 Authority と競合し、発行はさらに Oracle 更新と競合します。担保追加と通常の Token 移転は独立 UTXO で処理します。[検証](phase-26-stablecoin-verification.md)

DAO Treasury の入金と Proposal 実行は同じ Treasury を消費します。Phase 26 の Authority と同様に資金状態の更新は競合します。独立 Proposal は別の投票入力を持ちます。[検証](phase-27-treasury-verification.md)

Recovery の支払いと Request は同じ Active UTXO、Cancel と Finalize は同じ Pending UTXO を消費します。両者が有効になっても合意が選ぶのは一方です。承認済み後継を照合し、古いドラフトの承認を引き継がずに作り直します。[検証](phase-28-recovery-verification.md)

Secret Voting は Commit・Open・Reveal・Finalize が単一の状態 UTXO を消費します。独立 Commit-Reveal は別 UTXO で実施できます。いずれも同一スポンサー入力を同時に消費すると競合します。[設計](research/privacy-design.md)

Native Games の Move・Cancel・Timeout、登録、開示は同じ状態 UTXO を消費します。Prediction の Seal と Resolve はゲームと Oracle の2入力を消費し、それぞれの後継を維持します。銘柄やゲームが別でも手数料入力の共有で競合しえます。[検証](phase-30-games-verification.md)
