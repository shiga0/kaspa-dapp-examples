# v0.1.0 RC セキュリティレビュー

コード・設定・既存実証を対象にした内部レビューです。外部監査は受けていません。ループバックの教育環境を前提とし、本番資産を使用しないでください。

| 項目 | 確認結果と残る制約 |
|---|---|
| Devnet Only／Network Validation | `/api/devnet/` は設定が devnet 以外なら 403。接続後に報告された network ID も照合する。読み取り専用 Node Connection は別の設定を解釈できるため、配布手順では devnet 固定。隔離コンテナの拒否試験では外部ネットワーク接続なし |
| RPC Exposure | Compose は IPv4 ループバックのみ。サービスはローカル wRPC／REST を利用。REST URL と読み取り専用 RPC URL は構文検証だけではローカル限定にならないため、配布設定から外部 URL に向けない。公開プロキシや TLS 終端を含む運用は範囲外 |
| Secret Management | Wallet 鍵はアプリの一時セッション内。Faucet 鍵は専用 Docker ボリュームで永続化。API の公開表現に秘密鍵なし。ローカルプロセス、Docker 管理者、ホストの侵害に対する防御は提供しない |
| Session Isolation／Cookie | 32バイトのランダム ID、HttpOnly、SameSite=Strict、Path=/、8時間の期限。HTTP ループバックのため Secure 属性なし。ポートは Cookie の境界にならない。別インスタンスは専用ブラウザプロファイルで利用。POST は Host と同一の HTTP Origin を要求 |
| Transaction Preview／Signing | 通常 Transfer は Preview、Sign、Submit を別操作として取り扱う。署名済み取引の内容照合と期限付き Draft を使う。ブラウザで選ぶ複数役は同じアプリが鍵を保持する学習用 |
| UTXO Validation／Covenant Identity | 現在の wRPC UTXO、額・スクリプト、系譜を各サンプルの必要範囲で照合する。状態 UTXO の単一消費が競合の境界。REST の索引遅延や reorg がある場合、結果の確定には再照会が必要 |
| Asset Conservation／Fee Policy | 金額は整数 sompi。Vault・Escrow 等は元本と宛先を Script で拘束し別入力で費用を供給。古い Counter／Voting は費用でロック残高が減る。資産ごとの保存条件を共通保証として扱わない |
| Replay／Unknown TXID | 使用済み入力はノードで再使用不可。署名対象を取引に結び、アプリの処理中ロックと公開ジャーナルを使う。送信結果不明なら同一 TXID と outpoint を照会し自動再送しない。404／pending／索引未確認は失敗確定と区別する |
| Dependency Risk | Docker イメージ、SDK、QR 依存を digest／ハッシュで固定。固定は脆弱性監査の代替にならない。配布前の SBOM・推移依存・脆弱性評価は未完 |
| Public Journal | 通常は公開アドレス、TXID、outpoint、観察結果を記録する。Cookie、秘密鍵、ブラウザプロファイルは共有しない。公開 TXID でも取引の関連性を示し得るためログの公開範囲を確認する |

[実行時検証](verification-summary.md) · [既存のセキュリティ設計](../security/README.md) · [報告方針](../../SECURITY.md)
