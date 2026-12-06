# Kaspa Example Token

KET はローカル Kaspa Devnet v2.1.0 上の学習用固定供給トークンです。初期供給は1,000 KET、数量は整数です。名前、シンボル、decimals は画面のメタデータです。所有者の公開鍵と数量は P2SH がコミットする Silverscript の状態です。Issuer、Alice、Bob の独立鍵を一つの一時セッションで管理し、各役の署名をシミュレートします。[操作ガイド](USAGE.md) · [検証記録](../../../docs/phase-9-token-verification.md)

## 方式の比較

| 方式 | 数量・所有権の検証 |
|---|---|
| Ethereum ERC-20 | EVM コントラクトがアドレスごとの残高を更新する。標準 API には転送、残高、承認がある |
| Kasplex KRC-20 | Kaspa L1 上のインスクリプションをプロトコルのインデクサーが解釈する |
| Kaspa Covenant Token | L1 の KIP-20 が系譜を検証し、入力の Script が数量と所有権を検証する |
| EVM L2 Token | EVM 互換 L2 の実行状態に残高を保持する。セキュリティの前提は L2 とブリッジの設計による |

[ERC-20](https://eips.ethereum.org/EIPS/eip-20) · [Kaspa の KRC-20 統合資料](https://kaspa.aspectron.org/3rd-party-protocols.html) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Kasplex L2](https://docs-kasplex.gitbook.io/l2-network)

公式 KCC-20 は状態レコード、所有者の認証方式、転送 ABI などを規定します。このサンプルは公式 Silverscript の leader/delegate パターンを採用した実験契約です。KCC-20 の標準 ABI やメタデータの形式への準拠は対象外です。[公式 KCC-20 と Argent リファレンス](https://docs.kaspa.org/programmability/kccs/kcc20) · [Silverscript v1.0.0 の Covenant 宣言](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/DECL.md)

## 発行と検証

- **Deploy** は公開状態をコンパイルします。**Initial Mint** は Issuer の KAS UTXO を消費して、1,000 KET を持つ初期出力一つを作ります。KIP-20 の genesis が元の outpoint と出力に基づいて Covenant ID を確定し、その ID を Token ID に使います。
- トークンを支出する際、leader が同じ ID の全入力と全出力を照合します。各数量は正で、数量の上限と総和を検査し、出力数量を入力残高から順に差し引いてゼロになることを強制します。最大2入力・2出力です。leader と delegate はそれぞれの入力に対応する所有者署名を要求します。
- 同じコードや Symbol で新たな genesis を作成できます。その出力には別の Covenant ID が割り当てられるため、元の1,000 KETの系譜には合流しません。正とする Token ID は、利用者が期待する genesis と照合する必要があります。このアプリではセッション内で自身が発行した genesis に固定しています。
- 合成した公開状態から P2SH をコンパイルし、記録済みの系譜をたどった候補を wRPC の outpoint・Script・Covenant ID・KAS額で照合します。REST は承認照会に使います。対応範囲は同一セッションの発行と取引履歴で、外部トークンのインポートやチェーン再走査による復元はありません。

## KAS と Storage Mass

各トークン UTXO は Script によって **1 KAS** を保持します。これはこのサンプルの固定額です。Kaspa 全体の最低送金額を表す値ではありません。出力数を増やす分割では新しい出力ごとに1 KASを追加します。結合で減った出力の1 KASは手数料入力側のお釣りへ戻り、契約はその出力が少なくとも1 KASあることを検査します。手数料の KAS 入力はトークン入力から分離します。KET の保存と KAS の入出力は別々に検査します。

少額のお釣りや出力構成次第で Storage Mass やノードのポリシーの上限に達します。画面は SDK で計算した取引 mass と支払い手数料を表示します。テスト終了時に通常の KAS を Faucet に返せます。最後のトークン UTXO に残る1 KASは、このサンプルの契約に burn や元本回収経路がないため保持されます。mint 権限、burn、freeze、allowance、標準メタデータ、取引アプリとの連携は別フェーズの対象です。

[Kaspa Storage Mass の KIP-9](https://github.com/kaspanet/kips/blob/master/kip-0009.md) · [Kaspa Python SDK v2.1.0](https://github.com/kaspanet/kaspa-python-sdk/releases/tag/v2.1.0)
