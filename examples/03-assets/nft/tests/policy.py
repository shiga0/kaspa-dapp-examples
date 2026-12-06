"""Check the singleton policy using public synthetic transaction fixtures."""
import hashlib
import runpy
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
compiler = runpy.run_path(str(ROOT / "scripts" / "compile.py"))
HASH = hashlib.sha256((ROOT / "assets" / "metadata.json").read_bytes()).hexdigest()
OWNER = "11" * 32
RECIPIENT = "22" * 32
ID = "33" * 32
KAS = 100_000_000


def state(owner, metadata=HASH):
    return {"owner": owner, "metadata": metadata}


def output(owner=RECIPIENT, metadata=HASH, value=KAS, covenant_id=ID):
    return {"value": value, "state": state(owner, metadata), "covenant_id": covenant_id, "authorizing_input": 0}


def check(outputs):
    return compiler["silverscript"].debug_call(
        compiler["SOURCE"], "transfer", constructor_args=[bytes.fromhex(OWNER), bytes.fromhex(HASH)],
        args=[bytes.fromhex(RECIPIENT), compiler["MARKER"]], trace=True,
        tx={"inputs": [{"utxo_value": KAS, "state": state(OWNER), "covenant_id": ID},
                       {"utxo_value": 4 * KAS}], "outputs": outputs},
    )


class PolicyTests(unittest.TestCase):
    def reject_at(self, statement, result):
        self.assertFalse(result.success)
        self.assertTrue(result.trace)
        self.assertIn(statement, result.trace[-1].statement)

    def test_compile_owner_and_metadata_into_output_script(self):
        compile_nft = compiler["compile_nft"]
        first = compile_nft({"owner": OWNER, "metadata": HASH, "recipient": RECIPIENT})
        self.assertIn(compiler["MARKER"].hex(), first["call"])
        self.assertNotEqual(first["bytecode"], compile_nft({"owner": RECIPIENT, "metadata": HASH})["bytecode"])
        self.assertNotEqual(first["bytecode"], compile_nft({"owner": OWNER, "metadata": "aa" * 32})["bytecode"])

    def test_duplicate_outputs(self):
        self.reject_at("OpAuthOutputCount", check([output(), output()]))
        self.reject_at("tx.outputs.length", check([output(), output(), {"value": 3 * KAS}]))

    def test_metadata_and_recipient_are_bound(self):
        change = {"value": 3 * KAS}
        self.reject_at("validateOutputState", check([output(metadata="aa" * 32), change]))
        self.reject_at("validateOutputState", check([output(owner=OWNER), change]))

    def test_collateral_and_lineage(self):
        change = {"value": 3 * KAS}
        self.reject_at("tx.outputs[0].value", check([output(value=KAS // 2), change]))
        forged = check([output(covenant_id="44" * 32), change])
        self.assertFalse(forged.success)
        self.assertIn("genesis", forged.error.lower())
        self.reject_at("checkSig", check([output(), change]))


if __name__ == "__main__":
    unittest.main()
