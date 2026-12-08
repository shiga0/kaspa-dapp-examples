# Native Ticket の使い方

[画面を開く（8860）](http://127.0.0.1:8860/ticket) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/ticket.md)

- 専用起動コマンドを実行した場合は [検証用画面（8798）](http://127.0.0.1:8798/ticket) を開きます。

検証セッションを分ける場合は、次のコマンドで専用アプリを起動します。

```sh
sh scripts/verification-app.sh build
sh scripts/verification-app.sh start kaspa-ticket-verification 8798
```

## 操作手順

1. サンプルと同じポートの **Wallet** で Organizer を作成します。**Assets → Native Ticket → Generate Participants → Create Event** を実行します。
2. **Fund** から Organizer、Alice、Bob に順に5 KASを目安に入金します。Validator は受付署名を担当し、手数料を払いません。
3. **Compile → Issue Ticket**。承認後、**Verify Ticket** で genesis と Unused 状態を確認します。
4. Recipient を Bob にして **Transfer Ticket**。承認後、**Sign as Owner → Sign as Validator → Redeem Ticket → Refresh** の順に実行し、Used を確認します。
5. 別チケットを発行し、別 ID と独立した Unused 状態を確認します。**Test Unauthorized Redemption** は Owner 単独の承認、**Test Double Redemption** は Used からの巻き戻しの拒否を調べます。
6. 各役の通常 KAS を **Return Selected Wallet KAS** で Faucet に返します。1 UTXOずつ返すため、承認を待ちながら繰り返します。チケットには各1 KAS が残ります。

検証ではブラウザを別プロセスとして維持します。自動検証は専用のローカル Chrome の DevTools ポートと公開ジャーナルを指定します。ジャーナルを復旧する場合、同じアプリとブラウザを使用してください。TXID が未記録の払い出し・送信を見つけた場合は、先に公開履歴と UTXO で照合し、再送の可否を決めます。ログやジャーナルには秘密鍵を含めません。

## 画面・仕様・ボタン

![Native Ticket の初期画面](../../../docs/learning-guide/images/ticket/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 作成したイベントのチケットと操作する役を選びます。譲渡では受取役を指定します。 |
| 実行できる状態 | 発行にはイベントが必要です。譲渡には所有者の承認、引換には所有者と Validator の署名が必要です。 |
| 操作後の結果 | 未使用チケットを譲渡し、引換で redeemed に進めます。 |
| 主な拒否・エラー | イベント未作成では発行できません。無権限の引換や引換済み出力の再使用は成立しません。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Create Event** | 引換対象となるイベントを準備します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Issue Ticket** | イベントに対応する未使用チケットを発行します。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Ticket** | 譲渡または引換の対象チケット出力を選びます。 |
| **Transfer recipient or wallet for KAS return** | チケットの譲渡先、または KAS を返却する役を選びます。 |
| **Transfer Ticket** | 未使用チケットの所有者を変更します。 |
| **Verify Ticket** | チケットの現在出力と、移転・引換の承認を確認します。 |
| **Sign as Owner** | チケット所有者として現在の引換案に署名します。 |
| **Sign as Validator** | 引換を承認する Validator として署名します。 |
| **Redeem Ticket** | 必要な署名を使ってチケットを引換済み状態に進めます。 |
| **Return Selected Wallet KAS** | 選んだ役の回収可能な KAS を Faucet へ戻します。 |
| **Test Unauthorized Redemption** | 必要な署名や権限を欠く引換が拒否されるか確認します。 |
| **Test Double Redemption** | 引換済みチケットの再引換が拒否されることを確認します。 |
