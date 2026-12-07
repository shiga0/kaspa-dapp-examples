# Phase 21 Native Subscription 検証記録

Phase 20 の通常 P2PK 請求照合、Vault の固定先返金と相対 DAA、Counter の Covenant 継承を再利用しました。Level 1 は手動更新、Level 2 は3期分6 KASの事前払い、Level 3 は1回2 KASの相対 DAA 支払い、Level 4 は Subscriber 署名による残元本の回収です。3回・6 KAS を採用し、最終出力が2 KASの通常支払いとなる形に制限しました。[時間モデル・信頼境界・一次資料](../examples/02-payments/subscription/README.md)

## 再現

既存の kaspa-dev-lab、Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、WASM/Python SDK v2.1.0 を用いました。既存アプリと検証セッションは維持しました。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8815:8787 --name kaspa-subscription-verification node-connection
docker exec -i kaspa-subscription-verification python3 -I -c '__file__="/app/02-payments/subscription/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/02-payments/subscription/tests/policy.py
```

別端末で Chrome と Python の `websockets` を使って再現します。検証用以外の Chrome プロファイルで実行しないでください。

```sh
profile=$(mktemp -d /tmp/kaspa-subscription-chrome.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9241 \
  --user-data-dir="$profile" about:blank
python3 -B examples/02-payments/subscription/tests/live.py 9241 /tmp/kaspa-subscription-verification.json
```

Phase 11 の公開ジャーナルで払い出し、提出済み TXID、状態の照合、返却を再開します。送信意図だけ残って TXID が不明な項目は自動再送しません。Covenant の期間は240 DAA、支出取引の locktime は0で、支払入力の sequence は240です。解約には相対待機制約を設けていません。

## 拒否の検証層

- ローカル Script で正しい継承、早期、支払額の増減、宛先、後継状態の不正を検査しました。
- 実ノードは早期支払、Provider 宛先の置換、増額、Covenant ID の置換、誤った後継状態、第三者署名による解約を拒否しました。直接 RPC の明示的拒否のみを集計しました。
- アプリは未精算の請求の重複発行、消費済み outpoint、完了および解約済み契約からの支払を HTTP 409 で拒否しました。
- 返金先改変・間隔改変の個別直接送信、過大手数料、mass 上限を狙った直接送信の実ノード試験は実施していません。DAA 間隔は構成引数と継承先 Script に固定し、支払い継承時にテンプレートが照合されます。

## 実 Devnet の承認取引

| 取引 | TXID | 支払・返金 KAS | 残元本 KAS | SDK mass | 手数料 KAS | Script bytes |
|---|---|---:|---:|---:|---:|---:|
| 初回手動請求 | `d64c2a97ddf3425c5b7844d407869e32343b19e229a1414c694103d407bbac21` | 2.00000000 | — | 5034 | 0.00203600 | — |
| 手動更新 | `609c959e06260b7d9ba1132d301631ae6ee1ac5e89c467e5135d53bbf128bdcd` | 2.00000000 | — | 5042 | 0.00203600 | — |
| 3期事前払い | `0a06cc0917bf128a864c97c50ddaf8fc56b5be12a06f703f574655877dcccba3` | 6.00000000 | — | 2036 | 0.00203600 | — |
| A Deposit | `4226c3cb45c093bd9fa6ac08f12671b41629d1aca38ecd9203d9a7e72f93479b` | — | 6.00000000 | 7113 | 0.01081300 | 465 |
| A 支払い・競合勝者 | `d0494eadbbe27bcde208cef9fa8e52f44938cb833a4a5755dbc784a5c814e98a` | 2.00000000 | 4.00000000 | 8509 | 0.01520900 | 465 |
| A 支払い2 | `15d1a05e046c13d6293907b9fbe5a9a13efd51675d02167eccca279952920457` | 2.00000000 | 2.00000000 | 16253 | 0.02295300 | 465 |
| A 最終支払い | `1e635d9deade2a1cb1ae98d889a9a51e8c170c4ce75e7ce8ef84f1d0c077a698` | 2.00000000 | 0.00000000 | 1693 | 0.00839300 | 465 |
| B Deposit | `4ef62934aa912251bf4ad518833e24131c09bce1b74d9b992ecb5d4d50104adf` | — | 6.00000000 | 8919 | 0.01261900 | 465 |
| B 支払い1 | `62d79291bc94625f2209d5c184e80c216a608605f6d20caac47e7c50c4a5aae1` | 2.00000000 | 4.00000000 | 8497 | 0.01519700 | 465 |
| B 支払い・解約競合の勝者 | `71ba830bb13db17770ce70999d46cf23a84d7db6bff1dc21d69201c4d11b2164` | 4.00000000 | 0.00000000 | 1759 | 0.00845900 | 465 |

手動は2 KASを2期分、事前払いは6 KASを1件で支出しました。A は毎回2 KASを払い、後継元本の 6 → 4 → 2 KAS と最終状態の終了を照合しました。A の最終出力は2 KASの通常 P2PK です。B は初回の2 KASの後、支払いと解約の競合で解約が成立し、残元本4 KASが Subscriber に着金しました。各取引の承認を REST と wRPC で確認し、古い状態の消費と新しい出力の同一 Covenant ID・金額を照合しました。

手動2取引は各0.002036 KAS。A の deposit から完了までのネットワーク費用は合計 0.05736800 KASで、Provider への6 KASと合わせた全役の総支出は 6.05736800 KASです。支払い手数料は Executor または Provider の独立入力に乗ります。A の3回の支払いに対する deposit・完了込みの平均費用は約0.019123 KAS／回でした。SDK mass の内訳は未計測です。Phase 20 の 0.2／0.5 KAS の観測は通常送金の別条件です。[Phase 20 測定](phase-20-payment-suite-verification.md)

### 競合送信

- race payment · 独立した2つの Borsh wRPC 接続で並列送信し、敗者 `ec89ee68d19cd8882e6fcfb38787c27fe1ce431511f20e5327a7a3c38d799d47` は拒否されました。REST でも未承認です。
- race cancel · 独立した2つの Borsh wRPC 接続で並列送信し、敗者 `87c9653846bfeebc670ffcbc6141f540ee1d615c11ebb41fe93d207de4e1310b` は拒否されました。REST でも未承認です。

## 回帰と資金返却

- 合成 Script の新規2件と既存55件、計57件の回帰テストが通過しました。HTTP 29ルート、到達不能 RPC を指定した非 Devnet 構成での HTTP 403、最新 UI の参加者・プラン・請求・Provider ダッシュボードを確認しました。
- 払い出し 33 KAS のうち、承認済みの 12件で Faucet に **32.88076100 KAS** を返却しました。支払、Deposit、解約、返却の費用は **0.11923900 KAS** です（Faucet の支出側費用を除く）。全参加者と請求アドレスの通常 KAS は0で、契約の有効出力と未回収元本は残っていません。
- 同一 Chrome と公開ジャーナルで再実行し、記録済みの支払い・競合結果・返却を再照合しました。追加の払い出し、ロック、支払い、返却は発生しませんでした。通信断で競合結果が不明になる故障注入は未実施です。
