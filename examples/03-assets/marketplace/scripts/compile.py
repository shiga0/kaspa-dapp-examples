"""Compile marketplace states and encode public ABI arguments."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "listing.sil").read_text()
MARKER = bytes(range(1, 65)) + b"\x01"


def compile_market(data):
    owner, metadata = (bytes.fromhex(data[name]) for name in ("owner", "metadata"))
    if len(owner) != 32 or len(metadata) != 32 or type(data["price"]) is not int:
        raise ValueError("invalid marketplace state")
    artifact = silverscript.compile(SOURCE, [owner, metadata, data["price"]])
    result = {"bytecode": artifact.bytecode.hex()}
    if "route" in data:
        route = data["route"]
        if route in ("transfer", "buy"):
            args = [bytes.fromhex(data["recipient"])]
            if route == "transfer":
                args.append(MARKER)
        elif route == "list":
            args = [data["ask"], MARKER]
        elif route == "cancel":
            args = [MARKER]
        else:
            raise ValueError("invalid route")
        result["call"] = artifact.build_sig_script(route, args).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_market(json.load(sys.stdin))))
