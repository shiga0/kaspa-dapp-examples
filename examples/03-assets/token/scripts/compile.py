"""Compile token states and ABI calls using public data."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "fixed-supply.sil").read_text()
MARKER = bytes(range(1, 65)) + b"\x01"


def state(raw):
    quantity = raw["quantity"]
    owner = bytes.fromhex(raw["owner"])
    if type(quantity) is not int or not -(2**63) <= quantity < 2**63 or len(owner) != 32:
        raise ValueError("invalid token state")
    return {"quantity": quantity, "owner": owner}


def compile_token(request):
    current = state(request["state"])
    artifact = silverscript.compile(SOURCE, [current["quantity"], current["owner"]])
    result = {"bytecode": artifact.bytecode.hex()}
    if request.get("next"):
        successor = [state(item) for item in request["next"]]
        result["leader"] = artifact.build_sig_script("move", [successor, MARKER]).hex()
        result["delegate"] = artifact.build_sig_script("authorize", [MARKER]).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_token(json.load(sys.stdin))))
