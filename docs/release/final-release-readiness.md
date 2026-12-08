# v0.1.0 Final Release Readiness

**最終判定は BLOCKED**

[2026-12-08 の稼働イメージ再監査と公開判断](../review/stage-1-public-safety.md)を確認できます。

確認日 2026-12-07。RC のコミット `74df306` と同じアプリ実装を検証しました。現時点で配布対象として準備できているのは、権利確認済みの自作コード・文書・教材を対象とする、ローカル Devnet v2.1.0 向けの**ソース公開案**です。ライセンスの正式承認、素材の配布権、依存の対応、非公開報告窓口が確定するまで公開判断を保留します。コンテナ配布は同梱コンポーネントの監査を別に完了させます。

## ライセンスと素材

| 対象 | 確認結果と公開条件 |
|---|---|
| リポジトリのコード | 第一候補は MIT。権利者が許諾できるコードに適用する。ISC、MIT、BSD 系の既存ソフトウェアを併用できるが、権利表示・各通知の保持が必要。外部コードの許諾をルートの MIT で置き換えない |
| 文書・教材 | 自作分を MIT に含めるか、利用・改変条件を別に定めるかを権利者が決める。Mastering Kaspa、Speedrun Ethereum、Scaffold-ETH 2、KOB、公式 SDK は参照・設計比較として記録。既知の参照を確認した範囲で、第三者教材そのものや帰属表示が必要な引用コードの取り込みは特定できなかった。由来の網羅的な証明は未完了 |
| NFT サンプル画像 | `examples/03-assets/nft/assets/crystal.png` は Git 履歴の `a8bc44b` で追加され、メタデータには教材向けに生成した旨がある。作者・生成サービスの利用条件・再配布許諾を示す記録は確認できなかった。NFT、Ticket、Marketplace が同じ画像を使用 |
| その他のアイコン・ロゴ・外部画像 | 追跡ファイルと HTML/CSS 参照を確認した範囲で、別のロゴ・アイコン画像・外部配信画像は見つからなかった。Payment の QR は qrcode による実行時生成。プロジェクト名が示すコミュニティ教材という位置づけを維持する |
| 配布イメージ | WASM SDK の ISC 通知、Python SDK の ISC、qrcode wheel の BSD 表示と同梱 LICENSE、pip の MIT、Node と CPython の上流ライセンスを確認。Debian の GPL/LGPL 等は各パッケージの条件を引き継ぐ。Node はビルド段階から実行ファイルだけをコピーしており、Node と同梱ライブラリの通知の配布経路が必要。Debian の対応ソース提供条件と qrcode の追加メタデータ表示を確認してからイメージを再配布する |

画像は、権利者と利用条件を記録できれば維持できます。確認できない場合は、出典と許諾を記録した自作素材に差し替えるか、画像を使わない形に変更します。差し替え時は画像ハッシュ、メタデータ、3画面の参照を更新して再検証します。現行の公開対象 Git 履歴にも画像が残るため、先端のファイル削除だけでは履歴の配布を避けられません。不明な場合は履歴の公開範囲をユーザーと決定します。

