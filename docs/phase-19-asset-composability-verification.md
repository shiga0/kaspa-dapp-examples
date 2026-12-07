# Phase 19 Native Asset Composability 検証記録

## 達成範囲

| Level | 結果 |
|---|---|
| 1 互換性調査 | 既存7契約と DAO を比較し、コード上の制約と実測結果を分離しました。 |
| 2 共通 Asset | Phase 9 ExampleToken を変更せずに 1,000 KCT を発行しました。名前と symbol は表示用です。 |
| 3 通常移転と Atomic Swap | 同じ Covenant ID と genesis で、通常移転、100 KCT と 2 KAS の交換、交換後の移転と結合を行いました。KCT の置き換え発行はありません。 |
| 4 同じ Token の Orderbook | 未達。現契約の所有者署名と入出力制約のまま、買い手による部分約定と取消を強制する注文ロックは未実装です。 |
| 5 同じ Token の AMM | 設計調査のみ。LP 持分・回収の仕組みを検証するまでは流動性をロックしません。 |
| 6 同じ NFT の Marketplace | 未達。既存 NFT の所有者署名と単一後継から、Phase 12 専用契約の出品・購入・取消に直接移行する経路は未検証です。 |

[互換性マトリクスと一次資料](research/asset-composability/README.md) · [採用方式と比較](research/asset-composability/architecture.md) · [セキュリティモデル](research/asset-composability/security-model.md)

## 再現

既存の kaspa-dev-lab、Kaspa Devnet v2.1.0、Borsh wRPC、Simply Kaspa Indexer と REST を利用しました。WASM SDK と Python SDK は v2.1.0 です。検証アプリは localhost の別ポートを使用し、既存ノードとアプリセッションは維持しました。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8809:8787 --name kaspa-composability-verification node-connection
```

`http://127.0.0.1:8809/asset-composability` を開きます。[ブラウザ操作手順](../examples/03-assets/composability/USAGE.md)

```sh
profile=$(mktemp -d /tmp/kaspa-composability-chrome.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9237 \
  --user-data-dir="$profile" about:blank
python3 -B examples/03-assets/composability/tests/live.py 9237 /tmp/kaspa-composability-verification.json
```

Phase 11 の公開ジャーナルに払い出しと取引の意図・TXIDを記録し、同一ブラウザセッションの再照会に使います。TXID が不明の操作は自動再送しません。署名は既存サーバーセッションの鍵で各取引に付与します。同じ Chrome とジャーナルで完走後に再実行し、追加発行・払い出し・交換・返却なしで照合できました。

## 実 Devnet

交換は Bob の100 KCT入力、Carol の2.08 KAS入力から、Carol の100 KCT出力と Bob の2 KAS出力を同時に作成しました。carrier の1 KASを維持し、手数料は0.08 KASです。Script の数量保存と所有者署名を利用し、支払い先と価格は双方の Sighash All 署名で固定しました。公開ジャーナルの各取引で REST の受理、wRPC の承認ブロックと UTXO、旧出力の消費を照合しました。記録する mass は SDK の集約値です。

Genesis outpoint は `40f133b8a2dc5d467417cfcc1806086bcea97542e994b4f65e05a02fc52944cd:0`、Asset ID / Covenant ID は `ce08e6f4b6323a563f37b889c5c2c0cffc4aba6fc39a50616c5f2c5abc674edb` です。

| 操作 | TXID | Token 出力 | SDK mass | 手数料 (sompi) |
|---|---|---|---:|---:|
| 発行 | `40f133b8a2dc5d467417cfcc1806086bcea97542e994b4f65e05a02fc52944cd` | issuer 1000 KCT | 40527 | 4422700 |
| Issuer → Alice | `67f18df706782d04299cf85c378356ba79c8578b3069da33715afdc4e0c3521f` | alice 600 KCT、issuer 400 KCT | 65308 | 7200800 |
| Alice → Bob | `267a7d030bc0c401e450f0eb69da62c6fa26a319d4d2799b2656ce4748146dd7` | bob 200 KCT、alice 400 KCT | 62679 | 6937900 |
| Bob の分割 | `02af8e5bf232f9ce04bc529f2066f150699bcdb975a3c28602c83861b8249530` | bob 100 KCT、bob 100 KCT | 62679 | 6937900 |
| Bob と Carol の交換 | `27b202c77826f0cbf1a641672d702f1823f7d213fe2362f55aa27eaeb85dd7cc` | carol 100 KCT | 15780 | 8000000 |
| Carol → Alice | `b209deb302b24a5336e1b6e78e64592e1d71868584b0802e76eb419f99e828b2` | alice 100 KCT | 20864 | 2756400 |
| Alice の結合 | `16ea943281a827bb73298e7f6ee213d64d7c9ed397d7c99ebcbfa3de6aa6714b` | alice 500 KCT | 3815 | 1351500 |

各取引後の有効 Token UTXO の合計は1,000 KCTでした。最終数量は Issuer 400、Alice 500、Bob 100、Carol 0 KCT です。

## 異常系

- **ローカル Script**: 既存の ExampleToken policy で、同じ型でも異なる Covenant ID の合成入力を結合すると失敗することを確認しました。
- **実ノード**: 不正署名、数量増加、数量減少、Covenant ID の置換、署名後の支払先変更、署名後の支払額変更を拒否しました。拒否判定は送信 RPC の明示的な応答を使用しました。
- **アプリ・回帰**: 消費済み入力の再使用、未知 outpoint の偽入力、同一セッションの再発行要求を HTTP 409 で拒否しました。ブラウザに交換履歴を表示し、既存 Token 画面は独立したセッション状態を参照することを確認しました。合成 UTXO・Script・共通検証の53件と HTTP 25ルートが通過しました。到達不能なループバック RPC を設定した非 Devnet 構成は HTTP 403 でした。
- 未実施: 実在する別 genesis の注入、独立クライアントでの競合 swap、手数料・mass 上限への実ノード試験。注文取消と Pool の費用は未実装機能のため未計測です。

## 返却と残存資産

新しい検証用の4アドレスに計16.08 KASを配布し、Faucet に 12.68197800 KAS を 5件の承認済み取引で返却しました。4役の通常 KAS は0です。発行、移転、交換、返却の手数料は計 0.39802200 KAS（Faucet 送信側の手数料を除く）でした。以下の3つの Token 出力に carrier が計3 KAS残っています。

- issuer · 400 KCT · 1 KAS carrier · `67f18df706782d04299cf85c378356ba79c8578b3069da33715afdc4e0c3521f:1`
- bob · 100 KCT · 1 KAS carrier · `02af8e5bf232f9ce04bc529f2066f150699bcdb975a3c28602c83861b8249530:1`
- alice · 500 KCT · 1 KAS carrier · `16ea943281a827bb73298e7f6ee213d64d7c9ed397d7c99ebcbfa3de6aa6714b:0`
