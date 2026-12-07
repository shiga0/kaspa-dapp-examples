# セキュリティ境界

ローカル Devnet 専用の開発ツール。外部監査済みの本番 Wallet や金融基盤として提供しません。ブラウザは署名済みバイトや秘密鍵を受け取らず、資金はセッション失効前に回収します。

- 同一オリジン、ローカル wRPC allowlist、ネットワーク ID、REST indexer と wRPC sink を別々に照合。Indexer の未検出・不一致を承認と扱わない。
- Preview は単一 Wallet が保持する一つの Draft。署名／送信時に live outpoint と費用入力を再照合し、witness を除く SDK 取引内容の digest と TXID を検査。外部並列更新はノードが最終的に解決する。
- Preview の有効期限は5分。変更時は作り直す。送信結果が不明なら公開履歴に TXID を保持する。自動再送しない。Node reject と indexer 未確認を区別する。共通 RPC タイムアウトは9秒、REST 単独のタイムアウトは4秒。
- Counter は予定した後継値、同一 Covenant ID、同額を強制する。終端出力は固定 P2PK。任意の外部受取アドレス入力は提供しない。通常 Transfer の Devnet address validation を利用する。
- 1件の通常入力を費用に使う。合計残高不足と入力の分断を区別する。決済予算は推定値で、旧取引の手数料を保証しない。
- 共通ジャーナルに秘密鍵、Cookie、Preimage、Salt、witness を残さない。Chrome プロファイルを分離する。Phase 29 の未回収 12 KAS に介入しない。