[MIT ライセンス本文](https://opensource.org/license/mit) · [第三者通知](../../THIRD_PARTY_NOTICES.md) · [画像メタデータ](../../examples/03-assets/nft/assets/metadata.json) · [教材の参照元](../speedrun-kaspa/README.md)

## SBOM と脆弱性監査

新規ビルドの標準アプリイメージ（Linux/ARM64、Debian 12.13）をローカル Docker archive に保存して、Trivy 0.76.2 で検査しました。DB は 2026-12-07 13:03:22 UTC 更新版です。[CycloneDX 1.7 SBOM](audit/catalog-linux-arm64.cdx.json) はパッケージとして検出した101コンポーネントに Node、CPython、WASM SDK を加えた104件です。Node の組み込み依存は実行時バージョン、Python の SSL・Expat・zlib も実行確認値を収録しました。JavaScript のアプリ用 npm インストールはなく、配布される JavaScript はリポジトリのモジュールと公式 WASM SDK バインディングです。pip、Kaspa Python SDK、qrcode が実行イメージに含まれます。

[全検出明細 CSV](audit/dependency-findings.csv) の行は「パッケージとアドバイザリ」の組です。Debian 97パッケージから407行（Critical 9、High 54、Medium 182、Low 143、Unknown 19）を検出しました。Python パッケージの検出5行はすべて pip 25.3（Medium 4、Low 1）でした。SDK の Cargo.lock も別途検査し、Rusty Kaspa で787パッケージ／9行、Python SDK で695パッケージ／14行を確認しました。Cargo.lock 件数には別ターゲット、開発・ビルド依存が含まれます。WASM／wheel の各バイナリに含まれる crate と到達可能性、各 crate のライセンス及び通知は、上流の対象アーキテクチャ用 SBOM と照合が必要です。全ベースの digest は Dockerfile にあり、SDK 取得用 Alpine と Node バイナリ取得用 Bookworm の全ファイルは最終イメージに含まれません。[Dockerfile](../../examples/01-basics/node-connection/Dockerfile)

| 優先度／対象 | 実際の影響範囲と対応 |
|---|---|
| **High — Node.js 24.11.1** | 上流の修正を確認。例として CVE-2026-111497 は信頼できない Brotli 入力の展開に影響する。アプリはループバック HTTP、既定の RPC/REST はローカルで、一般的な圧縮ファイルのアップロード経路は見つからなかった。組み込み HTTP クライアントが利用する設定済み上流を含めた影響は未実証。修正済みのサポート対象 Node 24 パッチ版を選び、SDK、承認照合、ブラウザ経路を再検証する。24.22.1 はこの例の修正版で、後続勧告も含めて選定する。[Node.js 10月勧告](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases/) · [11月勧告](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases/) |
| **優先更新 — CPython 3.13.11** | 3.13.18 に CA 信頼、アーカイブ、Expat のセキュリティ修正あり。現行アプリの Python は QR・契約コンパイルなどに使用し、ユーザー指定アーカイブの展開や汎用 TLS サーバーを提供しない。ビルドのパッケージ取得とテスト用 HTTPS は別に評価する。修正版のサポート対象イメージと Kaspa wheel の互換性を確認する。[CPython 3.13.18](https://www.python.org/downloads/release/python-31318/) |
| **Critical／High — Debian** | 9件の Critical 行は GnuTLS、SQLite、OpenSSL、Perl、zlib のパッケージにある。32-bit 限定の OpenSSL／Perl の検出など、ARM64 の実行経路に該当しないものもある。アプリの標準経路に DTLS、Perl、SQLite の外部 DB 入力、未信頼 ZIP/TAR の展開は確認できなかった。既知の修正を持つ Debian ベースで再ビルドし、修正のない項目は Debian 勧告・ビルド条件に基づき個別に判定する。[Debian Security Tracker](https://security-tracker.debian.org/tracker/) |
| **High 候補 — SDK 内部** | Python SDK の pyo3／openssl／quinn-proto と Rusty Kaspa の quinn-proto が上流 lockfile に出現。Quinn 側は既定の Borsh WebSocket とは異なる QUIC。pyo3 は Python バインディングのため wheel 内の機能と影響を優先照合する。対象成果物に該当する場合は修正済み SDK または上流修正を選び、取引・Silverscript ABI を再試験する。[PyO3 勧告](https://github.com/advisories/GHSA-36hh-v3qg-5jq4) · [Quinn 勧告](https://github.com/advisories/GHSA-4w2j-m93h-cj5j) |
| **Medium／Low — pip** | 通常の取引処理で pip は起動しない。ビルドはハッシュ固定 wheel を利用。更新後の再スキャン、または実行イメージからビルドツールを除く構成を個別に検証する |

バージョンは今回変更していません。上の到達可能性評価はループバックの通常経路に対する静的レビューです。診断で脆弱な経路を実行した結果ではありません。異なるアーキテクチャや別途運用される Dev Lab イメージは、この SBOM と検出件数の対象外です。

## 過去資金と現時点の確認

Phase 0〜33 の報告と RC 台帳を照合しました。Phase 7 の正規4経路と再試行の資金は回収済みですが、先行する追加試験で 10.0001 KAS の Buyer の通常出力が残りました。預託は SDK の mass 検証で送信前に拒否され、その後に一時セッションを復元できなかったものです。2026-12-07 に REST で承認済み、wRPC の UTXO 一覧で `67f1d4ca19caab712950796ae1b719eeee2e7aea80f0bb9dc69680b361cc7997:0` が 1000010000 sompi と照合できました。

Phase 29 の 12 KAS は Cookie 上書きで未回収となった**歴史記録**です。Phase 7 以外の歴史残高は現時点未照会とし、意図的に保持した Token／NFT／Ticket の carrier、AMM／DAO の研究用状態とは分けました。認証の迂回、鍵の取得、返却の再送を行っていません。今回の検証資金はゼロです。[更新済み資金台帳](verification-summary.md#過去の検証残高) · [Phase 7 記録](../phase-7-escrow-verification.md) · [Phase 29 記録](../phase-29-privacy-verification.md)

## 秘密情報、再現性、回帰

- Gitleaks 8.24.3 でローカル Git の全 ref の履歴、および `git archive` で展開した配布予定のソース、RC 以降の変更を含む作業ツリーを検査。検出は各0件でした。Trivy の標準イメージ内の秘密情報スキャンも0件でした。秘密値は出力していません。秘密鍵、Cookie、Faucet、ブラウザプロファイル、実際の `.env` は配布スナップショットにありません。配布直前の確定コミットは同じ検査を再実行します。
- 新規作業ディレクトリ、新規 Compose プロジェクト、空のアプリボリューム、キャッシュなしのアプリビルドで再現しました。既存 Devnet v2.1.0、wRPC、同期済み REST Indexer に新規アプリから読み取り接続。Faucet は使わず既存セッションも維持しました。
- 同じ新規イメージで JavaScript 29、Python／Script VM／共通61、Speedrun JavaScript 3、Counter VM 9の計102件が成功。RC のブラウザ通し試験は [検証集約](verification-summary.md) に記録しています。
- 完全クリーン試験は未実施です。独立した Docker ホストまたは VM と Dev Lab の固定版を用意し、新規ボリュームで Devnet v2.1.0、Miner、DB、Indexer、REST を構築します。同期と Coinbase の成熟を確認してから専用 Faucet を入金し、新規ブラウザで Transfer と Counter を実行し、承認・差分・Sweeps を記録してください。独立環境での初回資金化、Linux/Windows の再現、初学者による操作は未検証です。

## 公開ゲートと公開後の項目

1. 権利者が MIT の適用範囲を承認し、画像の再配布根拠または置換と履歴の扱いを確定する。
2. Node、Python、Debian、SDK の優先検出を評価し、修正版または根拠のある到達不可判定を記録する。コンテナ配布前には各通知・対応ソースの条件を満たし、対象アーキテクチャの SBOM と脆弱性再検査を添える。
3. メンテナーが非公開の報告方法を指定する。[SECURITY.md](../../SECURITY.md) は RC と Devnet v2.1.0 の範囲、実資産利用禁止、外部監査なしを記載。窓口やサポート期間は未確定。
4. 上記を反映した配布候補を再検査し、ユーザーが公開可否を判断する。追加 OS の手順、教育体験の評価、外部監査の計画は公開後も改善できます。

この作業では公開・タグ・リリース操作を行っていません。
