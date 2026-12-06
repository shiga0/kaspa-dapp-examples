"""Exercise each token lineage separately with synthetic public outputs."""
import runpy
import unittest
from pathlib import Path

compiler = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "compile.py"))
OWNER, TAKER, KET, KEU = (f"{i:02x}" * 32 for i in range(1, 5))
KAS = 100_000_000


def state(quantity, owner):
    return {"quantity": quantity, "owner": owner}


def coin(quantity, owner, token_id, index):
    return {"value": KAS, "state": state(quantity, owner), "covenant_id": token_id,
            "authorizing_input": index}


def run(outputs, *, quantity=100, amount=100, foreign_id=KEU):
    return compiler["silverscript"].debug_call(
        compiler["SOURCE"], "move", constructor_args=[quantity, bytes.fromhex(OWNER)],
        args=[bytes.fromhex(TAKER), amount, compiler["MARKER"]], trace=True,
        tx={"inputs": [{"utxo_value": KAS, "state": state(quantity, OWNER), "covenant_id": KET},
                       {"utxo_value": KAS, "state": state(200, TAKER), "covenant_id": foreign_id},
                       {"utxo_value": 8 * KAS}], "outputs": outputs},
    )


class PolicyTests(unittest.TestCase):
    def assert_rule(self, rule, result):
        self.assertFalse(result.success)
        self.assertIn(rule, result.trace[-1].statement)

    def test_independent_lineage_does_not_change_owner_check(self):
        self.assert_rule("checkSig", run([coin(100, TAKER, KET, 0), coin(200, OWNER, KEU, 1), {"value": 7 * KAS}]))

    def test_reject_inflation_or_foreign_replacement(self):
        self.assert_rule("validateOutputState", run([coin(101, TAKER, KET, 0), coin(200, OWNER, KEU, 1), {"value": 7 * KAS}]))
        self.assertFalse(run([coin(100, TAKER, KEU, 1), {"value": 8 * KAS}]).success)

    def test_reject_two_inputs_from_one_lineage(self):
        self.assert_rule("OpCovInputCount", run([coin(100, TAKER, KET, 0), {"value": 8 * KAS}], foreign_id=KET))

    def test_split_checks_both_quantities(self):
        outputs = [coin(100, TAKER, KET, 0), coin(901, OWNER, KET, 0), {"value": 7 * KAS}]
        self.assert_rule("validateOutputState", run(outputs, quantity=1000))


if __name__ == "__main__":
    unittest.main()
