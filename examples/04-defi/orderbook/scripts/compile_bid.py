"""Compile a bid bound to an existing Phase 14 listing and exact delivery."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

source = (Path(__file__).resolve().parents[1] / "contracts" / "bid.sil").read_text()
data = json.load(sys.stdin)
args = [bytes.fromhex(data[key]) for key in ("buyer", "seller", "asset", "listingTxid")]
args += [data["listingIndex"], bytes.fromhex(data["listingScript"]),
         bytes.fromhex(data["deliveryScript"]), data["principal"]]
artifact = silverscript.compile(source, args)
result = {"bytecode": artifact.bytecode.hex()}
route = data.get("route")
if route:
    marker = bytes(range(1, 65)) + b"\x01"
    result["call"] = artifact.build_sig_script(route, [marker] if route == "refund" else []).hex()
print(json.dumps(result))
