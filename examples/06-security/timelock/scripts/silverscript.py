"""Compile the bundled timelock or simulate its script with public data."""

import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).parent.parent / "contracts" / "timelock.sil").read_text()


def main():
    request = json.load(sys.stdin)
    unlock_daa = request["unlockDaa"]
    owner = bytes.fromhex(request["publicKey"])
    if len(owner) != 32 or type(unlock_daa) is not int or not 0 < unlock_daa < 500_000_000_000:
        raise ValueError("invalid Timelock parameters")
    args = [owner, unlock_daa]
    if request["action"] == "compile":
        contract = silverscript.compile(SOURCE, args)
        print(json.dumps({
            "bytecode": contract.bytecode.hex(),
            "unsignedCall": contract.build_sig_script("spend", [bytes(64) + b"\x01"]).hex(),
        }))
        return
    if request["action"] != "check":
        raise ValueError("invalid Timelock compiler action")

    result = silverscript.debug_call(
        SOURCE, "spend", args=[bytes(64) + b"\x01"], constructor_args=args,
        tx={
            "lock_time": request["lockTime"],
            "inputs": [{"utxo_value": 100_000_000, "sequence": int(request["sequence"])}],
            "outputs": [{"value": 99_990_000}],
        },
        trace=True,
    )
    print(json.dumps({"valid": result.success, "detail": str(result.error) if not result.success else None}))


if __name__ == "__main__":
    main()
