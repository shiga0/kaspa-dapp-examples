# Kaspa の耐量子認証調査

## 脅威と対象

古典的な脅威は秘密鍵の盗難、署名対象の差し替え、ウォレット侵害、再実行、無断送金です。署名と対象取引の結合、UTXO の一回限りの消費、鍵の隔離が対策になります。Shor のアルゴリズムは十分な規模の量子計算機で楕円曲線離散対数の解法を変えます。Schnorr の公開鍵が既知なら秘密鍵の導出が脅威になります。公開を支出時まで遅らせる方式にも、公開されたトランザクションが mempool を通って承認されるまでの競合があります。通常の Kaspa P2PK スクリプトには公開鍵が直接入ります。Grover のアルゴリズムは理想的な原像の総当たりの問い合わせ回数を平方根にします。256ビットハッシュの理想原像探索は約128ビット相当の問い合わせ数ですが、衝突や構成全体の安全性は別途評価が必要です。現在、その条件で攻撃が実行可能とは仮定していません。個別 UTXO の保護と、Kaspa のコンセンサス・ネットワーク・ウォレット全体の耐量子性はそれぞれ評価が必要です。[NIST PQC](https://csrc.nist.gov/projects/post-quantum-cryptography) · [v2.1.0 標準出力](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/standard.rs)

## 署名方式とサイズ

| 方式 | 公開鍵 / 秘密鍵 / 署名（bytes） | 検証と状態管理 |
| --- | --- | --- |
| ML-DSA-44 | 1,312 / 2,560 / 2,420（標準エンコード。生成 seed は32） | 格子に基づく行列・多項式演算、SHAKE、ヒント検証。複数メッセージに対応し、署名ごとの永続カウンタは不要。ハッシュ呼び出し回数だけでは計算量を比較できない |
| SLH-DSA-SHA2-128s | 32 / 64 / 7,856 | SHA-2 による FORS、WOTS+、ハイパーツリーでルートを再構成。ハッシュチェーンの長さは署名対象に依存し、葉の検証・Merkle パスの処理も必要。標準全体はステートレス |
| Lamport OTS | 16,384 / 16,384 / 8,192（256ビットダイジェスト、32バイト要素、非圧縮） | 各ビットに対応する公開値と256個の原像ハッシュを照合。鍵の再使用により追加の秘密要素が公開される。1鍵1メッセージを状態として永続管理 |
| WOTS+ の例 | 終点を列挙すると2,144 / 各開始値を列挙すると2,144 / 2,144（n=32、w=16）。シード展開・圧縮公開鍵では形式が異なる | ハッシュチェーンとチェックサム。67チェーンで、検証は各チェーン最大15段と公開鍵の集約。1鍵1メッセージ |
| Merkle で集約した OTS | OTS 署名＋葉位置＋高さ h のパス（32h バイトの例） | 絞り込んだ葉の署名と h 段のパスを検証。状態付き方式では葉位置の使い回し、バックアップからの巻き戻りを防ぐ |
| Schnorr + PQ | Schnorr の x-only 公開鍵32、署名64＋採用方式のデータ | 取引を同じ意図へ結び付け、両方をコンセンサスで要求する場合にのみハイブリッド認証になる |
| 公開鍵コミットメント | 例として32バイトのハッシュ、支出時に鍵と必要な認証データを公開 | コミットメント自体は署名の代わりにならない。公開後も安全な署名方式と取引への結合が必要 |

ML-KEM は鍵カプセル化であり、ここで扱う資産支出の認証には ML-DSA・SLH-DSA のようなデジタル署名が必要です。一般的な WOTS+ のパラメータ例と Sutton の定和チェーンは別方式です。表のサイズは取引サイズや Script の mass を示すものではありません。[FIPS 204](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.204.pdf) · [FIPS 205](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf) · [RFC 8391](https://www.rfc-editor.org/rfc/rfc8391.html) · [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final)

## v2.1.0 での検証境界

v2.1.0 の txscript は SHA-256、BLAKE2b、BLAKE3 とトランザクションの内省を備えます。標準の署名オペコードは Schnorr と ECDSA で、スタック上のダイジェストを検査する Schnorr オペコードもあります。ML-DSA または SLH-DSA を直接検証する専用オペコードは確認できませんでした。ハッシュベース方式を実装するにはハッシュ、バイト列操作、入出力と Covenant の照合を組み合わせる方法があります。VM の上限はデータと代替スタックを合わせて244項目、Script と単一要素はソース定数上1,000,000バイトです。P2SH のプッシュ専用 witness、スタックの使用量、実行コスト、追加の compute budget、mempool ポリシー、storage mass は別々に測る必要があります。たとえば Lamport の256個の原像要素を個別に push すると、その他の要素を含める前にスタック項目数を超えます。単一バイト列に詰めて分割する方法は検討できますが、フィットするかはコンパイルと実ノード測定が必要です。[v2.1.0 VM](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/lib.rs) · [v2.1.0 Opcode](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs) · [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/tree/v1.0.0) · [KIP-17](https://github.com/kaspanet/kips/blob/master/kip-0017.md) · [KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)

## 設計比較

| 方式 | 評価 |
| --- | --- |
| A・秘密値のハッシュ | 原像の検証は可能。ただし原像の公開と特定の取引を承認する署名は異なる。単純な hashlock は mempool で秘密を知った第三者に対して受取先を拘束できない |
| B・ハッシュベース署名 | Lamport・Winternitz 型では Script 内の検証が候補。署名ドメインと現行出力の真正性、鍵の一回性、witness・Script・mass の検証が必要 |
| C・ハイブリッド | PQ 認証と Schnorr の両方を支出条件で強制する。Schnorr 単独の回収経路が残る場合は量子脅威に対する迂回路となる |
| D・専用オペコード | ML-DSA・SLH-DSA の直接検証を追加するなら、コンセンサス実装、固定されたバージョン・検証仕様、DoS と費用設計が必要。専用オペコードの欠如だけで Script 実装一般が不可能とは言えない |
| E・公開研究 | Sutton の Argent 実装を独立した候補として確認した。公開結果はローカル VM の測定で、このリポジトリの SDK 固定環境・既存 Devnet で実際の支出や拒否を再現していない |

支出の署名対象にはネットワークのドメイン、正規 Vault / Covenant ID、入力 outpoint、受取先と金額、変更出力、後継状態、次の認証鍵、手数料方針が必要です。外部の手数料入力を許す場合は、署名で拘束する支払意図とスポンサーが変更できる部分を明示します。受取専用の状態更新を許す設計では outpoint を越える再適用の可否も明記し、認証鍵世代と Covenant 系譜・支出条件の整合性を検査します。署名生成前に1回性を永続記録し、再起動・バックアップ復元・署名生成失敗・未承認・競合でも同じ鍵で別の支払意図に署名しないことが必要です。

## Michael Sutton の公開研究

[KOC のリポジトリ](https://github.com/michaelsutton/kaspa-ots-chain) は、BLAKE3 の定和ハッシュチェーンと連結された key guard により、支出時に次の鍵へ資産を移す方式を提示しています。KOC1 は入力 outpoint、支払先、変更出力を拘束します。KOC2 は Covenant ID と現在の guard に結び付けた意図を使い、受け取りによる状態更新を跨ぐ設計です。公開値は32バイト、署名は2,080バイト、KOC2 の redeem script は7,073バイト、自己負担型の例の推定取引サイズは9,530バイトです。KOC1 の署名・次の guard は2,112バイトで、完全 input script は8,711バイト、VM 測定は178,511 units です。26件/ブロックは独立した Vault と空のブロックを仮定した上流ベンチマークです。このサンプルでは Argent と Rust の追加ビルド、固定 SDK との互換性、合意ルールと mempool の動作、鍵の永続化や資金回収までは再現していません。独立監査を経たものとして扱いません。[上流 README](https://github.com/michaelsutton/kaspa-ots-chain) · [上流の安全性と前提](https://github.com/michaelsutton/kaspa-ots-chain/blob/master/docs/cryptography.md)
