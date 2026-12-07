"""Compile public pool and circulating token states."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "advanced.sil").read_text()
MARKER = bytes(range(1, 65)) + b"\x01"


def compile_pool(data):
    keys = [bytes.fromhex(data[key]) for key in ("alice", "bob", "owner")]
    compiled = silverscript.compile(SOURCE, keys + [data[key] for key in ("quantity", "pool", "a", "b")])
    result = {"bytecode": compiled.bytecode.hex()}
    route = data.get("route")
    if route in ("initialize", "authorizeSell"):
        args = [MARKER]
    elif route == "allocate":
        args = [bytes.fromhex(data["recipient"]), data["units"], MARKER]
    elif route == "add":
        args = []
    elif route == "remove":
        args = [data["member"], data["burn"], MARKER]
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
