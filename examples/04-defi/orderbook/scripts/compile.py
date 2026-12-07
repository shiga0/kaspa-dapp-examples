"""Compile the order-enabled token and its public call template."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "order.sil").read_text()
MARKER = bytes(range(1, 65)) + b"\x01"


def compile_order(data):
    compiled = silverscript.compile(SOURCE, [bytes.fromhex(data["owner"]), data["amount"], data["price"]])
    result = {"bytecode": compiled.bytecode.hex()}
    route = data.get("route")
    if route == "allocate":
        args = [bytes.fromhex(data["recipient"]), data["units"], MARKER]
    elif route == "place":
        args = [data["ask"], MARKER]
    elif route == "fill":
        args = [bytes.fromhex(data["recipient"]), data["units"]]
    elif route == "cancel":
        args = [MARKER]
    else:
        return result
    result["call"] = compiled.build_sig_script(route, args).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_order(json.load(sys.stdin))))
