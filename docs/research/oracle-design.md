# Native Oracle の設計

| 方式 | 真正性・価格・リプレイ | 鮮度と信頼 | 可用性、競合、費用 |
|---|---|---|---|
| A. Signed Off-chain Feed | 登録鍵と署名で内容とドメインを固定。消費側が期待ラウンドを管理 | ローカル時計による時刻窓、発行者と価格源に依存 | 取引不要。発行者不在時に新しい報告は得られない |
| B. On-chain State | KIP-20 系譜、連続ラウンド、署名付き遷移 | 承認と報告時刻を照会できる。観測精度と期限上限には別の保証が必要 | 共有 UTXO を更新。毎回の fee と mass、固定鍵を再利用 |
| C. Multi-publisher | 独立報告の中央値と、同一集約価格に対する複数者の承認を区別 | 前者も共通の誤情報源に弱い。後者は quorum の判断に依存 | 定足数の可用性、署名の追加で通信量や Script cost が増加 |
| D. Transaction-bound | SIGHASH ALL が入力と出力を拘束し、他取引への再利用を防ぐ | 取引ごとに Publisher がオンラインで価格を判断 | 独立取引なら共有状態の競合を減らせる。都度署名と手数料 |
| E. Cross-covenant | 正規の Covenant ID・テンプレート・Oracle ID を照合 | 決済閾値は Script が強制。報告時刻の真実性は発行者に依存 | 同時消費と再生成で直列化。入力・出力と mass が増える |
| F. Independent Attestation UTXO | レジストリと系譜、使い切りまたは利用回数の認証が必要 | 履歴証明を現在価格として使うには別の期限保証が必要 | 競合を分散できる。発行・保管・回収が必要。未実装 |

採用方式は A、B、C、E。3報の独立した署名と中央値はオフチェーンで検証する。オンチェーンの更新には、後継出力を含む同じ取引への固定3鍵中2鍵の署名を要求する。アプリは一つのプロセスで役割別の一時鍵を持つ学習用シミュレーション。Covenant では Aggregator の鍵で Publisher 署名を代用できない。別プロセスの署名者へ分離しても同じ検証規則を使える。

## 署名と公開仕様

価格レポートは次の10行を LF で結合した UTF-8。末尾改行なし。大小と順序は固定。整数は符号・先頭ゼロのない十進表記。Oracle ID は32 bytes の小文字 hex、Publisher ID は33 bytesの圧縮公開鍵の小文字 hex。

    kaspa-dapp-examples/price/v1
    devnet
    <oracle-id>
    KAS
    USD
    100000000
    <positive price>
    <positive round>
    <observation unix seconds>
    <publisher public key>

Oracle ID は論理フィードの公開 ID。Consumer はこれに加え、信頼する実 genesis の Covenant ID とテンプレートを固定する。同じラウンドの読み取りや署名の再検証は可能。更新取引の再利用は旧 UTXO の消費とラウンドの厳密な増加で拒否する。

SDK の signMessage と verifyMessage はアプリのメッセージ署名。Rusty Kaspa v2.1.0 の OpCheckSigFromStack は32バイトのダイジェストに対する Schnorr 署名を検証できる。Script にレポート署名を渡す方式には SDK のハッシュドメイン、エンコーディング、ダイジェストと署名 ABI の一致確認が必要。このサンプルの更新は checkSig と SIGHASH ALL を使う。[Rusty Kaspa v2.1.0 の Opcode 実装](https://raw.githubusercontent.com/kaspanet/rusty-kaspa/v2.1.0/crypto/txscript/src/opcodes/mod.rs) · [KIP-17](https://github.com/kaspanet/kips/blob/master/kip-0017.md) · [WASM SDK v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0)

## Consumer と鮮度

Consumer は入力0の Covenant ID と P2SH テンプレートを検証し、readInputStateWithTemplate で価格、ラウンド、観測時刻、論理 ID を読む。入力0の P2SH と元本は出力0にそのまま再生成し、入力1の固定 1 KAS を出力1の固定受取先に払う。手数料は入力2のスポンサーが負担する。複数 Consumer は同じラウンドを順番に使える。更新と決済は同じ出力を消費する。再生成で UTXO の承認 DAA が更新されるため、これを元の観測時点の代用にすると古い価格を新しく見せられる。[Silverscript の状態関数](https://github.com/kaspanet/silverscript/blob/master/docs/TUTORIAL.md) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)

オフチェーンはローカル時計で過去300秒・未来30秒まで許容。署名は時刻が正しく計測された保証を含まない。CLTV と CSV は絶対・相対の下限。OpTxInputDaaScore は入力の UTXO に記録されたスコアを返す。現在時点や有効期限上限の証明として使用しない。厳密なオンチェーン Freshness は未達。Consumer は最低ラウンドを強制する。[Opcode 実装](https://raw.githubusercontent.com/kaspanet/rusty-kaspa/v2.1.0/crypto/txscript/src/opcodes/mod.rs)

Chainlink Data Feeds は集約値をオンチェーンのインターフェースで参照できる。Pyth は署名済み更新と配信時刻・信頼区間を提供する。このサンプルはローカルの模擬価格を使う。[Chainlink Data Feeds](https://docs.chain.link/data-feeds) · [Pyth Price Feeds API](https://docs.pyth.network/api-reference)

## Lending と Stablecoin

担保評価には整数の amount × price / scale を使える。精度、丸め、オーバーフロー、担保資産 ID とペアの対応を契約で規定する。Collateral Ratio、LTV、Liquidation Threshold を分けて、keeper 認証、価格の期限、乖離上限、価格停止時の新規融資停止・返済継続・緊急回収を設計する。発行者の共謀、同じ誤情報源、鍵漏洩、価格操作、先回りや MEV、更新不在時の清算は残る。AMM の Spot Price は安全な外部 Oracle として扱わない。
