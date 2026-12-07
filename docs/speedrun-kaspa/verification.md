# 達成判定

| 課題 | ローカルテスト | 実ノード |
|---|---|---|
| 00 | node/indexed 状態の変換 | 同期済み Devnet と Indexer の確認 |
| 01 | 整数 sompi、支出可能残高、支払い・釣銭・手数料の保存則 | SDK Preview／署名／送信を経て承認を照会。旧入力の消費、支払いと釣銭、Faucet 返却、その後の残高 0 を確認 |
| 02 | Python SDK 公式 Script VM でガード範囲と境界、Close を含む固定契約との差分制限 | Genesis と Increment、live count=1、同一 Covenant ID・元本・後継、ノードによる不正後継拒否、Close と残高 0 |

00 は取引を扱いません。01 は通常のウォレット署名とノード承認を使い、独立した教材スクリプト用の VM テストは 02 に適用します。API の入力検証失敗と、実際のノード拒否は別々に記録します。REST の承認と wRPC の現在状態の片方が遅れていると、判定は待機のままです。前提コードは isolated CLI test で検証し、送信 TXID だけで達成を決めません。[Phase 33 検証記録](../phase-33-speedrun-verification.md)
