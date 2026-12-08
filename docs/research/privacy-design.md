# Native Privacy の設計

ZK Voting は研究段階です。現在のサンプルで操作できるコミットと開示の仕様、画面、ボタンは [Secret Voting](../../examples/07-privacy/secret-voting/USAGE.md#画面仕様ボタン) を参照してください。

## Commitment の正規形式

SHA-256 の入力は固定長106バイト。ASCII 8 bytes のドメイン `KASPA-CR` または `KASPA-SV`、1 byte のバージョン `01`、32 bytes の Context／Proposal ID、32 bytes の x-only 公開鍵、1 byte のメッセージ、32 bytes の Salt を順に連結する。投票の選択肢は `00` と `01`。Salt はタブで `crypto.getRandomValues` により生成し、Web Crypto が SHA-256 を計算する。契約コンストラクタにバージョン付きドメインを埋め込み、Silverscript の `sha256` が開示を検証する。BLAKE3 も公式 Opcode に存在するが、SHA-256 は追加のブラウザ依存が不要。 [Kaspa v2.1.0 Opcode](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs) · [Silverscript](https://docs.kaspa.org/programmability/silverscript) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)

## オンチェーン状態と失効

- 独立 Commit-Reveal は状態 UTXO を Reveal または Cancel で消費し、3 KAS を固定 Owner に戻す。SIGHASH_ALL は対象 outpoint も署名対象に含める。Reveal は CSV による相対 DAA 下限を要求する。Cancel は Owner 署名で即時に行える。
- Secret Voting は3人全員の Commit で Reveal に進み、3人全員が開示すれば確定する。後継は同一 Covenant ID、同額、同じテンプレートと指定した状態を要求する。反映済みスロットと集計を巻き戻さない。締切上限はなく、進行の権限はコミット・開示の署名条件で決まる。Owner の遅延付き Refund は投票を終了させる。確定結果を捏造したり票を再発行したりする入口はない。
- DAO ID はサンプル固有の公開識別子で、外部 Governance 契約による認証は行わない。別 genesis が同じ公開設定をコピーしても別の Covenant ID と outpoint を持つ。既知の正規 genesis を参照せずに他契約から投票結果を信頼しない。
- REST と wRPC の承認が揃い、ライブ UTXO の outpoint、金額、Covenant ID、Script が一致してから後続状態として使う。通信結果不明の際は TXID を先に照合する。

## 秘匿と可用性

Salt を公開せず、強い独立乱数を使うと、小さな候補集合でもハッシュの総当たりによる識別を困難にできる。固定・短い Salt や使い回しは辞書攻撃や関連付けを容易にする。セッションストレージと手動バックアップは同じ端末・オリジンへのアクセス、誤コピー、ブラウザ拡張からの漏洩に弱い。

Commit のアドレス、署名者、タイミング、取引グラフ、元本、状態の進行は公開される。Reveal を送信した時点でノードに開示され、承認後はチェーンにも残る。投票者匿名性、非連結性、受領証を渡せない性質、強制耐性、永久秘匿は達成しない。Salt と開示情報を第三者に渡して投票売買を証明できる。

| 集計方式 | 選択的な未開示への影響 |
|---|---|
| 全員開示（採用） | 開示済み票だけで確定する余地がない。参加者1人で確定を止められる |
| 未開示を棄権・クオーラム | 結果を出せる場合が増える。最後の投票者が開示の有無を選ぶ余地が残る |
| Reveal Deposit | 未開示のコストを上げる。強制開示の保証はなく、罰則や回収条件を別途設計する |
| 遅延付き Finalize | 時間の下限を定める。未開示票の扱いと有効な締切上限は別のルールが必要 |

単一投票状態を更新する取引は競合する。別の Covenant UTXO は原理上独立だが、共通手数料入力を使えば競合する。競合後は最新の承認済み状態を取得し、署名を取り直す。
