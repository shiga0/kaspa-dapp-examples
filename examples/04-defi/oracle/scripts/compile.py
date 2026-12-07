"""Compile the Oracle sample using the pinned Python SDK."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

CONTRACTS = Path(__file__).resolve().parents[1] / "contracts"
MARKERS = [bytes(range(1, 65)) + b"\x01", bytes(range(65, 129)) + b"\x01"]


def compile_contract(data):
    feed = data["contract"] == "feed"
    if feed:
        args = [bytes.fromhex(key) for key in data["keys"]] + data["state"] + [bytes.fromhex(data["identity"])]
    else:
        args = [bytes.fromhex(data["id"]), bytes.fromhex(data["template"]), bytes.fromhex(data["identity"]), *data["span"],
                data["threshold"], data["minimumRound"], bytes.fromhex(data["beneficiary"]),
                bytes.fromhex(data["recovery"])]
    contract = silverscript.compile((CONTRACTS / (data["contract"] + ".sil")).read_text(), args)
    result = {"bytecode": contract.bytecode.hex()}
    if feed:
        start, length = contract.state_span
        result.update(template=contract.template_hash.hex(), span=[start, len(contract.bytecode) - start - length])
    if route := data.get("route"):
        args = data.get("args", []) + MARKERS[:data.get("signatures", 0)]
        result["call"] = contract.build_sig_script(route, args).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_contract(json.load(sys.stdin))))
