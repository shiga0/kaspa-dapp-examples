"""Compile the selected privacy contract and encode an optional witness."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

root = Path(__file__).resolve().parents[2]
data = json.load(sys.stdin)
sample = data["sample"]
if sample not in {"commit-reveal", "secret-voting"}:
    raise ValueError("Unsupported sample")


def decode(items):
    return [bytes.fromhex(item) if isinstance(item, str) else item for item in items]


contract = silverscript.compile(
    (root / sample / "contracts" / f"{sample}.sil").read_text(),
    decode(data["parameters"]),
)
result = {"bytecode": contract.bytecode.hex()}
if route := data.get("route"):
    args = decode(data["args"])
    if data["signed"]:
        args.append(bytes(range(1, 65)) + b"\x01")
    result["call"] = contract.build_sig_script(route, args).hex()
print(json.dumps(result))
