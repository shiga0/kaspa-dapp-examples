# Phase 24 Native Oracle 検証

## 構成と再現

ローカル Devnet v2.1.0、既存 kaspa-dev-lab、Borsh wRPC、REST、Simply Kaspa Indexer、既存 Wallet と Faucet を使用。WASM SDK v2.1.0 はメッセージ署名、取引署名と組み立て、Python SDK v2.1.0 は Silverscript のコンパイルとテンプレートの取得を担当。検証用アプリを独立ポートで起動した。[設計・一次資料](research/oracle-design.md) · [画面の操作手順](../examples/04-defi/oracle/USAGE.md)

    docker compose build node-connection
    docker compose run -d --rm --no-deps -p 127.0.0.1:8827:8787 --name kaspa-oracle-verification node-connection
    PYTHONDONTWRITEBYTECODE=1 python3 examples/04-defi/oracle/tests/live.py 9247 /tmp/kaspa-oracle-final-public.json 8827

ローカル Chrome の DevTools ポートは 9247。専用ブラウザプロファイルと Python websockets を使用。Wallet・Faucet・参加者生成はブラウザ操作、取引シナリオは同一セッションの HTTP API を使用。共通公開ジャーナルは払い出し前と書き込み前にチェックポイントを作る。TXID 不明時は公開履歴を照合し、自動再送を避ける。既存セッションで読み取りを再試行する。承認は REST の accepting block と wRPC のチェーンブロックを照合し、新旧 UTXO は wRPC で検査する。

## 到達レベル

| Level | 状況 |
|---|---|
| 1 Signed Price Feed | 固定形式のメッセージを3役が独立に署名。WASM SDK の個別署名検証と、登録鍵・ドメイン・ラウンド・時刻窓の確認 |
| 2 On-chain Oracle State | Round 1 の 0.050 USD から 0.052、0.048、0.039 付近へ更新。正の価格、厳密なラウンド増加、正規 ID、テンプレート、1 KAS 元本を維持 |
| 3 Multi-publisher | 0.050、0.051、0.200 USD の署名報告の中央値が 0.051 USD。中央値はオフチェーン。オンチェーン更新では A+B、A+C、B+C が選択された同一価格を2署名で承認 |
| 4 Oracle Consumer | 別 Covenant が同時消費した Feed の ID と P2SH テンプレートを検証し、閾値・最低ラウンド・固定受取先・1 KAS を強制。同じラウンドで2件を順次支払った |
| 5 Advanced Oracle | Publisher rotation、pause、slashing、複数ペア、信頼区間、独立 Attestation UTXO は研究範囲 |
| Freshness | オンチェーンの厳密な期限上限は未達。署名時刻とラウンド下限は期限上限を保証しない |

## 負例と競合

| 検証層 | 結果 |
|---|---|
| WASM SDK とアプリ | 署名・価格・登録鍵・Pair・Scale・Network・Oracle ID の改変、別ラウンド、古い観測、未来時刻、重複 Publisher、報告・承認不足、負数、ゼロ、整数上限超過を拒否 |
| 実ノード Feed | ゼロ価格、同一ラウンドの再利用、同一 Publisher、未登録鍵への署名変更、元本減少、Covenant ID の置換を拒否 |
| 実ノード Consumer | 価格・最低ラウンド条件違反、不正な受取先、支払額変更、同一 Script と同一価格を持つ別 Genesis を拒否 |
| 並列更新 | 独立した Borsh wRPC 接続と異なるスポンサーで同じ Feed を同時更新。片方が承認。敗者の旧 outpoint および消費済み Consumer はアプリが拒否 |
| ネットワーク | 隔離された Simnet 設定で Oracle API は 403 |

最大 transaction mass・最大手数料のノード境界、競合更新と Consumer 支払いの混合レース、任意メッセージ署名の Script 内照合は未実施。価格・時刻の客観的な正しさ、発行者の分散運用、誤データ源への耐性は別の課題。[信頼モデルと Lending/Stablecoin への接続](research/oracle-design.md)

最新版でも二条件を分離して検証した。Round 1 で価格が 0.050 USD のとき、最低ラウンドを1にした支払いの閾値0.040 USD違反、閾値を0.060 USDにした支払いの最低ラウンド2違反をそれぞれ実ノードで拒否。拒否時の TXID は価格が `bb63307d3643fbb1e46f7cf1f0da06a1e4f92ad898efa650ee7d804771ef77ea`、ラウンドが `b0c7460dc32a1e8554ae55044c2cbb1b97fc5f911b01fe4ee9d9578c8dfdd063`。同一セッションで両方を返金し、Oracle を閉じた。

## 実測

論理 Oracle ID は `066c364c0ba9837ba9306d56cb1fa44ec0a9402c04d1d72dbfeb68a0d157f4f9`、KIP-20 Covenant ID は `3615a4659fae9b72ad616af0c5a8a7386533d3a5bda000a8626b25caf63767c8`。
Feed Script は 727 bytes、Consumer Script は 678 bytes。この検証の Round 1 レポートは 206 bytes、SDK のメッセージ署名は 64 bytes。
以下の承認差分はアプリの送信直前時刻から wRPC で取得した承認ブロックのヘッダー時刻までの差。Indexer 表示遅延と別で、測定条件はこのローカル Devnet に限る。

