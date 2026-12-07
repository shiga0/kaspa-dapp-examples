"""Local VM coverage for the subscription's public transaction rules."""
import unittest
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "subscription.sil").read_text()
SUBSCRIBER = bytes.fromhex("11" * 32)
PROVIDER = bytes.fromhex("22" * 32)
FOREIGN = "33" * 32
CID = "44" * 32
PRICE = 200_000_000
DELAY = 240


def evaluate(*, sequence=DELAY, paid=PRICE, provider=PROVIDER.hex(), state=2, remaining=3):
    value = remaining * PRICE
    return silverscript.debug_call(
        SOURCE, "advance", args=[], constructor_args=[SUBSCRIBER, PROVIDER, DELAY, remaining], trace=True,
        tx={
            "inputs": [
                {"utxo_value": value, "state": {"remaining": remaining}, "covenant_id": CID, "sequence": sequence},
                {"utxo_value": PRICE},
            ],
            "outputs": [
                {"value": value - PRICE, "state": {"remaining": state}, "covenant_id": CID, "authorizing_input": 0},
                {"value": paid, "p2pk_pubkey": provider},
                {"value": PRICE - 10_000, "p2pk_pubkey": FOREIGN},
            ],
        },
    )


class PolicyTest(unittest.TestCase):
    def test_scheduled_transition_preserves_principal(self):
        self.assertTrue(evaluate().success)

    def test_reject_invalid_transitions(self):
        for mutation in ({"sequence": 0}, {"paid": PRICE + 1}, {"paid": PRICE - 1},
                         {"provider": FOREIGN}, {"state": 3}, {"remaining": 1}):
            with self.subTest(mutation=mutation):
                self.assertFalse(evaluate(**mutation).success)


if __name__ == "__main__":
    unittest.main()
