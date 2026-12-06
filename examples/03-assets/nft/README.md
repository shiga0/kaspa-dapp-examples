# Native NFT

ローカル Kaspa Devnet v2.1.0 の学習用サンプルです。**Kaspa Example NFT**、表示上のコレクション **Kaspa DApp Examples**、シリアル **001** を使います。Issuer、Alice、Bob はアプリ内で独立した開発用鍵を持ちます。同じ一時セッションで3役の署名を操作します。[操作ガイド](USAGE.md) · [検証記録](../../../docs/phase-10-nft-verification.md)

## 方式の比較

| 方式 | 識別子、状態、検証 |
|---|---|
| Ethereum ERC-721 | コントラクトアドレスと Token ID が資産を識別する。アカウントモデルのコントラクトストレージが所有者を管理する。メタデータの URI は任意の拡張で、内容の完全性は実装に依存する |
| KRC-721 | インスクリプションのプロトコルを Indexer が解釈して所有権と資産を追跡する |
| Kaspa Covenant NFT | KIP-20 の genesis に由来する Covenant ID と現在の UTXO が系譜を示す。所有者の署名、後継状態、出力数を Script が検査する |
| EVM L2 NFT | EVM 互換 L2 のコントラクトが NFT を管理する。承認やブリッジの仕組みは L2 実装に依存する |

公式の Kaspa Covenant 規約では KIP-20 の lineage と KCC の認証・ABI 規約を確認しました。KCC-20 は代替可能トークンの仕様です。NFT の KCC721 提案も公開されています。このサンプルは独自の最小 1:1 契約を使い、KRC-721 や KCC721 提案の互換 ABI は実装しません。[ERC-721](https://eips.ethereum.org/EIPS/eip-721) · [KRC-721](https://docs.kasplex.org/) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md) · [Kaspa の KCC 規約](https://docs.kaspa.org/programmability/kccs) · [KCC721 コミュニティ提案](https://github.com/KaspaHUB21/KCC721-A-Kaspa-NFT-Covenant-Proposal) · [Kasplex L2](https://docs-kasplex.gitbook.io/l2-network)

## 正当性とメタデータ

- **Asset ID は genesis Covenant ID**。Issuance 取引が消費する outpoint と genesis 出力から SDK とノードが同じ規則で導出します。シリアル、画像、JSON、P2SH がすべて同じでも、別の genesis 元入力を使えば別の ID です。
- **オンチェーン**では、所有者の公開鍵と32バイトの Metadata Hash を P2SH 状態にコミットします。NFT の数量1は、単一 genesis と単一後継の出力制約で表します。所有者の署名、同一 ID の入力と後継出力、メタデータハッシュの継続、1 KAS の保持を Script が強制します。コレクション横断の発行上限はありません。
- **オフチェーン**の名前、説明、シリアル、画像 URL と画像の SHA-256 は静的 JSON です。Metadata Hash は JSON の UTF-8 のファイルバイト列全体の SHA-256 です。末尾改行や空白も含みます。画像は生成したサンプルをローカル配信し、外部ストレージを使用しません。
- **クライアント**は、記録した genesis の Covenant ID を SDK で再計算し、承認と、現在の出力の P2SH・ID・1 KASを wRPC で照合します。ブラウザは配信された JSON と画像のバイト列をハッシュします。確認した出力に紐付く JSON と、その JSON がコミットする画像を検証できます。ハッシュによる完全性の検証と永続的な可用性は別です。

Gallery はこのセッションで発行した ID と承認済みの現在出力を照合します。同じ画像や Script を持つ外部の出力を取り込みません。一般の NFT のインポート、全チェーンの再索引、再起動後の復元は対象外です。メタデータや画像のコピーと、同じ資産系譜の二重生成は別の現象です。[Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md) · [Kaspa Python SDK v2.1.0](https://github.com/kaspanet/kaspa-python-sdk/releases/tag/v2.1.0)

## KAS・手数料

1 KAS は Phase 9 と揃えたサンプル設計値です。NFT の価値やプロトコルの一般的な最小出力額を表す値ではありません。移転時は元の1 KAS全額を後継出力へ移します。手数料は所有者の別の通常 KAS 入力で払い、お釣りはその所有者に戻します。Storage Mass を含む取引 mass と手数料は SDK で計算し、画面に表示します。最終 NFT の1 KASを取り出す経路や burn は実装していません。コレクションの供給制限、手数料・ロイヤリティ規約、Marketplace などは別フェーズで扱います。[KIP-9 Storage Mass](https://github.com/kaspanet/kips/blob/master/kip-0009.md)
