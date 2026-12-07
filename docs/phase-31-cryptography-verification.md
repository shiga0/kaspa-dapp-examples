# Phase 31 Advanced Cryptography 検証

既存 kaspa-dev-lab、ローカル Devnet v2.1.0、WASM／Python SDK v2.1.0、既存 Faucet と共同検証基盤を使用した。Phase 30 の最終 Games イメージで保留だった一括回帰を先に実行し、Node 27 件と Python／セッション 56 件が通過した。Phase 29 の既知の未回収 12 KAS に介入していない。

専用 Chrome プロファイル（DevTools 9263）、検証用アプリ（127.0.0.1:8849）、公開ジャーナル（/tmp/kaspa-phase31-public.json）を一対一で使用した。初回起動時はルート名の重複宣言でサーバーが起動しなかったため、入金前に修正して再ビルドした。ジャーナルに秘密鍵、Cookie、Preimage を含めなかった。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8849:8787 --name kaspa-crypto-verification node-connection
PYTHONDONTWRITEBYTECODE=1 python3 examples/09-cryptography/hash-authorization/tests/live.py 9263 /tmp/crypto-public.json 8849
docker exec -i -w /app kaspa-crypto-verification python3 -c 'import sys; path=sys.argv.pop(); globals()["__file__"]=path; exec(compile(sys.stdin.read(),path,"exec"))' /app/09-cryptography/hash-authorization/tests/policy.py < examples/09-cryptography/hash-authorization/tests/policy.py
docker exec -i -w /app kaspa-crypto-verification node --input-type=module < examples/09-cryptography/hash-authorization/tests/pq-benchmark.mjs
```

## 到達レベル

- **Level 1**。SHA-256 の空入力、abc、ドメイン付き入力と BLAKE3 の公式空入力ベクトルを Script VM で確認した。BLAKE3 と SHA-256 とも改変入力を拒否。深度2の公開 Merkle 証明をブラウザと実ノードで検証した。
- **Level 2**。正当な Merkle 証明、Preimage、Owner 署名で固定 Recipient に 3 KAS を送付した。別 UTXO の Owner 回収は Preimage を用いず、300 DAA 後に元本全額を返した。Lamport はブラウザで256 bit、公式 VM は固定選択8ビットの実験。
- **Level 3**。既存 ML-DSA-44 と SLH-DSA-SHA2-128s をオフチェーンで再検証。Native PQ／Hybrid Vault は比較と研究。
- **Level 4–6**。ZK 検証器の仕様と固定 SDK の公開 API を調査。アプリ Proof の生成・検証・資金ロックは実施していない。 [到達段階 A–G](research/cryptographic-capability-matrix.md) · [Native ZK](research/native-zk-verification.md)

## 拒否と資金保全

実ノードは Preimage、Merkle sibling、方向ビット、Recipient、金額、Schnorr 署名の改変を拒否した。相対 DAA 下限前、Sequence 0、disabled bit での回収を拒否した。期限前に拒否された正しい Sequence の TXID は、下限後に承認された。Script VM では別 Root・別 context と不正な proof 長を追加検証した。アプリは古い出力参照と長さの異なる Path を拒否した。Witness のみを改変すると同じ TXID を持つ場合があり、拒否は個々のノード応答で判定した。

承認は REST と wRPC を照合し、元の出力の消費と着金 UTXO を別途 wRPC で確認した。全額を固定アドレスに送る終端 Covenant を採用した。任意の後継状態と汎用手数料上限、異なる独立 Genesis への実ノード署名転用は未測定。 [認可と取引拘束](research/hash-based-authorization.md)

## 測定

Covenant Script は 569 bytes。各入力の compute budget は30。Proof の sibling 2個は64 bytes、Preimage は32 bytes。

| 操作 | TXID | 入力 / 出力 | SDK mass | Fee KAS |
|---|---|---:|---:|---:|
| create-redeem | `dd18a8005dc8fae42c893956f5b88c05e7287b1131a1f0f81c702fe8d01abc22` | 1 / 2 | 13765 | 0.01746500 |
| redeem | `53d7528e35464ce26a8bd1ef10a9c791f4df50792f62941d769cf926914cfa73` | 2 / 2 | 1963 | 0.00866300 |
| create-recover | `4abb76b8280a5fd4f03189592f0e0553a1ee15ccc7a5280c08c13c799994b7c2` | 1 / 2 | 14423 | 0.01812300 |
| recover | `c707a563309b6ee91321cdb27d1b3f2cef5fde4c63fabc869f79b826019e51ce` | 2 / 2 | 1863 | 0.00856300 |

PQ Labのオフチェーン測定はarm64、Node v24.11.1、OpenSSL 3.5.4。各7回。時間は最小／中央値／最大、単位ms。秘密鍵長は規格の値。

| 方式 | 公開鍵 / 秘密鍵 / 署名 bytes | 鍵生成 | 署名 | 検証 |
|---|---:|---|---|---|
| ml-dsa-44 | 1312 / 2560 / 2420 | 0.112/0.122/1.97 | 0.216/0.238/0.648 | 0.118/0.128/0.439 |
| slh-dsa-sha2-128s | 32 / 64 / 7856 | 21.116/21.314/26.302 | 163.103/167.17/266.905 | 0.238/0.28/0.693 |

Lamport の browser signature は8,192 bytes、公開鍵と秘密鍵は各16,384 bytes。公式VMの8-bit fixture は Script 377 bytes、call 269 bytes。L1 の full-size mass／fee は未測定。 [Lamportの境界](research/lamport-feasibility.md)

## 資金回収

13 KAS を払い出し、4件で 12.94069000 KAS を Faucet に返した。検証ロールの通常残高と未回収 Covenant UTXO はゼロ。差分は取引手数料。

最終 Phase 31 イメージで Node 27 件、Python SDK／共通セッション 59 件（新規3件を含む）が通過した。ネットワークを遮断した Simnet 設定のアプリでは Hash Authorization API が HTTP 403 を返した。
