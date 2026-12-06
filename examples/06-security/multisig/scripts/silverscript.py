"""Compile TwoOfThree and build public ABI call templates."""

import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).parent.parent / "contracts" / "multisig.sil").read_text()
FIRST = bytes(64) + b"\x01"
SECOND = bytes([17]) * 64 + b"\x01"


def main():
    request = json.load(sys.stdin)
    keys = [bytes.fromhex(value) for value in request["publicKeys"]]
    if len(keys) != 3 or any(len(key) != 32 for key in keys):
        raise ValueError("three x-only public keys required")
    if request["action"] == "compile":
        if len(set(keys)) != 3:
            raise ValueError("duplicate public keys")
        contract = silverscript.compile(SOURCE, keys)
        pairs = [(0, 1), (0, 2), (1, 2), (0, 0)]
        print(json.dumps({
            "bytecode": contract.bytecode.hex(),
            "calls": {f"{first},{second}":
                      contract.build_sig_script("spend", [FIRST, SECOND, first, second]).hex()
                      for first, second in pairs},
        }))
        return
    if request["action"] != "check":
        raise ValueError("unknown action")
    result = silverscript.debug_call(
        SOURCE, "spend", args=[FIRST, SECOND, request["first"], request["second"]],
        constructor_args=keys, trace=True,
    )
    print(json.dumps({"valid": result.success, "detail": result.error}))


if __name__ == "__main__":
    main()
