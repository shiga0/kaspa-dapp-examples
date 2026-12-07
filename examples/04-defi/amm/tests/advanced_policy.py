"""Exercise fee arithmetic, LP bounds and authenticated assets in the official Script VM."""
import runpy
import unittest
from pathlib import Path

compiler = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "compile_advanced.py"))
ALICE, BOB, ISSUER, ID, OTHER_ID = (f"{i:02x}" * 32 for i in range(1, 6))
KAS = 100_000_000


def state(owner, quantity, pool, a=0, b=0):
    return {"owner": owner, "quantity": quantity, "pool": pool, "a": a, "b": b}


def coin(value, record, covenant_id=ID):
    return {"utxo_value": value, "state": record, "covenant_id": covenant_id}


def output(value, record):
    return {"value": value, "state": record, "covenant_id": ID, "authorizing_input": 0}


def verify(route, quantity, a, b, args, inputs, outputs):
    return compiler["silverscript"].debug_call(
        compiler["SOURCE"], route,
        constructor_args=[*[bytes.fromhex(key) for key in (ALICE, BOB, ISSUER)], quantity, 1, a, b],
        args=args, trace=True, tx={"inputs": inputs, "outputs": outputs},
    )


class AdvancedPolicyTests(unittest.TestCase):
    def test_buy_retains_fee_and_shares(self):
        def buy(tokens, shares=1000, deposit=3*KAS, minimum=1):
            return verify("buy", 1500, 1000, 500, [bytes.fromhex(BOB), deposit, minimum],
                          [coin(15*KAS, state(ISSUER, 1500, 1, 1000, 500)), {"utxo_value": 6*KAS}],
                          [output(18*KAS, state(ISSUER, 1500-tokens, 1, shares, 500)),
                           output(KAS, state(BOB, tokens, 0)), {"value": 2*KAS}])

        result = buy(249)
        self.assertTrue(result.success, result.error)
        self.assertFalse(buy(250).success)
        self.assertFalse(buy(249, shares=1001).success)
        self.assertFalse(buy(249, minimum=250).success)
        for amount in (0, -1, 2**63-1):
            self.assertFalse(buy(249, deposit=amount).success)

    def test_add_requires_exact_reserve_and_same_genesis(self):
        def add(covenant_id=ID, reserve=15*KAS, b=500):
            return verify("add", 1000, 1000, 0, [],
                          [coin(10*KAS, state(ISSUER, 1000, 1, 1000, 0)),
                           coin(KAS, state(BOB, 500, 0), covenant_id), {"utxo_value": 8*KAS}],
                          [output(reserve, state(ISSUER, 1500, 1, 1000, b)),
                           {"value": KAS, "p2pk_pubkey": BOB}, {"value": 2*KAS}])

        result = add()
        self.assertTrue(result.success, result.error)
        self.assertFalse(add(covenant_id=OTHER_ID).success)
        self.assertFalse(add(reserve=15*KAS-1).success)
        self.assertFalse(add(b=501).success)

    def test_swap_cannot_strand_small_lp(self):
        # A large buy would leave Bob's full exit with zero KET despite a valid fee quote.
        deposit = 20*KAS
        received = 2 * deposit * 997 // (10*KAS * 1000 + deposit * 997)
        result = verify("buy", 2, 1, 1, [bytes.fromhex(ALICE), deposit, 1],
                        [coin(10*KAS, state(ISSUER, 2, 1, 1, 1)), {"utxo_value": 22*KAS}],
                        [output(30*KAS, state(ISSUER, 2-received, 1, 1, 1)),
                         output(KAS, state(ALICE, received, 0)), {"value": KAS}])
        self.assertFalse(result.success)


if __name__ == "__main__":
    unittest.main()
