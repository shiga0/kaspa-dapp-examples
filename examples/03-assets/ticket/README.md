# Native Ticket

Kaspa Devnet Conference の General Admission（#001）を扱うローカル学習用サンプルです。Organizer、Alice、Bob、Validator を一つの一時アプリセッションでシミュレートします。[操作手順](USAGE.md) · [検証記録](../../../docs/phase-11-ticket-verification.md)

Ticket ID は Organizer の通常 KAS 入力を使った KIP-20 genesis の Covenant ID です。Event ID はイベント名、Organizer / Validator の公開鍵、Metadata Hash を含む UTF-8 JSON 配列の SHA-256 です。名前・シリアル・画像の一致では正規発行を判定できません。現デモは信頼する Organizer の鍵をセッションで定義し、そのウォレットが署名して承認された genesis を記録します。Verify はその記録から ID を再計算し、ノード上の承認、現行 outpoint、ID、P2SH、1 KAS、メタデータを照合します。第三者のチケットを全チェーンから発見・照合する機能はありません。

Unused では所有者の署名で移転できます。利用には同じ取引に対する所有者と登録済み Validator の SIGHASH ALL が必要です。Script は同じ Ticket ID・Event ID・Validator・Metadata Hash を持つ後継出力を一つに制限し、Used フラグが立った出力はどちらの経路でも支出できません。ファイルの SHA-256 はメタデータ JSON のバイト列に対する値です。

| 利用後の設計 | 利用証明と資金 |
|---|---|
| Used UTXO を保持（採用） | 現行 UTXO で Used を照合できる。1 KAS は契約に残る |
| 終端で通常出力に支払う方式 | 1 KAS の回収を設計できる。使用済みかどうかの照合には履歴や別の状態証明が必要 |

ブロックチェーンが保証するのはデジタル利用権の状態遷移です。物理的な入場は主催者が承認後に判定します。Organizer の鍵が不正利用されれば、同じイベント向けの追加発行が可能です。発行枚数のオンチェーン制限はありません。Validator の鍵だけで利用はできませんが、漏洩すると攻撃者が所有者の協力を得て受付を迂回できます。CLTV 等で開始下限を設計できますが、今回は時間制約を実装していません。Kaspa の下限ロックだけでは厳密な終了上限を保証できません。

Phase 12 の Marketplace は marketplace 専用テンプレート、Ticket は専用の単一後継テンプレートを強制します。将来の Ticket 販売では、Unused のみ出品可能とする販売状態を Ticket に追加するか、双方が継承と原子的決済を検証する設計が必要です。Phase 10 と12の契約はそのままです。手数料は別の通常 KAS 入力で払い、mass は SDK で計算します。

[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [Python SDK v2.1.0](https://github.com/kaspanet/kaspa-python-sdk/releases/tag/v2.1.0)
