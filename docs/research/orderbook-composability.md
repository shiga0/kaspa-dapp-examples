# Orderbook の資産認証とマッチング

Rusty Kaspa v2.1.0 と同版の WASM・Python SDK、KIP-20 を使用します。KIP-20 は Genesis ID を authorizing outpoint と出力群から決め、状態遷移に ID を結び付けます。正しい別 genesis は作成できるため、同名・同じ Script でも異なる系譜を受け入れません。[v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/tree/v1.0.0)

RossKU/kob の master は ISC ライセンスで、注文ごとの Covenant と KCC-20 を組み合わせます。上流は Testnet-10 のデプロイを案内し、外部監査を受けていないと記載しています。v2.1.0 との互換性は今回未確認で、コードやサービスは導入していません。上流は Matcher に spread を支払う方式を示します。今回の設計では同一価格に限定し、Matcher に差額を支払いません。[RossKU/kob](https://github.com/RossKU/kob) · [KCC-20](https://docs.kaspa.org/programmability/kccs/kcc20)

| 方式 | 認可・並列性 | コスト・取消・互換性 |
|---|---|---|
| A 独立 Order UTXO | 各注文が独立。共有入力の約定と取消は競合 | 注文ごとに生成費用。個別に取消 |
| B Buy/Sell 契約分離 | 売りの数量・支払先と買いの受取条件を対の Script が検証 | Buy だけ追加できる。既存 sell の入力・出力数に制約される |
| C 共通 Order Covenant | 売買方向を状態化し、同じポリシーを検証 | 経路・Script・ABI が広がる。既存資産との互換には追加設計が必要 |
| D 署名済みオフチェーン注文 | Sighash All は入力と出力・数量・対価にコミット | Phase 19 の双方署名を再利用可能。再署名不要の部分約定や取消に別の仕組みが必要 |
| E Asset / Application 分離 | 共支出認可、テンプレート・正規 ID を相互照合 | KCC-20 の契約所有権が候補。Phase 9 ExampleToken の署名・出力要件には委任経路がない |
| F Hybrid | 検索・優先度はアプリ、決済は Script | Indexer/Relay の鮮度と可用性に依存する。決済直前に実 UTXO と照合 |

## 採用した取引形状

Level 2 は既存売り UTXO を指定した全量買い注文です。独立した Bid の genesis が KAS を保持します。Bid は売りの outpoint、Covenant ID、入力 Script、買い手・数量を含む出力 Script を固定します。既存 BookToken は出力 0 の状態と数量、固定売り価格を別途検証します。BookToken のバイトコードを変更していません。

| 位置 | 入力 | 出力 |
|---|---|---|
| 0 | 指定 Sell、Token carrier 1 KAS | 同一 ID の KET 全残量を Buyer へ、carrier 1 KAS |
| 1 | Bid、対価 + 1.1 KAS | 固定対価を Seller へ |
| 2 | — | 1 KAS を Buyer へ |
| 費用 | — | Bid に事前に含めた固定 0.1 KAS |

旧 sell の全量約定は2入力・3出力なので、追加の手数料入力は使用できません。買い手の署名で取消する場合は別入力が費用を負担し、Bid を固定 Buyer アドレスへ全額返します。Match は Buyer・Seller の再署名を必要としません。アプリはブラウザ内で役割を生成しますが、Match の構築で秘密鍵は使いません。

汎用 BUY、買い注文の部分約定、価格改善、Phase 9/19 の共通資産での注文は研究段階です。Phase 14 の部分売り約定は継続できます。部分約定で outpoint が変わると旧 outpoint を対象にした Bid は stale になり、取消で回収できます。将来の価格改善では Buyer 返金、Seller 上乗せ、明示合意価格をそれぞれ検証します。

## 検索と信頼境界

セッションが記録した正規 Genesis と注文を候補にし、wRPC で outpoint、Covenant ID、Script、金額を照合します。REST は承認を照会します。公開 registry、Indexer、Relay を利用したネットワーク全体の検索は未実装です。価格水準、深さ、候補はローカルの表示です。同じ価格ではセッションでの登録順を維持し、売りの部分約定後も元の注文順を使います。全ネットワークの価格時間優先を保証する機能はありません。

Matcher は価格・数量・固定対価・返却先を変更できません。同じ入力の約定と取消には先着競合が残り、Covenant は処理順や MEV の不在を保証しません。取引の数量と対価は整数 sompi で扱います。アプリは買いの元本を1–50 KASに制限します。Storage Mass の内訳は計測しません。
