# Native Lending の使い方

- ポート 8860 のアプリ · [サンプルを開く](http://127.0.0.1:8860/lending)

1. 既存 Devnet を起動し、Wallet から一時ウォレットを作ります。DeFi の **Native Lending** を開き、**Generate Participants** を押します。
2. **Fund issuer** と **Fund borrower** を使います。10 KAS 担保と 2 KAS 追加の例では Issuer に 9 KAS、Borrower に 14 KAS 用意します。
3. **Issue 1,000 Demo Units** を実行します。承認後、Issuer のロットを選び、Lender に 100 単位を **Allocate Units** で渡します。Issuer の残りから、利息分の 10 単位を Borrower へ渡します。各取引の承認を待って **Refresh** します。
4. Lender の100単位ロットを選び、利息10、担保 1000000000 sompi、期間を入力します。**Create Loan Offer** で提示し、**Accept Loan and Lock Collateral** で成立させます。取消を試す場合は未成立の提示で **Cancel Offer** を押し、新しい提示を作ります。
5. **Add Collateral** で担保を追加できます。債務110単位と期限を維持したまま、担保額だけが増えます。
6. Borrower の100単位と10単位のロットを選び **Merge Lots** で110単位にします。承認後、そのロットと対象の Loan を選び、**Repay and Recover Collateral** を押します。Lender の110単位着金と Borrower の全担保返却を確認します。
7. 期限後処分を試す場合は別の少額融資を作ります。DAA の期限経過後に **Claim Collateral After Deadline** で Lender に担保を移せます。同じ担保の返済が先に承認された場合、その Loan は閉じます。
8. Oracle を試す場合は同じセッションの **Native Oracle** で別の Feed を初期化し、提示作成時に Oracle のチェックを入れます。模擬価格と担保額が125%を満たすと **Certify Collateral at 125% or Above** を実行できます。10–12 KAS と債務110単位の例では、0.15 USD で合格し、12 KAS でも 0.10 USD なら不合格です。評価は担保を移転しません。Feed を閉じても返済できます。
9. 全 Loan の返済または期限後処分を終えてから、残る Token ロットを **Retire Selected Demo Lot and Recover Carrier** で焼却します。Oracle も閉じ、役割を選んで **Return KAS to Faucet** を繰り返し、通常 KAS を返します。

KAS 入力は単独で希望金額と手数料を賄える必要があります。未承認送信や結果不明の操作は履歴から照合してください。鍵を保持するため、返却が終わるまでアプリとブラウザセッションを維持します。
