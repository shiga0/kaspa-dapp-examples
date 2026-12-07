"""Exercise the Prediction consumer against the unmodified Phase 24 feed in the official VM."""
from pathlib import Path
import unittest

from kaspa import ScriptBuilder
from kaspa.experimental import silverscript

ROOT = Path(__file__).resolve().parents[3]
FEED = (ROOT / '04-defi/oracle/contracts/feed.sil').read_text()
MARKET = (Path(__file__).resolve().parents[1] / 'contracts/prediction.sil').read_text()
OWNER, A, B, C, FEED_ID, MARKET_ID, IDENTITY, OTHER, ROUND_ID = (bytes([n]) * 32 for n in range(1, 10))
KAS = 100_000_000


def resolution(*, price=5_000_000, round_number=2, identity=IDENTITY, feed_id=FEED_ID,
               scale=100_000_000, outcome=2, phase=1, market_amount=3*KAS, publishers=(A, B, C)):
    tagged = silverscript.compile(FEED, [A, B, C, OWNER, 5_000_000, 2, 101, IDENTITY])
    feed = silverscript.compile(FEED, [*publishers, OWNER, price, round_number, 101, identity])
    start, size = tagged.state_span
    prefix, suffix = start, len(tagged.bytecode) - start - size
    common = [OWNER, A, B, 300, ROUND_ID, FEED_ID, tagged.template_hash, IDENTITY,
              prefix, suffix, scale, 5_000_000, 2]
    feed_builder = ScriptBuilder.from_script(feed.bytecode)
    feed_script = feed_builder.create_pay_to_script_hash_script().script
    market = silverscript.compile(MARKET, [*common, 2, 1, 2, outcome])
    market_script = ScriptBuilder.from_script(market.bytecode).create_pay_to_script_hash_script().script
    return silverscript.debug_call(MARKET, 'resolve', constructor_args=[*common, 2, 1, phase, 0],
        trace=True, tx={
            "active_input_index": 1,
            "inputs": [
                {"utxo_value": KAS, "covenant_id": feed_id, "utxo_script": feed_script,
                 "signature_script": feed_builder.encode_pay_to_script_hash_signature_script(feed.build_sig_script('attest', []))},
                {"utxo_value": 3*KAS, "covenant_id": MARKET_ID},
                {"utxo_value": KAS},
            ],
            "outputs": [
                {"value": KAS, "script": feed_script, "covenant_id": feed_id, "authorizing_input": 0},
                {"value": market_amount, "script": market_script, "covenant_id": MARKET_ID, "authorizing_input": 1},
                {"value": KAS//2},
            ],
        })


class PredictionPolicy(unittest.TestCase):
    def test_yes_and_no(self):
        for args in ({}, {"price": 4_999_999, "outcome": 1}):
            result = resolution(**args)
            self.assertTrue(result.success, result.error)

    def test_reject_modified_quote_or_result(self):
        for args in ({"identity": OTHER}, {"feed_id": OTHER}, {"publishers": (A, B, OTHER)}, {"round_number": 3},
                     {"scale": 10}, {"price": 0}, {"outcome": 1}, {"phase": 2}, {"market_amount": 2*KAS}):
            with self.subTest(args=args):
                self.assertFalse(resolution(**args).success)


if __name__ == '__main__':
    unittest.main()
