"""Compile the bundled Counter and evaluate its state-transition rules."""

import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = Path(__file__).with_name("counter.sil").read_text()


def main():
    request = json.load(sys.stdin)
    count = request["count"]
    if type(count) is not int or not 0 <= count < 2**53:
        raise ValueError("invalid Counter state")
    if request["action"] == "compile":
        contract = silverscript.compile(SOURCE, [count])
        print(json.dumps({
            "bytecode": contract.bytecode.hex(),
            "call": contract.build_sig_script_for_covenant_decl("add", [1]).hex(),
        }))
        return
    if request["action"] != "check":
        raise ValueError("invalid compiler action")

    covenant_id = request["covenantId"]
    result = silverscript.debug_call(
        SOURCE, "add", args=[1], constructor_args=[count],
        tx={
            "inputs": [{"utxo_value": request["inputValue"], "covenant_id": covenant_id,
                        "state": {"count": count}}],
            "outputs": [{"value": request["outputValue"], "covenant_id": covenant_id,
                         "authorizing_input": 0, "state": {"count": request["nextCount"]}}],
        },
    )
    print(json.dumps({"valid": result.success}))


if __name__ == "__main__":
    main()
