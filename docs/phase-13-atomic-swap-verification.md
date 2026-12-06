# Phase 13 Native Atomic Swap 検証記録

## 環境と実行手順

既存の kaspa-dev-lab（Kaspa Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer）を利用しました。検証アプリはポート8800に起動し、既存アプリのセッションを維持しました。Python SDK 2.1.0 は状態と呼び出しのコンパイルに、WASM SDK 2.1.0 は取引構築、署名、mass 計算、送信に使いました。[設計と参照先](../examples/04-defi/atomic-swap/README.md) · [ブラウザ操作](../examples/04-defi/atomic-swap/USAGE.md)

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8800:8787 --name kaspa-swap-verification node-connection
docker exec -i kaspa-swap-verification python3 -I -c '__file__="/app/04-defi/atomic-swap/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/04-defi/atomic-swap/tests/policy.py
python3 -B examples/03-assets/shared/verification/test_session.py
```

自動検証にはホストの Python、`websockets`、専用 Chrome プロファイルを使用します。Chrome を別ターミナルで維持します。

```sh
profile=$(mktemp -d /tmp/kaspa-swap-chrome.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9230 \
  --user-data-dir="$profile" about:blank

python3 -B examples/04-defi/atomic-swap/tests/live.py 9230 /tmp/kaspa-swap-verification.json
```

Phase 11 の共通ジャーナルと読み取り再試行を利用しました。Faucet、決済、競合試験、返却の意図を先に記録し、TXID が不明な操作は再送しません。REST の承認と wRPC の仮想チェーン、現在 outpoint および数量を照合します。鍵とセッション認証情報はジャーナルに保存しません。完走後に同じ Chrome セッションとジャーナルで再実行し、Faucet や決済を再送せず、承認と残高を確認しました。

Level 3 の Offer は対象外です。双方署名で支払条件を固定し、Token の Script は各 ID の数量と所有者を検証します。新規 Swap 用 Token を使用し、既存 Phase 9 Token の移行は行いません。

## レベル別の検証

- **Level 1:** Alice の100 KETが Bob に移り、同じ取引の通常 KAS 出力から Alice に50 KASが着金しました。KET の供給量は1,000でした。
- **Level 2:** Alice に200 KEU、Bob に100 KET が同じ取引で移り、それぞれ独立した genesis と供給量1,000を確認しました。
- **Level 3:** Offer・板・AMM は今後の設計範囲です。

| 取引 | TXID | mass | ネットワーク手数料 KAS |
|---|---|---:|---:|
| KET/KAS | `d620ab5fe5e8bd8f0d99024e55dcb9ed000594ae69f67e1e9b34f15cbf12ed3c` | 39506 | 0.04620600 |
| KET/KEU | `3993288e4ee89f78dc7be397fb83f4d6629a3939129dbdb5a0c078370cc2aec4` | 65927 | 0.07562700 |

REST で9取引の承認を個別に照会し、wRPC で消費された8 outpoint の消失と、最終6 Token UTXO の ID・1 KAS を照合しました。

## 競合送信

Alice の同じ100 KETと Carol の同じ通常 KAS 入力を使い、手数料とお釣りだけ異なる二つの双方署名済み取引を組み立てました。独立した Borsh wRPC 接続から並列送信し、`191fd4d96f55cd52cae73b737515db42d9e013bbf73e1d7f6bd7d0e91e8a2cc7` だけが承認されました。REST で100 KETを保持する1 KAS 出力、Alice への50 KAS、Carol へのお釣りを照合しました。敗者 `6f5803bff463383be36d5cb2e7ad37dc9f90bc67432392bfa3b63add28984985` はノードに拒否され、REST は HTTP 404 でした。この試験は Carol の二つの提案を競合させました。Bob と Carol が別々の資金入力で競合する試験は未実施です。

## 異常系と回帰

- **アプリ:** Alice の署名だけでの実行を HTTP 409、Testnet 設定を HTTP 403 で拒否しました。
- **ローカル Script:** 4件が通過しました。独立 ID の判定、異なる ID による後継差し替え、同系列の複数入力、数量の水増し、分配後の数量の改変を検査しました。
- **実 Devnet ノード:** KET 出力の水増し、Covenant ID の改変、所有者署名なし、署名後に KAS 支払いを削除した取引を拒否しました。別 ID を含む有効な同時交換も確認しました。
- **回帰:** 既存の Node テスト15件、Ticket、Marketplace、NFT、Token のポリシーテスト計15件、Phase 11 の共通検証テスト3件が通過しました。既存の画面と Node Connection API の HTTP 応答を確認しました。

異なる ID から発行済み数量を借りる攻撃の実ノード試験は、差し替え ID の拒否と独立 ID の正常交換までです。手数料不足・mass 超過・過大な手数料の境界試験は未実施です。

## テスト資金の返却

Issuer に9 KAS、Bob に65 KAS、Carol に60 KASを順に払い出しました。通常 KAS は 5 件の承認済み取引で Faucet に 127.42313699 KASを返却し、4役の通常残高がすべて0になりました。通常 KAS の未回収出力はありません。次の6 Token UTXO は各1 KASを保持しています。

- `d620ab5fe5e8bd8f0d99024e55dcb9ed000594ae69f67e1e9b34f15cbf12ed3c:0` · bob · 100 KET · 1 KAS
- `bee9e051ead8cd0b47a1599a9cfbfa51504f2daec5d0840941c7dfe282d10a7e:1` · issuer · 800 KEU · 1 KAS
- `3993288e4ee89f78dc7be397fb83f4d6629a3939129dbdb5a0c078370cc2aec4:0` · bob · 100 KET · 1 KAS
- `3993288e4ee89f78dc7be397fb83f4d6629a3939129dbdb5a0c078370cc2aec4:1` · alice · 200 KEU · 1 KAS
- `f410fa4da2659ce3932d74ce077038170626811cef75e9ce90353cb2300ab391:1` · issuer · 700 KET · 1 KAS
- `191fd4d96f55cd52cae73b737515db42d9e013bbf73e1d7f6bd7d0e91e8a2cc7:0` · carol · 100 KET · 1 KAS
