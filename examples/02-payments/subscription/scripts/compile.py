"""Compile the covenant and encode public call arguments."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

source = (Path(__file__).resolve().parents[1] / "contracts" / "subscription.sil").read_text()
data = json.load(sys.stdin)
artifact = silverscript.compile(source, [bytes.fromhex(data["subscriber"]), bytes.fromhex(data["provider"]),
                                        data["delay"], data["remaining"]])
route = data.get("route")
result = {"bytecode": artifact.bytecode.hex()}
if route == "advance":
    result["call"] = artifact.build_sig_script_for_covenant_decl("advance", []).hex()
elif route == "complete":
    result["call"] = artifact.build_sig_script("complete", []).hex()
elif route == "cancel":
    marker = bytes(range(1, 65)) + b"\x01"
    result["call"] = artifact.build_sig_script("cancel", [marker]).hex()
print(json.dumps(result))
