"""Hash vectors, Merkle policy, and a reduced Lamport fixture without funds."""
import hashlib
from pathlib import Path
import unittest

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts/authorization.sil").read_text()
OWNER, RECIPIENT, CONTEXT, SECRET, ALT, OTHER = (bytes([i])*32 for i in range(1, 7))
H = lambda data: hashlib.sha256(data).digest()
DOMAIN = b"KASPA-HA\x01"
COMMITMENT = H(DOMAIN + CONTEXT + SECRET)


def node(left, right):
    return H(b"\x01" + left + right)


def merkle(*, context=CONTEXT, sibling=ALT, directions=1, root=None, secret=SECRET,
           recipient=RECIPIENT, amount=300_000_000):
    owner_leaf = H(b"\x00" + CONTEXT + OWNER)
    uncle = node(H(b"\x00" + CONTEXT + ALT), H(b"\x00" + CONTEXT + OTHER))
    root = root or node(node(ALT, owner_leaf), uncle)
    return silverscript.debug_call(SOURCE, 'redeem',
        args=[secret, sibling, uncle, directions, b"\x11"*64 + b"\x01"],
        constructor_args=[OWNER, RECIPIENT, context, root, COMMITMENT, DOMAIN, b"\x00", b"\x01", 300],
        trace=True, tx={"inputs": [{"utxo_value": 300_000_000}, {"utxo_value": 100_000_000}],
                        "outputs": [{"value": amount, "p2pk_pubkey": recipient}, {"value": 90_000_000}]})


def lamport_fixture(width):
    """Use a fixed digest prefix to isolate per-bit signature checks."""
    keys = [H(b"fixture/" + i.to_bytes(2, 'big')) for i in range(2*width)]
    selected = [H(b"fixture/" + (i*2+(i % 2)).to_bytes(2, 'big')) for i in range(width)]
    public = [H(key) for key in keys]
    declarations = ', '.join(f'byte[32] p{i}' for i in range(width*2))
    arguments = ', '.join(f'byte[32] s{i}' for i in range(width))
    body = '\n'.join(f'require(sha256(byte[](s{i})) == p{2*i+i%2});' for i in range(width))
    return f'pragma silverscript ^0.1.0; contract LamportBitFixture({declarations}) {{ entry verify({arguments}) {{ {body} }} }}', public, selected


class CryptographyPolicy(unittest.TestCase):
    def test_hash_vectors(self):
        for algorithm, message, expected in [
            ('sha256', b'', H(b'')),
            ('sha256', b'abc', H(b'abc')),
            ('sha256', b'\x01\x01dabc', H(b'\x01\x01dabc')),
            ('blake3', b'', bytes.fromhex('af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262')),
        ]:
            code = f'pragma silverscript ^0.1.0; contract HashVector() {{ entry verify(byte[] input, byte[32] digest) {{ require({algorithm}(input) == digest); }} }}'
            with self.subTest(algorithm=algorithm, message=message):
                result = silverscript.debug_call(code, 'verify', args=[message, expected])
                self.assertTrue(result.success, result.error)
                self.assertFalse(silverscript.debug_call(code, 'verify', args=[message+b'!', expected]).success)

    def test_merkle_before_signature_and_mutations(self):
        valid = merkle()
        self.assertFalse(valid.success)  # Deliberately synthetic signature.
        self.assertIn('checkSig', valid.trace[-1].statement)
        for args, gate in [
            ({'sibling': OTHER}, 'value == root'), ({'directions': 0}, 'value == root'),
            ({'directions': 4}, 'directions'), ({'context': ALT}, 'value == root'),
            ({'root': OTHER}, 'value == root'), ({'secret': ALT}, 'commitment'),
            ({'recipient': ALT}, 'scriptPubKey'), ({'amount': 200_000_000}, 'value'),
        ]:
            with self.subTest(args=args):
                result = merkle(**args)
                self.assertFalse(result.success)
                self.assertIn(gate, result.trace[-1].statement)
        with self.assertRaises(silverscript.SilverScriptError):
            merkle(sibling=ALT[:-1])

    def test_reduced_lamport_bit_policy(self):
        code, public, signature = lamport_fixture(8)
        self.assertTrue(silverscript.debug_call(code, 'verify', args=signature, constructor_args=public).success)
        mutated = signature.copy()
        mutated[4] = ALT
        self.assertFalse(silverscript.debug_call(code, 'verify', args=mutated, constructor_args=public).success)
        compiled = silverscript.compile(code, public)
        print(f"Lamport eight-bit fixed-prefix fixture: {len(compiled.bytecode)} script bytes, {len(compiled.build_sig_script('verify', signature))} call bytes")


if __name__ == '__main__':
    unittest.main()
