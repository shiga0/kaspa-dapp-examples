# Native Subscription

ローカル Devnet の継続決済サンプルです。プランは1期2 KAS、3期分6 KASに限定します。契約の支払先と返金先は、Provider・Subscriber の公開鍵から決まります。ブラウザで複数役割を操作する学習用シミュレーションです。

| 方式 | 資金・署名・信頼境界 | 解約と費用 |
|---|---|---|
| Manual Renewal（Level 1） | 各期で Subscriber が Phase 20 の専用アドレス宛の請求を確認・署名。利用期間はアプリが記録 | 将来請求を停止。発行済み請求への直接送金や既存支払は巻き戻せない。各送金の費用がかかる |
| Prepaid（Level 2） | Subscriber は3期分を Provider 管理下の請求アドレスへ通常送金 | オンチェーンの一方的返金権はない。Provider が別取引で返す必要がある |
| Covenant（Level 3・4） | 元本6 KASをロック。通常支払いは Executor または Provider の費用入力のみを署名 | 1回2 KAS、状態元本維持と即時解約による全残元本の固定返金。開始、各支払い、終了・解約に費用 |
| Independent Payment UTXO | 各期を絶対期限下限の独立出力に割当。並列支払いが可能 | 複数未払出力の解約や Storage Mass の検証が必要。未実装 |
| Payment Channel | オフチェーン更新署名、退出・紛争処理・流動性が必要 | 各期を L1 決済する本サンプルと費用・信頼構造が異なる。未実装 |

## 時間モデルと制約

手動と事前払いは、アプリ内利用期限を前回の利用期限と実際の承認時刻のうち遅い方から延長します。1期はアプリ上の1日です。未精算の請求は同じ契約に一度に1件までです。

Covenant は前の状態出力からの相対 DAA 間隔を採用します。`this.ageDaa >= delay` を支出スクリプトに記述し、支払い入力の sequence にプランの DAA 間隔を設定します。UI は UTXO の block DAA と仮想 DAA から支払可能性を計算し、ノードが支出条件を検証します。遅延しても、次回は新しい後継 UTXO から待機します。一括請求や繰越はありません。genesis からの固定間隔方式では遅延後に複数回の請求がすぐ可能になることがあります。独立 UTXO 方式は並列性と引き換えに分割、費用、取消を管理する必要があります。CLTV と CSV は時間条件の下限を扱います。DAA を壁時計や厳密な期限上限として扱いません。

## Covenant の境界

- Deposit は6 KAS の単一 genesis です。支払回数は 3 → 2 → 1 → 0、残元本は 6 → 4 → 2 → 0 KAS と遷移します。継承時の Script と Covenant ID、Provider 宛の2 KAS と後継元本を拘束します。
- 最後の支払いは固定 Provider へ2 KAS。解約は Subscriber の署名と固定返金先を要求し、全残元本を戻します。どちらも同じ状態入力に紐づく後継状態を作りません。
- 即時解約は成熟済みでも未請求の支払を優先しません。支払いと解約は同一 outpoint を使うため、一方だけが成立します。解約成立後に Provider が残元本から請求することはできません。
- Executor は自身の費用入力だけを署名します。Subscriber の鍵を支払い役に渡す必要はありません。現在の UI では同じ開発アプリが一時鍵を保持します。Covenant は取引の発行や実行を自動化しません。
- REST の受理情報を wRPC の仮想チェーンと照合し、状態は実 UTXO の Script・額・ID・outpoint を確認します。サービス提供の実績と利用権はオンチェーン支払いとは別です。ロック中のセッションを維持してください。外部監査は受けていません。

[操作手順](USAGE.md) · [検証記録](../../../docs/phase-21-subscription-verification.md) · [v2.1.0 Script](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs) · [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/tree/v1.0.0) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [KIP-9](https://github.com/kaspanet/kips/blob/master/kip-0009.md)
