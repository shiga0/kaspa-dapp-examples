# Phase 17 Post-Quantum Vault 検証記録

**Level 1 達成。Levels 2–4 未達。** 既存 Docker の Node.js 24.11.1 と OpenSSL を使用して、ML-DSA-44 と SLH-DSA-SHA2-128s をオフチェーンで検証しました。通常の Wallet 作成では既存ローカル Devnet に接続します。ラボ自体は RPC、REST、Faucet、KAS 取引を使いません。既存ノード、SDK、他のアプリセッションは更新していません。[調査と一次資料](research/post-quantum-cryptography.md) · [ブラウザ手順](../examples/06-security/post-quantum-vault/USAGE.md)

## 再現方法

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8807:8787 --name kaspa-pq-verification node-connection
docker exec -i -w /app kaspa-pq-verification node --input-type=module < examples/06-security/post-quantum-vault/tests/lab.test.mjs
docker exec -i kaspa-pq-verification python3 -I - < examples/06-security/post-quantum-vault/tests/script_probe.py
```

ブラウザで `http://127.0.0.1:8807/post-quantum-vault` を開きます。自動確認には Python の `websockets` とローカル Chrome を使用します。

```sh
profile=$(mktemp -d /tmp/kaspa-pq-chrome.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9236 \
  --user-data-dir="$profile" about:blank
python3 -B examples/06-security/post-quantum-vault/tests/browser.py 9236 /tmp/kaspa-pq-verification.json
```

## 検証結果

- ブラウザの両方式で鍵生成、署名、検証が成功しました。メッセージ改変、破損署名、署名なし、別公開鍵、別コンテキストの各5ケースを OpenSSL が拒否しました。
- 同じセッションの再読み込み後も最新の署名のメタデータと検証操作を復元しました。Phase 11 の公開ジャーナルにはブラウザの公開結果のみを記録し、承認待機と UTXO 照合は今回の操作には発生しません。
- ラボ単体テスト3件、既存 Node 15件、既存 Script 30件、共通検証3件が通過しました。ラボ単体テストは方式と入力サイズの検証、再生成時の旧署名消去、セッション分離も確認しました。公式 KAT の照合は未実施です。
- Testnet 設定、異なるオリジンからの POST はアプリが HTTP 403 で拒否しました。既存と新規を含む24ルートを HTTP で確認しました。
- 固定の Python SDK 2.1.0 で 58 バイトの BLAKE3 検証 Script をコンパイルしました。ローカル VM は既知ダイジェストに合う入力を受理し、改変入力を拒否しました。このテストはハッシュ関数の動作確認です。実ノードでの PQ 認証に関する送信・拒否はありません。

## サイズと処理時間

コンテナ内で生成した鍵を用いた単発測定です。計測値には Node.js の非同期処理の待機時間を含みます。実機性能の比較値ではありません。

| 方式 | 生公開鍵（bytes） | 署名（bytes） | 鍵生成（ms） | 署名（ms） | 検証（ms） |
| --- | ---: | ---: | ---: | ---: | ---: |
| ML-DSA-44 | 1,312 | 2,420 | 4.091 | 1.787 | 1.764 |
| SLH-DSA-SHA2-128s | 32 | 7,856 | 112.026 | 232.998 | 0.327 |

Phase 6 の Basic Vault は Schnorr の64バイト署名を使用し、実ノードでの遷移手数料は各 0.006414～0.009274 KAS でした。今回の PQ 署名のサイズはオフチェーンの署名バイト数です。Script、認証データを含む取引サイズ、実行・storage mass、ネットワーク手数料の実測対象となる PQ 取引はありません。上流 KOC の Script サイズ・VM コストは調査資料に区別して記載しました。[Phase 6 の記録](phase-6-vault-verification.md) · [KOC の比較](research/post-quantum-cryptography.md)

## 未達と資金

v2.1.0 に ML-DSA・SLH-DSA の専用検証オペコードは確認できませんでした。ハッシュベース方式の研究例は存在します。現行 Devnet に対して行う次の検証には、候補の Script・鍵世代管理の固定、取引との結合の照合、mass と手数料の測定、正当な支出と不正な経路に対する実ノード試験が必要です。Level 2 の条件を確認してから、継承・安全な回収・両署名必須を含む Levels 3–4 を評価します。アプリ内の検証を支出承認へ転用する経路はありません。検証用の払い出し、入金、未回収 UTXO はありません。この実験は外部監査を受けていません。
