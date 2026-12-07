"""Compile the fixed Merkle authorization ABI using kaspa==2.1.0."""
import json
from pathlib import Path
import sys

from kaspa.experimental import silverscript

DATA = json.load(sys.stdin)
SOURCE = Path(__file__).resolve().parents[1] / "contracts" / "authorization.sil"


def decode(values):
    return [bytes.fromhex(value) if isinstance(value, str) else value for value in values]


contract = silverscript.compile(SOURCE.read_text(), decode(DATA["parameters"]))
result = {"bytecode": contract.bytecode.hex()}
if route := DATA.get("route"):
    marker = bytes(range(1, 65)) + b"\x01"
    result["call"] = contract.build_sig_script(route, decode(DATA["args"]) + [marker]).hex()
print(json.dumps(result))
