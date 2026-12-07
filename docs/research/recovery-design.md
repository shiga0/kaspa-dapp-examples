# Native Social Recovery の設計

## 単一 KAS UTXO

状態はウォレットタグ、現在鍵、候補鍵、nonce、Pending フラグを持つ。Guardian の3公開鍵と相対 DAA はコンパイル済みテンプレートに固定し、閾値はコードで 2-of-3 に固定する。鍵は SDK で生成した x-only Schnorr 公開鍵で、初期化時の重複を拒否する。Request が使うスクリプトも Guardian 公開鍵の相互の違いと署名スロットの正順を要求する。

KIP-20 の Covenant バインディングと Silverscript の `validateOutputState` により、同じ Covenant ID、期待するテンプレートと状態を後継出力に要求する。ウォレットタグも後継で維持する。Request は nonce を維持し、Cancel と Finalize が1増やす。回復操作は32ビット符号付き最大値より小さい nonce を要求する。通常支払いは指定された P2PK 出力と厳密な残額を要求し、Close は現在鍵の P2PK 出力へ全額を移す。手数料は独立した通常入力からまかなう。[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Silverscript](https://github.com/kaspanet/silverscript) · [Kaspa v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0)

## 方式の比較

| 方式 | 認可と資産保全 | 競合・可用性・コスト |
|---|---|---|
| Owner + Recovery Key | 単独の回復鍵が所有権を移す。候補への拘束や元本維持は別途必要 | 署名が少ない。一つの回復鍵の盗難・紛失に依存 |
| Guardian Multisig | 閾値により単一 Guardian の操作を防ぐ。即時回復では閾値共謀を止める待機がない | Guardian の署名収集が必要。単一 UTXO では通常支払いと競合 |
| Delayed Guardian Recovery | 今回採用。2署名と候補者の保有証明を特定取引に結び付け、元本を保ったまま Pending に遷移 | Request と Finalize の2取引および独立手数料入力。取消機会と、成熟した Cancel / Finalize の競合が生じる |
| Independent Recovery Authorization | 専用の認可 UTXO に、対象 ID、outpoint と nonce を束縛して一回消費する案 | 認可の作成を分離できる。認可 carrier、追加入力、系譜の検証と費用が必要 |
| Recoverable Asset Covenant | 各資産が共通ポリシーを検証する案。資産ごとの保存ルールと正規ポリシー ID の束縛が必要 | 独立した資産 UTXO は並列化できる。ポリシー更新の競合、入力増加、storage mass の実測が必要 |

CLTV は絶対 Locktime を検証する。既存 Timelock は絶対 DAA に利用する。Recovery は Pending が承認された時点から待機を測るため、Sequence に対する CSV を選んだ。既存 Vault、Subscription、DAO Treasury の相対待機と同様に、Script の下限とノードの経過条件を使う。[Kaspa v2.1.0 txscript](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs)

## 認可と時間

- Guardian 署名と候補者の保有証明には SDK の SIGHASH_ALL を使う。認可対象は独立した汎用メッセージではなく、現行 outpoint、後継状態、出力束縛、金額、手数料スポンサー入力と釣銭を含む特定の Request 取引。準備画面の TXID は公開の照合用識別子で、検証は各 Schnorr 署名が担う。
- ウォレットタグや P2SH アドレスをコピーして別の UTXO を作ることは可能。正規ウォレットを検出する根拠は既知の genesis Covenant ID と outpoint、ライブ UTXO の script / 金額 / Covenant ID。別 outpoint の署名転用は SIGHASH_ALL が拒否する。
- Finalize は `this.ageDaa >= delay` を要求する。Sequence とノードの相対下限がそろって初めて受理可能。必要な DAA は Pending の生成 DAA から数える。Cancel には上限を設けていない。成熟後は Cancel と Finalize が競合する。
- 承認は REST の受け入れ情報と wRPC の承認ブロックを照合する。差異がある間は承認済みとして次の更新を許可しない。状態表示は wRPC で現行 outpoint を照合する。通信失敗で送信結果が不明な場合は公開履歴の TXID を照合する。

## 脅威モデルと今後

| リスク | 挙動または制限 |
|---|---|
| Owner 鍵紛失 | Guardian 2人と候補者で回復可能 |
| Owner 鍵盗難 | Active の間は攻撃者も通常支払い・全額終了が可能。Pending では正規 Owner と同じ権限で取消できる |
| Guardian 1人の紛失 | 残る2人で回復可能 |
| Guardian 2人の紛失 | Owner を失うと回復経路がなくなる |
| Guardian 2人の共謀 | 共謀者が管理する鍵への回復を開始できる。遅延と監視は取消機会を提供する |
| MEV・競合 | 同一 UTXO の先行取引が勝つ。伝搬・承認順の公平性や取消の優先権はない |
| 実行者不足 | Finalize の妥当性とは独立に、手数料資金と提出する実行者が必要 |
| Recovery データ再発見 | UI 履歴はセッション内。バックアップ・第三者による履歴再構成は研究範囲 |

Level 4 では Owner と既存 Guardian の共同承認、遅延と異議取消、鍵の重複と閾値、ポリシーバージョンと旧署名の無効化を検討する。Level 5 の外部署名・監視通知、複数資産、階層化された Guardian や代替認可は研究範囲。

Safe はアカウントとモジュールのストレージを使って署名者構成を更新する。Argent の従来の Ethereum Wallet では Guardian がアカウントの回復を認可する。このサンプルの Guardian は支払いに署名せず、次の UTXO で所有者を入れ替える。ERC-4337 の EntryPoint、UserOperation、paymaster はスマートアカウントの実行枠組みで、回復ポリシーは各アカウントやモジュールが定義する。Kaspa 側の実行者は通常の KAS 入力に署名する。[Safe RecoveryHub](https://help.safe.global/articles/9622260218-account-recovery-with-saferecoveryhub) · [Argent の公開契約](https://github.com/argentlabs/argent-contracts) · [ERC-4337](https://eips.ethereum.org/EIPS/eip-4337)
