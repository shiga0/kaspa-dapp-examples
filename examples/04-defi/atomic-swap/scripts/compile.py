"""Compile a swap token state and an optional movement call."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "token.sil").read_text()
MARKER = bytes(range(1, 65)) + b"\x01"


def compile_token(data):
    compiled = silverscript.compile(SOURCE, [data["quantity"], bytes.fromhex(data["owner"])])
    result = {"bytecode": compiled.bytecode.hex()}
    if "recipient" in data:
        result["call"] = compiled.build_sig_script(
            "move", [bytes.fromhex(data["recipient"]), data["amount"], MARKER],
        ).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_token(json.load(sys.stdin))))
