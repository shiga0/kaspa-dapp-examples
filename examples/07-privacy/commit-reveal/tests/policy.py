"""Check commitment encoding and fixed proposal transitions with the SDK VM."""
import hashlib
import unittest
from pathlib import Path

from kaspa import ScriptBuilder
from kaspa.experimental import silverscript

ROOT = Path(__file__).resolve().parents[2]
VOTE = (ROOT / "secret-voting/contracts/secret-voting.sil").read_text()
COMMIT = (ROOT / "commit-reveal/contracts/commit-reveal.sil").read_text()
OWNER, A, B, C, DAO, PROPOSAL, ID, ALT, SALT = (bytes([n]) * 32 for n in range(1, 10))
VOTING_DOMAIN = b"KASPA-SV\x01"
COMMIT_DOMAIN = b"KASPA-CR\x01"
KAS = 100_000_000


def commitment(domain, context, participant, message, salt):
    if [len(item) for item in (domain, context, participant, message, salt)] != [9, 32, 32, 1, 32]:
        raise ValueError("Invalid field width")
    return hashlib.sha256(domain + context + participant + message + salt).digest()


def transition(route="openReveal", *, committed=7, revealed=0, yes=0, no=0, source_phase=0,
               target_phase=1, target_yes=None, target_committed=None, target_id=ID, output_amount=3*KAS):
    hashes = [bytes([n])*32 for n in range(11, 14)]
    base = [VOTING_DOMAIN, OWNER, A, B, C, DAO, PROPOSAL, 300, *hashes]
    source = [*base, committed, revealed, yes, no, source_phase]
    target = [*base, committed if target_committed is None else target_committed, revealed,
              yes if target_yes is None else target_yes, no, target_phase]
    compiled = silverscript.compile(VOTE, target)
    script = ScriptBuilder.from_script(compiled.bytecode).create_pay_to_script_hash_script()
    return silverscript.debug_call(VOTE, route, constructor_args=source, trace=True, tx={
        "inputs": [{"utxo_value": 3*KAS, "covenant_id": ID}, {"utxo_value": KAS}],
        "outputs": [{"value": output_amount, "script": script.script, "covenant_id": target_id,
                     "authorizing_input": 0}, {"value": KAS//2}],
    })


class PrivacyPolicy(unittest.TestCase):
    def test_fixed_width_has_known_vector_and_domain_separation(self):
        args = [COMMIT_DOMAIN, PROPOSAL, OWNER, b"\x01", SALT]
        digest = commitment(*args)
        self.assertEqual(digest.hex(), "ffdd503fb4b2663526965e453f40cc8670b169bb760ec0e8a8ad4ffbd7784c10")
        for index, replacement in [(0, VOTING_DOMAIN), (0, b"KASPA-CR\x02"), (1, ALT),
                                   (2, A), (3, b"\x00"), (4, ALT)]:
            with self.subTest(index=index, replacement=replacement.hex()):
                altered = args.copy()
                altered[index] = replacement
                self.assertNotEqual(digest, commitment(*altered))
        with self.assertRaises(ValueError):
            commitment(*args[:3], b"\x00\x01", SALT)
        compiled = silverscript.compile(COMMIT, [COMMIT_DOMAIN, OWNER, PROPOSAL, digest, 300])
        self.assertNotIn(SALT, compiled.bytecode)

    def test_reveal_phase_needs_three_commits(self):
        valid = transition()
        self.assertTrue(valid.success, valid.error)
        self.assertFalse(transition(committed=3).success)

    def test_finalize_needs_three_openings_and_preserves_tally(self):
        args = dict(route="finalize", revealed=7, yes=2, no=1, source_phase=1, target_phase=2)
        valid = transition(**args)
        self.assertTrue(valid.success, valid.error)
        self.assertFalse(transition(**{**args, "revealed": 3}).success)
        self.assertFalse(transition(**args, target_yes=3).success)
        self.assertFalse(transition(**{**args, "source_phase": 2}).success)

    def test_commit_and_reveal_check_phase_before_signatures(self):
        hashes = [bytes([n]) * 32 for n in range(11, 14)]
        inputs = [{"utxo_value": 3*KAS, "covenant_id": ID}, {"utxo_value": KAS}]
        outputs = [{"value": 3*KAS, "covenant_id": ID, "authorizing_input": 0}, {"value": KAS//2}]
        for route, phase, args, guard in [
            ("commit", 1, [0, ALT, bytes(65)], "phase == 0"),
            ("reveal", 0, [0, b"\x01", SALT, bytes(65)], "phase == 1"),
            ("reveal", 2, [0, b"\x01", SALT, bytes(65)], "phase == 1"),
        ]:
            with self.subTest(route=route, phase=phase):
                result = silverscript.debug_call(VOTE, route, constructor_args=[
                    VOTING_DOMAIN, OWNER, A, B, C, DAO, PROPOSAL, 300, *hashes, 7, 0, 0, 0, phase,
                ], args=args, trace=True, tx={"inputs": inputs, "outputs": outputs})
                self.assertFalse(result.success)
                self.assertIn(guard, result.trace[-1].statement)

    def test_transition_rejects_principal_drain_and_rebinding(self):
        for overrides in [{"target_id": ALT}, {"output_amount": 2*KAS}, {"target_committed": 3}]:
            with self.subTest(overrides=overrides):
                self.assertFalse(transition(**overrides).success)


if __name__ == '__main__':
    unittest.main()
