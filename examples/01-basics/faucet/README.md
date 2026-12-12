# Devnet Faucet

[画面を開く（8787）](http://127.0.0.1:8787/faucet) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/faucet.md)

配布額の既定値は100 KAS、上限は1,000 KASです。環境変数 KASPA_FAUCET_DEFAULT_KAS と KASPA_FAUCET_MAX_KAS で変更できます。[利用者の入金手順](USAGE.md#ウォレットに入金する)

## 初回の資金供給

1. [アプリを起動](../../../docs/getting-started.md)して Faucet を開きます。画面に並ぶ Faucet アドレスはアプリ専用です。秘密鍵は専用の Docker ボリューム `faucet-state` に権限 0600 で保存され、コンテナの作り直し後も使用します。ボリュームを削除すると鍵を失います。
2. 既存の Devnet 資金を持つ運用者が Faucet アドレスに送金するか、承認を得て既存 Miner のイメージで一時採掘します。秘密鍵やシードをアプリに渡す必要はありません。
3. 採掘で入金した場合、Faucet の **Spendable** が増えるまで待ちます。Devnet 2.1.0 の coinbase は報酬 UTXO の DAA score から 1,000 増加すると成熟します。Faucet は未成熟出力と Covenant 付き出力を使用しません。

採掘を選ぶ場合は `kaspa-dev-lab` ディレクトリで次を実行します。元の Miner が稼働中なら、運用者が停止してから実行し、成熟確認後に元の Miner を再開してください。新しいノードやインデクサーを起動する必要はありません。

```sh
docker compose --profile mining stop miner
docker compose --profile mining run --rm --no-deps miner \
  --kaspad-address=127.0.0.1 --port=16310 --threads=1 --mine-when-not-synced \
  --mining-address=<Faucet画面のkaspadevアドレス>
# Ctrl+C で一時 Miner を終了した後、元が稼働中だった場合に再開
docker compose --profile mining start miner
```

アプリはホストのループバックにのみ HTTP を公開します。Faucet は同一 Origin の POST を要求し、決められたローカル RPC ホストとノードの Devnet 応答を検証します。並行送信は直列化し、mempool に Faucet の送金がある間は次のリクエストを拒否します。取引の生成、出力照合、検証付き署名、wRPC 送信は Transfer と同じ処理を使います。

## 画面・仕様・ボタン

![Faucet の初期画面](../../../docs/learning-guide/images/faucet/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | Devnet 受取アドレスと、設定上限内の正の金額（小数8桁以内）を指定します。未指定なら設定の既定額です。 |
| 実行できる状態 | Faucet がローカル Devnet で有効で、成熟した原資と手数料を供給できること。前回の払い出し中は待ちます。 |
| 操作後の結果 | Faucet が署名・提出し TXID を返します。受取人の残高への反映は承認後に照会します。 |
| 主な拒否・エラー | 上限超過・金額やアドレスの不正は400。処理中や前回送信の Mempool 滞留は409。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Recipient Devnet address** | 受取先の公開 Devnet アドレス（kaspadev:…）を入力します。 |
| **Amount (KAS)** | 送金または払い出しの金額を KAS で入力します。手数料は別に確認します。 |
| **Request KAS** | 公開受取先に指定分のテスト KAS の払い出しを依頼します。 |
| **Check acceptance** | TXID から承認状況を照会します。未反映の場合は送金を再実行せず照会を待ちます。 |

### 表示項目

| 画面の表示 | 読み方 |
|---|---|
| **Faucet address** | テスト KAS を配布する元の公開アドレスです。 |
| **Spendable** | 通常の送金で使用できると判定された金額です。未成熟な採掘報酬や Covenant 付き出力は除かれます。 |
| **Total** | 照会結果の UTXO を合計した金額です。 |
