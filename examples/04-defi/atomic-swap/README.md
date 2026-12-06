# Native Atomic Swap

Kaspa Devnet v2.1.0 上の双方署名による交換です。Kaspa Example Token（KET）と Kaspa Example USD（KEU）は独立した genesis からそれぞれ1,000整数単位を発行します。KEU は試験用の架空資産で、ドル建ての価格連動・担保・償還はありません。Issuer、Alice、Bob、Carol の独立した一時鍵を同じアプリでシミュレートします。[操作ガイド](USAGE.md) · [検証記録](../../../docs/phase-13-atomic-swap-verification.md)

| 方式 | 検証・互換性・運用 |
|---|---|
| A 双方署名の直接交換（採用） | 双方が同じ SIGHASH ALL の取引を署名。状態をロックせず、承認済み入力が消費されると古い提案は使えなくなる。Maker の署名が必要。常設注文や検索は別実装 |
| B 交換状態を持つ Token Covenant | 価格と受取先を Script にコミットでき、買い手だけでの約定や Maker 署名による取消を設計できる。新テンプレート、注文作成・決済の費用と追加監査が必要。将来の候補 |
| C 独立 Swap Covenant | 同時消費・テンプレート照合を双方で強制する設計が必要。Phase 9 は同じテンプレートへの継承と取引全体の形を固定。既存資産をそのまま別契約へ移せることは確認していない |

Phase 9 の契約は、各 Token 遷移で取引全体の入力・出力数と Token の位置を制約します。このサンプルでは価格支払いとお釣り、別の Covenant ID グループを一取引に含めるため、交換に対応した新しい Token テンプレートで別々に発行します。Phase 9 の UTXO はそのままです。

KIP-20 の genesis ID を Token ID に使います。Script は各 ID につき Token 入力を1件に限定し、権限付き出力だけを検査します。全額移転では後継1件、分配では後継2件を許可し、元の数量・所有者・子出力の ID と1 KAS を検査します。別 ID は同じ取引に共存できます。KET と KEU を合算して数量保存を評価することはありません。Token UTXO の結合や供給の追加発行は対象外です。

Alice は自分の Token 入力を署名します。Bob は自分の通常 KAS 入力と、Token/Token の場合は KEU 入力も署名します。KAS 支払いと交換比率は、プレビューで確認する取引内容および双方の SIGHASH ALL によって保護されます。Token Script は数量・所有権・Covenant ID を強制します。アトミック性は入力がまとめて消費されることを保証します。価格の公正さは参加者が判断します。REST と wRPC は承認・既知の UTXO 照合に使います。注文発見や Permissionless Offer は今回実装していません。

Token 出力ごとにサンプル設計値の1 KASを保持します。分配で増えた出力は別 KAS 入力から1 KASを補い、交換では既存 Token の KAS が後継に移ります。購入額と通常 KAS のお釣り、ネットワーク手数料を区別します。SDK の mass と手数料を UI で確認できます。運営手数料はありません。最終 Token UTXO の1 KASは契約に保持され、通常 KAS の返却対象外です。

Ethereum の ERC-20 Swap はコントラクトアドレスとアカウント残高、allowance などで交換を組み立てます。この Kaspa サンプルは Token ID と署名付き UTXO を一つの取引にまとめます。HTLC のクロスチェーン交換は別チェーン間でハッシュ秘密値とタイムロックを使う設計です。この実装は一つの Kaspa L1 取引で決済します。Orderbook の注文探索、部分約定、AMM の流動性やスリッページは今後の設計です。

[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/DECL.md) · [Rusty Kaspa v2.1.0 Sighash](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/consensus/core/src/hashing/sighash.rs) · [KIP-9](https://github.com/kaspanet/kips/blob/master/kip-0009.md) · [ERC-20](https://eips.ethereum.org/EIPS/eip-20)
