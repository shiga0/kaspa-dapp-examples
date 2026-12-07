# Native Games の設計

## 共通の取引モデル

各サンプルは既存 Wallet、Faucet、Kaspa v2.1.0 WASM／Python SDK を使用する。KIP-20 の入力 Covenant ID、認可出力インデックス、出力 ID、後継テンプレートと状態を検証する。ゲームの 3 KAS は検証用 carrier。固定 Owner への終端出力をスクリプトが指定し、手数料は別の通常入力から出す。Genesis の規則はサンプルが初期化し、以降は正規 Covenant ID と live outpoint を追う。コピーした P2SH に誰でも別の genesis を作れるため、第三者は既知の系譜を指定する必要がある。署名は SIGHASH_ALL で使用する outpoint と出力に結び付く。 [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Silverscript](https://docs.kaspa.org/programmability/silverscript) · [Kaspa v2.1.0 の Opcode](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs)

## Tic-Tac-Toe

盤面はセル0を最下位とする9桁の三進整数 `sum(mark[i] * 3^i)`。0 が空、1 が X、2 が O。指定セルの桁がゼロであることを確認して正しいマークを加算するため、繰り上がりや別セルの変更は起きない。手番側の署名、ターン反転、1手増加、8本のライン、最終手の Draw をスクリプトが計算し、Game ID、Covenant ID と元本金額まで後継に束縛する。勝利・Draw 後は Move を拒否する。

終端 Close は Owner 署名、途中 Cancel は X と O の両方の署名。Timeout は Owner 署名と現在 UTXO の相対 DAA 下限。CLTV による絶対 Locktime と区別して、CSV で最新状態からの不活発期間を表現する。DAA は実時間に換算できない。待機を過ぎても Move が可能なので、先着の保証はなく、Timeout や Cancel との競合はノードが一つを選ぶ。意図的な状態更新で Timeout を後ろにずらせる。State Channel なら多数の手をオフチェーンにまとめられるが、最終状態や紛争時の手続きを別途設計する必要がある。 [Ethereum の State Channels](https://ethereum.org/en/developers/docs/scaling/state-channels/)

## Dice と Lottery

Dice では2者、Lottery では3者の署名を使う。Lottery の Ticket ID は席番号 +1 で固定し、参加 bitmap を一度だけ更新する。Organizer の署名で登録を締め切る。Commit bitmap と Reveal bitmap を別々に維持し、全員の Commit のあと Reveal を開く。開示時に登録済み Commitment の preimage と署名を検査し、累計を法 6 または法 3 で更新する。全員の開示のあと一度だけ確定する。Owner に戻るのは検証元本で、結果と資金移動を切り離している。停滞時は Timeout 相当の Refund がある。 [乱数設計](randomness-security.md)

## Prediction Market

Phase 24 の Feed 実装を独立したサンプルセッションに再利用する。2-of-3 の mock Publisher が Round を進める。Market は Oracle Covenant ID、テンプレート、論理 identity、状態 span、固定しきい値・対象 Round と固定スケールを持つ。登録終了時は Oracle の先行 Round を同時に消費して同じ Feed 状態を再作成する。解決でも同じ Feed を共に消費し、対象 Round と価格範囲を検証して YES／NO の後継を作る。Feed carrier は 1 KAS、Market carrier は 3 KAS のまま。

Pair は Phase 24 の KAS/USD プロファイルに固定される。Feed の L1 状態に任意 Pair の文字列はなく、別 Pair の入力として動的検証できない。固定スケール、テンプレート、ID は契約で拘束する。Oracle は価格の報告者を認証する。外部価格の真実性、運営者の事前情報、共謀、対象 Round の可用性は別の信頼条件。正規 Feed が先へ進んで対象 Round の出力が消費された場合は、過去履歴の数値を使って解決せず、待機後に元本を回収する。

## 競合と可用性

同一状態は一つしか消費できない。敗者は承認済み後継と新しい手数料入力で再構築する。別ゲームは別 UTXO で更新できるが、スポンサー入力を共有すると競合する。Prediction の解決は同じ Feed を使う他の解決や更新とも競合する。MEV や伝搬順の公平性、負荷時の TPS、可用性の保証は計測していない。
