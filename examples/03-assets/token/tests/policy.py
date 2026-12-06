"""Exercise the fixed-supply covenant with public, synthetic transaction data."""
import runpy
import unittest
from pathlib import Path

compiler = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "compile.py"))
SOURCE = compiler["SOURCE"]
MARKER = compiler["MARKER"]
silverscript = compiler["silverscript"]
compile_token = compiler["compile_token"]
KAS = 100_000_000
ID = "11" * 32
FOREIGN_ID = "22" * 32
OWNER = "33" * 32


def state(quantity):
    return {"quantity": quantity, "owner": OWNER}


def check(before, after, second_id=ID):
    inputs = [
        {"utxo_value": KAS, "covenant_id": ID if index == 0 else second_id, "state": state(quantity)}
        for index, quantity in enumerate(before)
    ]
    inputs.append({"utxo_value": 5 * KAS})
    outputs = [{"value": KAS, "covenant_id": ID, "authorizing_input": 0, "state": state(quantity)} for quantity in after]
    outputs.append({"value": 4 * KAS})
    return silverscript.debug_call(
        SOURCE, "move", constructor_args=[before[0], bytes.fromhex(OWNER)],
        args=[[{"quantity": amount, "owner": bytes.fromhex(OWNER)} for amount in after], MARKER],
        tx={"inputs": inputs, "outputs": outputs}, trace=True,
    )


class PolicyTests(unittest.TestCase):
    def test_transfer_abi(self):
        one = compile_token({"state": state(1000), "next": [state(1000)]})
        two = compile_token({"state": state(1000), "next": [state(600), state(400)]})
        self.assertEqual(one["bytecode"], two["bytecode"])
        self.assertNotEqual(one["leader"], two["leader"])
        self.assertEqual(one["delegate"], two["delegate"])

    def reject_at(self, statement, result):
        self.assertFalse(result.success)
        self.assertTrue(result.trace)
        self.assertIn(statement, result.trace[-1].statement)

    def test_quantity_conservation(self):
        for before, after in (([1000], [600, 401]), ([100, 300], [401]), ([1000], [1001])):
            with self.subTest(before=before, after=after):
                self.reject_at("quantity <= remaining", check(before, after))
        self.reject_at("remaining == 0", check([1000], [999]))

    def test_invalid_quantities(self):
        for amount in (0, -1, 2**63 - 1):
            with self.subTest(amount=amount):
                rule = "quantity > 0" if amount <= 0 else "quantity <= remaining"
                self.reject_at(rule, check([1000], [amount]))

    def test_foreign_covenant_does_not_count_toward_merge(self):
        self.reject_at("tx.inputs.length", check([100, 300], [400], second_id=FOREIGN_ID))


if __name__ == "__main__":
    unittest.main()
