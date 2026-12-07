# Phase 14 Native Orderbook 検証記録

## 環境と再現手順

既存 kaspa-dev-lab の Kaspa Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、Miner を使用しました。別ポート8802の既存 Compose アプリ構成で検証し、他のアプリを再起動していません。Silverscript のコンパイルは Python SDK v2.1.0、署名と取引構成は WASM SDK v2.1.0 を利用しました。[設計と仕様参照](../examples/04-defi/orderbook/README.md) · [ブラウザ操作](../examples/04-defi/orderbook/USAGE.md)

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8802:8787 --name kaspa-orderbook-verification node-connection
docker exec -i kaspa-orderbook-verification python3 -I -c '__file__="/app/04-defi/orderbook/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/04-defi/orderbook/tests/policy.py
python3 -B examples/03-assets/shared/verification/test_session.py
```

自動検証は Python の `websockets` と、別ターミナルで維持する専用 Chrome プロファイルを使います。Phase 11 の共通ジャーナルと再試行、Phase 12 の独立 wRPC 接続を再利用しました。Faucet 払い出し・送信・返却の意図を先に保存し、TXID 不明の操作は自動再送しません。完走後に同じ Chrome セッションとジャーナルで再実行し、払い出し・約定・返却の重複なしで履歴と通常残高0を再確認しました。

```sh
profile=$(mktemp -d /tmp/kaspa-orderbook-chrome.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9232 \
  --user-data-dir="$profile" about:blank

python3 -B examples/04-defi/orderbook/tests/live.py 9232 /tmp/kaspa-orderbook-verification.json
```

## レベルの範囲

- Level 1 は個別の売り注文を扱います。Maker の署名は出品と取消に必要で、約定時は買い手が KAS 入力を署名します。
- Level 2 の買い注文は未実装です。KAS のロックから別の Token UTXO へ跨がる正規状態の照合が必要です。
- Level 3 は売り注文の部分約定を扱います。整数 sompi 単価と整数数量の積で代金を計算します。
- Level 4 の交差注文マッチングと価格・時間優先のコンセンサス保証は実装していません。売り板と最良売値は、このセッションの既知 UTXO から導出します。

## 実 Devnet の約定と競合

初期発行は1,000 KET。全量約定、取消、3段階の部分約定、買い手同士の競合、約定と取消の競合を、別々の注文で確認しました。18件の有効取引の承認と、現行出力・消費済み出力を REST と wRPC で照合しました。競合の敗者2件は REST でも未承認でした。

| 操作 | TXID | 約定数量 / Maker 着金 | mass | 手数料 KAS |
|---|---|---|---:|---:|
| A 出品 | `76dfd807136010436696f9bc0e6761d82abd1e7aec6fecbb610adbd284bccf4b` | — | 31256 | 0.03795600 |
| A 全量約定 | `b92c481509a282e0f74ec242425fdcf309354805c03267bffa922963806e61d8` | 100 KET / 50 KAS | 39861 | 0.04656100 |
| C 出品 | `85f4d6e761b33858b9726bbde7e51fc1eedfadb82b73203a742875efcb042961` | — | 38436 | 0.04513600 |
| C 取消 | `e6ff0060004a65add08a76263d5fc3b5bf2b6e30000787848fe1586b4659b199` | — | 38436 | 0.04513600 |
| D 出品 | `433d0d66f17f65ffb119c44013e6242ad733766d1e7e78b5e26a39dfe8712f07` | — | 38433 | 0.04513300 |
| D 部分約定（残70） | `5bcea98266d9f6c5e6ea0ed8eabbb650ab3cb7ed8713338aa26ba2b34c89c247` | 30 KET / 15 KAS | 80218 | 0.08691800 |
| D 部分約定（残50） | `4c6c7c2be253782a4a1dc4013ecb5b24508ef85b654b34a905a716dd2be10ac1` | 20 KET / 10 KAS | 80506 | 0.08720600 |
| D 残量約定 | `5b1e9c315ffaac6d45b56e2073dce0a024bd8ec3fde4d7b2eb966f6256aadc27` | 50 KET / 25 KAS | 39878 | 0.04657800 |
| E 出品 | `bac89db30aef4f7819038ecee9343ea69af28952d4e10864539914334c026df8` | — | 38433 | 0.04513300 |
| E 買い手同士の勝者 | `04e630a86e3ed08d5e7709a72795b2461d8b87f4fbb0b699ae3ddc000c051159` | 100 KET / 50 KAS | 39506 | 0.04620600 |
| F 出品 | `c2dd6b86bec3ccedaf6a0c8489af774210f5602fff6cd926d1dc3752e895c794` | — | 38436 | 0.04513600 |
| F 約定と取消の勝者 | `22e8b903a14e1c6ba0453fcbb28eecada41ddd4e66bf032560f7789602fd319b` | — | 38436 | 0.04513600 |

Bob と Carol の約定は別 Borsh wRPC 接続で並列送信し、carol の `fill` だけが承認されました。敗者 `ec744a137c3ac71cf670eebfc42674fe81b904260a456fcca9d65f944f6d7412` はノードが拒否しました。

約定と取消は別 Borsh wRPC 接続で並列送信し、alice の `cancel` だけが承認されました。敗者 `a1b354939cfc030c3a9baabbf0270a8b4cbd1df387343db4b6029fc863ce11f2` はノードが拒否しました。

## 異常系と回帰

- ローカル Script テスト4件が通過しました。全量・部分約定の成立、代金・支払先、残数量・単価の変更、ゼロ・負値・整数境界を検査しました。
- 実ノードは過少支払い、支払い省略、Maker 以外への支払い、数量水増し、Covenant ID 差し替え、不正な Maker 署名の取消を拒否しました。
- ゼロ数量の合成取引は検証 API が HTTP 502 を返したため、その試行はノード拒否と数えていません。ゼロ数量の制約はローカル Script で検証し、通常の約定 API はゼロ・負値を HTTP 400 として扱います。同じ Chrome セッションとジャーナルで検証を再開しました。
- 未入金の発行をアプリが HTTP 409、Testnet 設定を HTTP 403 で拒否しました。既存テスト37件（Node 15、既存 Script 19、共通検証3）と既存画面・Orderbook・Node Connection API の HTTP 確認が通過しました。
- 別の実在する Token 系譜を混ぜる取引、署名後に受取先を変える取引、KAS 元本や手数料・mass の境界を狙う取引は実ノード未試験です。

## 資金返却と未決済出力

Issuer、Alice、Bob、Carol に順に12、8、225、65 KASを払い出しました。通常 KAS は 9 件の承認済み取引で Faucet に 300.90131800 KASを返却し、Dave を含む全役の通常残高が0になりました。未決済注文と未回収の通常 KAS はありません。最終 KET の合計は1,000。以下の Token UTXO は契約上の1 KASを各出力に保持します。

- `b92c481509a282e0f74ec242425fdcf309354805c03267bffa922963806e61d8:0` · bob · 100 KET · 1 KAS
- `e6ff0060004a65add08a76263d5fc3b5bf2b6e30000787848fe1586b4659b199:0` · alice · 100 KET · 1 KAS
- `5bcea98266d9f6c5e6ea0ed8eabbb650ab3cb7ed8713338aa26ba2b34c89c247:0` · bob · 30 KET · 1 KAS
- `4c6c7c2be253782a4a1dc4013ecb5b24508ef85b654b34a905a716dd2be10ac1:0` · bob · 20 KET · 1 KAS
- `5b1e9c315ffaac6d45b56e2073dce0a024bd8ec3fde4d7b2eb966f6256aadc27:0` · bob · 50 KET · 1 KAS
- `04e630a86e3ed08d5e7709a72795b2461d8b87f4fbb0b699ae3ddc000c051159:0` · carol · 100 KET · 1 KAS
- `25f3bfbd5994a262562e43f21f7665860adbb7ffcfc9af1b4c7b7ffcaccfc29c:1` · issuer · 500 KET · 1 KAS
- `22e8b903a14e1c6ba0453fcbb28eecada41ddd4e66bf032560f7789602fd319b:0` · alice · 100 KET · 1 KAS
