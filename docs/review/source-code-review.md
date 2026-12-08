# ソースコードと開発体験

| 責務 | 実際の入口 | 評価 |
|---|---|---|
| 設定・接続・配信 | [server.mjs](../../examples/01-basics/node-connection/server.mjs) 200行 | URL とファイルを一覧で確認できる。起動ポートとネットワーク許容範囲は Compose の説明と照合が必要 |
| 画面 JS | [basics.js](../../examples/01-basics/basics.js) 2,472行 | 初期化処理、操作、描画が集中。各画面に対応する関数を探しづらい |
| HTTP・Wallet・Faucet | [devnet.mjs](../../examples/01-basics/wallet/devnet.mjs) 731行 | HTTP ガード、セッション、Builder、個別 action が同居。Origin と lock を分離時も維持する |
| Transaction Builder | [共有コード](../../examples/03-assets/shared/transactions.mjs)、各サンプル | 共通の入出力処理と契約固有の制約は既に分かれている |
| Compiler、ABI、VM | [compile.py](../../examples/scaffold/lib/compile.py)、各契約 helper | WASM と Python の分担を学べる。契約方式まで一様にする必要性は確認していない |
| エラー・承認 | [Read Client](../../examples/scaffold/lib/client.mjs)、API handler | REST・wRPC の照合が共通化済み。汎用 502 とサンプル拒否の表示は改善余地 |
| 鍵と設定 | [Faucet 鍵](../../examples/01-basics/faucet/key.mjs)、[Compose](../../compose.yaml) | 一時鍵はセッション、Faucet は永続ボリューム。ローカル既定値の意図と変更時の影響を併記すると分かりやすい |
| 検証 | [共通基盤](../verification-framework.md)、各テスト | ローカルとライブの責務を維持しつつ、実行対象を機械的に列挙する余地 |

status、参加者選択、承認表示に繰り返しがあります。UI から状態とエラーの表示だけを切り離して2画面で試す案を推奨します。取引の規則はサンプル側に残します。Node.js の動的配信と Docker ビルドへのコピーがあるため、静的な未参照を削除根拠にはできません。循環依存と未使用ファイルの網羅的な判定は未実施です。ログは取引識別子と層を優先し、標準出力や例外に鍵・Cookie・秘密の入力を出さない検査を追加する価値があります。

## Scaffold

[導入](../scaffold-kaspa/getting-started.md)は通常アプリと分離セッションを説明し、[workspace](../../examples/scaffold/lib/workspace.mjs)では ABI と Compile、Preview、Sign、Submit、Acceptance、Close、回収を追えます。完成済みの DApp を使う場合との違いを、導入の冒頭で説明します。

## Speedrun

[CLI](../../speedrun/devtool.sh)、[課題](../speedrun-kaspa/curriculum.md)、[ブラウザ](../../examples/speedrun/browser.js)、[証跡確認](../../examples/speedrun/evidence.mjs)を確認しました。00–02 には Starter・TODO・ヒント・テスト・完成例・デプロイ・証跡があります。03–17 は実行判定する課題の範囲外です。課題マークのリセット、実際の資金回収、セッションの終了を別の操作として導入に説明します。
