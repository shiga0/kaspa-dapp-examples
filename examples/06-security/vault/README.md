# Basic Vault

Kaspa Devnet v2.1.0 で 10 KAS を保護し、相対 DAA の待機後の通常出金と、待機中の緊急回収を体験するサンプルです。3 本の独立した開発用鍵は同じアプリの一時メモリに置くため、役割分離を学ぶシミュレーションです。実運用向けの鍵管理・監視システムは含みません。

## 鍵と状態遷移

| 操作 | 鍵と出力 | Script が強制する条件 |
|---|---|---|
| Deposit | 資金元ウォレットから Vaulted へ 10 KAS | SDK は出力 0 に新規 Covenant ID を割り当てます。支出は固定 Vault Script の条件を満たす必要があります。 |
| Request Withdrawal | Hot Key。Vaulted を消費し Pending へ | Silverscript の 1→1 認証 Covenant が、同じ Covenant ID と固定の Pending Script を要求します。出力 0 の金額は入力 0 と同じです。 |
| Finalize Withdrawal | Hot Key。Pending を消費し、設定時の資金元アドレスへ | Pending の `this.ageDaa >= delay` が CSV を強制し、ノードが入力の sequence と経過 DAA を照合します。支出先と金額は Script が照合します。 |
| Emergency Recovery | Recovery Key。Pending を消費し、生成時に固定した Cold アドレスへ | 待機なしで使えます。Cold の P2PK スクリプトと全元本を要求し、別の受取先を拒否します。 |

Cold Key が回収後の出力を管理します。Recovery Key は回収の指示に使い、Cold の出力を支出する権限とは分離しています。基本版の各経路は一つの役割の Schnorr 署名を要求します。複数署名は、将来 Recovery Key に追加できる設計候補です。

保護された入力は常に入力 0、対応する元本は出力 0 です。遷移は入力二つと出力二つに制限し、アプリは別の通常 UTXO を手数料入力として追加します。資金元に釣り銭を戻す構築を採用しました。Script が保護入力と出力の額を一致させるため、保護元本を費用へ振り替えられません。スポンサー自身の費用はスポンサーが選びます。

絶対 locktime は特定の DAA または時刻を起点にできますが、この機能の待機は **実際の Pending UTXO の DAA** が起点です。v2.1.0 の sequence 検査は `評価 DAA >= Pending UTXO の DAA + delay` で成熟します。CSV は sequence の相対下限を要求し、無効化フラグを拒否します。DAA は正確な秒数を保証しません。

待機後は通常出金と緊急回収の双方が可能になり、同じ Pending UTXO を奪い合います。一方が承認されれば、もう一方は同じ出力を消費できません。早期発見や手数料競争で回収が優先される保証はありません。 [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [Covenant 宣言](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/DECL.md) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [v2.1.0 の sequence 検証](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/consensus/src/processes/transaction_validator/tx_validation_in_utxo_context.rs)

## Ethereum・Bitcoin との比較

| 観点 | Ethereum のコントラクト型 | Bitcoin の Vault 構想 | 今回の Kaspa Vault |
|---|---|---|---|
| 状態 | コントラクトアカウントの保有資産とストレージ | UTXO と、それを拘束する Script または提案された covenant | Vaulted／Pending の P2SH が状態を担い、受取済み出力を REST と wRPC で確認 |
| 待機と回収 | Solidity がタイムスタンプと権限を確認する設計が可能 | 相対ロックと回収経路を組み合わせる提案がある | CSV が Pending の相対 DAA を検査し、別鍵は Cold への回収を承認 |
| 手数料 | 実行者が gas を支払う構成が一般的 | 追加インプットや fee bump の設計が必要 | 額を保ったまま、別入力で費用を供給 |
| 制約 | コントラクトの権限と実装に依存 | BIP 345 は閉じられており、置換案 BIP 443 も提案として扱う | Devnet で検証した固定額・固定宛先のサンプル。部分出金、回収競争の優先制御、運用監視は対象外 |

Ethereum の ERC-4626 はトークン化 Vault の規格であり、ここで扱う待機付き資産保護そのものを定義する規格ではありません。比較対象は Solidity で構築可能な保管コントラクトと、時刻・役割を制御するコンポーネントです。 [Ethereum アカウント](https://ethereum.org/en/developers/docs/accounts/) · [OpenZeppelin TimelockController](https://docs.openzeppelin.com/contracts/5.x/api/governance#TimelockController) · [BIP 345](https://bips.dev/345/) · [BIP 443](https://bips.dev/443/)

[操作ガイド](USAGE.md) · [検証記録](../../../docs/phase-6-vault-verification.md)
