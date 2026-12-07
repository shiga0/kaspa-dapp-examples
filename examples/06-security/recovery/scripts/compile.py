"""Compile a recovery state and optionally encode an entrypoint call."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = Path(__file__).resolve().parents[1] / "contracts" / "recovery.sil"
MARKERS = [bytes(range(start, start + 64)) + b"\x01" for start in (1, 65, 129)]


def decode(values):
    return [bytes.fromhex(value) if isinstance(value, str) else value for value in values]


data = json.load(sys.stdin)
contract = silverscript.compile(SOURCE.read_text(), decode(data["parameters"]))
result = {"bytecode": contract.bytecode.hex()}
if route := data.get("route"):
    result["call"] = contract.build_sig_script(
        route, decode(data["args"]) + MARKERS[:data["signatures"]]
    ).hex()
print(json.dumps(result))
