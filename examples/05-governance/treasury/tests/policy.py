"""Isolate the Treasury's cross-covenant gates using the official Script debugger."""
import unittest
from pathlib import Path

from kaspa import ScriptBuilder
from kaspa.experimental import silverscript

CONTRACTS = Path(__file__).resolve().parents[1] / "contracts"
GOV = (CONTRACTS / "governance.sil").read_text()
VAULT = (CONTRACTS / "treasury.sil").read_text()
FOUNDER, A, B, C, RECIPIENT, DAO, ID, TARGET, GOV_ID, OTHER = (bytes([i]) * 32 for i in range(1, 11))
KAS = 100_000_000


def payment(*, governance_id=GOV_ID, dao=DAO, target=TARGET, recipient=RECIPIENT, amount=2 * KAS):
    base = [FOUNDER, A, B, C, 1]
    approved = silverscript.compile(GOV, [*base, DAO, ID, TARGET, RECIPIENT, 2*KAS, ID, 0, 0, 2, 0, 3])
    actual = silverscript.compile(GOV, [*base, dao, ID, target, recipient, amount, ID, 0, 0, 2, 0, 3])
    start, length = approved.state_span
    args = [GOV_ID, approved.template_hash, DAO, start, len(approved.bytecode) - start - length, FOUNDER]
    builder = ScriptBuilder.from_script(actual.bytecode)
    signature_script = builder.encode_pay_to_script_hash_signature_script(actual.build_sig_script("execute", []))
    return silverscript.debug_call(VAULT, "pay", constructor_args=args, trace=True, tx={
        "inputs": [
            {"utxo_value": 10*KAS, "covenant_id": TARGET},
            {"utxo_value": 3*KAS, "covenant_id": governance_id,
             "utxo_script": builder.create_pay_to_script_hash_script().script, "signature_script": signature_script},
            {"utxo_value": 2*KAS},
        ],
        "outputs": [
            {"value": 8*KAS, "covenant_id": TARGET, "authorizing_input": 0},
            {"value": 2*KAS, "p2pk_pubkey": RECIPIENT},
            {"value": 3*KAS, "p2pk_pubkey": FOUNDER},
            {"value": KAS},
        ],
    })


class TreasuryPolicy(unittest.TestCase):
    def test_approved_state_accepts_regular_payment(self):
        result = payment()
        self.assertTrue(result.success, result.error)

    def test_identical_approved_script_with_other_genesis_is_rejected(self):
        result = payment(governance_id=OTHER)
        self.assertFalse(result.success)
        self.assertIn("governance_id", result.trace[-1].statement)

    def test_declared_dao_target_recipient_and_amount_are_independent(self):
        for override, statement in [
            ({"dao": OTHER}, "dao_id"), ({"target": OTHER}, "proposal.target"),
            ({"recipient": OTHER}, "proposal.recipient"), ({"amount": 2*KAS+1}, "proposal.amount"),
            ({"amount": 11*KAS}, "tx.inputs[0].value"),
        ]:
            with self.subTest(override=override):
                result = payment(**override)
                self.assertFalse(result.success)
                self.assertIn(statement, result.trace[-1].statement)


if __name__ == "__main__":
    unittest.main()
