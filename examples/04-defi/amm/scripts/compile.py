"""Compile public pool and circulating token states."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "pool.sil").read_text()
MARKER = bytes(range(1, 65)) + b"\x01"


def compile_pool(data):
    compiled = silverscript.compile(SOURCE, [bytes.fromhex(data["owner"]), data["quantity"], data["pool"]])
    result = {"bytecode": compiled.bytecode.hex()}
    route = data.get("route")
    if route in ("initialize", "authorizeSell"):
        args = [MARKER]
    elif route == "buy":
        args = [bytes.fromhex(data["recipient"]), data["deposit"], data["minimum"]]
    elif route == "sell":
        args = [data["minimum"]]
    else:
        return result
    result["call"] = compiled.build_sig_script(route, args).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_pool(json.load(sys.stdin))))
