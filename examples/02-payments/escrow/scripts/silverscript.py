"""Compile the Escrow and produce call templates using public data only."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).parent.parent / "contracts" / "escrow.sil").read_text()

request = json.load(sys.stdin)
keys = [bytes.fromhex(key) for key in request["keys"]]
if len(keys) != 3 or len(set(keys)) != 3 or any(len(key) != 32 for key in keys):
    raise ValueError("three distinct x-only keys required")

compiled = silverscript.compile(SOURCE, [*keys, 1_000_000_000])
markers = [bytes([value]) * 64 + b"\x01" for value in (0, 17)]
print(json.dumps({
    "bytecode": compiled.bytecode.hex(),
    "calls": {
        name: compiled.build_sig_script(name, markers[:count]).hex()
        for name, count in (("release", 1), ("refund", 2), ("arbitrate_seller", 2), ("arbitrate_buyer", 2))
    },
}))
