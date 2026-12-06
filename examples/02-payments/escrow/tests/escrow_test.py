"""Exercise the compiled Escrow rules with public, synthetic UTXOs."""
import unittest
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "escrow.sil").read_text()
KEYS = [bytes([i]) * 32 for i in range(1, 4)]
PRINCIPAL = 1_000_000_000
SIGNATURE = bytes(64) + b"\x01"
ROUTES = {
    "release": (1, 1),
    "refund": (0, 2),
    "arbitrate_seller": (1, 2),
    "arbitrate_buyer": (0, 2),
}


class EscrowTests(unittest.TestCase):
    def verify(self, route, key, count, value=PRINCIPAL, fee_input=True):
        inputs = [{"utxo_value": PRINCIPAL}]
        if fee_input:
            inputs.append({"utxo_value": 10_000})
        return silverscript.debug_call(
            SOURCE, route, args=[SIGNATURE] * count, constructor_args=[*KEYS, PRINCIPAL], trace=True,
            tx={
                "inputs": inputs,
                "outputs": [
                    {"value": value, "p2pk_pubkey": KEYS[key].hex()},
                    {"value": 5_000, "p2pk_pubkey": KEYS[0].hex()},
                ],
            },
        )

    def test_all_routes_enforce_destination_amount_and_fee_input(self):
        for route, (key, count) in ROUTES.items():
            with self.subTest(route=route):
                # Synthetic signatures are checked against real sighashes on Devnet.
                for result, rule in (
                    (self.verify(route, key, count), "checkSig"),
                    (self.verify(route, 2, count), "scriptPubKey"),
                    (self.verify(route, key, count, value=PRINCIPAL - 1), "value"),
                    (self.verify(route, key, count, value=PRINCIPAL // 2), "value"),
                    (self.verify(route, key, count, fee_input=False), "inputs.length"),
                ):
                    self.assertFalse(result.success)
                    self.assertIn(rule, result.trace[-1].statement)


if __name__ == "__main__":
    unittest.main()
