# Counter の使い方

Counter では、Covenant UTXO の状態を `0 → 1` と更新します。画面には現在の状態と、更新に使った取引の履歴が表示されます。

## 操作手順

1. [Wallet](../wallet/USAGE.md) を作り、[Faucet](../faucet/USAGE.md) で入金します。初期化には 1 KAS のロック額、手数料、釣り銭を賄える単一の成熟済み UTXO が必要です。
2. **Counter** を開き、**Compile** を押します。ソースから生成された bytecode と初期状態の P2SH アドレスを確認できます。
3. **Create Counter · lock 1 KAS** を押し、**Refresh state and acceptance** で初期状態が承認されるまで確認します。
4. **Test invalid +2 locally** を押すと、`0 → 2` がローカル検証で拒否されることを確認できます。このテストは送信しません。
5. **Add 1** を押し、**Refresh state and acceptance** で承認を確認します。**Count** が 1 になり、**Outpoint** が変わり、**Covenant ID** が同じであることを確かめます。

更新手数料はロック額から引かれます。別の取引で現在の出力が消費されている場合は更新できません。アプリを再起動すると、一時ウォレットと画面で参照する履歴は失効します。
