# Native NFT の使い方

[画面を開く（8860）](http://127.0.0.1:8860/nft) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/nft.md)

- 専用起動コマンドを実行した場合は [検証用画面（8794）](http://127.0.0.1:8794/nft) を開きます。

検証セッションを分ける場合は、次のコマンドで専用アプリを起動します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-nft-verification 8794
```

## 操作手順

1. サンプルと同じポートの **Wallet** で Issuer を作成します。**Assets → Native NFT → Generate Participants** で Alice と Bob を作ります。
2. 役ごとの **Fund** リンクから目安5 KASずつ払い出し、承認を待ちます。**Compile** で Silverscript とバイトコードを確認できます。
3. **Mint NFT** を実行し、**Refresh** で genesis が承認されたことを確認します。Gallery の資産選択欄には、所有者と Asset ID が表示されます。
4. **Verify NFT** を押し、genesis、lineage、JSON、画像の照合結果を確認します。Metadata JSON の表示から、ハッシュの対象となる情報を確認できます。
5. Recipient で Alice を選び **Transfer NFT**。承認後に同じ NFT を Bob へ、次に Issuer へ移します。履歴で Asset ID と所有者、消費された出力、手数料、mass を確認します。
6. もう一度 **Mint NFT** を押すと、同じ画像・JSON を使う別資産が発行されます。Gallery で両方を選び、異なる Asset ID を確認してください。
7. **Test Duplicate NFT**、**Test Unauthorized Transfer**、**Test Metadata Tampering**、**Test Changed Covenant ID** の結果は Verification に表示されます。複製テストには所有者の通常 KAS が1 KASと手数料分以上必要です。
8. 終了前に返却する役を選び、**Return Selected Wallet KAS** を押します。1回で1 UTXOを Faucet に戻すため、承認を待ちながら通常残高がゼロになるまで繰り返します。NFT は各1 KASを保持します。

一時鍵の有効期限は画面に表示されます。RPC エラー時は既存アプリとブラウザプロファイルを維持し、Refresh または取引履歴で送信結果を照会してから操作を再開してください。

## 画面・仕様・ボタン

![Native NFT の初期画面](../../../docs/learning-guide/images/nft/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 発行後、対象 NFT と譲渡先の役を選びます。 |
| 実行できる状態 | 参加者の準備、発行や移転の費用、譲渡時には未使用 NFT と所有者署名が必要です。 |
| 操作後の結果 | 1つの NFT に対し後継を1つに制約し、所有者を変更します。Covenant ID とメタデータハッシュを照合できます。 |
| 主な拒否・エラー | 費用入力不足で構築を拒否します。複製、別の所有者の鍵、メタデータや ID の改変は契約を満たしません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Mint NFT** | 新しい NFT の初回出力を作ります。 |
| **Verify NFT** | NFT の承認、所有者、メタデータのハッシュを照合します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Asset** | 譲渡や検証の対象 NFT を選びます。 |
| **Recipient or wallet for KAS return** | NFT の譲渡先または回収対象のウォレットを選びます。 |
| **Transfer NFT** | 選んだ NFT を指定の譲渡先へ移します。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Test Duplicate NFT** | 1つの NFT を複数の後継に複製する候補が拒否されるか確認します。 |
| **Test Unauthorized Transfer** | 所有権を持たない署名者による譲渡を拒否するか確認します。 |
| **Test Metadata Tampering** | メタデータハッシュを改変した移転を拒否するか確認します。 |
| **Test Changed Covenant ID** | 異なる Covenant ID に置き換えた出力が拒否されるか確認します。 |
