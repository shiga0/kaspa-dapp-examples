# Phase 27 DAO Treasury 検証

## 構成と再現

ローカル Devnet v2.1.0、既存 kaspa-dev-lab、Borsh wRPC、Simply Kaspa Indexer、REST、Faucet、WASM SDK と Python SDK v2.1.0 を使用。Phase 16 の公開ルートと契約を維持し、別の Governance と Treasury genesis で検証した。[設計と一次資料](research/treasury-design.md) · [操作手順](../examples/05-governance/treasury/USAGE.md)

    docker compose build node-connection
    docker compose run -d --rm --no-deps -p 127.0.0.1:8838:8787 --name kaspa-treasury-verification node-connection
    PYTHONDONTWRITEBYTECODE=1 python3 examples/05-governance/treasury/tests/live.py 9254 /tmp/kaspa-treasury-public.json 8838

専用ブラウザプロファイルで Chrome DevTools をローカル9254に起動し、Python websockets を使用。Wallet、参加者生成と Faucet はブラウザから操作し、同じセッションで API を用いて取引を検証する。公開ジャーナルを使って払い出しと更新の前にチェックポイントを作る。TXID 不明時は公開履歴で照合し、自動再送しない。REST の承認情報と wRPC の承認ブロックを照合し、消費と新しい UTXO を確認する。

## 到達レベル

| Level | 状況 |
|---|---|
| 1 Treasury Management | 独立 Genesis、10 KAS の初期残高、2 KAS の入金、実 UTXO の保全 |
| 2 Governance Integration | 3人の固定メンバー、2票の閾値、投票済みビットマップ、提案内容を固定する独立 Proposal |
| 3 Proposal Execution | 正規の Governance、論理 DAO、Treasury 対象、テンプレートと投票を照合する非メンバー実行。認可の一度限りの消費、全額終了 |
| 4 Execution Timelock | 承認後の相対 DAA 下限と Sequence の検証。厳密な時間の上限は対象外 |
| 5 Advanced Governance | メンバー変更、任意参加・委任、複数資産、予算分割などは研究範囲 |

## 検証記録

### 拒否と競合

- 実ノードは未承認・否決、非メンバー署名、二重投票、票数・ビットマップ・提案額の改変、Treasury の減額、過大・過少支払い、支払先変更、後継欠落、Covenant ID 置換、別 Governance と別 Treasury に結び付く偽 Proposal を拒否した。
- 公式 Script VM で、同じ承認済み Proposal の P2SH、状態、対象、票数を保ち、入力の Governance Covenant ID だけを置き換えた。正規 ID の陽性対照は成功し、置換版は Governance ID の require で失敗した。独立した DAO ID、対象、受取先、支払額の差し替えと残高超過も拒否した。
- 120 DAA の Proposal に Sequence 0 を使った実取引は Script が拒否した。別試験では、300 DAA を正しく設定した同一取引でも承認直後に Sequence lock でノードが拒否し、下限経過後には同じ TXID が承認された。通信エラーと区別して記録した。
- 同一 Proposal の実行同士、別 Proposal の実行同士、Deposit と Execution を別 Borsh wRPC 接続と別スポンサーで競合させた。各組み合わせの敗者を拒否。承認済み後継から未実行の提案を再構築した。
- 投票と実行の双方が同じ Proposal で有効になる段階はない。承認前の実行を拒否し、承認・否決後の投票は契約条件で禁止する。独立 Proposal への同時投票、最大手数料と mass の限界投入は未計測。隔離した Simnet 設定では HTTP 403。

### Mass と取引

DAO ID は `5f5cdc63cacc46d5f26f4e4d5829aefa19d838f3994ae6bc57dc2489fba6283f`、Governance Covenant ID は `a5140b126ab9c8fdc644f22865f6b9b0c5b37dd634a6d41d1f6f8271dad530b0`、Treasury Covenant ID は `c0cbfa5043bae2402649dcf673c5fa92a77362744655d54ff5e9d108b7dd1849`。
Governance Script 1777 bytes、Proposal Script 1777 bytes、Treasury Script 1089 bytes。Registry と Proposal の carrier は各3 KAS。

