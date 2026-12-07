"""Compile a randomness draw state with kaspa==2.1.0."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = Path(__file__).resolve().parents[1] / "contracts" / "draw.sil"
MARKERS = [bytes(range(start, start + 64)) + b"\x01" for start in (1, 65)]
data = json.load(sys.stdin)
parameters = [bytes.fromhex(item) if isinstance(item, str) else item for item in data["parameters"]]
contract = silverscript.compile(SOURCE.read_text(), parameters)
result = {"bytecode": contract.bytecode.hex()}
if route := data.get("route"):
    result["call"] = contract.build_sig_script(route, [bytes.fromhex(item) if isinstance(item, str) else item for item in data["args"]] + MARKERS[:data["signatures"]]).hex()
print(json.dumps(result))
