# Phase 11 Native Ticket 検証記録

## 環境と再現手順

既存の kaspa-dev-lab（Kaspa Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、Miner）を利用した。ポート8798の検証用アプリで Python SDK 2.1.0 と WASM SDK 2.1.0 を使用した。Phase 12 の番号は維持した。設計、セキュリティと時間制約、Marketplace との関係は [Ticket README](../examples/03-assets/ticket/README.md) に記載した。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8798:8787 --name kaspa-ticket-verification node-connection
docker exec -i kaspa-ticket-verification python3 -I -c '__file__="/app/03-assets/ticket/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/03-assets/ticket/tests/policy.py
python3 -B examples/03-assets/shared/verification/test_session.py
```

ブラウザ操作は [使い方](../examples/03-assets/ticket/USAGE.md) を参照。自動検証にはホストの Python、`websockets`、Chrome が必要。専用プロファイルの Chrome は別のターミナルから起動し、検証ランナー終了後も維持する。

```sh
profile=$(mktemp -d /tmp/kaspa-ticket-chrome.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9228 \
  --user-data-dir="$profile" about:blank

python3 -B examples/03-assets/ticket/tests/live.py 9228 /tmp/kaspa-ticket-verification.json
```

## 検証基盤の改善

Phase 4〜7では、一時セッションの喪失や検証途中での終了により通常 KAS や契約出力が残った事例を確認した。Phase 8 では同じセッションで HTTP 502 から復帰できた。Phase 9と10では通常 KAS を回収し、契約上の1 KAS出力を記録した。Phase 12 初回は承認後の UTXO 照合を一度で判定して停止し、通常 KAS と NFT の合計327.919278 KASを回収できなかった。

今回のランナーは承認と新旧 UTXO の読み取りを期限内で再試行し、HTTP 502 等の一時エラーを区別する。恒久的な4xx と、反映待ちタイムアウトは別の扱いになる。送信・Faucet 払い出し・返却の意図を先に公開ジャーナルへ保存し、TXID が確定したものだけを追跡する。TXID 不明の操作は自動で再送せず、公開情報と照合する。Chrome とアプリをランナーから独立させ、同じセッションとジャーナルで再開できる。秘密鍵とブラウザの認証情報はジャーナルに保存しない。

初回完走後に同じ Chrome とジャーナルからランナーを再実行した。Organizer の一時セッションを維持し、Faucet の3件を再送せずに照合した。Verify Ticket の画面で genesis・現行 Covenant・メタデータの照合に成功し、再実行後も全役の通常残高は0だった。

[Phase 4](phase-4-timelock-verification.md) · [Phase 5](phase-5-multisig-verification.md) · [Phase 6](phase-6-vault-verification.md) · [Phase 7](phase-7-escrow-verification.md) · [Phase 8](phase-8-crowdfunding-verification.md) · [Phase 9](phase-9-token-verification.md) · [Phase 10](phase-10-nft-verification.md) · [Phase 12](phase-12-marketplace-verification.md)

## 実 Devnet の正常系

Organizer、Alice、Bob に各5 KASを順に払い出した。Validator は受付署名のみを担当した。3枚を発行し、Ticket ID がすべて異なることを確認した。Scenario A は Alice → Bob と移転し、Bob と Validator が同じ取引に署名して Used になった。Scenario B は同一イベントの別 ID で、他のチケットの利用後も Unused を維持した。Scenario C は同じ Unused UTXO に対し、独立 Borsh wRPC 接続から異なる有効な利用取引を並列送信した。1件だけ承認された。REST と wRPC による承認と新旧 UTXO、同じ ID・Metadata Hash・1 KAS を照合した。

| シナリオ | 操作 | TXID | 手数料 KAS | mass |
|---|---|---|---:|---:|
| A | 発行 | `48c32007592bfed064a1273dca4fcb6134b26ca69358908302607920bb5e1d8b` | 0.04422700 | 40527 |
| A | Bob へ移転 | `e77b1727322e88e0e7a4d1c6995aeba0ead398327684b8e3464a28586325c22f` | 0.03371300 | 27013 |
| A | 利用 | `b2c2f811bb3e2a9e0de8f333c452482f988b59f7986dcf305c3ffa1acb30d375` | 0.03371300 | 27013 |
| B | 別発行 | `fdef83c1c8e2725e2970780057c1841ae50003e1ab7bedfe74df7563e5c25379` | 0.04460800 | 40908 |
| C | 別発行 | `c1e6a822d50597d236bbd354e2b29b462b27950d8645df991d765c7406379e20` | 0.04562500 | 41925 |
| C | 競合で承認された利用 | `84072dd405c074c6720640d12e67abfa9250c4e8d20a3e0c87348d17b5656b57` | 0.03364300 | 26943 |

競合で拒否された取引は `e85415f5db2283dad92152c11011b2f34c78ea8800c6c58a50dfa26695926e5c`。

## 異常系と回帰

- アプリは片方だけの署名での利用、Used の移転、使用済み outpoint の再使用を HTTP 409 で拒否した。Testnet 設定で HTTP 403。
- ローカル Script テスト3件は、2経路の ABI、単一後継と元本維持、Used からの利用・巻き戻しを検査した。
- 実 Devnet ノードは Owner 単独、Validator 単独、未登録 Validator、無効な署名、複製、Metadata Hash・Event ID・Validator 公開鍵・Ticket ID の差し替え、元本の半額を手数料に回す取引、Used からの巻き戻しを拒否した。
- 既存 Node テスト15件、Marketplace・NFT・Token のポリシーテスト12件、検証基盤テスト3件が通過した。
- 偽 Organizer が別 genesis を作って提示する試験、未登録所有者の移転を実ノードへ直接送る試験、残高・手数料・mass の境界試験は未実施。Verify はセッションで信頼した Organizer の発行だけを対象とする。

## 資金返却

Faucet に 3 取引で 11.75130100 KAS を返却し、通常 KAS 残高が全役で0になった。以下の3枚が契約どおり各1 KASを保持する。回収可能な通常 KAS の未回収分はない。

- `b2c2f811bb3e2a9e0de8f333c452482f988b59f7986dcf305c3ffa1acb30d375:0` · bob · Used · 1 KAS
- `fdef83c1c8e2725e2970780057c1841ae50003e1ab7bedfe74df7563e5c25379:0` · alice · Unused · 1 KAS
- `84072dd405c074c6720640d12e67abfa9250c4e8d20a3e0c87348d17b5656b57:0` · alice · Used · 1 KAS
