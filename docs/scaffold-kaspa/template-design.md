# Starter Template の設計

| Starter | Constructor | 操作 | 回収 |
|---|---|---|---|
| Counter | Owner と initial count（0–2,147,483,647） | 1–100 の increment。後継は同じ Covenant ID、同じ 3 KAS、Owner 署名と上限検証 | Owner に 3 KAS、後継なし |
| Relative Timelock | Owner と delay（1–10,000 DAA） | 既知の genesis outpoint と必要 Sequence を Inspector で確認 | 相対 DAA 下限のあと Owner に 3 KAS、後継なし |

同じコンパイル、取引ビルド、Preview、asset-preserving outpoint 照合、署名、承認追跡と回収を利用する。Genesis の規則を workspace が実行し、契約は以降の認可を検証する。元本は各 3 KAS、手数料は別の通常入力。従来の Phase 2 Counter と Phase 4 Timelock の契約や動作は維持する。

Scaffold-ETH 2 から参考にしたのは最短起動、Wallet・Faucet・コンパイル・インタラクションの導線、starter と UI の分離、テストとドキュメント。EVM の ABI deployment、Hardhat／Foundry、Next.js／wagmi、アカウントモデルの再読み込みは依存に持ち込まず、Kaspa では genesis ID、outpoint、後継 UTXO を扱う。Scaffold-ETH 2 は MIT で公開され、今回ソースや UI の複製は行っていない。 [Scaffold-ETH 2](https://github.com/scaffold-eth/scaffold-eth-2) · [公式ドキュメント](https://docs.scaffoldeth.io/)
