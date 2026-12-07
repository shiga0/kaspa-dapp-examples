"""Check the constant-product covenant with public synthetic UTXO fixtures."""
import runpy
import unittest
from pathlib import Path

compiler = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "compile.py"))
ISSUER, TRADER, ID = (f"{i:02x}" * 32 for i in range(1, 4))
KAS = 100_000_000


def state(owner, quantity, pool):
    return {"owner": owner, "quantity": quantity, "pool": pool}


def next_state(owner, quantity, pool, value):
    return {"value": value, "state": state(owner, quantity, pool), "covenant_id": ID, "authorizing_input": 0}


def buy(deposit=KAS, minimum=89, quantity=90, reserve=11*KAS, initial=10*KAS):
    return compiler["silverscript"].debug_call(
        compiler["SOURCE"], "buy", constructor_args=[bytes.fromhex(ISSUER), 1000, 1],
        args=[bytes.fromhex(TRADER), deposit, minimum], trace=True,
        tx={"inputs": [{"utxo_value": initial, "state": state(ISSUER, 1000, 1), "covenant_id": ID},
                       {"utxo_value": 4*KAS}],
            "outputs": [next_state(ISSUER, 1000-quantity, 1, reserve),
                        next_state(TRADER, quantity, 0, KAS), {"value": 2*KAS}]},
    )


class PoolPolicyTests(unittest.TestCase):
    def test_floor_quote_and_reserve(self):
        self.assertTrue(buy().success)
        self.assertFalse(buy(quantity=91).success)
        self.assertFalse(buy(reserve=11*KAS-1).success)
        self.assertFalse(buy(initial=0).success)

    def test_minimum_and_integer_bounds(self):
        for arguments in ({"minimum": 91}, {"deposit": 0}, {"deposit": -1}, {"deposit": 2**63-1}):
            self.assertFalse(buy(**arguments).success)

    def test_reverse_swap_matches_token_input_and_actual_sompi(self):
        result = compiler["silverscript"].debug_call(
            compiler["SOURCE"], "sell", constructor_args=[bytes.fromhex(ISSUER), 910, 1],
            args=[98_000_000], trace=True,
            tx={"inputs": [{"utxo_value": 11*KAS, "state": state(ISSUER, 910, 1), "covenant_id": ID},
                           {"utxo_value": KAS, "state": state(TRADER, 90, 0), "covenant_id": ID},
                           {"utxo_value": 4*KAS}],
                "outputs": [next_state(ISSUER, 1000, 1, 10*KAS+1_000_000),
                            {"value": 199_000_000, "p2pk_pubkey": TRADER}, {"value": 3*KAS}]},
        )
        self.assertTrue(result.success, result.error)


if __name__ == "__main__":
    unittest.main()
