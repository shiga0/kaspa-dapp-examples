# Phase 22 Advanced Native Orderbook 検証記録

| Level | 達成範囲 |
|---|---|
| 1 売りの回帰 | Phase 14 契約と通常の登録、部分約定、取消を維持。全残数の売り支出は交差マッチでも実行 |
| 2 Buy | 既存売り outpoint と価格・全残量を固定した独立 Bid を実 Devnet で検証。任意の対象へ出せる汎用 Buy は未達 |
| 3 Partial Buy / Cancellation | 取消とロック全額の返金を検証。Buy の部分約定と後継注文は未達 |
| 4 Cross Matching | 同一価格・全残量で両注文を2入力の1件で消費。価格改善は未達 |
| 5 Common Asset | ExampleToken / KCT の直接取引は未達。BookToken の新しい検証用 Genesis を使用 |

[方式比較と一次資料](research/orderbook-composability.md) · [操作手順](../examples/04-defi/orderbook/USAGE.md)

## 実行環境と再現

既存 kaspa-dev-lab、Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer と同版の WASM/Python SDK を使用しました。既存ノードとアプリは維持し、別ポートの検証用アプリで新規 Genesis を使いました。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8820:8787 --name kaspa-advanced-orderbook-final node-connection
```

ローカル Chrome と Python の websockets を使用します。

```sh
profile=$(mktemp -d /tmp/kaspa-advanced-orderbook.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9243 \
  --user-data-dir="$profile" about:blank
python3 -B examples/04-defi/orderbook/tests/advanced.py 9243 /tmp/kaspa-advanced-orderbook.json
```

公開ジャーナルは Faucet、取引意図、TXID、承認照合と返却を再開するために使います。TXID が不明の操作は自動再送しません。

## 設計と異常系

Buy Script は正規の売り outpoint、Covenant ID、入力 Script と、買い手・数量を含む出力 Script を照合します。売りの数量保存と価格を既存の BookToken が検証します。Matcher は価格、数量、代金、受取先を変更できません。既存売りが入力を2つに制限するため、Match の0.1 KAS は Bid に事前に含めました。返却出力1 KASを別に固定しています。取消は買い手署名でロック全額を返し、0.1 KASを別入力から支払います。

実 Devnet ノードは返金先変更、KET 受取先変更、支払い増額、出力の Covenant ID 置換を拒否しました。アプリは同じ Bid の再使用と stale Bid のマッチを拒否しました。Level 1 の数量・価格・後継の異常系は既存ローカル Script テストも実行しました。同名の実在する別 Genesis、独立した Borsh 接続での新規競合、費用境界と mass 上限の直接送信は未実施です。通信エラーは拒否件数に含めません。

## 実 Devnet 結果

1,000 KET の検証用 genesis は `e19f8c06fefaa1fe5b63480623320672f9cfdcc5ef0c71cd60407011d509d5a4:0`、Asset ID は `fa564b00eac724b901d13de51ad57516adee66b6bda1125af5f2feb19a875bc8` です。20 KET の売りから従来の買い手が5 KETを部分約定し、残15 KETに Bob が Bid を置きました。マッチでは Alice に7.5 KAS、Bob に15 KETと1 KASの返却を確認しました。別の10 KET 売りに置いた Bid は売り取消後に stale となり、Carol に6.1 KAS全額を返却しました。各取引の REST と wRPC の承認を照合し、全有効 KET は1,000のままでした。マッチでは両入力の消費を直接確認しました。

| 操作 | TXID | SDK mass | Fee KAS | In / Out | Bid Script bytes |
|---|---|---:|---:|---|---:|
| mint | `e19f8c06fefaa1fe5b63480623320672f9cfdcc5ef0c71cd60407011d509d5a4` | 40527 | 0.04422700 | — / — | — |
| allocate 20 | `227032ae3f6cf6d834e63c6b44ca169e04de9ffd63a5f64063133883ff5801db` | 65308 | 0.07200800 | — / — | — |
| place 20 | `748ac0ff38f1eb059f923ff43b350a93a7d30533ca677ceb87190855a44bdad5` | 24519 | 0.03121900 | — / — | — |
| legacy partial 5 | `4f2e5361fbd4157a705d425b2b12a3a83a9c68e1b275d70aae258b8c697346fa` | 77377 | 0.08407700 | — / — | — |
| bid on remaining 15 | `777c13ad12a4a5783f2b62e16c80c697b0643e4860f4f534238317f04b056970` | 5549 | 0.00924900 | 1 / 2 | 509 |
| atomic match | `e37d470ba33937ade15154f1858614234e87c38b2092ea30b9eafbb5aa32cddf` | 34669 | 0.10000000 | 2 / 3 | 509 |
| allocate 10 | `3c3ec160e8fdc7eb4d3978eb01432f8e27c17fe6ff2452a565013e8576a753ec` | 62338 | 0.06903800 | — / — | — |
| place 10 | `22f7f20afff4419f79a6a7a73fea824057b928c50f24ce56b1262ba8d99120d9` | 30753 | 0.03745300 | — / — | — |
| bid on 10 | `b09cf1555a62f402f063ef06bcb7bf628281d5a212bc3bca0505dc00ac0a53fd` | 42006 | 0.04570600 | 1 / 2 | 509 |
| legacy cancel | `f9f90c60def54fbce38e0ab28cc1ab3d624e902beb93157411460d983ed0a3c9` | 30711 | 0.03741100 | — / — | — |
| refund stale bid | `d7e3e26ddc35ef683c74d720b9c653064cc876942567a0f5a51f3ffb2b47a20b` | 46260 | 0.10000000 | 2 / 2 | — |

最初の Bid ロック額は8.6 KAS、2件目は6.1 KASです。SDK mass は集約値です。Phase 14 の100 KET全量約定の mass は39,861、30 KET部分約定は80,218でした。入出力の額・構造、費用源が異なるため性能順位を示しません。

## 回帰と資金返却

既存テスト57件、HTTP 29ルート、非 Devnet 設定のHTTP 403を確認しました。

検証用に34 KASを払い出し、8件で Faucet に **29.33725800 KAS** を返却しました。通常 KAS の残高は全役で0です。取引・返却の費用は **0.66274200 KAS**（Faucet 送信側の費用を除く）で、残る Token UTXO 4件は担保 **4.00000000 KAS** を保持します。未約定 Bid のロック残高はありません。初回の小口返却で費用計算が収束しなかったため、SDK の返却経路を追加し、同一の鍵と承認済み記録から再開しました。

- carol · 5 KET · `4f2e5361fbd4157a705d425b2b12a3a83a9c68e1b275d70aae258b8c697346fa:0` · 1.00000000 KAS
- bob · 15 KET · `e37d470ba33937ade15154f1858614234e87c38b2092ea30b9eafbb5aa32cddf:0` · 1.00000000 KAS
- issuer · 970 KET · `3c3ec160e8fdc7eb4d3978eb01432f8e27c17fe6ff2452a565013e8576a753ec:1` · 1.00000000 KAS
- alice · 10 KET · `f9f90c60def54fbce38e0ab28cc1ab3d624e902beb93157411460d983ed0a3c9:0` · 1.00000000 KAS

同じ Chrome とジャーナルで再実行し、追加の払い出し・出品・マッチ・返却なしで照合できました。Chrome に買い注文履歴と Best Bid の表示を確認しました。
