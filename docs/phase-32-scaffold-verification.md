# Phase 32 Scaffold Kaspa 検証

## 環境と再現

既存 kaspa-dev-lab、ローカル Devnet v2.1.0、Borsh wRPC、REST、Indexer、Faucet を再利用。Node と Python の公式SDKを v2.1.0 に固定した。実装は examples/scaffold、案内と CLI は scaffold、設計資料は docs/scaffold-kaspa に分離した。既存ノード設定と旧 Counter 契約は変更していない。 [起動](scaffold-kaspa/getting-started.md) · [開発手順](scaffold-kaspa/developer-guide.md)

ブラウザは専用プロファイルを使い、初回の 8850／DevTools 9264 と再検証の 8851／DevTools 9265 を分離した。公開ジャーナルはそれぞれ /tmp/kaspa-phase32-public.json と /tmp/kaspa-phase32-final-public.json。別のアプリや資金入り Cookie を利用していない。ABI 表示を追加した公開ローカル版は 8852。

```sh
sh scaffold/devtool.sh setup
sh scaffold/devtool.sh dev
sh scaffold/devtool.sh test
sh scaffold/devtool.sh verify
# 初回の専用 Chrome DevTools 9264 と Python websockets を用意してから実行
PYTHONDONTWRITEBYTECODE=1 python3 examples/scaffold/tests/live.py 9264 /tmp/kaspa-phase32-public.json 8850
```

再検証はアプリ 8851、専用 Chrome DevTools 9265、ジャーナル /tmp/kaspa-phase32-final-public.json を指定しました。ABI 表示版 8852 の再試験は [Phase 33](phase-33-speedrun-verification.md) を参照してください。

## 検証結果

- Dashboard で Node version 2.1.0、Devnet、REST indexer と wRPC の接続、アドレス、残高と UTXO 数を確認。Wallet と Faucet は既存UIから利用した。
- Counter はソース確認、Compile、ブラウザの Preview → Sign → Submit を経て、Genesis の count 0、Increment 後の count 1、同じ Covenant ID、元本維持を確認。Close で Owner に返した。
- Relative Timelock も同じ Workspace／SDK／承認アダプタを使い、Genesis と期限後 Close を実施。300 DAA 前の Close はアプリが拒否し、期限後に3 KASを回収できた。
- 署名前の submit、予め確認したものとは異なる TXID、古い outpoint、無資金の Genesis をアプリが拒否。不正署名、異なる後継値、Covenant ID 置換、元本減額は実ノードが拒否した。
- 初回の SDK TXID は、Genesis Covenant 設定後の finalize 前に読むと確定前の ID だった。署名後照合が提出を拒否したことを確認し、Preview の記録前に finalize するよう修正した。旧アプリでは資金をロックせず、全額から手数料を差し引いて返却した。
- 独立 RPC からの競合提出と汎用 ABI からの状態解読は未検証。端末外署名、複数 UTXO の自動集約、Undo や再編成後の状態再構築は実装範囲外。Network mismatch と不正受取先は単体／Script VM の確認を実 Devnet とは区別する。

## 実測

共通体験の起動は setup、dev、verify の3コマンド。Counter の手動利用手順は Wallet/Faucet 2件の操作に加え、Compile、検証プローブ、Genesis／Increment／Close の Preview・Sign・Submit 計9件と、承認ごとの Refresh・返却を含む。実測では専用プロファイルで Wallet・Faucet・Compile・Genesis・Increment をブラウザ操作し、Close などは同じ UI が使う API を実行した。新規利用者の手動ユーザビリティ試験は未実施。

自動化の本検証は 74 秒（Faucet 待機、Node／REST 承認、300 DAA の待機、返却を含む）。

| 操作 | TXID | SDK mass | Fee KAS |
|---|---|---:|---:|
| counter-genesis | `8c1e4d6d90aaaaf0d3724ccdd38176cec3234f6721f1500c3385140cfa2f5583` | 13893 | 0.01759300 |
| counter-increment | `61a142e307b9ad5ebc3a1d47ecebf3d969c03b3453c4953aa63f12a8a2f4c48d` | 4990 | 0.01169000 |
| counter-close | `0b0caaacef89ea7d88eb4d5106f00b9807375e350c2fb24ffcfa5d58e9e72878` | 1635 | 0.00833500 |
| timelock-genesis | `9f6031c8a0a0328f88b58a6f6747debfd6c157493ae5498ef64d1ebd710faf28` | 15053 | 0.01875300 |
| timelock-close | `84e85bf8e96f3d4baf6d391f68e8a8ffea79f5eba7152b15ce86d61bc2e70237` | 1440 | 0.00814000 |

## 資金回収

- 初回試行は 9 KAS を払い出し、1 件で 8.99837600 KAS を Faucet に返却。通常残高と未回収 Covenant UTXO はゼロ。差分は手数料。
- 実ノード本検証は 9 KAS を払い出し、3 件で 8.93061700 KAS を Faucet に返却。通常残高と未回収 Covenant UTXO はゼロ。差分は手数料。

Phase 29 で未回収の 12 KAS はこの試験の資金に含めず、認証にも介入していない。

## 最終イメージの回帰

Phase 31 の基準86件に対し、最終イメージで JavaScript 29件と Python／Script VM／共通セッション 61件が成功。Scaffold の追加は各2件、計4件。隔離コンテナの Simnet 設定では Scaffold API を HTTP 403 で拒否。CLI compile で Python SDK 2.1.0、コンパイラ 0.1.0、Counter の正式な entrypoint ABI と count 状態スキーマを確認した。実ノードの取引試験後にコンパイラの ABI 表示を追加した版であり、Preview と署名処理は変更していない。
