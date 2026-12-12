# 画面棚卸しとスクリーンショット

既存のアプリ 8787 と稼働中のローカル Devnet v2.1.0 を使い、専用の一時 Chrome プロファイルで撮影しました。日常用ブラウザの Cookie、ウォレット、入力履歴は使っていません。

![サンプル一覧の初期表示](images/home/01-initial.png)

日常用アプリのトップページです。ここからサンプルへ進めます。Stablecoin 専用の Oracle は Stablecoin 画面から開くので、トップの直接リンクには含まれません。

- **初期表示45枚**。ホームと全 DApp ルートです。各 DApp の初期画像は、[カテゴリー別目次](README.md)の同名ガイドに掲載しています。
- **操作結果3枚**。[Counter のコンパイル](counter.md)、[Voting のコンパイル](voting.md)、[Cryptography Lab の公開文字列の SHA-256](cryptography.md)です。

## 撮影しなかった状態

| 対象 | 理由と代わりに読む箇所 |
|---|---|
| 入金後の Wallet・Balance／UTXO | 専用プロファイルは未入金。Phase 1 の公開残高と outpoint を使う。[Phase 1](../phase-1-verification.md) |
| Preview・署名・送信・承認・取引検査の資金付き画面 | 既存の資金入りセッションを流用せず、画像のための取引も発行しなかった。各ガイドの USAGE と検証記録を参照 |
| Counter の genesis と count 0→1、他の Covenant の承認済み状態 | 同じ理由で新規に作成していない。公開 TXID・Covenant ID・出力の比較を参照。[Counter の例](counter.md) |
| 実取引が必要な異常系の試験 | 画像のための再送・競合を実行していない。各 Phase で実施済みのアプリ・VM・ノードの検証を参照 |
| 秘密入力・ワンタイム署名の詳細 | 開示前の値、鍵、認証情報を写す画面は対象外。ハッシュの実験には公開文字列を使用 |

撮影では KAS の払い出し、ロック、送金を行っていないため回収対象はありません。Phase 29 の既知資金と既存セッションにも介入していません。

## 撮影し直す

既存アプリが 8787 で利用できるときに、リポジトリのルートで実行します。Python 環境には websockets 13 以降が必要です。既存環境へ追加したくない場合は venv を作ります。

~~~sh
python3 -m venv /tmp/kaspa-learn-capture
/tmp/kaspa-learn-capture/bin/python -m pip install 'websockets>=13'
/tmp/kaspa-learn-capture/bin/python docs/learning-guide/scripts/capture.py
~~~

macOS の標準位置と異なる場合は、Chrome 実行ファイルを `--chrome` で指定できます。スクリプトはルートをサーバーの静的マップから読み、Chrome DevTools Protocol で PNG を出力します。既存 Chrome プロファイルは参照せず、利用した専用プロファイルは撮影後に除去します。[撮影コード](scripts/capture.py)

紹介、教材、レビューでの再利用と保存先は[スクリーンショットの管理方針](../screenshot-policy.md)を参照してください。
