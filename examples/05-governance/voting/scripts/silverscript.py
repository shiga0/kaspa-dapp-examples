"""Compile SimpleVoting or check a public transition with the official SDK."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).parent.parent / "contracts" / "simple-voting.sil").read_text()
MAX_VOTES = 2**31 - 1


def main():
    request = json.load(sys.stdin)
    before = request["before"]
    args = [before["yes"], before["no"]]
    if any(type(value) is not int or not 0 <= value <= MAX_VOTES for value in args):
        raise ValueError("invalid Voting counters")
    choice = request.get("choice", 1)
    if request["action"] == "compile":
        artifact = silverscript.compile(SOURCE, args)
        print(json.dumps({
            "bytecode": artifact.bytecode.hex(),
            "call": artifact.build_sig_script_for_covenant_decl("vote", [choice]).hex(),
        }))
        return
    if request["action"] != "check":
        raise ValueError("invalid Voting compiler action")

    covenant = request["covenantId"]
    result = silverscript.debug_call(
        SOURCE, "vote", args=[choice], constructor_args=args,
        tx={
            "inputs": [{"utxo_value": request["inputValue"], "covenant_id": covenant, "state": before}],
            "outputs": [{"value": request["outputValue"],
                         "covenant_id": request.get("outputCovenantId", covenant),
                         "authorizing_input": 0, "state": request["after"]}],
        },
    )
    print(json.dumps({"valid": result.success}))


if __name__ == "__main__":
    main()
