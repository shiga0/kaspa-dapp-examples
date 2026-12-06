# Basic Timelock

ローカル Devnet で、所有者の Schnorr 署名と絶対 DAA の両方を要求する P2SH へ KAS をロックするサンプルです。開発用ウォレット一つにつき一件のロックを画面で管理します。

## 使い方

1. 既存の kaspa-dev-lab と Miner の稼働を確認し、リポジトリのルートで `docker compose up -d --build` を実行します。
2. [Wallet](../../01-basics/wallet/USAGE.md) を作り、[Faucet](../../01-basics/faucet/USAGE.md) からテスト KAS を取得します。Faucet の承認を確認してから **Security → Timelock** を開きます。
3. **Lock amount (KAS)** を `1`、**DAA score units to wait** を例として `600` にします。**Compile** は現在の入力で bytecode と P2SH アドレスをプレビューします。**Create Timelock** を押すと、その時点の DAA から絶対値を確定して送金します。
4. **Refresh** で入金の承認とロックされた outpoint を確認します。まだロック中に **Test Early Unlock** を押すと、所有者が署名した locktime 0 の回収案をローカル検証と Devnet の両方にかけます。この案は将来も契約の絶対 DAA 条件を満たしません。
5. Miner のブロック生成を待ち、**Refresh** で **Ready to unlock** になったら **Unlock** を押します。署名済み回収を送信後、**Refresh** で承認と消費を確認します。回収額は元のロック額から回収手数料を差し引いた額です。

ウォレットの鍵と画面で使う履歴はアプリのメモリにあります。回収を終える前にアプリを再起動したり、ウォレットのセッションを失効させたりすると、このサンプルから資金を回収できなくなります。

## Kaspa の時間制約

| 機能 | 仕様と本サンプルの扱い |
|---|---|
| Transaction Locktime | `0` は確定可能、`0 < lockTime < 500,000,000,000` は絶対 DAA score、閾値以上は Unix ミリ秒。v2.1.0 の確定判定は、非最終入力がある場合、評価値が locktime を**上回る**ことを要求します。画面の残りは `max(0, target + 1 − virtual DAA)` です。 |
| Input Sequence | 全入力が最終値 `u64::MAX` なら取引の絶対 locktime を無効化できます。CLTV は実行対象の入力が最終値の場合に拒否します。通常回収の入力は `sequence = 0` です。 |
| Script の絶対制約 | `require(tx.daa >= unlock_daa)` は契約の DAA 下限をスクリプトで強制します。Silverscript の `tx.time` は絶対時刻用。本サンプルは Miner のチェーン進行を直接観察できる絶対 DAA を採用しました。 |
| Script の相対制約 | `this.ageDaa` は CSV によって入力の sequence に相対 DAA 下限を要求します。コンセンサスは入力 UTXO の DAA score からの経過と sequence を照合します。今回は実装範囲外です。 |
| 所有者の認証 | P2SH が x-only 公開鍵と目標 DAA を含む redeem script にコミットします。`checkSig` が資金元ウォレットの Schnorr 署名を検証し、回収の署名は WASM SDK の SIGHASH ALL を使います。 |

DAA score はプロトコル内のチェーン進行値です。目標値は時刻や秒数の保証には使えません。回収の可否はノードの検証で決まり、画面は REST の承認と wRPC の UTXO を照合します。 [Silverscript v1.0.0 チュートリアル](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [Kaspa v2.1.0 の確定判定](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/consensus/src/processes/transaction_validator/tx_validation_in_header_context.rs) · [CLTV／CSV の実装](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs) · [WASM 署名実装](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/wallet/core/src/wasm/signer.rs)

## Ethereum との比較

| 観点 | Ethereum 上の例 | Kaspa Timelock |
|---|---|---|
| 言語とモデル | Solidity は EVM 上でアカウントのコードとストレージを操作します。 | Silverscript は Kaspa Script を生成し、制約を個別の UTXO に付けます。 |
| 時間条件 | Solidity は `block.timestamp` に基づき、最短実行時刻を比較できます。TimelockController ではスケジュールした操作の待機時間を設定します。 | 契約が絶対 DAA を要求し、ノードが取引の locktime と入力の sequence を検証します。 |
| ロックと解除 | コントラクトで保有する資金やスケジュール済み操作に、実行時刻やロールを適用できます。 | 資金を P2SH の出力にロックし、成熟後の署名付き取引でその UTXO を消費します。 |
| 制約 | 権限、操作のキャンセル、再入呼び出し対策などは採用する契約に依存します。 | UTXO の競合、回収用の手数料、所有者鍵の紛失に注意が必要です。Level 1 には管理者による取り消しや救済経路を設けていません。 |

[Ethereum のアカウント](https://ethereum.org/en/developers/docs/accounts/) · [OpenZeppelin TimelockController](https://docs.openzeppelin.com/contracts/5.x/api/governance#TimelockController) · [検証記録](../../../docs/phase-4-timelock-verification.md)
