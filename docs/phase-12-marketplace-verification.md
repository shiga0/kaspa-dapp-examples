# Phase 12 Native NFT Marketplace 検証記録

## 環境と設計

既存 kaspa-dev-lab の Kaspa Devnet v2.1.0、REST、Simply Kaspa Indexer、Borsh wRPC、Miner を使用した。既存アプリのセッションを維持するため、検証用アプリはポート8796に起動した。Python SDK 2.1.0 で公開の状態と ABI をコンパイルし、WASM SDK 2.1.0 で署名と取引構築を行った。Phase 10 NFT は同一テンプレート継承を強制する。新規 Marketplace 対応 NFT に価格状態を持たせ、既存テンプレートを維持した。Phase 11 の実装と検証記録は対象ブランチで確認できなかった。[採用方式と比較](../examples/03-assets/marketplace/README.md)

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8796:8787 --name kaspa-marketplace-verification node-connection
docker exec -i kaspa-marketplace-verification python3 -I -c '__file__ = "/app/03-assets/marketplace/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/03-assets/marketplace/tests/policy.py
for test in $(find examples -name '*.test.mjs' | sort); do
  docker exec -i kaspa-marketplace-verification node --input-type=module < "$test" || break
done
```

[ブラウザ操作手順](../examples/03-assets/marketplace/USAGE.md) に沿って、既存 Faucet から4役に順に払い出した。購入の出力0は NFT、出力1は Seller への価格、出力2は Buyer のお釣りを表す。

## 初回セッションと未回収 UTXO

初回は Mint と Seller への移転が承認されたが、検証スクリプトが UTXO 照合を一度で判定して停止した。アプリは維持したが、Chrome プロファイルの再起動でセッションを復元できなかった。その後の wRPC 照合で移転後の Seller NFT が存在することを確認した。未回収は以下の通常 KAS と NFT の1 KAS。Listing は作成する前だった。

| 所有者 | outpoint | KAS |
|---|---|---:|
| Issuer | `6cb346acb92689b3459af4a84cff19f2d0fcceb31daf36f0720ef63c5f75e572:1` | 6.919278 |
| Seller | `54143a48611a3a2a5503547280efe8dbb92ce65f74812dc334c3ef1df0b0e0d8:0` | 8 |
| Buyer | `cec18a2b04d051d4d16e1987cae52d11b3ba9777b2abf04ec89d35e95f72ea3c:0` | 207 |
| Buyer2 | `98a224bf83eb0c873edd3ec79735a47452c3925f73de653d0b31f9a2e9271821:0` | 105 |
| Seller NFT | `6cb346acb92689b3459af4a84cff19f2d0fcceb31daf36f0720ef63c5f75e572:0` | 1 |

## 実 Devnet の正常系

3つの独立した Asset ID を作成し、REST の承認と wRPC の受理ブロック、最新 outpoint、Covenant ID を照合した。すべての遷移で旧 UTXO の消費と Metadata Hash の維持を確認した。購入取引の出力0に NFT、出力1に Seller の100 KASを確認した。取消では出力0に Seller の NFT が戻った。

| シナリオ | 操作 | TXID | mass | 手数料 KAS |
|---|---|---|---:|---:|
| A 購入 | Mint | `6cc4313bc382404a315baf3af40bfe256aae91656b30ddedb345fd2697f4c07e` | 40187 | 0.04388700 |
| A 購入 | Seller へ移転 | `5e2aa07f8d51477429cba073a702d296e0ace319e66c33962949a90e696993be` | 30135 | 0.03683500 |
| A 購入 | 出品 | `ab311bf58b6aed033fc2fd993e9ffdff63eb64d7cf3c8d23b5535b984f49ba6e` | 31256 | 0.03795600 |
| A 購入 | Buyer 購入 | `3be0275292df7fd462507fb3b460e909a833bc21e46f9646327f57063dd25de2` | 39761 | 0.04646100 |
| B 取消 | Mint | `e5d2fd16d23fff0807d53b37ab9aeb15085e4607b7c7b73dc8571ad3f65b9bd1` | 40257 | 0.04395700 |
| B 取消 | Seller へ移転 | `5723e0d648850e41740f02e0cefb9fdb2b2776700701cb74940286ae0f8c523f` | 28623 | 0.03532300 |
| B 取消 | 出品 | `816efde1902d336f4fd70ea19939a78815740c95ba46624ff5fb38f8a4cc619f` | 39209 | 0.04590900 |
| B 取消 | Seller 取消 | `70b7232e3d9e7bb4831db0da810d6bc32f7297165ccb69a5aa81c497330b7ff9` | 39209 | 0.04590900 |
| C 競合 | Mint | `3b36281be6144b2431f45731c73b4f517d5c03930b529845e87d1bb07511f627` | 40373 | 0.04407300 |
| C 競合 | Seller へ移転 | `b38b9b232d1ee0ea8edf7e95fd1311e66b078fd11b9420589bd0e9e8b3c1a269` | 26571 | 0.03327100 |
| C 競合 | 出品 | `5105d66185909657f99b30e13591f56591b8ad263ca9e2dc843c6ebb3ea7e927` | 39209 | 0.04590900 |
| C 競合 | Buyer2 購入 | `ed2f45db90b362072f4d1ef284bbeedf517778a3f2728597368fcf0827954ff6` | 41270 | 0.04797000 |

競合では Buyer と Buyer2 が同じ Listing outpoint を参照し、別の資金入力・受取先で署名しました。二つの独立した Borsh wRPC 接続から並列送信し、Buyer2 の取引だけが承認されました。Buyer の取引 `024fe3e870e678895e0223a0b1f694b820fb785c8cb78bec6743046e24fed86d` はノードが拒否し、REST の取引照会は HTTP 404 でした。勝者の NFT 出力と Seller への100 KAS出力を照合しました。

## 異常系と回帰テスト

| 検証層 | 結果 |
|---|---|
| アプリ | 未入金の Mint、売却済みと取消済みの outpoint への購入を HTTP 409 で拒否。Testnet 設定で HTTP 403。 |
| ローカル Script | 4件が通過。100 KAS の出品に99 KASを払う取引、支払先変更、複数後継、NFT 省略、メタデータ変更、元本減額、無効な取消署名を検証。 |
| 実 Devnet ノード | 100 KASより1 sompi少ない購入、支払い省略、第三者への支払い、複製、メタデータ変更、担保の減額、NFT省略、偽 Covenant ID、無効な Buyer 署名、Buyer 署名後の受取先変更、第三者の取消を拒否。 |
| 回帰 | 既存 Node テスト15件と Token・NFT の Script テスト計8件が通過。既存画面、Marketplace、Node Connection API の HTTP 応答を確認。 |

購入と取消を独立クライアントで直接競合させる試験、別の有効な NFT を混ぜた取引、手数料不足と mass 上限の実ノード境界試験は未実施。

## 再試行分の資金返却

通常 KAS は 6 件の承認済み取引で Faucet へ 324.46620000 KAS を返却し、4役の通常残高が0になった。再試行分の未決済 Listing はない。契約どおり、以下の NFT UTXO がそれぞれ1 KASを保持する。

- `3be0275292df7fd462507fb3b460e909a833bc21e46f9646327f57063dd25de2:0` · buyer · Sold
- `70b7232e3d9e7bb4831db0da810d6bc32f7297165ccb69a5aa81c497330b7ff9:0` · seller · Cancelled
- `ed2f45db90b362072f4d1ef284bbeedf517778a3f2728597368fcf0827954ff6:0` · buyer2 · Sold
