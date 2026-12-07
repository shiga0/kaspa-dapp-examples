# DApp Security Model

これらはローカル Devnet の技術サンプルです。外部監査の証跡はありません。境界を横断する前に、取引の資産・outpoint・出力先・手数料・Covenant の真正性を個別に確認します。[システム境界](../architecture/README.md)

| 検証層 | 証拠 | 意味 |
|---|---|---|
| 1 UI | ボタン制御、無効入力の表示 | ブラウザ上の操作補助 |
| 2 Application | HTTP 400／403／409、署名・入力・状態チェック | サーバー経由の操作を拒否 |
| 3 Local Script | Python SDK の合成取引と VM による評価 | 指定した Script 条件がローカルで成立／失敗した |
| 4 Live Node | wRPC の明示的拒否、承認、旧入力消費 | 現行 Devnet のノードで観測した |
| 5 Independent Client Race | 別接続で同じ outpoint を競合送信、勝者を承認照会 | 同じ入力に対する競合を実測。負荷試験とは別 |

| 論点 | 保護と境界 | 証跡 |
|---|---|---|
| 認証、署名、認可 | Transfer の Schnorr。Multisig は異なる鍵、Escrow は経路ごとの役割。UI の役割選択は署名の代替にならない | [Transfer](../phase-1-verification.md) · [Multisig](../phase-5-multisig-verification.md) · [Escrow](../phase-7-escrow-verification.md) |
| 鍵とセッション喪失 | 一時鍵はアプリメモリ、Faucet は永続ボリューム。セッション終了時の鍵喪失を検証記録に残す | [Marketplace](../phase-12-marketplace-verification.md) |
| Covenant・状態整合性・元本 | Vault の固定先、出力額、相対時間。Escrow の元本保護。Counter/Voting では費用で状態担保が減少する | [Vault](../phase-6-vault-verification.md) · [Voting](../phase-3-voting-verification.md) |
| 資産保存、整数、丸め、費用 | Token は保存・量の境界。AMM は整数丸め・min out・KAS Reserve。手数料や mass の境界まで実ノードで確認したかは各記録で区別 | [Token](../phase-9-token-verification.md) · [AMM](../phase-15-amm-verification.md) |
| 偽 genesis・ID 差し替え | ノードは KIP-20 の不整合を拒否。正当な別 genesis の発行者認証とは異なる | [NFT](../phase-10-nft-verification.md) · [資産互換性](../asset-composability.md) |
| Replay、二重支出、競合 | 使用済み outpoint の再消費を拒否。独立接続での競合と、新しい入力から再構築した結果を別に記録 | [Ticket](../phase-11-ticket-verification.md) · [DAO](../phase-16-dao-verification.md) · [並列性](../utxo-concurrency.md) |
| Indexer | REST の報告だけで状態を書き換えず、wRPC 仮想チェーンと実 UTXO を照合。遅延は拒否扱いにしない | [検証基盤](../verification-framework.md) |
| Recovery | Vault の Cold 回収は登録先・元本を強制する。失われた一時鍵や DAO 状態担保を復元する機能とは別 | [Vault](../phase-6-vault-verification.md) · [DAO](../phase-16-dao-verification.md) |
| 量子脅威 | Schnorr の公開鍵露出と PQ 手法を調査。ラボは ML-DSA・SLH-DSA をオフチェーンで評価 | [Phase 17](../phase-17-post-quantum-vault-verification.md) |

各 DApp の正負ケース、制約、設計の証跡は[サンプル棚卸し](../sample-inventory.md)で索引化しています。

- Native Social Recovery は 2-of-3 Guardian と候補鍵の保有を検証します。相対 DAA は異議を唱える機会を設けます。鍵漏洩、共謀、競合の限界は設計記録を参照してください。[設計](../research/recovery-design.md)

- Phase 29 の Salt はブラウザタブで生成し、Commit は digest のみを送信します。Reveal は開示データを公開します。[秘匿範囲](../research/privacy-design.md)

- Native Games はゲームのルール、署名、取引元本を検証します。乱数の可用性や Beacon、価格の真実性や取引順序の公平性は別の信頼条件です。[乱数](../research/randomness-security.md) · [Games 設計](../research/games-design.md)

- メンバー証明と Preimage 照合は受取先・金額・認可の拘束と組み合わせる。Lamport の鍵は UTXO の消費とは別に一回限りで管理する。[取引拘束](../research/hash-based-authorization.md) · [鍵の移行](../research/post-quantum-migration.md)
