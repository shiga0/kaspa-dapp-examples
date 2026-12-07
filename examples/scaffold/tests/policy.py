"""Check rule guards with the pinned Script VM using synthetic inputs."""
from pathlib import Path
import unittest

from kaspa.experimental import silverscript

TEMPLATES = Path(__file__).resolve().parents[1] / "templates"
OWNER, OTHER, ID = (bytes([i])*32 for i in range(1, 4))
SIG = b"\x11"*64 + b"\x01"
KAS = 100_000_000


class StarterPolicy(unittest.TestCase):
    def test_counter_rejects_amount_identity_and_overflow_before_signature(self):
        source = (TEMPLATES / "counter.sil").read_text()
        for value, identity, count, guard in [
            (2*KAS, ID, 0, "value"),
            (3*KAS, OTHER, 0, "OpOutputCovenantId"),
            (3*KAS, ID, 2147483647, "count <="),
            (3*KAS, ID, 0, "checkSig"),
        ]:
            with self.subTest(guard=guard):
                result = silverscript.debug_call(source, "increment", constructor_args=[OWNER, count],
                    args=[1, SIG], trace=True, tx={
                        "inputs": [{"utxo_value": 3*KAS, "covenant_id": ID}, {"utxo_value": KAS}],
                        "outputs": [{"value": value, "state": {"count": 1}, "covenant_id": identity,
                                     "authorizing_input": 0}, {"value": KAS//2}],
                    })
                self.assertFalse(result.success)
                if identity == OTHER:
                    self.assertFalse(result.trace)  # Covenant context rejects before Script execution.
                else:
                    self.assertIn(guard, result.trace[-1].statement)

    def test_timelock_checks_the_fixed_recipient_and_sequence(self):
        source = (TEMPLATES / "timelock.sil").read_text()
        for sequence, payout, guard in [(300, OTHER, "scriptPubKey"), (0, OWNER, "ageDaa"), (300, OWNER, "checkSig")]:
            with self.subTest(guard=guard):
                result = silverscript.debug_call(source, "close", constructor_args=[OWNER, 300],
                    args=[SIG], trace=True, tx={
                        "inputs": [{"utxo_value": 3*KAS, "sequence": sequence}, {"utxo_value": KAS}],
                        "outputs": [{"value": 3*KAS, "p2pk_pubkey": payout}, {"value": KAS//2}],
                    })
                self.assertFalse(result.success)
                self.assertIn(guard, result.trace[-1].statement)


if __name__ == "__main__":
    unittest.main()
