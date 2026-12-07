"""Check the existing BLAKE3 Script primitive in a synthetic transaction."""
import unittest

from kaspa.experimental import silverscript

SOURCE = """
pragma silverscript ^0.1.0;
contract HashProbe(byte[32] expected) {
    entry probe(byte[] payload) {
        require(blake3(payload) == expected);
    }
}
"""
DIGEST = bytes.fromhex("6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85")


class ScriptProbe(unittest.TestCase):
    def test_blake3_builtin(self):
        artifact = silverscript.compile(SOURCE, [DIGEST])
        self.assertTrue(artifact.bytecode)
        for payload, expected in [(b"abc", True), (b"abd", False)]:
            with self.subTest(payload=payload):
                result = silverscript.debug_call(SOURCE, "probe", args=[payload], constructor_args=[DIGEST])
                self.assertEqual(result.success, expected)
        print(f"BLAKE3 probe: {len(artifact.bytecode)} byte script")


if __name__ == "__main__":
    unittest.main()
