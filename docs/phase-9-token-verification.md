# Phase 9 Native Fixed Supply Token 検証記録

## 環境と再現手順

既存 kaspa-dev-lab の Kaspa Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、CPU Miner を使用した。検証用アプリはポート8792で起動し、既存アプリのウォレットセッションを維持した。Python SDK 2.1.0 が Silverscript と ABI を生成し、WASM SDK 2.1.0 が取引 v1 の構築、署名、送信を担当する。方式比較と仕様の参照先は [Token README](../examples/03-assets/token/README.md) に記載した。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8792:8787 --name kaspa-token-verification node-connection
docker exec -i kaspa-token-verification python3 -I -c '__file__ = "/app/03-assets/token/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/03-assets/token/tests/policy.py

for test in $(find examples -name '*.test.mjs' | sort); do
  docker exec -i kaspa-token-verification node --input-type=module < "$test" || break
done
```

[操作ガイド](../examples/03-assets/token/USAGE.md) の手順に沿い、Chrome の一時セッションから Issuer、Alice、Bob に各6 KASを順に払い出した。各取引で REST の `GET /transactions/{txid}` にある `is_accepted` と wRPC の仮想チェーン上の承認を確認した。生成した出力の outpoint・1 KAS・Covenant ID と、消費した outpoint の消失を wRPC の UTXO で照合した。

## 正常系

全取引で Token ID `b9213395df69f8da5285a9d85e178cdae8ad9286dfe6e537f0d574515d9980b1` が同一で、承認済みの有効出力の合計は1,000 KETだった。

| 操作 | TXID | 新規出力の数量 | Mass | 手数料 KAS |
|---|---|---|---:|---:|
| 初期発行 | `3c13fb4c3e2f4e6fdd4fa718700389eee49f0e0b3e632ec4ee37e67f084f886b` | issuer 1000 KET | 40351 | 0.04405100 |
| Issuer から Alice | `1d1cc63aeed9003d661de7478b30b13d99085d5ceb2c28e5f53f67fc00269538` | alice 1000 KET | 26923 | 0.03362300 |
| Alice から Bob | `45181dce66d5478fc9f39884057795c88eb249fa8a420397c6e81c9b0abfd063` | bob 400 KET、alice 600 KET | 69175 | 0.07587500 |
| Bob の分割 | `7953330002d34176ab487450afac1b7b6a3346eb6a769ea8116f94a4d3198a14` | bob 100 KET、bob 300 KET | 69175 | 0.07587500 |
| Bob の結合 | `9d70418118a06367faa1fe806e21a5a53a2512503ccab816377f8bb6bb96340e` | bob 400 KET | 5587 | 0.01528700 |
| Bob から Alice | `af968adc6038970e52db1edcb279ea00a4b2c0591bf0fdd79b6d8c3dd0cfdc24` | alice 400 KET | 28676 | 0.03537600 |
| Alice の結合 | `0c39227069e28bb2d09b7a96608ea67cdf4dfa8943174b9d777970996b7cc7a7` | alice 1000 KET | 5587 | 0.01528700 |

## 異常系

| 検証層 | 観測結果 |
|---|---|
| アプリ | 未入金の発行、同じ系譜での追加発行、使用済み outpoint を HTTP 409 で拒否した。入力の重複、ゼロ・負値・64ビット範囲外の数量を HTTP 400 で拒否した。Testnet 設定で HTTP 403 を返した。 |
| ローカル Script | 4件のテストで状態配列 ABI、通常移転・分割・結合での増量、数量の減少、ゼロ・負値・上限超過、異なる Covenant ID を入力に加えた結合を確認した。 |
| 実 Devnet ノード | 1,000 → 1,001 KET の署名済み取引、破損した所有者署名、同じ契約の出力に差し替えた Covenant ID による偽 genesis を拒否した。偽 genesis は KIP-20 の genesis ハッシュ照合で拒否された。 |

独立した二つの有効な genesis を一緒に支出する実ノード試験、不正鍵で生成した署名を使う実ノード試験、手数料不足や mass 上限の境界値を送信する試験は未実施。二つの入力に別々の所有者がいる結合は各入力の署名を必要とするが、今回の正常系の結合は同一所有者の二つの UTXO で検証した。

既存サンプルの回帰テスト15件が通過し、既存画面と新しい Token 画面、Node Connection API の HTTP 応答を確認した。Phase 8 の期限上限制約はルートの両 README と ROADMAP に反映した。

## 資金返却

通常の KAS は承認済みの3取引で Faucet に 16.69145600 KASを返却した。3役すべての通常 KAS 残高が0になった。トークン出力 `0c39227069e28bb2d09b7a96608ea67cdf4dfa8943174b9d777970996b7cc7a7:0` に **Alice の1,000 KETと1 KAS** が残る。固定供給契約を維持するため、専用の KAS 回収経路は追加していない。これ以外の未回収検証 UTXO はない。
