# Phase 8 Crowdfunding 検証記録

既存 kaspa-dev-lab の Kaspa Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、CPU Miner を使用。既存アプリのセッションを保つため、検証 UI はポート8790で起動した。アプリとインフラの追加サービスは不要。Python SDK 2.1.0 が Silverscript と署名引数の ABI を生成し、WASM SDK 2.1.0 が署名、取引作成、送信を行う。

## 実行手順

[ブラウザ操作手順](../examples/02-payments/crowdfunding/USAGE.md) に沿って実施。承認は REST の `GET /transactions/{txid}` と、REST の承認結果が参照する wRPC 上の仮想チェーンのブロックを照合した。旧出力と決済先の新しい出力は wRPC のアドレス別 UTXO で照合した。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8790:8787 --name kaspa-crowdfunding-verification node-connection

docker exec -i kaspa-crowdfunding-verification python3 -I -c '__file__ = "/app/02-payments/crowdfunding/tests/policy.py"; import sys; exec(sys.stdin.read())' < examples/02-payments/crowdfunding/tests/policy.py

for test in $(find examples -name '*.test.mjs' | sort); do
  docker exec -i kaspa-crowdfunding-verification node --input-type=module < "$test" || break
done
```

## 実 Devnet の正常系

4役向けに Faucet から順に5、64、104、24 KASを払い出した。Scenario A では Alice 30、Bob 50、Carol 20 KAS を拠出し、Creator の出力0に100 KASが着金した。Scenario B では別の Campaign ID に30、50 KASを拠出し、期限経過後、各返金取引の出力1に元本の30 KASと50 KASが着金した。決済のたびに直前の状態 UTXO が消費された。計10取引について REST と wRPC の承認を照合した。

### A 受取

Campaign ID `3c20bfbf6da34a7e20ce8609348e6d01faed4b874b346f1459eeed6827534f25`

| 操作 | TXID | 手数料 KAS |
|---|---|---:|
| create  | `d3afdf292770302694c790972f1651d36da65fb753d0b0f470c176999814922f` | 0.04422700 |
| contribute alice | `4549dd1fc818c84ee2ad1ec9335911d900d9ef17a6dca2841c9d5440af53d18f` | 0.01055900 |
| contribute bob | `b99a267628dc24d37d001d41fca1f98ae05a6d9b6c5c61f960a43a823fd4fa52` | 0.01055900 |
| contribute carol | `9c57aeda9566dab635fa36d7107655910162e04d3777d3677d11ffefeb0725e8` | 0.01055800 |
| claim creator | `95ec5bf122ca953f0e3c54669bf3aa4f3d1e4cbb1e9810cd7ac9853f175770b2` | 0.01848400 |

### B 返金

Campaign ID `a96901977e591b777b15b2da1bd49fbbbc40e05e80c789557890b0fe7d88289a`

| 操作 | TXID | 手数料 KAS |
|---|---|---:|
| create  | `44cfe344385048a9d3bd26d3f6cb6f04a09283a0f8b4d655fd1f9b8a61090bb3` | 0.04370100 |
| contribute alice | `7e0a624c2395fc7a8e70c62f566237697480b31e77ecc369b8f311c177776df0` | 0.01055900 |
| contribute bob | `65b971474c702bc740cdbbb7f41d0847540e939aedaff7beb5d2bf6ae3e0e734` | 0.01055900 |
| refund alice | `5eed0e3d37680ced37a1e3b4ef75eb2810baa7744ad51e5bde3da6387d584e4c` | 0.01096500 |
| refund bob | `914ceb2addd1a3355aecade77847e54028a20f88aa1603ab9bb86023d8b77df7` | 0.01778900 |

## 観測範囲

- **アプリ** は未達成の Claim を HTTP 409、Testnet 設定を HTTP 403 で拒否した。使用済み outpoint での再返金も HTTP 409 で拒否した。同じセッションの更新を直列化し、期待 outpoint を受け取る。
- **ローカル Script** の4件のテストで、8経路のコンパイル、未達成の受取、Creator 宛先の変更、署名検証、早期返金、目標達成後の返金、残高ゼロの返金、返金額の変更、実額を伴わない拠出、超過拠出、返金開始後の拠出を検査した。署名の検査には合成データを使用した。
- **実 Devnet ノード** は、未達成状態から Creator が署名した Claim と、時間条件より小さい locktime を使った返金を拒否した。目標達成後の返金禁止はローカル Script 側で分離して検証した。実ノード上の試験で使用した返金取引の locktime は0のため、先に時間条件が失敗する。
- **回帰** は既存15件のテストが通過。既存画面と Node Connection API の HTTP 応答も確認した。Faucet の宛先付きリンクが HTTP 404 になっていたため、静的ページの照合を pathname に変更した。

独立したクライアントから競合する拠出を同時に送る試験、異なる Covenant ID を意図的に出力する取引の実ノード試験、および手数料・mass の限界値を実際に超える取引の送信は未実施。契約の状態遷移では、目標到達状態の Claim と、未到達状態の Refund に相互排他的な条件を課す。拠出による状態遷移と最初の返金の競合は残る。

## 資金返却

手数料を差し引いた 196.77253000 KAS を、9取引で Faucet に返却した。全取引の承認を確認し、Creator、Alice、Bob、Carol の残高はすべて 0 KAS になった。未回収の検証 UTXO はない。返金待ちに RPC の一時的な HTTP 502 が発生した。同じ Chrome プロファイルと継続稼働していたアプリセッションで、払い出しをやり直さずに返金と返却を完了した。

## 判定

厳密な期限上限は未達。CLTV と CSV は下限を強制できる。現在の承認 DAA を直接使って期限後の拠出自体を無効にする方法は、採用した v2.1.0 のインターフェースで確認できなかった。最初の返金が承認されてからは契約の返金開始フラグで追加拠出を拒否する。[公式 Silverscript v1.0.0 チュートリアル](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [Rusty Kaspa v2.1.0 の CLTV/CSV 実装](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)
