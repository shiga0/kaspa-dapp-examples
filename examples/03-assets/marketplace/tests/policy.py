"""Exercise marketplace rules on public synthetic UTXOs."""
import runpy
import unittest
from pathlib import Path

compiler = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "compile.py"))
OWNER = "11" * 32
BUYER = "22" * 32
META = "33" * 32
ID = "44" * 32
KAS = 100_000_000
PRICE = 100 * KAS


def state(owner=OWNER, metadata=META, price=0):
    return {"owner": owner, "metadata": metadata, "price": price}


def nft(owner=BUYER, value=KAS, metadata=META):
    return {"value": value, "state": state(owner, metadata), "covenant_id": ID, "authorizing_input": 0}


def payment(owner=OWNER, value=PRICE):
    return {"value": value, "p2pk_pubkey": owner}


def check(route, args, outputs, price=PRICE):
    return compiler["silverscript"].debug_call(
        compiler["SOURCE"], route, args=args, constructor_args=[bytes.fromhex(OWNER), bytes.fromhex(META), price],
        tx={"inputs": [{"utxo_value": KAS, "state": state(price=price), "covenant_id": ID},
                       {"utxo_value": 110 * KAS}], "outputs": outputs}, trace=True,
    )


class PolicyTests(unittest.TestCase):
    def test_entry_abi(self):
        calls = [compiler["compile_market"]({"owner": OWNER, "metadata": META, "price": PRICE,
                  "route": route, "recipient": BUYER, "ask": PRICE})["call"]
                 for route in ("transfer", "list", "buy", "cancel")]
        self.assertEqual(len(set(calls)), 4)

    def test_purchase_checks_amount_and_payee(self):
        args = [bytes.fromhex(BUYER)]
        self.assertTrue(check("buy", args, [nft(), payment(), {"value": 9 * KAS}]).success)
        for payout, rule in ((payment(value=PRICE - KAS), "value == price"), (payment(BUYER), "scriptPubKey")):
            result = check("buy", args, [nft(), payout, {"value": 9 * KAS}])
            self.assertFalse(result.success)
            self.assertIn(rule, result.trace[-1].statement)

    def test_purchase_preserves_singleton_and_metadata(self):
        args = [bytes.fromhex(BUYER)]
        for outputs in ([nft(), nft(), {"value": 9 * KAS}], [nft(metadata="55" * 32), payment(), {"value": 9 * KAS}],
                        [nft(value=KAS // 2), payment(), {"value": 9 * KAS}], [payment(), {"value": 9 * KAS}]):
            with self.subTest(outputs=outputs):
                self.assertFalse(check("buy", args, outputs).success)

    def test_cancel_checks_seller_signature(self):
        rejected = check("cancel", [compiler["MARKER"]], [nft(OWNER), {"value": 109 * KAS}])
        self.assertFalse(rejected.success)
        self.assertIn("checkSig", rejected.trace[-1].statement)


if __name__ == "__main__":
    unittest.main()
