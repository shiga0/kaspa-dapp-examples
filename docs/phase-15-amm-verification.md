# Phase 15 Native AMM 検証記録

## 環境と再現手順

既存の kaspa-dev-lab（Kaspa Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、Miner）を利用しました。ポート8804で検証し、既存アプリは再起動していません。Silverscript は Python SDK 2.1.0、取引構築と署名は WASM SDK 2.1.0 を使いました。[設計と公式参照先](../examples/04-defi/amm/README.md) · [ブラウザ操作](../examples/04-defi/amm/USAGE.md)

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8804:8787 --name kaspa-amm-verification node-connection
docker exec -i kaspa-amm-verification python3 -I -c '__file__="/app/04-defi/amm/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/04-defi/amm/tests/policy.py
python3 -B examples/03-assets/shared/verification/test_session.py
```

自動検証には Python の `websockets` と、別端末で稼働するローカル Chrome を使用します。

```sh
profile=$(mktemp -d /tmp/kaspa-amm-chrome.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9234 \
  --user-data-dir="$profile" about:blank
python3 -B examples/04-defi/amm/tests/live.py 9234 /tmp/kaspa-amm-verification.json
```

Phase 11 の共通ジャーナル・再試行を再利用しました。Faucet、交換、競合送信、返却の意図を先に保存し、TXID 不明を自動再送しません。同じ Chrome とジャーナルで再実行し、追加払い出しや決済を行わずに照合できました。

## 達成範囲

Level 1 の両方向を実 Devnet で確認しました。LP の回収を伴う Level 3 は未実装のため、初期流動性を **1,000 KET / 10 KAS** に制限しました。Level 2 の0.3%手数料と Level 4 の LP Token も未実装です。500 KASプールの実ノード試験は実施していません。Phase 14 の ROADMAP に売り側のみの達成範囲を明記しました。

## 実 Devnet の状態遷移

1 KAS の入力で Bob が90 KETを取得し、Reserve は910 KET / 11 KASになりました。逆交換でその90 KETを払い、Bob が0.99 KASと返却担保1 KASを受け取りました。Reserve は1,000 KET / 10.01 KASに戻りました。Carol の連続交換後、Bob と Carol が同じ Pool UTXOに対し、別々の資金入力と受取先を使う取引を独立した Borsh wRPC 接続から並列送信しました。一方だけが承認され、敗者は新しい Pool outpoint で再見積もりできました。各承認は REST と wRPC で照合し、旧 outpoint の消費と、wRPC 上の新しい Reserve 実額を確認しました。KET の合計は各段階で10,000、不変積は非減少でした。

| 操作 | TXID | Pool KET / KAS | 積 KET·sompi | mass | 手数料 KAS |
|---|---|---|---:|---:|---:|
| mint | `060cb813251933015bc351dd319b6226ad9b4270d2a7de5fcdfe18e0fd04da58` | — | — | 41783 | 0.04548300 |
| initialize | `f8492188ecf34a2fe3867175354283d5059d6eb98754f3af475669a728323967` | 1000 / 10.00000000 | 1000000000000 | 42204 | 0.04890400 |
| buy | `5b190a2ab33f308b1250522a7713a06d5638cc8059317f5c1a81385edb2b0f4f` | 910 / 11.00000000 | 1001000000000 | 40540 | 0.04724000 |
| sell | `7dc347caa1b51530693e23e2e163f617b9fadfb29905e3c481d0f6164ee13705` | 1000 / 10.01000000 | 1001000000000 | 4172 | 0.01387200 |
| sequential | `5e38c1948c109cf6cf07ffe10f2e8ed4004cf774a331e607ca8e35a095196857` | 910 / 11.01000000 | 1001910000000 | 40543 | 0.04724300 |
| race | `22fa034b165ab474eb61e1651181012f65bd0ef88bc92178d21aaec12f1f29d6` | 835 / 12.01000000 | 1002835000000 | 42571 | 0.04927100 |

競合の勝者は carol でした。敗者 `ae0b3e505dd5f2628602896e74f67b57070976a2eef09149eb4f99f6adc795db` はノードが拒否し、REST でも未承認でした。

## 異常系と回帰

- **アプリ**は未入金、最小受取未達、古い Pool outpoint を HTTP 409、ゼロと負値を HTTP 400、Testnet 設定を HTTP 403 で拒否しました。
- **ローカル Script** は3件が通過しました。両方向の受取額、初回の整数丸め、最小受取額、Reserve の実額差、ゼロ・負値・上限を検査しました。
- **実ノード**は KET 出力の水増し、KAS Reserve 出力の減額、Covenant ID の差し替え、Script の最小受取額違反を拒否しました。通信エラーは拒否件数に含めていません。
- **回帰**は既存41件（Node 15、既存 Script 23、共通検証3）と既存画面、AMM 画面、Node Connection API の HTTP 照会が通過しました。
- 別の実在する Token の混入、不正な逆交換の宛先、署名後の改変、ネットワーク手数料・mass の境界を狙う取引の実ノード試験は未実施です。

## 資金返却と拘束中の出力

Issuer、Alice、Bob、Carol に順に3、12、6、6 KASを払い出しました。通常 KAS は 5 件の承認済み取引で Faucet に 11.71603700 KASを返却し、全役の通常残高が0でした。以下は Covenant が保持する出力です。

- `f8492188ecf34a2fe3867175354283d5059d6eb98754f3af475669a728323967:1` · issuer · 9000 KET · 1.00000000 KAS
- `5e38c1948c109cf6cf07ffe10f2e8ed4004cf774a331e607ca8e35a095196857:1` · carol · 90 KET · 1.00000000 KAS
- `22fa034b165ab474eb61e1651181012f65bd0ef88bc92178d21aaec12f1f29d6:0` · pool · 835 KET · 12.01000000 KAS
- `22fa034b165ab474eb61e1651181012f65bd0ef88bc92178d21aaec12f1f29d6:1` · carol · 75 KET · 1.00000000 KAS
