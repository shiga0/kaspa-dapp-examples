# Native Tipping

Creator ID は同じセッションの受取アドレスです。プロフィールと表示名はオフチェーンで、Supporter と Customer の別の Devnet 鍵から通常 KAS を送ります。既存の送金プレビュー、SDK 署名、REST・wRPC 承認照合を再利用します。

0.01、0.1、1 KAS の候補または任意額を指定できます。SDK が受入可能な出力と費用で構築できたときだけ署名へ進みます。Total Received と件数はこのサンプルで送信して受理を照合した投げ銭の集計です。受取先の全履歴や他の決済、送信者の実名・本人性は集計対象外です。オンチェーン Payload とメッセージは追加しません。

[操作手順](USAGE.md) · [検証記録](../../../docs/phase-20-payment-suite-verification.md)
