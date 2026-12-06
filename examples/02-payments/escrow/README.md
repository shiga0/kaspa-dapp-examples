# Basic Escrow

ローカル Kaspa Devnet v2.1.0 上の学習用決済です。[操作手順](USAGE.md) · [検証記録](../../../docs/phase-7-escrow-verification.md)

Buyer は既存 Wallet、Seller と Arbiter は同じセッション内で生成する独立した一時鍵を使います。1つのアプリで3役を操作するシミュレーションです。商品名・取引説明はセッションに保管し、オンチェーンには記録しません。

| 経路 | 必要な署名 | 固定受取先 |
|---|---|---|
| 正常支払い | Buyer | Seller |
| 合意返金 | Buyer + Seller | Buyer |
| Seller への仲裁 | Seller + Arbiter | Seller |
| Buyer への仲裁 | Buyer + Arbiter | Buyer |

## 契約と取引

Python SDK 2.1.0 が固定の Silverscript を3つの公開鍵と10 KASでコンパイルし、ABI の引数順とエントリ指定を含む公開テンプレートを返します。WASM SDK 2.1.0 が P2SH、Covenant genesis binding、手数料見積り、Schnorr の `SIGHASH ALL` 署名、取引送信を担当します。秘密鍵はアプリメモリに保持されます。

各エントリは入力0が契約元本10 KASで、出力0が対象の登録済み P2PK 宛ての10 KASであることを検証します。入力は Escrow と別口の手数料入力、出力は決済先とお釣りの各2つに制限します。出力0を維持するため、元本を手数料に転用できません。アプリは Buyer の通常 UTXO を手数料入力に使い、そのお釣りを Buyer に戻します。契約は手数料入力の支出者を固定しません。Covenant ID は預託 UTXO の識別情報で、終端出力は通常の P2PK です。相対時間制約は Vault で使用しています。Basic Escrow では期限を設定しません。

提案には対象 outpoint、手数料入力、宛先、元本、手数料を固定します。別経路の提案は既存署名を破棄します。同じセッションでの操作を直列化し、古い提案や outpoint を拒否します。2つの有効な決済が競合する場合、同一 UTXO を消費できるのは承認された一方です。承認表示には REST の承認ブロックを wRPC の仮想チェーンで照合します。

[Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Kaspa v2.1.0 署名実装](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/wallet/core/src/wasm/signer.rs) · [Kaspa v2.1.0 Sighash](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/consensus/core/src/hashing/sighash.rs)

## Ethereum との比較

| 項目 | Ethereum / Solidity | Kaspa / この Silverscript サンプル |
|---|---|---|
| 状態と資金 | コントラクトアカウントの残高とストレージ | 預託した P2SH UTXO。決済で一度だけ消費 |
| 権限・複数署名 | 呼び出し元や署名、個別の承認記録を Solidity で検証できる | 選んだ経路に必要な署名を入力スクリプトに組み込む |
| 受取先と金額 | コントラクトが条件を評価して送金する | 支出取引の出力スクリプトと金額を契約が検査する |
| 手数料 | 送信するアカウントがガス代を負担する | 別 UTXO を取引に追加して元本と分離する |
| 仲裁と外部事実 | コントラクトに仲裁者の権限を定義できる | 決済経路ごとの署名の組で仲裁する |

Solidity 公式の Safe Remote Purchase はアカウント・状態管理の比較例です。ここで採用した仲裁要件は、このサンプル独自の設計です。[Solidity 公式例](https://docs.soliditylang.org/en/latest/solidity-by-example.html#safe-remote-purchase)

どちらの方式でも、商品の品質や配送の事実、仲裁者と参加者の共謀は署名だけで判定できません。合意できず鍵を失った場合に備えた期限付き返金は将来の候補です。部分返金、分割払い、マイルストーン、複数仲裁者、仲裁報酬、Marketplace連携も別段階で検討します。
