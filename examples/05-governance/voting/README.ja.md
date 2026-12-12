# Simple Voting

[画面操作ガイド（日本語）](USAGE.md)

ローカル Kaspa L1 Devnet の Level 1 サンプルです。公開の賛成・反対票を集計します。同じ人が何度でも投票できます。投票資格、秘密投票、投票期限、結果確定は設計候補です。

## 起動と操作

1. [起動手順](../../../docs/getting-started.md)に沿ってアプリを用意し、[Voting（8787）](http://127.0.0.1:8787/voting) を開きます。
2. Wallet を生成して Faucet で入金します。初期化は 1 KAS をロックし、手数料と釣り銭を含めて賄える成熟済みのウォレット入力が一つ必要です。
3. **Governance → Voting** で **Compile** を押すと、初期状態の bytecode と P2SH アドレスが表示されます。**Create Voting** で初期化し、**Refresh** で承認と未使用状態を確認します。
4. **Vote Yes → Vote No → Vote Yes** の順に操作し、各回の承認を確認します。履歴には消費入力、後続出力、手数料、Covenant ID、変更前後の状態が表示されます。**Test Invalid Vote** では両方の票を同時に増やす案をローカルで検証します。

認証 Covenant は入力一つと後続出力一つを対応づけます。選択は 0 または 1 に制限し、前の各票数が非負で、加算後に 2,147,483,647 を超えないことを検証します。選択された票だけが 1 増えます。初期化は資金元ウォレットが署名し、後続の投票は公開 Covenant の条件を満たせば署名不要です。更新手数料はロック額から差し引くため、資金が手数料を賄えなくなると更新できません。 [Silverscript 宣言仕様](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/DECL.md) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)

サーバーはセッション履歴の票数から P2SH を再コンパイルします。REST が返した承認ブロックを wRPC の仮想チェーンで確認し、wRPC の UTXO の outpoint、金額、script、Covenant ID が一致したときに現在の票数を表示します。差異や取得不可の場合は、未確認または現在の出力が利用できない状態を表示します。履歴の復元と外部から作られた後続出力の追跡は未実装です。同一セッションのタブは同じ状態を扱い、古い outpoint は拒否されます。独立した投票者同士は同じ UTXO を巡って競合し得ます。

## Ethereum との比較

| 観点 | Ethereum の一般的な Solidity 投票 | 今回の Kaspa サンプル |
|---|---|---|
| 言語・状態 | EVM 上の Solidity コントラクトのアカウントストレージに票数を持つ | Silverscript を Kaspa Script に変換し、票数を状態 UTXO のスクリプトに反映する |
| 取引構築 | コントラクト宛ての calldata を作り送信者が署名する | 初期化は資金入力に署名し、投票は最新 outpoint、呼び出しスクリプト、後続出力を組み立てる |
| 並行投票 | 取引がチェーン順でストレージに作用し、同一送信者の順序には nonce も関わる | 同じ outpoint を使う取引は競合し、敗者は後続 UTXO を読み直す |
| 手数料 | 送信者が ETH で gas を負担する | 初期化は資金入力、更新はロック中の KAS から支払う |
| セキュリティ・制約 | 送信者やストレージを使って投票資格と再投票を制御する設計が可能。EVM 固有のリスクはロジックによる | Covenant で状態変化と ID を検証。投票資格の追加設計が必要で、UTXO 競合・手数料・復元が制約になる |

[Ethereum Accounts](https://ethereum.org/en/developers/docs/accounts/) · [Transactions](https://ethereum.org/en/developers/docs/transactions/) · [Gas](https://ethereum.org/en/developers/docs/gas/)

## 将来の設計候補

- **Level 2** — 正規の発行元と提案 ID に紐づく投票権を発行し、発行 Covenant の系譜または認証済みコミットメント、提案の一致、所有者署名を検証します。集計と同じ取引で投票権を消費します。二重消費防止に加えて正規発行の証明が必要です。入力間の認証方法と発行証明の表現は未検証です。
- **Level 3** — 提案作成、開始、終了、結果確定の遷移を分けます。コンセンサスで検証できる時刻・DAA 条件の適用範囲を調べます。取引作成者が指定する lock time だけでは期限前の投票を保証できず、期限後の拒否と確定との競合には別途検証が必要です。

[English README](README.md) · [検証記録](../../../docs/phase-3-voting-verification.md)
