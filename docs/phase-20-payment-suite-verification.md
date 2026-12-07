# Phase 20 Native Payment Suite 検証記録

Level 1 Payment、Level 2 Tipping、Level 3 Micropayment をローカル Devnet v2.1.0 で実装・検証しました。Phase 1 Transfer の SDK 生成、プレビュー、署名・送信を再利用します。通常 P2PK 決済のため Covenant は追加していません。Level 4 Batch と Level 5 Native Token Payment は未実装です。[費用・他方式の調査](research/micropayment.md)

## 再現方法

既存の kaspa-dev-lab、Borsh wRPC、REST、Simply Kaspa Indexer、WASM/Python SDK v2.1.0 を利用します。検証では既存ノード・アプリ・資産を変更せず、localhost の独立したアプリで実行しました。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8812:8787 --name kaspa-payment-suite-final node-connection
docker exec -i -w /app kaspa-payment-suite-final node --input-type=module < examples/02-payments/payment/tests/payment.test.mjs
```

Chrome と `websockets` がある環境では次のコマンドで実行できます。既存のアプリや検証スクリプトと異なるブラウザプロファイルを使用します。

```sh
profile=$(mktemp -d /tmp/kaspa-payment-final.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9239 \
  --user-data-dir="$profile" about:blank
python3 -B examples/02-payments/payment/tests/live.py 9239 /tmp/kaspa-payment-suite-final.json
```

公開ジャーナルで請求、払い出し、送信、承認待機、返却を再開します。払込や送信は、TXID を保存できなかった場合に再実行しません。初回の通し検証では wRPC が返す Script のバージョン付き16進文字列との比較を直しました。資金返却では SDK に `priorityFee: 0n` を指定する修正が必要でした。SDK が一度で全 UTXO を選ばない場合は、実際に選んだ入力だけを公開記録に保存し、承認後に残りを返却するよう修正しました。専用検証セッションのモジュールのみ更新して鍵を維持し、通常の起動用イメージも修正済みのコードで再ビルドしました。

## 照合と異常系

- 請求書ごとの専用受取アドレスに対し、REST の amount と output index を wRPC 上の取引出力・Script に照合しました。別請求への TXID 流用は HTTP 409、同一請求での再照会は冪等でした。偽 TXID は支払済みになりませんでした。
- 0、負値、sompi 未満、範囲外、残高不足、異なるネットワーク／無効アドレスをアプリが拒否しました。Pending を Paid と扱わない条件は単体テストで確認しました。
- 直接送信用の不正署名、署名後の宛先・金額改変、費用キャップ・mass 上限を狙った送信、独立クライアントからの二重支出は今回実ノードへ送っていません。SDK の構築拒否を実ノードの拒否として数えません。

## 実 Devnet 決済

| 経路 | TXID | 支払 KAS | 入力 / 出力 | 釣銭 KAS | SDK mass | 手数料 KAS | Fee / Payment |
|---|---|---:|---|---:|---:|---:|---:|
| Paid 2 KAS invoice | `3f54d54122254818294e157d026482fb99cf1cb8136353e6b5408667e9549c13` | 2.00000000 | 2 / 2 | 13.99684600 | 3154 | 0.00315400 | 0.1577% |
| Underpaid 2 KAS invoice | `dad9bb187abfdd89da787f714902d5ab96e8589bebeea2e6d8ac7d1b67cbef6d` | 1.00000000 | 1 / 2 | 12.99481000 | 10055 | 0.00203600 | 0.2036% |
| Overpaid 2 KAS invoice | `64b1b74422e3488c5aad7767bcfc593de9f726c50c8c725bf664f8e133709488` | 3.00000000 | 1 / 2 | 9.99277400 | 3564 | 0.00203600 | 0.0679% |
| Late Payment 2 KAS invoice | `dd55fb0dac4350728b422d719280da183aec476cba552efea29a246ff2ddf95d` | 2.00000000 | 1 / 2 | 7.99073800 | 5251 | 0.00203600 | 0.1018% |
| tip supporter | `1fc4c5a443fab75d96981a90106064036883319f8fce6685c81e851d15a1d790` | 1.00000000 | 1 / 2 | 3.99796400 | 10501 | 0.00203600 | 0.2036% |
| tip customer | `3dadc4643da63e1d3a55496250462ff3e69b4cbd4b7d4000d475a029fbc28372` | 0.50000000 | 1 / 2 | 7.48870200 | 20084 | 0.00203600 | 0.4072% |
| micro 0.2 | `e8cf22c28ee38e21298884039e6857aa7de3a69328b99924c4ebe4a3989aa357` | 0.20000000 | 1 / 2 | 7.28666600 | 50037 | 0.00203600 | 1.0180% |
| micro 0.5 | `eff30027c87dee065651f5010273b25499f3ca37a778ec48700d2fb821d4dd1f` | 0.50000000 | 1 / 2 | 6.78463000 | 20101 | 0.00203600 | 0.4072% |

Creator の投げ銭は Supporter の1 KAS と Customer の0.5 KAS、計1.5 KASでした。少額試験の別入金は投げ銭集計に含めません。

最新のイメージでは、別の空ウォレットでブラウザの請求ボタンを操作し、QR の実描画を確認しました。ブラウザ確認用のポートは8813です。

## 固定入力による8金額の測定

Customer の通常入力 `3dadc4643da63e1d3a55496250462ff3e69b4cbd4b7d4000d475a029fbc28372:1`、**7.48870200 KAS**、1入力、宛先1と釣銭候補1、priority fee 0 の条件です。SDK が構築しなかった候補に手数料・mass の推定値を補っていません。0.1 KAS以下の SDK 拒否は同じ値と同じ P2PK の出力形状を用いた合成 UTXO の再現で `Storage mass exceeds maximum` を確認しました。1 KAS は構築のみ。補足として0.2 KASと0.5 KASを送信し、実ノードで承認を確認しました。0.2 KAS は固定入力を使い、0.5 KAS はその後の入力を再選定しました。

| 候補 KAS | sompi | SDK | 入力 / 出力 | 釣銭 KAS | SDK mass | 手数料 KAS | 比率 | 実ノード |
|---:|---:|---|---|---:|---:|---:|---:|---|
| 1 | 100000000 | 構築 | 1 / 2 | 6.48666600 | 10206 | 0.00203600 | 0.2036% | 未送信 |
| 0.1 | 10000000 | 拒否／storage mass | — | — | — | — | — | 未送信 |
| 0.01 | 1000000 | 拒否／storage mass | — | — | — | — | — | 未送信 |
| 0.001 | 100000 | 拒否／storage mass | — | — | — | — | — | 未送信 |
| 0.0001 | 10000 | 拒否／storage mass | — | — | — | — | — | 未送信 |
| 0.00001 | 1000 | 拒否／storage mass | — | — | — | — | — | 未送信 |
| 0.000001 | 100 | 拒否／storage mass | — | — | — | — | — | 未送信 |
| 0.00000001 | 1 | 拒否／storage mass | — | — | — | — | — | 未送信 |

今回送信して承認された Micropayment のうち小さい方は **0.2 KAS** です。これは入力と釣銭がこの検証条件だった場合の観測値です。

## 回帰、資金返却と再開

- 既存テスト53件と請求状態の新規テスト2件、合計55件が成功しました。最新イメージで HTTP 28ルート、到達不能 RPC を用いた非 Devnet 設定の HTTP 403、Chrome での QR 実描画と3画面の初期化を確認しました。
- 初回セッションと修正版セッションにそれぞれ21 KASを払い出しました。初回は承認済みの3返却で **20.991974 KAS**、修正版は10返却で **20.966354 KAS** を Faucet へ戻しました。合計 **41.958328 KAS** を返却し、全検証用ウォレット・請求アドレスの残高は0です。払い出し元の手数料を除く差額 **0.041672 KAS** は送金・返却費用です。回収不能な出力はありません。
- 同じ Chrome と公開ジャーナルで全手順を再実行し、追加の払い出し、支払い、返却が発生しないことを確認しました。送信済みのプレビュー ID で再度 submit を要求すると HTTP 409 でした。
