# v0.1.0 RC の再現手順

## 前提と初回起動

Docker Desktop、Compose v2、curl、ホスト Python 3 を用意します。ブラウザ自動試験では Chrome と Python `websockets` も必要です。検証対象の kaspa-dev-lab は Devnet v2.1.0、Borsh wRPC 17310、REST 8000、同期済み Indexer、CPU Miner です。ネットワークやノードの設定は既存のまま使います。

```sh
docker version
docker compose version
# kaspa-dev-lab のディレクトリで docker compose ps を確認してから本リポジトリへ戻る
cp -n .env.example .env
docker compose config --quiet
docker compose up --build -d
curl -fsS http://127.0.0.1:8787/api/node
```

Node Connection で Devnet と同期、UTXO Index を確認します。Wallet の public address へ Faucet を払い出し、Transfer を Preview・Sign・Submit し、REST と wRPC の承認を待ちます。新しい Faucet ボリュームには初期資金が必要です。Node の確認だけなら Faucet は空のまま進められます。Faucet を使う場合は [資金供給手順](../../examples/01-basics/faucet/README.md) を参照します。資金入りのアプリは置き換えず、新規 Compose プロジェクト名・空きポート・専用 Chrome プロファイルを使ってください。

## Scaffold、Speedrun、回帰

[Scaffold](../scaffold-kaspa/getting-started.md) で Counter を Compile → Preview Genesis → Sign → Submit → Increment → Close の順に操作し、承認と後継 UTXO を照合します。終了前に Sweep して通常残高を照会します。

```sh
sh speedrun/devtool.sh setup
sh speedrun/devtool.sh start /tmp/new-learner
sh speedrun/devtool.sh test /tmp/new-learner
# 意図した失敗を見届け、Getting Started に従って TODO を実装
sh speedrun/devtool.sh test /tmp/new-learner
SPEEDRUN_CONTAINER=kaspa-rc-010 SPEEDRUN_PORT=8857 sh speedrun/devtool.sh deploy /tmp/new-learner
sh scripts/release-regression.sh kaspa-rc-010
# 新規 Chrome プロファイル、ループバック DevTools 9272、未使用のジャーナルパスで実行
PYTHONDONTWRITEBYTECODE=1 python3 examples/speedrun/tests/live.py 9272 /tmp/kaspa-rc-new-public.json 8857
```

Faucet の払い出しと Sweep、承認不明時の再照会手順は [Speedrun Getting Started](../speedrun-kaspa/getting-started.md) を参照してください。deploy は既存の Faucet ボリュームを既定で参照します。対象が異なる場合のみ `SPEEDRUN_FAUCET_VOLUME` を指定します。歴史的な検証ポートで試験を再実行する必要はありません。新しい名前とポートを選択できます。

## どこまでクリーンか

RC では Git のアーカイブから新規作業領域を展開し、アプリ用の新しい Compose プロジェクトと空のアプリボリュームで起動を確認しました。資金を動かす通し試験は別の専用コンテナ・ブラウザで既存 Devnet と Faucet を使用しました。Docker のイメージキャッシュを使っており、Devnet、Indexer、Miner、Faucet 原資までゼロから構築する完全クリーン試験は未実施です。Linux／Windows の手動再現性と初学者によるユーザビリティは未確認です。
