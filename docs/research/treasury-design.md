# DAO Treasury の設計

| 方式 | 認証・再実行・資産保存 | 競合と費用 |
|---|---|---|
| A. Multisig Treasury | 署名の定足数を検証する。Proposal の履歴と別管理なら支出の投票結果を拘束できない | 少ない入出力で済む。資金 UTXO 自体は共有 |
| B. Unified DAO | Treasury と投票状態を単一 Script に格納 | 投票と資金管理まで同じ入力を共有し、遷移が集中 |
| C. Governance/Treasury Separation | 正規 Governance ID とテンプレート、提案の Treasury ID を相互照合できる | 同時消費の入力・出力と state 読み取り分の cost |
| D. Independent Proposal UTXO | Registry が認証した系譜で独立キー、金額、票を保持 | 提案作成は Registry で直列。異なる Proposal への投票は資産入力を独立化できる |
| E. Execution Authorization | 専用 Authorization UTXO は一度だけ消費できる。発行元の認証が必要 | 追加出力が必要。Approved Proposal 自身を権限として消費する方法もある |
| F. Independent Budget | 予算を用途別に分ける。正規の予算割当、越境支出、公平な回収のルールが必要 | 別予算は分散できるが小口 carrier と残高照会コストが増える |

C と D を採用し、E の一度限りの権限に Approved Proposal 自身を使う。Phase 16 DAO の4人投票サンプルは票の記録までを扱う。Phase 27 は固定の Alice・Bob・Carol を登録した別の Governance Registry と、その KIP-20 ID とテンプレートを固定した Treasury を初期化して、承認を資金移転に結び付ける。[Phase 16 の実装と検証](../phase-16-dao-verification.md)

Registry 状態を1出力に継承し、別出力に初期票ゼロの Proposal を作る。メンバー署名を要求し、Proposal ID は消費する Registry outpoint の TXID から得る。同じ題名・説明の別提案も別 ID。提案時に Treasury ID、受取公開鍵、整数 sompi、全額終了フラグ、待機期間、説明コミットメントを Script に固定する。説明コミットメントは、リテラルのドメイン文字列、題名、説明からなる JSON 配列の UTF-8 に対する SHA-256。説明の本文はアプリの表示用データ。定足数は固定2で変更経路なし。

同じメンバーの2回目の投票をビットマップで拒否する。2 YES または2 NO に達すると票を固定する。Treasury は消費される Proposal の Covenant ID、P2SH テンプレートと DAO ID、Proposal の対象 Treasury、承認条件を直接読む。位相の早い提案や別の Genesis は正規 Proposal の代用にならない。Proposal 側も Treasury ID と同時消費を検査する。実行後は Proposal を再生成しないので、同一 Proposal の二回目の実行には既消費 UTXO が必要になる。

Executor は取引を構築・送信して別の KAS 手数料入力にだけ署名する。受取先・金額と Treasury 前後の差を Script が固定する。Treasury の通常支出は最小1 KASを後継に保持。全額終了には残高と完全一致する金額の承認済み Close Proposal を要求する。承認は予算予約に相当せず、残高が足りない場合は補充または別提案との順序変更が必要。状態遷移には最大100 KASと明示された出力数の範囲を設ける。

Proposal と Registry は各3 KASの carrier を持つ。実行済み・否決済み Proposal は carrier を固定 Founder へ戻す。試験終了時の Registry carrier 回収は Alice・Bob の署名で行い、アプリは関連 Treasury と Proposal が残っている間は拒否する。この制約はアプリにあり、2人は合意して Registry を早期に廃止できる。その場合、新規提案の生成が止まる。既に承認された Proposal の執行は Registry を消費しない。Treasury 自体には署名による直接の回収口がない。全額終了と別の承認済み Proposal は、共存していても互いの存在を Script で列挙できない。閉鎖時に別の承認済み Proposal が残ると、その Proposal の carrier は対象 Treasury による実行経路を失う。検証では開いている Proposal を先に解決した。

## 時間、競合、信頼

Proposal を承認済みの出力として作った時点から、相対 DAA の下限を CSV で強制する。入力 Sequence は固定された待機値を満たす必要がある。CLTV の絶対下限を選ぶ場合は成立時の DAA と手続きが異なる。DAA は実時間の保証や厳密な期限上限を与えない。承認・否決後の投票を許さないため、承認後に投票でタイマーを更新する経路もない。[Rusty Kaspa v2.1.0 の Opcode 実装](https://raw.githubusercontent.com/kaspanet/rusty-kaspa/v2.1.0/crypto/txscript/src/opcodes/mod.rs)

実行と入金は共有 Treasury outpoint を消費する。Phase 26 の Authority と同様に、異なる提案が承認されても支出は共有入力上で順序付けられる。競合後は承認された後継の残高で再構築する。手数料入力も競合要因となる。先回りで取引順序や可用性に影響できるが、Executor に支払先変更の権限はない。2鍵の漏洩・共謀は投票を支配できる。正当な手続きの承認は経済的・社会的な妥当性を保証しない。アプリは独立の一時鍵を一つのプロセスに持つ学習用シミュレーション。Executor の署名経路はその役割キーだけを使う。

OpenZeppelin Governor は提案・投票を、TimelockController はキューと遅延付き実行を担う。Compound Governor Bravo には投票後にキューへ移す段階と Timelock がある。Cardano CIP-1694 はプロトコル Treasury 払い出しのガバナンスアクションを定める。本例は Kaspa の独立 UTXO 上の合成で、一般参加、委任、複数資産や各プロトコルのアカウント・報酬残高機構は採用していない。[OpenZeppelin](https://docs.openzeppelin.com/contracts/5.x/governance) · [Compound Governor Bravo](https://docs.compound.finance/v2/governance/) · [Cardano CIP-1694](https://cips.cardano.org/cip/CIP-1694)

一次資料は [Rusty Kaspa / WASM SDK v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0)、[Python SDK v2.1.0](https://kaspanet.github.io/kaspa-python-sdk/2.1.0/CHANGELOG/)、[Silverscript](https://docs.kaspa.org/programmability/silverscript)、[KIP-17](https://github.com/kaspanet/kips/blob/master/kip-0017.md)、[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)。
