# Timelock の画面操作

[Timelock README](README.md) に、押すボタンの順番、解除できる境界、承認の見方、資金回収までの注意点をまとめています。

| 表示や状態 | 次の操作 |
|---|---|
| **Create Timelock** が無効 | 同じブラウザで **Wallet** を作成し、Faucet で入金します。 |
| **Test Early Unlock** が無効 | ロック取引の承認前、または回収済みです。**Refresh** で状態を確認します。 |
| **Unlock** が無効 | ロックが承認され、現在の DAA が目標値を超えるまで待ちます。 |
| 回収を送信した直後 | **Refresh** で回収取引が承認されるまで待ち、Balance で着金を確認します。 |
