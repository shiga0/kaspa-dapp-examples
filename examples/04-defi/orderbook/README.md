# Native Orderbook

ローカル Kaspa Devnet v2.1.0 の KET/KAS 固定価格売り板です。1,000 KETを発行し、Issuer、Alice、Bob、Carol、Dave を1アプリセッション内の独立した一時鍵で操作します。[操作ガイド](USAGE.md) · [検証記録](../../../docs/phase-14-orderbook-verification.md)

## 方式と互換性

| 方式 | 注文条件、取消、並列性 |
|---|---|
| A 独立 Order UTXO | 各注文が個別の outpoint を持ち、Script で決済・取消を検証できる。既存テンプレートに出品経路がなければ専用 Token が必要。同一注文は競合し、別注文は同じ状態を消費しない |
| B 共有 Orderbook State | 一つの UTXO に索引を置ける。全注文の更新が同じ入力を争い、状態サイズと mass も増える |
| C 署名済みオフチェーン注文 | オンチェーン資産のロックを省ける場合がある。署名が拘束する入出力、期限、取消、残高を別々に検証する必要がある |
| D ハイブリッド（採用） | 個別 Order UTXO とアプリでの発見・表示を併用。注文の条件は Script、検索はアプリ。Indexer は承認照合に使用 |

Phase 9 の Token は取引全体の入出力の形を固定します。Phase 13 の Swap Token には数量保存と所有者承認がありますが、オフラインの Maker に代わって約定する経路がありません。Phase 14 は新しい KET genesis と、保有・出品・部分約定を同一テンプレートで扱う契約を使います。既存の Token と ID の互換性はありません。将来の独立注文契約では、共通 ABI、所有権の委譲と復帰、複数契約間のテンプレート認証が課題です。

RossKU/kob は KCC-20 の個別 Order UTXO、買い・売り・マッチング、専用 Indexer/Executor を備えたレビュー中の参考実装です。公開ドキュメントでは Testnet-10 を案内し、ISC ライセンス、Rusty Kaspa v2.1.0 固定、vendored Silverscript v1.0.0 を確認しました。このサンプルは公開設計を比較し、既存Devnet と現在の Python/WASM SDK 2.1.0 で独自契約を使います。[KOB README とライセンス](https://github.com/RossKU/kob) · [KOB 依存関係](https://raw.githubusercontent.com/RossKU/kob/master/Cargo.toml)

## 売り注文

価格は1 KETあたり1 sompi〜100 KASの整数、数量は1〜1,000整数単位です。分母は1 KET、最低単価刻みは1 sompiです。支払額は `約定数量 × 単価` の整数積で、端数丸めはありません。最大積は10兆 sompi で、符号付き64ビットに収まります。Script の単価下限とは別に、ノードの少額出力ポリシーと Storage Mass の上限も適用されます。

- Seller は自分の Token UTXO に署名して出品します。Order ID は最初の出品 outpoint、Token ID は KIP-20 genesis 由来です。注文履歴上の ID は部分約定後も維持し、現行 outpoint を別に表示します。
- 約定は注文入力と買い手の通常 KAS 入力を使います。出力0が買い手の Token、部分約定時は出力1が Maker の残注文、その次の出力が Maker の P2PK アドレスへの正確な代金です。残注文は同じ ID・単価・所有者を維持し、数量は元の残数量から今回の分を引いた値です。買い手署名が取引全体を保護し、Maker の再署名は不要です。
- 取消には現行 Maker の署名が必要で、残 Token が同じ Maker に戻ります。約定と取消は同じ outpoint を争い、古い出力は再利用できません。
- Token・注文出力は各1 KASを保持します。部分約定時の追加担保1 KASとネットワーク手数料は別入力から供給し、お釣りは支払者へ戻します。運営手数料はありません。量と代金、Storage Mass、手数料を別々に扱います。

注文板は現在のセッションで把握した承認済み出力と wRPC を照合します。価格順の表示はクライアント処理です。ネットワーク全体の注文発見、価格・時間優先、MEV・フロントラン防止は保証しません。注文スパムには通常の取引費用と担保が掛かります。

買い注文は KAS ロックが起点となり、正規の Token ID から Maker 宛ての Token を検証する相互条件が必要です。今回は買い注文と交差注文のマッチングは対象外です。売り注文の部分約定は、買い板や最良気配の強制とは独立しています。

中央集権型取引所では運営者が台帳・注文順序・資産管理を持ちます。Ethereum の Orderbook DEX はコントラクトアカウントやオフチェーン注文を利用できます。このサンプルは共有台帳に頼らず、個別 UTXO と同一取引で支払いと後継を検査します。Phase 13 Atomic Swap は交換時に双方が署名しました。ここでは Maker の出品署名後に第三者が約定を送信できます。AMM のプール曲線や価格改善分の配分は扱いません。

[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [KIP-9 Storage Mass](https://github.com/kaspanet/kips/blob/master/kip-0009.md)

## Phase 22 Targeted Buy Order

選択した売り outpoint の残数量全体を、同じ単価で購入する独立した KAS Covenant を追加しました。既存の売りと同時に消費し、KET の移転と対価を同じ取引で成立させます。買い注文は対価＋1.1 KASをロックし、マッチで買い手へ1 KASを戻し0.1 KASを費用に使います。取消には買い手の署名と別の費用入力が必要で、ロック全額を返します。

売りの部分約定は従来どおりです。対象の売りが消費された買い注文は stale となり、取消で回収できます。独立した汎用 Buy、Buy の部分約定、価格改善、ExampleToken の直接取引は未実装です。[設計比較](../../../docs/research/orderbook-composability.md) · [Phase 22 検証](../../../docs/phase-22-advanced-orderbook-verification.md)
