# Native Constant Product AMM

Kaspa Devnet v2.1.0 の KET/KAS Level 1 サンプルです。10,000 KETを発行し、うち1,000 KETと10 KASで単一プールを作ります。LP 回収経路を持たないため、検証では当初案の500 KASを使いません。Issuer、Alice、Bob、Carol、Dave は同じアプリ内の独立した一時鍵です。[使い方](USAGE.md) · [検証記録](../../../docs/phase-15-amm-verification.md)

## 設計比較

| 方式 | Reserve の検証と費用 |
|---|---|
| A 単一 Pool UTXO（採用） | KAS Reserve はプール出力の実額。KET Reserve は同じ出力の正規 Token 状態。両 Reserve を同時に更新し、同じプールへの取引は競合する |
| B 複数 Reserve UTXO | KAS と Token の命名や受取を分けられるが、同時消費と後継出力の照合が追加で必要。通常は入出力と mass が増える |
| C 状態と資産の分離 | 状態値と実資産が同じ取引で変わることを、相互認証する Covenant が強制する必要がある。追加の資産と状態の組合せを調べる必要がある |
| D AMM 対応 Token（A と併用） | 正規 Token がプールへ入り、プールから出る経路を同一テンプレートで検査する。Phase 9、13、14 の既発行 Token は価格計算の経路を持たないため、新規 genesis を使う |

このサンプルの Token ID は KIP-20 の Covenant ID、Pool ID は初期化時の Pool outpoint です。正規 genesis の全量10,000 KETを消費する経路だけが1,000 KETのプールを生成できます。取得した KET を逆交換するとき、両 Token 入力は同じ ID である必要があります。プール側が同じテンプレートの Trader 状態を読み、Trader 側は所有者署名を検証します。Reserve の数量を別の帳簿から取り込む処理はありません。

## 整数計算と署名

Reserve を `rIn` と `rOut`、入力を `aIn` とすると、受取は `floor(rOut × aIn / (rIn + aIn))` です。Script はその出力と新しい状態を照合します。出力を切り捨てるため、交換後の積は元より小さくなりません。KET は1～10,000、KAS Reserve は100万～1,000億 sompiに制限します。積は最大10^15で、64ビット符号付き整数内です。分母を正にし、ゼロの受取を禁止します。

KAS → KET では買い手の通常入力が KAS Reserve の増額、Token 出力の1 KAS、手数料を負担します。KET → KAS では選んだ KET UTXO を全量交換し、受取 KAS と元の Token 担保1 KASを通常出力にまとめます。ネットワーク手数料は別入力で払い、AMM 手数料は0です。Trader の SIGHASH ALL が出力内容を保護し、Script は最小受取と厳密な出力量を検証します。古い Pool outpoint の拒否は入力競合の防止であり、最小受取の検査とは別です。初期化後の交換に Issuer や Alice の署名は不要です。

## Uniswap V2、Orderbook と制約

Uniswap V2 はアカウント上のペアコントラクトが Reserve を読み、0.3% の交換手数料と LP Token を扱います。このサンプルは一つの UTXO の状態継承で Reserve を更新します。Orderbook の個別注文と違い、同じプールの最新 outpoint に対する交換は競合します。別プール同士は同じ State UTXO を共有しません。シャーディングとバッチ決済は将来の設計です。Indexer は承認・履歴の照合に使用し、価格と Reserve は Script が検査します。

Spot Price はこのプール内の比率です。外部価格の Oracle には使えません。価格インパクト、裁定、フロントラン、MEV を防ぐ設計ではありません。LP の追加・引き出しは未実装で、LP には価格差に伴うインパーマネントロスが生じ得ます。Level 2 の0.3%は `997/1000` の整数比と十分な積の上限が必要です。Level 3 の流動性管理では比率・持分・最小流動性・最後の退出を検証する必要があります。Level 4 ではプール内の固定枠、独立 Share UTXO、譲渡可能 LP Token を候補とし、別 Pool の持分混入や複製の防止が必要です。これらの操作は画面に出していません。

[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [Uniswap V2 実装](https://github.com/Uniswap/v2-core/blob/master/contracts/UniswapV2Pair.sol) · [Uniswap の仕組み](https://docs.uniswap.org/contracts/v2/concepts/protocol-overview/how-uniswap-works)

## Phase 23 Advanced Native AMM

Open `/advanced-amm` for a separate KET genesis and a fixed two-provider pool.
Alice initializes 1,000 KET and 10 KAS with 1,000 shares. Bob can supply an
exact-ratio KET/KAS deposit for proportional shares. Both swap directions apply
the integer 997/1000 fee factor and leave the full input in the reserves.
Each provider can burn shares for proportional KET and KAS. The last exit closes
the pool and returns every remaining reserve unit. The token carrier and network
fee use an external KAS input. Pool updates verify the signer, output scripts,
quantities and share balances on-chain. Each active LP must retain the ability
to withdraw at least 1 KET and 1 KAS at full exit.

The legacy `/amm` route uses its original contract. The sample keeps the
participant keys in the temporary app session, so complete withdrawals and KAS
returns before restarting or expiring the session. Transferable LP tokens and
Phase 19 asset integration are outside this implementation.
See the [usage guide](USAGE.md), [architecture comparison](../../../docs/research/amm-liquidity.md)
and [verification](../../../docs/phase-23-advanced-amm-verification.md).
