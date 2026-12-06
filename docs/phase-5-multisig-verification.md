# Phase 5 Multisig 検証記録

検証日 2026-12-06（日本時間）。既存 kaspa-dev-lab のローカル Devnet kaspad 2.1.0、CPU Miner、Borsh wRPC、REST、Simply Kaspa Indexer を使用しました。

## 再現方法

```sh
docker compose config --quiet
docker compose up -d --build
for suite in examples/01-basics/tests/*.test.mjs examples/05-governance/voting/tests/*.test.mjs examples/06-security/*/tests/*.test.mjs; do
  docker compose exec -T node-connection node --input-type=module < "$suite"
done
```

Chrome の **Security → Multisig** を開き、既存の Wallet に Faucet で入金し、Alice・Bob・Carol を生成します。**Create Multisig** で 10 KAS をロックし、**Refresh** で承認を表示します。**Create Transaction** で提案し、異なる二人で署名して **Submit Transaction** を押します。支出が承認されたら、新しい 10 KAS のロックを作って別のペアを試します。 [操作ガイド](../examples/06-security/multisig/USAGE.md)

## 検証の分離

- アプリは提案 ID、使用可能な入力、登録済み署名者、重複署名、二人分の署名数を確認します。
- 公式 Python SDK のローカル検証では、公開データを使って重複・逆順・範囲外の署名枠を拒否することを確認しました。ここでは実 UTXO の署名ハッシュを再現していません。
- 実ノードには、署名なし、1 人のみ、同一人物二回、未登録の鍵、破損署名、署名後の送金先変更、署名後の出力金額変更を送信しました。全件、スタック不足または署名スクリプト検証の失敗として拒否されました。

不正署名案と正しい取引は、署名スクリプトだけが異なる場合に同じ TXID を持つことがあります。不正案の拒否は各 RPC 応答、正しい取引の承認は送信後の REST／wRPC と UTXO 差分で確認します。

## Chrome と実 Devnet の結果

Faucet から資金元の一時ウォレットに 40 KAS を入金しました。公開鍵が三つとも異なることを確認し、ペアごとに独立した 10 KAS 出力を作りました。各ペアは画面で登録順とは逆の順に署名し、送信時には登録順に並べ直されました。

| 署名者 | ロック outpoint | 承認済みの支出 TXID | 受取額 | 支出手数料 |
|---|---|---|---:|---:|
| Alice + Bob | `ced9680cc22dfbecea783bdbb9a38cff6d80bf16b9bd19e66e20c2e20897f05b:0` | `a410caf3cce5be46253c2847de76d19819683f6848b4566168cf3005e5211904` | 9.996239 KAS | 0.003761 KAS |
| Alice + Carol | `0f95c726850621eb42995065586225050c3e287ca5682173a7a35f617379753d:0` | `e8f69e76e7493e028a82e1a763cfce0ff3ff10f8a3d89aeb6e81bcef2e6c872b` | 9.996239 KAS | 0.003761 KAS |
| Bob + Carol | `c6b13ffd674a8a49094525d5aabfa1c4a2f1032fde0b296a87fd5279c65dac9a:0` | `0a17139dd7c3a668cea15147c3746f336b8ec1991405f6ec9740fd976a7f609a` | 9.996239 KAS | 0.003761 KAS |

各ロックの手数料は 0.002047 KAS。すべてのロック・支出の承認を REST と wRPC で照合し、元の outpoint が Multisig の未使用一覧から消え、受取先に支出 TXID の出力 0 が現れたことを確認しました。

| 陰性項目 | 確認した層と結果 |
|---|---|
| 署名なし・一人のみ | アプリが送信操作を HTTP 409 で拒否。実ノードも署名スタック不足として拒否 |
| 同一人物を二回使用 | アプリが HTTP 409 で拒否、ローカル Script と実ノードでも拒否 |
| 同じ公開鍵の登録 | コンパイラの前処理で拒否。契約にも公開鍵の相異チェックがある |
| 未登録の署名者・破損した署名 | 未登録名はアプリが HTTP 400。別鍵と破損署名で作った取引はいずれも実ノードが拒否 |
| 署名後の変更 | 再提案で署名が空になり、旧提案 ID は HTTP 409。元の署名を流用して宛先だけ、または金額だけを変えた取引も実ノードが拒否 |
| 使用済み UTXO の再使用 | 承認後に同じ提案を再送し、アプリが HTTP 409。ノードへの再送信はせず、wRPC で消費済みを確認 |
| 残高不足 | 未入金の資金元からの 10 KAS ロックを HTTP 409 で拒否 |
| 手数料不足 | 元本が手数料以下の回収額計算を単体テストで拒否。実ノードには送信せず |
| Devnet 以外 | Simnet を指定した一時アプリで Multisig API が HTTP 403 |

Multisig・Timelock・Voting・Counter・ウォレット／送金の単体テストは **12 件成功**。アプリ以外の既存 Devnet インフラは変更していません。

検証用の **10 KAS の Multisig 出力は三件とも消費済み**です。受取先は検証専用の一時署名者アドレスで、上表の各支出の出力 0 にそれぞれ 9.996239 KAS が残っています。これらの受取出力を再送する操作は実施せず、テストセッションを終了しました。
資金元の一時ウォレットには釣り銭 9.993859 KAS が残りました。こちらも検証セッションの終了後は再送できません。

承認いただいたアプリの更新を実施し、ポート 8787 で Multisig 画面と状態 API の応答を確認しました。
