# Phase 2 Counter 検証記録

検証日 2026-12-06（日本時間）。Apple Silicon 上の Linux arm64 Docker コンテナから既存 kaspa-dev-lab の kaspad 2.1.0、REST、Indexer を使用しました。

## Devnet での結果

Faucet から入金した一時ウォレットを使い、Counter を作成して 0 から 1 に更新しました。両方の取引について REST が報告した承認ブロックを wRPC で照合し、REST の取引出力の Covenant ID が wRPC の UTXO と一致することを確認しました。

| 項目 | 初期化 | `add(1)` |
|---|---|---|
| count | 0 | 1 |
| 取引 ID | `cc732da13cec8ba3d62963c0327a8e116a37e9442a51186563c74f505c5d81ca` | `413c6153b16371a7056465bfb5df3e5106c30743f94b418253944b0278e89e6e` |
| Counter 出力 | 出力 0、1 KAS | 出力 0、0.997751 KAS |
| 手数料 | 0.042026 KAS | 0.002249 KAS |
| Covenant ID | `52edd5c970cdf2722b94359ad97233b77361a318b5c6e21a541300b26b8b3c23` | 同じ ID |

更新後に初期化取引の出力 0 が UTXO Index から消え、後続の出力 0 を確認しました。古い outpoint を再送した更新要求は HTTP 409。未入金ウォレットでの初期化要求も HTTP 409 でした。

## テスト

```sh
docker compose config --quiet
docker compose up -d --build
docker compose exec -T node-connection node --input-type=module < examples/01-basics/tests/devnet.test.mjs
docker compose exec -T node-connection node --input-type=module < examples/01-basics/tests/counter.test.mjs
```

- 公式 Python SDK 2.1.0 で初期状態の 106 バイトの bytecode と呼び出し script を生成。
- 同じ Silverscript 宣言をローカルで実行し、`add(1)` に対して `0 → 1` が成功し、`0 → 2` が拒否されることを確認。実 Devnet の未使用 Counter 出力を使うローカル検証 API でも `0 → 2` は拒否されました。
- 手数料を引くと正の Counter 出力または釣り銭が作れないケースは単体テストで拒否を確認。
- WASM と Python SDK の分担、再現手順、セッションの制約は [Counter README](../examples/01-basics/counter/README.md) を参照。
- 別セッションの Chrome でも Faucet の 3 KAS 入金、ソース表示、Compile、初期化、無効な `+2` のローカル拒否、`Add 1`、REST 承認、旧・新 outpoint と手数料の履歴表示を確認。Chrome で作った後続 outpoint は `9891113c02f8dd7547e040f2e7d6dfb948f4feaa02d4ecb066cacbebd83ded4c:0`、ロック額は 0.997751 KAS でした。
