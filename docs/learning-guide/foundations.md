# Stage 1｜Kaspa の共通基礎

## ノードと照会

BlockDAG は複数のブロックが並行して生成され得る有向非巡回グラフです。ノードは DAG の順序と仮想状態からどの支出を採用するか判断します。Mining はブロックを生成し、Coinbase の報酬出力は成熟条件を満たした後に使えます。DAA Score は難易度調整に関わるチェーン上の値です。出力の成熟や時間ロックの比較に使われます。経過秒数を正確に表現する用途には使えません。

RPC はノードの操作を呼ぶ仕組み、Borsh wRPC はこの環境の WebSocket 上の窓口です。Indexer がノードから取得した履歴を公開する窓口が REST です。REST の検索結果は遅れる場合があり、Mempool 受付、チェーン上の承認、Reorg による状態変化と区別します。

## 鍵と取引

Wallet は支出を認証する鍵を扱います。秘密鍵から公開鍵を導出でき、公開鍵で Schnorr 署名を検証できます。Address はネットワークと資金をロックする形式を表現します。Hash は入力の変化を照合できる固定長の値を作ります。P2PK は公開鍵の署名、P2SH はスクリプトのハッシュとその実行結果を支出条件にします。

UTXO は未使用の取引出力です。複数の outpoint（元の TXID と出力番号）を入力に指定し、全額を消費して新しい出力を作ります。入力と出力の差額が手数料です。

~~~mermaid
flowchart LR
  A["Alice の UTXO 20 KAS"] --> T["支出 Tx：旧 outpoint を消費"]
  T --> B["Bob へ 10 KAS"]
  T --> C["Alice の新しい釣銭 9.99 KAS"]
  T -.-> F["差額 0.01 KAS"]
~~~

図の金額は計算例です。

| 取引の項目 | 確認すること |
|---|---|
| Version / TXID | 取引の形式と識別子。承認ブロックの ID とは別 |
| Input / Outpoint | どの既存出力を消費するか |
| Output / Script Public Key | 金額と新たな支出条件。釣銭も出力 |
| Signature Script / Signature / Sighash | 解錠に使う入力データ・署名・署名が拘束する取引内容 |
| Locktime / Sequence | 取引・入力の時間条件。取引を組み立てる側が値を設定し、条件を Script またはコンセンサスで検査する |
| Fee / Mass / Compute Budget | 入出力差額、取引の負荷の尺度、Script 実行予算 |

Double Spend は同じ outpoint の二重使用です。Concurrency は複数の処理が並行すること。同じ入力を2件が選ぶと競合します。Atomicity は一つの取引の入出力が一緒に成立する性質です。Rails の DB トランザクションでは DB の変更が原子的になりますが、Kaspa の原子性は取引の検証範囲に及びます。

## Script・Silverscript・Covenant

Script VM は入力に対応する UTXO と取引の解錠データを照合します。Silverscript は Script を生成する高水準言語です。コンストラクタの値が初期条件を決め、ABI が引数を解錠データへ変換する規則を表します。

Covenant は後継出力の構造にも条件を付けられます。Genesis で新しい系譜を作り、Covenant ID で系譜を追います。状態を読むには未使用の正規 outpoint と、その出力に対応する状態が必要です。State Transition はその出力を消費し、規則に合う後継を生成します。終了経路と数量保存は契約ごとに確認します。

[Kaspa v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/tree/v1.0.0) · [Python SDK v2.1.0](https://github.com/kaspanet/kaspa-python-sdk/releases/tag/v2.1.0)
