"""Compile the public proposal state and encode the vote witness."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "proposal.sil").read_text()
MARKER = bytes(range(1, 65)) + b"\x01"


def compile_proposal(data):
    args = [bytes.fromhex(key) for key in data["members"]]
    args.extend([bytes.fromhex(data["commitment"]), data["mask"], data["yes"], data["no"]])
    compiled = silverscript.compile(SOURCE, args)
    result = {"bytecode": compiled.bytecode.hex()}
    if "member" in data:
        result["call"] = compiled.build_sig_script_for_covenant_decl(
            "vote", [data["member"], data["choice"], MARKER]
        ).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_proposal(json.load(sys.stdin))))
