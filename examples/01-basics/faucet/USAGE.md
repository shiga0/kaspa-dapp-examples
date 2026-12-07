# Faucet の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/faucet)

Faucet は既存の専用ウォレットから Devnet のテスト KAS を送ります。受取先のウォレットを先に用意してください。

## ウォレットに入金する

1. [Wallet](../wallet/USAGE.md) でアドレスを生成し、**Request Devnet test KAS** を押します。Faucet を直接開いた場合は **Recipient Devnet address** に受取先を入力します。
2. **Spendable** と **Amount (KAS)** を確認します。既定額は 100 KAS です。送金には配布額に加えて手数料が必要です。
3. **Request KAS** を押し、表示された取引 ID を確認します。
4. **Check acceptance** を押します。**Accepted** が表示されるまで時間をおいて確認します。
5. Wallet の **Check test funds** か [Balance](../balance/USAGE.md) で受取先の spendable が増えたことを確認します。

## 入金できないとき

- **Total はあるのに Spendable が少ない** 場合、採掘報酬が未成熟の可能性があります。既存 Devnet の採掘報酬は報酬の DAA score から 1,000 進むと成熟します。
- **直前の送金が処理中** の場合、その取引の承認を先に確認します。
- **専用ウォレットの資金が足りない** 場合は、運用者向けの初回資金供給手順を参照してください。配布額と上限の設定方法もこちらにあります。 [Faucet README](README.md)