| 操作 | TXID | Round / 整数価格 | 入力 / 出力 | SDK mass | Network fee KAS | 承認差分 ms |
|---|---|---:|---:|---:|---:|---:|
| initialize | `490594da2cbe61c90fb636c6e48402d88bf8b957226a64913ecac3023d5fd2d0` | 1 / 5000000 | 1 / 2 | 40,116 | 0.04381600 | 150 |
| payment-a | `2d5af208b16e2823ea3570b9a8f301ee11a6014792c6f82f1e1f3d36af632854` | — | 1 / 2 | 10,143 | 0.01384300 | 159 |
| payment-b | `72804785c0e6f11cfaaedf25604171d9d5f4e76fe0c0ba9064a3d4623edeb652` | — | 1 / 2 | 10,184 | 0.01388400 | 272 |
| round-2 | `19472bb44327fdf7fc0c56bf09312f97b7107acde7852036a6f5751d261e1590` | 2 / 5200000 | 2 / 2 | 30,102 | 0.03680200 | 125 |
| round-3 | `e92cc61107b4b8af60dbf811a3270d5a5bd37ff49cfbdacac36ef0921d42582a` | 3 / 4800000 | 2 / 2 | 30,055 | 0.03675500 | 462 |
| race | `7fd27250fcee88e41873af736283762c75f79738f1f8997fa3a44474dd98e47b` | 4 / 3900000 | 2 / 2 | 15,054 | 0.02175400 | 64 |
| clone | `09a5cb1e28a330824c968534005f37194844ad67d2e67565d61f6ddbd3e3d60c` | 4 / 3900000 | 1 / 2 | 40,262 | 0.04396200 | 163 |
| pay-a | `58c0d0ba930383f7a5c5c57f1d4a55a2c33cadd10a8190c1d6ad33dddbb1d765` | 4 / 3900000 | 3 / 3 | 31,249 | 0.04094900 | 270 |
| pay-b | `828396572325848034b0c844301ee2828baea2e4653197f873c5cd2b8de06afd` | 4 / 3900000 | 3 / 3 | 31,153 | 0.04085300 | 96 |
| lock-refund | `9bebf8320094869eab8eecd02eba96b98ce21c2f81db8375211c35c1c92a81c1` | — | 1 / 2 | 10,375 | 0.01407500 | 284 |
| refund | `927c0983f87ce5cfe31db6fcb875904f75f182a55bdd99d328a3007a26fb79c1` | — | 2 / 2 | 1,972 | 0.00867200 | 96 |
| close-clone | `9cfb322537e6fbca597bc3fd860f9f360075301b394bea54d207eb91c2858076` | — | 2 / 2 | 2,021 | 0.00872100 | 25 |
| close | `e19fb46d01b1688c044b246cd33f80e0a51652c0126d7fbb45fc76c4a861caa2` | — | 2 / 2 | 2,021 | 0.00872100 | 397 |

更新競合の敗者は `3bb29cca53fcee9d5abf93bcba0312a8cecfa77c7e7a1e903bf6ad94f8166bf1`。実験用の別 Genesis は `d3f41095b6514524ecf4e919984ec95745e10578fa88d7efd991c511e280d037`。両者の Script は同一だった。
Oracle、別 Genesis、個々の Consumer はそれぞれ 1 KAS。2件の決済で受取先への各1 KASを確認し、未決済1件を返金。2つの Feed を閉じて元本を回収。

## 資金返却と回帰

- 予備試験は 16.00000000 KAS を払い出し、6 件で 15.89860800 KAS を返却。全参加者の通常残高ゼロ。未回収の Oracle・Consumer UTXO はゼロ。
- 本試験は 14.00000000 KAS を払い出し、8 件で 13.63207300 KAS を返却。全参加者の通常残高ゼロ。未回収の Oracle・Consumer UTXO はゼロ。

- 価格条件とラウンド条件を個別に試した追加セッションは 5.00000000 KAS を払い出し、4 件で 4.88207000 KAS を返却。全参加者の通常残高ゼロ。

予備試験では Covenant ID を持たない Consumer を照合する際に wRPC の null とアプリの undefined の差が判明。予備セッションを維持して照合だけを修正し、返金・Feed 終了・Faucet 返却を確認した。修正版は最初から全シナリオを実行した。

ブラウザの個別署名検証と小口返却を最新版で別途確認。0.17021700 KAS の払い出し `c3e63e9627bab71cc776126a57e61bdc3028fbfc63bc4fce71797bfe29de49b1` から、SDK の経路で 0.16859300 KAS を返却 `cfb645a495ce37a3e1531b8ed12efa192e60f38d0b396076c60f61a79ce4586b`。Mass 1,624、fee 0.00162400 KAS、通常残高ゼロ。

既存回帰60件と追加の署名テスト3件が通過。
