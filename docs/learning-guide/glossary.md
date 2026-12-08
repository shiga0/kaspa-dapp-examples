# 用語集

用語を見つけたら、例を開き同じ概念が「取引の値」「ノードから取得した値」「アプリだけの値」のどれに当たるか確認します。[基礎知識](foundations.md)

| English | 日本語・読み方 | 一言でいうと | 詳細と関連語 | 実例・コード |
|---|---|---|---|---|
| BlockDAG | ブロック DAG（ブロックダグ） | ブロックの参照関係 | 並行生成を表す有向非巡回グラフ。Node、DAA | [Node Connection](node-connection.md) · [queryNode](../../examples/01-basics/node-connection/server.mjs) |
| Node | ノード | チェーン状態を管理するプロセス | ブロックや取引の検証、UTXO の照会を提供。RPC | [接続](node-connection.md) · [withNode](../../examples/01-basics/node-connection/server.mjs) |
| Mining | 採掘（マイニング） | ブロックを作ること | Coinbase が収入として生成され、成熟後に使用できる。DAA | [Faucet](faucet.md) · [成熟と照会](../../examples/01-basics/wallet/devnet.mjs) |
| DAA Score | DAA スコア（ディーエーエー） | チェーン上の進行指標 | 難易度調整に関わる値。時間条件や成熟度の比較に使用。Sequence | [Timelock](timelock.md) · [契約](../../examples/06-security/timelock/contracts/timelock.sil) |
| RPC | 遠隔手続き呼出し（アールピーシー） | ノードの操作窓口 | Borsh wRPC は WebSocket 上でバイナリ表現を使用。Node | [接続](node-connection.md) · [RPC 設定](../../examples/01-basics/node-connection/server.mjs) |
| REST | レスト | HTTP の照会窓口 | ここでは Indexer の公開取引履歴や承認情報を取得。Indexer | [Transfer](transfer.md) · [Read Client](../../examples/scaffold/lib/client.mjs) |
| Indexer | 索引サービス（インデクサー） | 履歴の検索用データを作る | ノードのブロックを取り込み、REST 用に検索できる形で蓄積。Reorg | [接続](node-connection.md) · [Read Client](../../examples/scaffold/lib/client.mjs) |
| UTXO | 未使用取引出力（ユーティーエックスオー） | まだ使われていない支出単位 | アドレスの複数 UTXO が残高を構成。Outpoint | [UTXO 管理](utxo-management.md) · [accountInfo](../../examples/01-basics/wallet/devnet.mjs) |
| Outpoint | 出力参照（アウトポイント） | TXID と出力番号 | 一つの取引の複数出力を区別する。UTXO、Double Spend | [Transfer](transfer.md) · [入力検証](../../examples/01-basics/wallet/devnet.mjs) |
| Wallet | ウォレット | 鍵を使うための機構 | このアプリは鍵をサーバーの一時セッションに保管。Private Key | [Wallet](wallet.md) · [ウォレット API](../../examples/01-basics/wallet/devnet.mjs) |
| Private Key | 秘密鍵（ひみつかぎ） | 支出に署名する秘密値 | 正当な公開鍵に対応する署名を作れる。Schnorr | [Wallet](wallet.md) · [makeWallet](../../examples/01-basics/wallet/devnet.mjs) |
| Public Key | 公開鍵（こうかいかぎ） | 署名を検証する鍵 | 秘密鍵から導出し、対応する署名にだけ検証が通る。P2PK | [Multisig](multisig.md) · [署名条件](../../examples/06-security/multisig/contracts/multisig.sil) |
| Address | アドレス | ロック条件の宛先表記 | ネットワークを示す接頭辞と支出条件を表現する。P2PK、P2SH | [Wallet](wallet.md) · [アドレスの検証](../../examples/01-basics/wallet/devnet.mjs) |
| Hash | ハッシュ | 入力の指紋 | コミットメントや内容の比較に使う。署名は鍵による認証も加える。Sighash | [Hash Lab](cryptography.md) · [計算コード](../../examples/09-cryptography/hash/browser.js) |
| Digital Signature | 電子署名（でんししょめい） | 鍵の所有者が承認した証明 | 公開鍵と署名対象の値を使って検証する。Sighash、Schnorr | [Transfer](transfer.md) · [updateDraft](../../examples/01-basics/wallet/devnet.mjs) |
| Schnorr | シュノア署名 | 公開鍵署名方式 | 入力の支出権を認証する。Multisig の複数鍵は別々に検査。P2PK | [Multisig](multisig.md) · [契約](../../examples/06-security/multisig/contracts/multisig.sil) |
| Transaction | 取引（トランザクション） | 入力を消費し出力を作る単位 | 入力・出力・解錠条件が一緒に検証される。Atomicity | [Transfer](transfer.md) · [preview](../../examples/01-basics/wallet/devnet.mjs) |
| Sighash | 署名ハッシュ（サイハッシュ） | 署名対象を決めるハッシュ | 署名がどの取引内容を拘束するかに関係する。変更後は再確認する。Signature | [Multisig](multisig.md) · [署名処理](../../examples/06-security/multisig/scripts/multisig.mjs) |
| Script | スクリプト | 出力の支出条件 | 署名・時間・新しい出力などを検証できる。VM | [Timelock](timelock.md) · [契約](../../examples/06-security/timelock/contracts/timelock.sil) |
| Script VM | Script 仮想機械（スクリプトブイエム） | Script の評価器 | 取引と既存出力を入力として条件を評価。ローカル評価とノード提出は別工程。| [Counter](counter.md) · [Compiler とローカル試験](../../examples/scaffold/lib/compile.py) |
| P2PK | 公開鍵支払い（ピーツーピーケー） | 公開鍵への支払い | 対応する秘密鍵の署名で満たす条件。Address、Schnorr | [Transfer](transfer.md) · [通常取引](../../examples/01-basics/wallet/devnet.mjs) |
| P2SH | Script ハッシュ支払い（ピーツーエスエイチ） | Script のハッシュへの支払い | 支出時に提示する Script をハッシュで特定し、その条件を評価。VM | [Timelock](timelock.md) · [契約処理](../../examples/06-security/timelock/scripts/timelock.mjs) |
| Silverscript | シルバースクリプト | Script の生成言語 | コンストラクタや関数で支出条件を表し、コンパイラが Script に変換。VM、ABI | [Counter](counter.md) · [契約](../../examples/01-basics/counter/counter.sil) |
| ABI | アプリケーションバイナリインターフェース（エービーアイ） | 呼び出しのデータ規則 | 関数と引数を実行時の支出データに変換。Compiler | [Scaffold](scaffold.md) · [Compiler](../../examples/scaffold/lib/compile.py) |
| Covenant | コヴェナント | 出力先や後継を制約する仕組み | 署名に加え、後継を含む支出先や数量を制約できる。State Transition | [Vault](vault.md) · [契約](../../examples/06-security/vault/contracts/vault.sil) |
| Covenant ID | コヴェナント ID | 契約の系譜を追う ID | 不変な系譜の ID と、遷移で変わる outpoint を区別。Genesis | [Counter](counter.md) · [実装](../../examples/01-basics/counter/counter.mjs) |
| Genesis | 初期化（ジェネシス） | 資産や契約を開始する出力 | 新規 Covenant の最初の outpoint と系譜を確立。Covenant ID | [Token](token.md) · [固定供給](../../examples/03-assets/token/contracts/fixed-supply.sil) |
| State Transition | 状態遷移（ステートトランジション） | 出力を新しい状態へ継ぐ | 旧 UTXO を使い、契約が認める後継を生成。Covenant、Atomicity | [Counter](counter.md) · [add](../../examples/01-basics/counter/counter.sil) |
| Mass | マス | 取引リソース負荷の尺度 | 取引構造と負荷を表し、手数料見積に関連。Fee、Compute Budget | [Micropayment](micropayment.md) · [構築](../../examples/01-basics/wallet/devnet.mjs) |
| Compute Budget | 計算予算（コンピュートバジェット） | Script の実行予算 | バイト数や実際の Fee と区別して VM 測定を読む。Mass | [Hash Authorization](hash-authorization.md) · [契約](../../examples/09-cryptography/hash-authorization/contracts/authorization.sil) |
| Locktime | ロックタイム | 取引の時間条件 | 取引に明示する時間制約。Timelock では契約が満たすべき下限を持つ。DAA、Sequence | [Timelock](timelock.md) · [契約](../../examples/06-security/timelock/contracts/timelock.sil) |
| Sequence | シーケンス | 入力ごとの時間等に関係する値 | 相対待機を使う設計では、入力が作られた時点からの経過条件を評価。Locktime | [Vault](vault.md) · [契約](../../examples/06-security/vault/contracts/vault.sil) |
| Double Spend | 二重支出（ダブルスペンド） | 同じ出力を二度使うこと | 既に消費された outpoint を使えない。Concurrency | [UTXO 管理](utxo-management.md) · [入力の再照合](../../examples/01-basics/wallet/devnet.mjs) |
| Concurrency | 並行性（コンカレンシー） | 複数操作が並行する性質 | 単一状態 UTXO の更新では入力の競合として現れる。Double Spend | [Voting](voting.md) · [状態更新](../../examples/01-basics/counter/counter.mjs) |
| Atomicity | 原子性（アトミシティ） | 同じ取引の変更が一緒に成立 | 支払いと対価が一つの取引で検証される。Transaction | [Atomic Swap](atomic-swap.md) · [交換処理](../../examples/04-defi/atomic-swap/scripts/swap.mjs) |
| Reorg | チェーン再編（リオーグ） | 参照する承認履歴の変化 | 更新後に受理ブロックや正規の UTXO を再照会する理由。Indexer | [Scaffold](scaffold.md) · [承認の読み取り](../../examples/scaffold/lib/client.mjs) |