| 操作 | TXID | 入力 / 出力 | SDK mass | Fee KAS | Treasury 後続残高 KAS |
|---|---|---:|---:|---:|---:|
| registry | `a69c37322505832a6844ba6e0b13d932c27eb563564f3c0e44bfbca6cf5347a2` | 1 / 2 | 13,347 | 0.01704700 | — |
| initialize | `83dbb943ad940d4e8f5c7723643bfd1e9294f6e5b4153bd333ce2cc8ed32cd44` | 1 / 2 | 4,063 | 0.00776300 | 10.00000000 |
| deposit | `9234cdf9f3e548f052cf7f3912a21b03dcae369dc34b7c2a3a20c83b8a03adf1` | 2 / 2 | 2,328 | 0.00902800 | 12.00000000 |
| proposal-a | `cf5ce19e0fa50be7b2d31292a965e70d20462fc8bdd06e49fbc021bd0add644e` | 2 / 3 | 24,498 | 0.03119800 | — |
| a-first | `d89abab6ee07a90818aca6a7fc52f948bb2bfc914cae337fa4a0fbdc59b79c75` | 2 / 2 | 10,404 | 0.01710400 | — |
| a-second | `5734165da91c290b54a1bbeb0e4d390fcdb3d48472295ea9ebf214e05053b3cb` | 2 / 2 | 10,401 | 0.01710100 | — |
| retire-rejected | `084b3baefdcf9af1db113ac1c8d492ddc44635d7456ef45d608b453d0008a6f4` | 2 / 2 | 3,005 | 0.00970500 | — |
| race same | `343b4fbbd21ef9c41e439c31b8addfe796ae6813bb982784100ce5d32815767e` | 3 / 4 | 5,055 | 0.01475500 | 10.00000000 |
| race different | `6481d0cd0d7770faf3f357b114206a155a93c81fea2fa4ac14408f43560c1f64` | 3 / 4 | 5,055 | 0.01475500 | 7.00000000 |
| race deposit | `dba07606945c822100b4023eaf741e1feed7bfa2e290ca9356b58d49b73e0eca` | 2 / 2 | 2,328 | 0.00902800 | 7.00000000 |
| competing-rebuild | `dbef43c6f57ed47d47c24f52790cb46b8b569058f0136161cf73da03c054c469` | 3 / 4 | 5,321 | 0.01502100 | 6.00000000 |
| after-race-execute | `c1ecff8f8776db98a2133bdfaf3d9fd3ecba81257a3209ac4498ab6515e992ff` | 3 / 4 | 5,308 | 0.01500800 | 6.00000000 |
| settle-clone | `962cf74024dc0b5cde1f01ed3768eba63fed2c9ef7a7ad8dbf0008c10ab50ee5` | 3 / 4 | 27,522 | 0.03722200 | 1.00000000 |
| clone-close | `65b570d8cbaec4d20b32a6b17a9c86a25dc09e087569acc2f358c82787ca7bf5` | 3 / 3 | 4,632 | 0.01433200 | 0 |
| close | `c439a6f7c624bec2107007f71fec1ce242c487887b08ace1526178c04292478b` | 3 / 3 | 4,632 | 0.01433200 | 0 |
| retire-registry | `bbd91a0713dd0079d1b674fd6b136a9e8d8cedcc725ee288509cbe436693fb18` | 2 / 2 | 3,137 | 0.00983700 | — |
| 300 DAA close | `bb4a9589a32b442afbc05b9a3aafc3e2a21d067a22ae7caf6e402789f4457233` | 3 / 3 | 4,632 | 0.01433200 | 0 |

競合時に実ノードが拒否した TXID。

- same、execute、`b391b5ab39bcfabf23e292f1db344297ae295adbe4d5770147273ce8ea58d76c`。
- different、execute、`f6a3821e8b481ed968cc2bdab563b4343656b10bb529f452a37d0c5ec18c1827`。
- deposit、execute、`3475f907a36366164c47727e9dcf289966c9af193eff4acccc342a19f26e4171`。

主 Treasury は初期10 KASから12 KASに増え、Proposal A の2 KAS払いで10 KASになった。その後は3 KAS、1 KAS、追加の1 KAS支払いと1 KAS入金を実施し、承認済み Close Proposal で残高6 KASを支払った。各支払いの金額、固定受取先、旧 Treasury・Proposal の消費、通常支出時の後継と手数料入力を照合した。

### 資金返却

- 本試験は 58 KAS を払い出し、20 件で 57.21359100 KAS を Faucet へ返却。全役割の通常残高ゼロ。主 Treasury と検証用の別 Treasury は終了し、未回収の Registry・Proposal carrier はゼロ。
- 相対 DAA の追加試験は12 KAS を払い出し、5 件で 11.84616500 KAS を返却。全役割の通常残高ゼロ。未回収 Treasury、Registry、Proposal はゼロ。
- 最新版のブラウザから0.17021700 KASを別途払い出し、SDK で 0.16859300 KAS を返却。返却 TXID は `31dd05bde591c111cdb81a72ed328c7e68579d1417afd33ff6976f5f430d26be`、SDK mass 1,624、fee 0.00162400 KAS、通常残高ゼロ。

既存回帰67件と追加の Treasury Script テスト3件が通過。既存 Phase 16 DAO の status と新 Treasury の画面は両方利用できた。
