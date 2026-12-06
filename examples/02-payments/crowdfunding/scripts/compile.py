"""Compile a public Basic Crowdfunding configuration with Kaspa Python SDK 2.1.0."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "crowdfunding.sil").read_text()
ROLES = ("alice", "bob", "carol")
ENTRIES = ("claim", "cancel_empty", *(f"{route}_{role}" for route in ("contribute", "refund") for role in ROLES))


def constructor(request):
    keys = [bytes.fromhex(key) for key in request["keys"]]
    if len(keys) != 4 or len(set(keys)) != 4 or any(len(key) != 32 for key in keys):
        raise ValueError("four distinct x-only public keys required")
    goal, deadline = (request[name] for name in ("goal", "deadline"))
    if type(goal) is not int or not 100_000_000 <= goal <= 100_000_000_000:
        raise ValueError("goal must be 1–1,000 KAS in sompi")
    if type(deadline) is not int or not 0 < deadline < 500_000_000_000:
        raise ValueError("invalid absolute DAA deadline")
    amounts = request.get("amounts", [0, 0, 0])
    refunding = request.get("refunding", False)
    if len(amounts) != 3 or any(type(value) is not int or not 0 <= value <= goal for value in amounts):
        raise ValueError("invalid contribution balances")
    if type(refunding) is not bool or sum(amounts) > goal or (refunding and sum(amounts) >= goal):
        raise ValueError("invalid campaign state")
    return [*keys, goal, deadline, *amounts, int(refunding)]


def compile_campaign(request):
    artifact = silverscript.compile(SOURCE, constructor(request))
    marker = bytes(64) + b"\x01"
    calls = {
        name: artifact.build_sig_script(name, [marker, request.get("contribution", 1)]
                                        if name.startswith("contribute_") else [marker]).hex()
        for name in ENTRIES
    }
    return {"bytecode": artifact.bytecode.hex(), "calls": calls}


if __name__ == "__main__":
    print(json.dumps(compile_campaign(json.load(sys.stdin))))
