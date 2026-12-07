# アーキテクチャ

最初に [全体構成図](architecture/README.md) で、ブラウザ・アプリ・Devnet の関係を確認できます。このページは、接続設定と各フェーズの技術選定を調べるための資料です。起動と操作は [起動手順](getting-started.md) から始めます。

## Phase 0 Node Connection

Node.js の標準 HTTP モジュールが画面と固定の `GET /api/node` を提供します。公式 WASM SDK 2.1.0 の `getServerInfo` でバージョン、ネットワーク、同期、UTXO Index を取得し、ネットワーク照合の後に `getBlockDagInfo` で virtual DAA score、ブロック・ヘッダー件数、sink と DAG tips を取得します。64-bit カウンターは JSON で十進文字列として渡します。[RPC モデル](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/rpc/core/src/model/message.rs)

既存ノードの Borsh wRPC を利用するため、同じリリースの SDK を使用します。Node.js 24 の組み込み WebSocket と静的 HTML/CSS/JavaScript で動くため、npm 依存、Axum、Next.js、TypeScript のビルド工程は Phase 0 では不要です。公式 Node.js イメージは MIT の Node.js を含み、同梱コンポーネントには各ライセンスが適用されます。Rusty Kaspa SDK の配布元は kaspanet、リポジトリのライセンスは ISC です。[Node.js](https://github.com/nodejs/node/blob/v24.11.1/LICENSE) · [Docker Official Image](https://github.com/nodejs/docker-node) · [Rusty Kaspa](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/LICENSE)

[Speedrun Ethereum](https://speedrunethereum.com/) の段階的な課題、[Scaffold-ETH 2](https://github.com/scaffold-eth/scaffold-eth-2) の再現しやすい起動手順とブラウザ操作、[Solidity by Example](https://solidity-by-example.org/) の一例一テーマを参考にしました。プロトコルは [Rusty Kaspa](https://github.com/kaspanet/rusty-kaspa) の型と [KIP](https://github.com/kaspanet/kips) を参照し、コントラクトは [Silverscript](https://github.com/kaspanet/silverscript) の公式ツールチェーンを使う方針です。

## Silverscript と Covenants

公式 v1.0.0 リリースには macOS arm64 用と Linux arm64 用の `silverc` が掲載されています。公式リポジトリのタグ `v1.0.0` を取得し、そのワークスペースで `cargo run --locked -p silverscript-lang --bin silverc -- contract.sil -o artifact.json` を実行する方法もあります。コンストラクターがある契約には必要な引数を `--constructor-args args.json` で渡します。[公式リリース](https://github.com/kaspanet/silverscript/releases/tag/v1.0.0) · [使用方法](https://github.com/kaspanet/silverscript/blob/v1.0.0/README.md)

Rusty Kaspa v2.1.0 のリリースノートは Devnet での Toccata 有効化を記載しています。Covenant IDs の仕様は KIP-20 を参照します。Phase 0 の RPC 読み取りによる観測範囲はノード情報と DAG 情報までです。コントラクト付き UTXO の生成・消費によるコンセンサス検証は Phase 2 の対象です。[リリースノート](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [公式 Silverscript ガイド](https://github.com/kaspanet/docs/blob/main/content/docs/toccata/silverscript.mdx)

## Phase 1 と kaspa-dev-lab

アプリの Compose プロジェクトは既存インフラから独立しています。Docker Desktop のホスト経由で既存サービスのループバック公開に接続し、各インフラサービスは kaspa-dev-lab が管理します。wRPC はネットワーク照合、UTXO の取得とトランザクション送信に使います。履歴検索に使える REST のうち、Phase 1 は `POST /transactions/acceptance` を使い、報告された承認ブロックの仮想チェーン所属を wRPC で照合します。一時ウォレットの鍵はアプリメモリに保持します。ブラウザは一時セッションと公開情報を扱います。

| 接続設定 | 既定値 |
|---|---|
| `KASPA_NETWORK` | `devnet` |
| `KASPA_RPC_URL` | `ws://host.docker.internal:17310` |
| `KASPA_REST_URL` | `http://host.docker.internal:8000` |

`KASPA_RPC_URL` が空の場合は Phase 0 の `KASPA_RPC_HOST` と `KASPA_RPC_PORT` を使います。接続先の wRPC エンコード方式は引き続き `KASPA_RPC_ENCODING` で指定します。Phase 1 の API はローカル Devnet を要求します。

Faucet はアプリ内で Transfer と同じ SDK の生成・署名・送信処理を使い、開発用の永続鍵を専用 Docker ボリュームに保持します。既存 Miner の一時採掘または運用者からの Devnet 送金で入金できます。[Faucet の資金供給手順](../examples/01-basics/faucet/README.md)

## Counter のコンパイルとローカル検証

既存アプリコンテナ内の Node.js が、固定ソースと公開の状態値を Python SDK 2.1.0 の短時間プロセスに渡します。Python は Silverscript bytecode、呼び出し script、またはローカル検証結果を返します。WASM SDK 2.1.0 が P2SH、genesis binding、取引作成・署名・送信を担当し、REST と wRPC の組み合わせで承認と最新 UTXO を確認します。glibc を必要とする公式 Python wheel に合わせ、実行イメージに Debian Bookworm ベースを採用しました。追加される常駐サービスはありません。[Counter](../examples/01-basics/counter/README.md)

## Governance / Simple Voting

Voting は Counter の状態 Covenant 共通処理を使い、初期化のウォレット署名、取引 v1 の構築、手数料見積り、ローカル検証、REST／wRPC 承認を同じアプリ内で実行します。Python SDK 2.1.0 には固定の契約ソースと公開状態のみを渡します。サンプルの状態は `yes` と `no` を初期値として持つ P2SH へコミットされます。REST の承認と wRPC の UTXO を照合し、再コンパイルした script と実出力が一致した場合だけ現在票数を表示します。

一つの状態 UTXO を消費して後続を作ります。同一セッションの書き込みは直列化し、更新要求には期待する outpoint を含めます。チェーン上では独立した投票者の競合が起こり得ます。投票資格と期限は今後の設計対象です。 [Voting README](../examples/05-governance/voting/README.ja.md)

## Security / Timelock

Timelock は既存 Wallet と Faucet を利用し、送金の出力検証、署名、送信を通常の Transfer と共有します。Python SDK 2.1.0 は固定ソースを公開鍵と絶対 DAA でコンパイルし、ローカル検証では公開データの合成取引を実行します。WASM SDK 2.1.0 は回収取引を構築し、正規所有者の署名と redeem script を入力に組み込みます。P2SH の CLTV と署名検証はノードが強制します。既存の REST／wRPC で入金と回収の承認および outpoint を照合します。 [Timelock README](../examples/06-security/timelock/README.md)

## Security / Multisig

既存 Wallet を資金元として P2SH に 10 KAS を送ります。同じセッションで生成した三つの独立鍵の公開部分を Python SDK 2.1.0 に渡し、Silverscript と呼び出し ABI を生成します。WASM SDK が提案を組み立て、入力・宛先・金額・手数料に対応する SIGHASH ALL を個別に署名します。署名は提案と枠番号に紐づき、再提案で破棄します。送信時は登録順の二つの署名を ABI と redeem script に組み込みます。REST と wRPC で承認・消費・着金を照合し、追加インフラを使わず既存 Devnet を利用します。 [Multisig README](../examples/06-security/multisig/README.md)

## Security / Basic Vault

既存アプリ内で、Python SDK が同一契約から Vaulted と Pending の P2SH をコンパイルし、WASM SDK が資金元の初期化署名と、遷移の各入力の署名を生成します。Vaulted → Pending は Silverscript の認証 Covenant が Covenant ID と後続 Script を維持します。Pending の通常出金は CSV、緊急回収は独立した Recovery Key と固定 Cold アドレスを使います。遷移の元本金額は Script で固定し、入力 1 が費用を負担します。終端出力は通常の P2PK です。REST の承認と wRPC の UTXO・Covenant ID を照合して画面に反映し、一時鍵と履歴は既存ウォレットのセッションに紐づけます。 [Vault README](../examples/06-security/vault/README.md)

## Payments / Basic Escrow

既存 Wallet を Buyer として使い、同一セッション内に Seller と Arbiter の独立鍵を作ります。Python SDK は固定 Silverscript を3公開鍵と10 KASでコンパイルします。WASM SDK は4経路の提案と SIGHASH ALL 署名を扱います。決済取引では Vault と同じ二入力モデルを使い、契約が入力0の元本と出力0の固定額・固定受取先を検証します。Buyer の別 UTXO が手数料を賄います。アプリは wRPC の UTXO と REST・wRPC の承認照合を使い、商品説明、提案、署名、履歴はセッションに保持します。 [Escrow README](../examples/02-payments/escrow/README.md)

## Payments / Basic Crowdfunding

既存 Wallet を Creator に使い、同じセッションで参加者3人の独立鍵を管理します。Python SDK が、公開鍵、目標、期限、各参加額から Silverscript をコンパイルします。WASM SDK が取引 v1 の genesis、状態継続、署名、送信を扱います。1 KAS の状態預託と拠出を一つの状態 UTXO にまとめ、別入力が手数料を負担します。REST と wRPC の承認、新しい outpoint と Covenant ID を照合します。Script は返金開始の絶対 DAA 下限を、アプリは拠出受付の上限を適用します。 [Crowdfunding README](../examples/02-payments/crowdfunding/README.md)

## Assets / Native Fixed Supply Token

KIP-20 genesis の Covenant ID が1,000 KETの系譜を識別します。Python SDK 2.1.0 が数量と公開鍵を含む Silverscript と ABI を生成します。WASM SDK は各所有者の SIGHASH ALL と別の KAS 入力を使って取引 v1 を組み立てます。Covenant の leader が最大2入力・2出力の数量保存を検査し、delegate は自分の入力の署名を検査します。REST と wRPC は承認確認、wRPC は既知のトークン出力の Script、ID、KAS額、未使用状態の照合に使います。 [Token README](../examples/03-assets/token/README.md)

## Assets / Native NFT

Token と NFT は SDK の取引・Covenant genesis・UTXO 照合処理を共有します。NFT の Python SDK コンパイル入力は所有者公開鍵と Metadata Hash です。Covenant ID を Asset ID とし、署名付き 1:1 遷移で所有者だけを変更します。各出力の1 KASを保存し、別の通常 KAS 入力で手数料を払います。JSON と画像は既存 HTTP サーバーの静的アセットです。ブラウザがそのバイト列をハッシュして、Covenant の状態にコミットされた SHA-256 と比較します。 [NFT README](../examples/03-assets/nft/README.md)

## Assets / Native NFT Marketplace

NFT と共通の公開メタデータ、SHA-256、Python SDK、WASM 取引・署名ヘルパーを使います。Marketplace 専用の NFT state は所有者・metadata hash・販売価格を持ちます。出品は NFT の 1:1 遷移で、購入は同じ取引に Buyer NFT と固定額の Seller 支払いを要求します。取消は Seller の署名を要求します。Phase 10 契約は同一テンプレート継承を強制するため、専用テンプレートで新規発行します。 [Marketplace README](../examples/03-assets/marketplace/README.md)

## Assets / Native Ticket

KIP-20 の genesis ID を Ticket ID とします。Ticket contract は所有者、Validator、Event ID、metadata hash、Used フラグを持ち、利用には所有者と Validator の署名を要求します。Used の状態 UTXO は終端です。入力・出力と KAS の照合は既存の asset SDK ヘルパー、競合試験は Marketplace と同様に独立 wRPC 接続を利用します。検証ランナーは読み取りだけを期限付きで再試行し、公開の操作記録を保存して、アプリと Chrome から独立して再開できます。 [Ticket README](../examples/03-assets/ticket/README.md)

## DeFi / Native Atomic Swap

WASM SDK が KET/KAS と KET/KEU の取引を組み立て、双方が同じ TXID のプレビューに SIGHASH ALL で署名します。新しい Token テンプレートは KIP-20 ID ごとの単一 Token 入力、数量、所有権、後継出力と担保を検査します。別々の ID が同じ取引で決済できます。Phase 11 の公開ジャーナルと照合用ポーリング、Marketplace の独立 wRPC 接続での競合試験を再利用します。 [Native Atomic Swap README](../examples/04-defi/atomic-swap/README.md)

## DeFi / Native Orderbook

専用の KET Covenant は所有者、数量と整数単価を保持します。各売り注文は独立した UTXO です。購入出力と残注文、支払額・宛先、KET の継承を一つの Script で検査します。出品と取消は Maker が署名し、買い手は Maker の再署名なしで決済します。Phase 11 のジャーナルで検証を再開し、wRPC と REST で板の現行 outpoint と承認を照合します。 [Native Orderbook README](../examples/04-defi/orderbook/README.md)

## DeFi / Native AMM

単一 Pool UTXO が KAS 実額と KET Reserve 状態を保持します。プールと流通 KET は同じ KIP-20 系譜です。KAS → KET は単一のプール入力、逆方向はプールと所有者署名済みの同系列 KET 入力を使います。Script が同一取引で Reserve と後継を検査し、整数演算による受取額と最小受取額を強制します。同一 Pool outpoint の競合と、REST・wRPC の照合は既存の共通検証基盤を使います。 [AMM README](../examples/04-defi/amm/README.md)

### Native DAO

`/dao` は既存のローカル Devnet 接続、Wallet、Faucet を用い、Python SDK v2.1.0 で提案の Silverscript をコンパイルし、WASM SDK v2.1.0 で genesis と投票トランザクションを構築・署名します。提案の中身を表すコミットメントと、メンバーの投票済みビット・票数を含む単一 Covenant UTXO を提案ごとに持ちます。REST の承認ブロックを wRPC と照合し、UTXO の outpoint・Covenant ID・元本額・Script が一致した状態を表示します。Vault と同様に元本を維持し、手数料用の通常 UTXO を別に使用します。History は Wallet セッションに保存します。Phase 16 の画面は提案・投票を扱います。Phase 27 では別画面に、承認済み提案による KAS 支出を追加しました。汎用の提案実行は研究範囲です。[Treasury 検証](phase-27-treasury-verification.md)

### Post-Quantum Vault 暗号ラボ

`/post-quantum-vault` は既存の Security 画面とローカル Devnet Wallet セッションを再利用します。`/api/devnet/pq-lab/` は同一オリジンと Devnet のガードを通り、鍵生成、署名、検証を Node.js 24.11.1 の OpenSSL に委譲します。暗号ラボ処理は Kaspa RPC、REST、Faucet や UTXO にアクセスしません。秘密鍵と最後の署名はサーバーのセッション内に保持し、レスポンスには測定値と公開フィンガープリントを返します。[調査資料](research/post-quantum-cryptography.md)

## Native Social Recovery

`/recovery` は既存 Wallet・Faucet と開発用セッションを共有する。Python SDK v2.1.0 で固定の回復テンプレートをコンパイルし、WASM SDK v2.1.0 で状態 UTXO と手数料入力の取引および SIGHASH_ALL を構築する。2-of-3 Guardian と候補鍵の認可で Pending へ遷移する。相対 DAA 下限後の Finalize は Executor の通常入力署名で費用を負担し、ウォレットの元本を保ったまま新しい Owner の UTXO を作る。承認は REST／wRPC、現在の状態は一致するライブ UTXO で検証する。[設計](research/recovery-design.md)

## Native Privacy

Web Crypto がタブ内で開示情報から SHA-256 を計算する。Commit API は digest を受け取り、Python SDK が固定契約、WASM SDK が Covenant と別手数料入力を構築する。Reveal では承認者の署名と開示情報を Script が検証する。状態の承認は既存 REST／wRPC とライブ UTXO で照合する。[設計](research/privacy-design.md)

## Native Games

Tic-Tac-Toe は三進整数で盤面を保持し、Dice・Lottery は固定長の SHA-256 Commitment を承認済み Covenant に記録する。Prediction Market は Phase 24 Feed の別インスタンスと市場 UTXO を同時に使い、系譜と Round を検証する。既存 Devnet、Faucet、 wRPC と REST を共用する。[Games 設計](research/games-design.md)
