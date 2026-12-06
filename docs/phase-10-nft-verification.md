# Phase 10 Native NFT 検証記録

## 環境と実行手順

Kaspa Devnet v2.1.0、Borsh wRPC、Simply Kaspa Indexer、REST、Miner は既存の kaspa-dev-lab を利用した。アプリをポート8794で起動し、既存サンプルの一時鍵を維持した。公開情報のコンパイルは Python SDK 2.1.0、支出と genesis の構築・署名は WASM SDK 2.1.0 を使用した。手順と設計は [操作ガイド](../examples/03-assets/nft/USAGE.md) と [NFT README](../examples/03-assets/nft/README.md) を参照。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8794:8787 --name kaspa-nft-verification node-connection

docker exec -i kaspa-nft-verification python3 -I -c '__file__ = "/app/03-assets/nft/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/03-assets/nft/tests/policy.py
docker exec -i kaspa-nft-verification python3 -I -c '__file__ = "/app/03-assets/token/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/03-assets/token/tests/policy.py

for test in $(find examples -name '*.test.mjs' | sort); do
  docker exec -i kaspa-nft-verification node --input-type=module < "$test" || break
done
```

## 実 Devnet の正常系

Chrome の一時セッションで画面操作と API を使い、Issuer、Alice、Bob を生成した。Faucet から各役に5 KASずつ順に払い出した。NFT の5取引それぞれで REST の `is_accepted` と、wRPC が返した仮想チェーン上の承認ブロックを確認した。現在出力の ID・Script・1 KAS の照合と、直前の outpoint の消費を確認した。

- 最初の Asset ID は `a9ecf94f616e80b3559b5a3687dbbb1ad7b380379beb2cb7fd2bb78eb3dfa0cf`。Issuer → Alice → Bob → Issuer の移転を通じて同じ ID を維持した。
- 二つ目の Asset ID は `fa723f72831b78fd484355d50769730507200dccb2739dff69f0713cc3eeaa63`。最初の genesis と同じ JSON、画像、初期所有者、P2SH を使い、別 ID が割り当てられた。
- 両資産の Metadata Hash は `c19ac0097f38f1b2d7ea10d43b8a86b7edb720381487f32b6c290650c48d758f`。ブラウザで両方の genesis と lineage、JSON と画像の SHA-256 の照合を確認した。JSON に空白1バイトを加えるとハッシュが一致しなくなることを確認した。

| 操作 | TXID | 新しい NFT 出力 | Mass | 手数料 KAS |
|---|---|---|---:|---:|
| 初回発行 | `c23dbacc9489c5499b7c551eac8399debba9863a20bcf7dabcff29131a39f9fa` | issuer · output 0 | 40527 | 0.04422700 |
| Issuer から Alice | `2fd53d930d14a7f0ca1e4c344079df40fe0662a2fc845ee87c484a436e23ee4c` | alice · output 0 | 24388 | 0.03108800 |
| Alice から Bob | `708c662d22aa94a981cfcfa7f2c8d285fc00bfb0ac4e8024e4fa4d96e7319edf` | bob · output 0 | 27013 | 0.03371300 |
| Bob から Issuer | `2f175934aaba8defc86c6ee304767045a7c1c741f0975c4ba38440242be36e9a` | issuer · output 0 | 27013 | 0.03371300 |
| 同一メタデータでの別発行 | `c499ed16bcee0d1935de4ae51fba022b38cd0a3627f2116d0e90dfbb853f1178` | issuer · output 0 | 40925 | 0.04462500 |

## 異常系と回帰

| 検証層 | 観測結果 |
|---|---|
| アプリ | 未入金の Mint、古い outpoint からの移転を HTTP 409 で拒否。競合送信は同じセッションから二重に要求し、1件を送信してもう1件を HTTP 409 で拒否。Testnet 設定で HTTP 403 を確認。 |
| ローカル Script | 4件のテストで所有者とハッシュの P2SH への組み込み、誤った後継所有者・メタデータ、複数後継、偽 genesis、元本の減額、署名検証を確認。 |
| 実 Devnet ノード | 同じ ID の2後継、未登録鍵の署名、破損署名、メタデータハッシュの改変、Covenant ID 差し替えを拒否。出力元本を0.5 KASに減らし、その差額を手数料へ加える取引も拒否。 |
| クライアント | 既知の Asset ID に紐づく発行系列を照合。別 genesis の同一外見の NFT は別資産として表示。 |
| 回帰 | 既存 Node テスト15件、Phase 9 の Token Script テスト4件が通過。各既存画面、NFT の画像と JSON、Node Connection API の HTTP 応答を確認。 |

本サンプルは数量フィールドの編集を提供せず、単一後継制約で分割と複製を拒否する。独立クライアントから競合取引を実ノードへ直接同時送信する試験、複数の正当な NFT を混ぜる実ノード試験、手数料不足・mass の境界値を直接送る試験は未実施。

## 資金返却

通常 KAS は承認済みの3取引で Faucet に 12.79946400 KAS を返却した。Issuer、Alice、Bob の通常 KAS 残高はすべて0だった。以下の2出力はサンプルの契約どおり各1 KASを保持している。通常 KAS の未回収出力はない。

- `2f175934aaba8defc86c6ee304767045a7c1c741f0975c4ba38440242be36e9a:0` · Issuer · 1 KAS
- `c499ed16bcee0d1935de4ae51fba022b38cd0a3627f2116d0e90dfbb853f1178:0` · Issuer · 1 KAS
