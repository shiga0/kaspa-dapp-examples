"""Exercise the sell covenant with synthetic public transaction data."""
import runpy
import unittest
from pathlib import Path

compiler = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "compile.py"))
MAKER, TAKER, ID = (f"{i:02x}" * 32 for i in range(1, 4))
KAS = 100_000_000
UNIT = KAS // 2


def coin(owner, amount, price):
    return {"value": KAS, "covenant_id": ID, "authorizing_input": 0,
            "state": {"owner": owner, "amount": amount, "price": price}}


def check(quantity=30, remainder=70, price=UNIT, payment=15 * KAS, payee=MAKER, recipient_amount=30):
    outputs = [coin(TAKER, recipient_amount, 0)]
    if quantity != 100:
        outputs.append(coin(MAKER, remainder, price))
    outputs.extend([{"value": payment, "p2pk_pubkey": payee}, {"value": 35 * KAS}])
    return compiler["silverscript"].debug_call(
        compiler["SOURCE"], "fill", constructor_args=[bytes.fromhex(MAKER), 100, UNIT],
        args=[bytes.fromhex(TAKER), quantity], trace=True,
        tx={"inputs": [{"utxo_value": KAS, "covenant_id": ID, "state": coin(MAKER, 100, UNIT)["state"]},
                       {"utxo_value": 60 * KAS}], "outputs": outputs},
    )


class PolicyTests(unittest.TestCase):
    def test_permissionless_partial_and_full_fill(self):
        self.assertTrue(check().success)
        self.assertTrue(check(quantity=100, recipient_amount=100, payment=50 * KAS).success)

    def test_payment_must_equal_units_times_price_and_pay_maker(self):
        for result in (check(payment=15 * KAS - 1), check(payee=TAKER)):
            self.assertFalse(result.success)

    def test_remaining_quantity_price_and_product_cannot_be_altered(self):
        for result in (check(remainder=71), check(price=UNIT + 1), check(recipient_amount=31)):
            self.assertFalse(result.success)

    def test_boundaries(self):
        for amount in (0, -1, 1001, 2**63 - 1):
            self.assertFalse(check(quantity=amount).success)


if __name__ == "__main__":
    unittest.main()
