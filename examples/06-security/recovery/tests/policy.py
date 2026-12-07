"""Exercise successor binding independently of signatures using the official VM."""
import unittest
from pathlib import Path

from kaspa import ScriptBuilder
from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "recovery.sil").read_text()
A, B, C, OWNER, NEXT, TAG, ID, CLONE = (bytes([i]) * 32 for i in range(1, 9))
KAS = 100_000_000
ACTIVE = [A, B, C, 300, TAG, OWNER, OWNER, 6, 0]


def deposit(*, parameters=ACTIVE, input_id=ID, output_id=ID, value=11 * KAS, omit=False):
    successor = silverscript.compile(SOURCE, parameters)
    script = ScriptBuilder.from_script(successor.bytecode).create_pay_to_script_hash_script()
    first = {"value": value, "script": script.script, "covenant_id": output_id, "authorizing_input": 0}
    if omit:
        first.pop("covenant_id")
        first.pop("authorizing_input")
    return silverscript.debug_call(SOURCE, "deposit", constructor_args=ACTIVE, trace=True, tx={
        "inputs": [{"utxo_value": 10 * KAS, "covenant_id": input_id}, {"utxo_value": 2 * KAS}],
        "outputs": [first, {"value": KAS // 2}],
    })


class RecoveryPolicy(unittest.TestCase):
    def test_bound_successor(self):
        result = deposit()
        self.assertTrue(result.success, result.error)

    def test_identical_script_on_another_genesis_cannot_bind_canonical_id(self):
        result = deposit(input_id=CLONE)
        self.assertFalse(result.success)
        clone = deposit(input_id=CLONE, output_id=CLONE)
        self.assertTrue(clone.success, clone.error)

    def test_successor_and_principal_are_required(self):
        for overrides in ({"omit": True}, {"value": KAS}, {"value": 10 * KAS}):
            with self.subTest(overrides=overrides):
                self.assertFalse(deposit(**overrides).success)

    def test_nonce_owner_and_guardian_policy_remain_fixed(self):
        for index, replacement in ((7, 5), (5, NEXT), (0, B), (3, 1)):
            with self.subTest(index=index):
                parameters = ACTIVE.copy()
                parameters[index] = replacement
                self.assertFalse(deposit(parameters=parameters).success)


if __name__ == "__main__":
    unittest.main()
