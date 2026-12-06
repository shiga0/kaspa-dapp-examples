"""Compile both states and simulate the fixed Vault policy with public data."""

import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).parent.parent / "contracts" / "vault.sil").read_text()
SIGNATURE = bytes(64) + b"\x01"


def main():
    request = json.load(sys.stdin)
    keys = [bytes.fromhex(key) for key in request["keys"]]
    delay, stage = request["delay"], request["stage"]
    if len(keys) != 4 or len(set(keys)) != 4 or any(len(key) != 32 for key in keys):
        raise ValueError("four distinct x-only keys required")
    if type(delay) is not int or not 1 <= delay <= 100_000 or stage not in (0, 1):
        raise ValueError("invalid Vault parameters")
    args = [*keys, delay, stage]
    if request["action"] == "compile":
        compiled = silverscript.compile(SOURCE, args)
        print(json.dumps({
            "bytecode": compiled.bytecode.hex(),
            "calls": {
                "request": compiled.build_sig_script_for_covenant_decl("request", [SIGNATURE]).hex(),
                "finalize": compiled.build_sig_script("finalize", [SIGNATURE]).hex(),
                "recover": compiled.build_sig_script("recover", [SIGNATURE]).hex(),
            },
        }))
        return
    if request["action"] != "check":
        raise ValueError("invalid compiler action")

    covenant_id = "11" * 32
    route = request["route"]
    output = {"value": request.get("amount", 1_000_000_000)}
    if route == "request":
        output.update({"state": {"stage": request.get("nextStage", 1)}, "covenant_id": covenant_id,
                       "authorizing_input": 0})
    else:
        output["p2pk_pubkey"] = keys[request.get("keyIndex", 3 if route == "recover" else 2)].hex()
    result = silverscript.debug_call(
        SOURCE, route, args=[SIGNATURE], constructor_args=args, trace=True,
        tx={
            "inputs": [
                {"utxo_value": 1_000_000_000, "state": {"stage": stage}, "covenant_id": covenant_id,
                 "sequence": request.get("sequence", 0)},
                {"utxo_value": 1_000_000},
            ],
            "outputs": [output, {"value": 800_000, "p2pk_pubkey": keys[2].hex()}],
        },
    )
    print(json.dumps({"valid": result.success, "detail": result.error,
                      "lastStatement": result.trace[-1].statement if result.trace else None}))


if __name__ == "__main__":
    main()
