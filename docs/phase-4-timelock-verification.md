# Phase 4 Timelock 検証記録

検証日 2026-12-06（日本時間）。既存 kaspa-dev-lab のローカル Devnet kaspad 2.1.0、CPU Miner、Borsh wRPC、REST、Simply Kaspa Indexer を使用しました。

## 再現方法

```sh
docker compose config --quiet
docker compose up -d --build
for suite in examples/01-basics/tests/*.test.mjs examples/05-governance/voting/tests/*.test.mjs examples/06-security/timelock/tests/*.test.mjs; do
  docker compose exec -T node-connection node --input-type=module < "$suite"
done
```

ブラウザで Wallet を作り Faucet から入金し、**Security → Timelock** を開きます。初期値の **1 KAS** と **600 DAA score units** を指定し、**Compile** と **Create Timelock** を実行します。承認後、目標 DAA を超える前に **Test Early Unlock** を押します。既存 Miner による DAA の進行を待ち、**Refresh** で **Ready to unlock** を確認してから **Unlock** を押します。 [日本語の操作・仕様ガイド](../examples/06-security/timelock/README.md)

## 設計と検証範囲

- v2.1.0 の取引確定判定は、非最終入力を持つ DAA locktime について `評価 DAA > locktime` を要求します。Silverscript の CLTV はスクリプトの下限と取引 locktime のドメインを検査し、その入力を最終 sequence にする回避も拒否します。
- 早期検証の取引は、正規所有者が署名しつつ locktime を 0 に固定しています。チェーンが進んだ後も契約の下限を満たさないため、テスト用回収が後から有効になることを避けられます。
- ローカル検証では公式 Python SDK に合成取引を渡しています。Fee や mempool の判定は含まれません。実取引は公式 WASM SDK で構築・署名し、既存 Devnet のノードで判定します。

## 実 Devnet の結果

Chrome で専用の一時ウォレットを作成し、既存 Faucet から 5 KAS を入金しました。修正後のビルドで 500 DAA units を指定して 1 KAS をロックし、同じ検証ブラウザのセッションで回収しました。

| 観測点 | 実測 |
|---|---|
| ロック TXID | `909551b53f99cd9a2dd49da3c0886e8c015b1aa910c05bf94342a3cfb9020697` |
| ロックされた UTXO / 手数料 | 出力 0、1 KAS / 0.002047 KAS |
| 絶対 locktime | DAA 134,439。解除条件は DAA が 134,439 を超えること |
| 早期支出 | DAA 134,036 で、同じ所有者が署名した locktime 0 の取引を提出。ローカル検証とノードが CLTV の下限不足で拒否 |
| 回収 TXID | `b5ab7a4152aaeb18ebf6acc35d82c7ab4d03d1c75460f4d1486a84f54880deec` |
| 回収額 / 手数料 | 0.997733 KAS / 0.002267 KAS |
| 回収後の所有者残高 | 4.995686 KAS。回収出力が所有者の UTXO に現れ、元のロック outpoint は未使用一覧から消えた |

ロック・回収の両方で、REST が報告する承認ブロックを wRPC の仮想チェーンと照合しました。ノード設定や Miner の構成変更は行っていません。承認いただいたアプリ更新を行い、ポート 8787 で稼働しています。

| 異常系 | ローカル Script またはアプリでの結果 | ノードでの結果 |
|---|---|---|
| 早期・locktime 0 での支出 | 合成取引の CLTV が拒否。通常の Unlock API も成熟前に HTTP 409 | CLTV の下限不足として拒否 |
| 所有者以外の署名、不正な署名 | 合成取引の不正署名を Script が拒否 | DAA 条件成立後、別鍵の署名と破損署名をどちらも拒否 |
| 最終 sequence による時間制約回避 | CLTV が最終入力を拒否 | CLTV が最終入力を拒否 |
| 時刻ドメインへの差し替え | 合成取引で拒否 | 未送信 |
| 使用済み出力の再使用 | 回収後の同一 outpoint を HTTP 409 で拒否 | UTXO 消費を確認。再送信なし |
| ウォレットなし、残高不足 | どちらも作成を HTTP 409 で拒否 | 未送信 |
| 手数料不足 | 回収手数料以上の出力を作れないケースを単体テストで拒否 | 未送信 |
| Devnet 以外 | Simnet 設定の一時アプリで Timelock API が HTTP 403 | 未接続 |

取引 ID は署名スクリプトをコミットしないため、入力・出力が同じ不正署名案と正しい回収が同じ ID になる場合があります。不正署名案の判定は各 RPC 応答、回収の判定は正規署名での送信後の承認と UTXO の差分で確認しました。

Timelock・Voting・Counter・ウォレット／送金の単体テストは **9 件成功**。初回の検証では、署名のあとに公式 ABI の呼び出し識別子を付ける修正前に、一時セッションで作った 1 KAS のロック出力 `20c0217e084e481fd0582c801dec3a0635b257fcac767f8d79a8303070535eea:0` が未回収のまま残りました。その検証セッションは終了しています。
