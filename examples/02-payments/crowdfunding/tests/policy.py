"""Exercise the compiler and covenant with public synthetic transactions."""
import runpy
import unittest
from pathlib import Path

compiler = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "compile.py"))
SOURCE = compiler["SOURCE"]
compile_campaign = compiler["compile_campaign"]
silverscript = compiler["silverscript"]

KEYS = [bytes([i]) * 32 for i in range(1, 5)]
DEADLINE = 200_000
KAS = 100_000_000
GOAL = 100 * KAS
SIG = bytes(64) + b"\x01"


def scenario(entry, amounts, outputs, args=None, deadline=0, refunding=False, value=None):
    return silverscript.debug_call(
        SOURCE, entry, constructor_args=[*KEYS, GOAL, DEADLINE, *amounts, int(refunding)],
        args=args or [SIG], trace=True,
        tx={"lock_time": deadline, "inputs": [
            {"utxo_value": sum(amounts) + KAS if value is None else value, "sequence": 0},
            {"utxo_value": 60 * KAS},
        ], "outputs": outputs},
    )


def payment(value, role):
    return {"value": value, "p2pk_pubkey": KEYS[role].hex()}


class PolicyTests(unittest.TestCase):
    def test_compile_every_entry(self):
        result = compile_campaign({"keys": [key.hex() for key in KEYS], "goal": GOAL, "deadline": DEADLINE})
        self.assertEqual(len(set(result["calls"].values())), 8)
        self.assertGreater(len(bytes.fromhex(result["bytecode"])), 0)

    def reject_at(self, expected, result):
        self.assertFalse(result.success)
        self.assertIn(expected, result.trace[-1].statement)

    def test_claim_requires_goal_and_fixed_recipient(self):
        outputs = [payment(100 * KAS, 0), payment(KAS, 0), payment(59 * KAS, 0)]
        self.reject_at("total == goal", scenario("claim", [30 * KAS, 50 * KAS, 0], outputs))
        self.reject_at("scriptPubKey", scenario("claim", [30 * KAS, 50 * KAS, 20 * KAS],
                                                [payment(100 * KAS, 1), *outputs[1:]]))
        self.reject_at("checkSig", scenario("claim", [30 * KAS, 50 * KAS, 20 * KAS], outputs))

    def test_refund_requires_time_and_exact_share(self):
        outputs = [payment(KAS, 0), payment(30 * KAS, 1), payment(59 * KAS, 1)]
        balances = [30 * KAS, 0, 0]
        self.reject_at("tx.daa", scenario("refund_alice", balances, outputs))
        self.reject_at("tx.outputs[1].value", scenario("refund_alice", balances,
                                                      [outputs[0], payment(29 * KAS, 1), outputs[2]], deadline=DEADLINE))
        self.reject_at("total < goal", scenario("refund_alice", [30 * KAS, 50 * KAS, 20 * KAS],
                                               outputs, deadline=DEADLINE))
        self.reject_at("alice_amount > 0", scenario("refund_alice", [0, 50 * KAS, 0],
                                                   outputs, deadline=DEADLINE))

    def test_contribution_amount_must_be_backed_and_refunding_blocks_new_funds(self):
        outputs = [payment(30 * KAS, 0), payment(29 * KAS, 1)]
        args = [SIG, 30 * KAS]
        self.reject_at("tx.outputs[0].value", scenario("contribute_alice", [0, 0, 0], outputs, args=args))
        self.reject_at("tx.inputs[0].value", scenario("contribute_alice", [0, 0, 0], outputs, args=args, value=1))
        self.reject_at("refunding == 0", scenario("contribute_alice", [0, 0, 0], outputs, args=args, refunding=True))
        self.reject_at("amount <= goal", scenario("contribute_alice", [0, 80 * KAS, 0], outputs, args=args))


if __name__ == "__main__":
    unittest.main()
