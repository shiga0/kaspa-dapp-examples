# Native DAO

Kaspa Devnet v2.1.0 上で、固定メンバーの投票を提案ごとの Covenant UTXO として管理するサンプルです。[操作手順](USAGE.md) · [検証記録](../../../docs/phase-16-dao-verification.md)

## 投票と提案

Founder の Devnet ウォレットを起点に、Alice、Bob、Carol、Dave、Recipient、Executor の独立した開発用鍵を生成します。署名者の切り替えは同一アプリ内で行う学習用シミュレーションです。投票権の単位は登録公開鍵です。現実の人物と鍵の対応はアプリ外で管理する必要があります。

DAO ID は Founder と順序付きメンバー公開鍵のハッシュです。Proposal ID は DAO ID、連番、提案者、種別、タイトル、説明ハッシュ、受取先、2 KAS の提案額、定足数、可決条件を含む JSON の SHA-256 です。説明本文は画面から入力し、Script は Proposal ID を状態に保持します。アプリは Founder の資金入力から作った genesis の TXID と Covenant ID を起点とし、その提案の履歴と実 UTXO を追跡します。第三者も任意の Covenant を新規作成できるため、外部で照合する際は合意済み genesis の outpoint と Covenant ID が必要です。DAO ID は単体で資産の出自を証明しません。

各投票で、登録鍵の Schnorr 署名、投票先、未使用ビット、状態出力の元本維持を Script が検査します。Covenant の 1 入力・1 継承出力で投票ビットとカウンタを更新し、同じ入力の再使用はコンセンサスが拒否します。別提案で同じ鍵は再び投票できますが、既存の署名は異なる入力 outpoint へ流用できません。

YES が3票で可決します。この時点で定足数3も成立します。NO が2票なら残り全員が賛成しても YES は最大2票なので否決します。どちらに達しても Script が追加投票を拒否します。期限判定は採用していません。Kaspa の Locktime と Sequence による下限制約は Timelock サンプルを参照してください。

## アーキテクチャ比較

| 方式 | 投票権と正当性 | 競合・手数料・複雑さ | Treasury 支出 |
| --- | --- | --- | --- |
| A・提案ごとの単一状態 UTXO（採用） | 固定鍵とビットマップを Script が検査。genesis から Covenant ID を追跡 | 同一提案の投票は直列。別提案は独立。投票ごとに状態出力1個と手数料用入力 | 支出機能なし |
| B・独立 Vote Right UTXO | 提案に結び付けた正規発行権を各票で消費 | 投票は並列化可能。権利発行・集計出力が増え、storage mass と手数料の測定が必要 | 認証済みの集計を Treasury に渡す設計が必要 |
| C・Governance と Treasury の分離 | Treasury が正規 DAO・提案・承認を検証 | 複数入力の連携、出力制約、競合処理が必要 | 消費済み提案による再実行防止が設計課題 |
| D・ハイブリッド | 固定鍵、独立権利、共有集計、Treasury のすべてを認証 | 投票は並列化可能。集計と実行は共有入力で競合。出力数、mass、手数料の検証範囲が広い | 正規発行から実行までの相互認証が必要 |

## 資金と権限

Founder が初期名簿と提案を設定し、メンバーの登録鍵が票を承認します。鍵を失ったメンバーの置換はできず、票が集まらなければ提案が開いたままになります。3鍵を操作する主体は可決条件を満たせるため、独立した鍵管理が重要です。4鍵の固定リストは正規鍵以外の登録を防ぎますが、Founder が登録時に実在の独立した相手を選んだことは保証しません。

Level 3 Treasury と Level 4 Execution は未実装です。Executor は競合検証で外部手数料入力を提供する役です。提案の 2 KAS はコミットメントに含まれ、資金移動は発生しません。各提案の 1 KAS は状態出力の元本として保持され、状態を更新しても減額できません。終了後に状態出力を回収する経路もありません。検証で残った通常 KAS は Faucet へ戻します。

## Ethereum との比較

Ethereum Governor は Account 上のストレージで提案と投票を保持し、OpenZeppelin の構成ではトークンの過去の投票力や Timelock による実行を組み合わせられます。この Kaspa サンプルでは公開鍵ごとに固定1票を割り当て、状態 UTXO を消費して新しい出力と交換します。共有 UTXO に対する同時投票では敗者が最新状態から再構築します。複数署名 Treasury では署名の閾値が支出を直接承認します。投票ベースの自律 Treasury では、認証済み可決状態を拘束条件として、実行者が支出を中継する方式を検討できます。正当な Treasury 系譜、提案の一回限りの消費、受取先と金額、残高、手数料を一取引で強制する設計は未検証です。

[Kaspa SDK v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0) · [Silverscript](https://docs.kaspa.org/programmability/silverscript) · [KIP-20 Covenant ID](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [OpenZeppelin Governor](https://docs.openzeppelin.com/contracts/5.x/governance)
