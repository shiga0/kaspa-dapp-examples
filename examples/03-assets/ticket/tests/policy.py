"""Exercise the ticket covenant policy on synthetic public transactions."""
import runpy
import unittest
from pathlib import Path

compiler = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "compile.py"))
OWNER, VALIDATOR, EVENT, META, ID = (f"{i:02x}" * 32 for i in range(1, 6))
KAS = 100_000_000


def state(used):
    return {"owner": OWNER, "validator": VALIDATOR, "event_id": EVENT, "metadata": META, "used": used}


def simulate(used, after, amount=KAS, duplicate=False):
    successor = {"value": amount, "state": state(after), "covenant_id": ID, "authorizing_input": 0}
    return compiler["silverscript"].debug_call(
        compiler["SOURCE"], "redeem", constructor_args=[*(bytes.fromhex(h) for h in (OWNER, VALIDATOR, EVENT, META)), used],
        args=compiler["MARKERS"], trace=True,
        tx={"inputs": [{"utxo_value": KAS, "state": state(used), "covenant_id": ID},
                       {"utxo_value": 3 * KAS}],
            "outputs": [successor, successor if duplicate else {"value": 2 * KAS}]},
    )


class Policy(unittest.TestCase):
    def reject_at(self, rule, result):
        self.assertFalse(result.success)
        self.assertIn(rule, result.trace[-1].statement)

    def test_double_redemption_and_rollback(self):
        self.reject_at("used == 0", simulate(1, 1))
        self.reject_at("used == 0", simulate(1, 0))

    def test_preserve_collateral_and_singleton(self):
        self.reject_at("tx.outputs[0].value", simulate(0, 1, KAS // 2))
        self.reject_at("OpAuthOutputCount", simulate(0, 1, duplicate=True))

    def test_compile_both_abi_calls(self):
        data = {"owner": OWNER, "validator": VALIDATOR, "event": EVENT, "metadata": META, "used": 0, "recipient": OWNER}
        compile_ticket = compiler["compile_ticket"]
        self.assertNotEqual(compile_ticket(dict(data, route="transfer"))["call"],
                            compile_ticket(dict(data, route="redeem"))["call"])


if __name__ == "__main__":
    unittest.main()
