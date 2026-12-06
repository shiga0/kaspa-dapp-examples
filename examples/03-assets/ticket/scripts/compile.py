"""Compile the ticket and its public ABI call templates."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "ticket.sil").read_text()
MARKERS = [bytes(range(1, 65)) + b"\x01", bytes(range(65, 129)) + b"\x01"]


def compile_ticket(data):
    fields = [bytes.fromhex(data[k]) for k in ("owner", "validator", "event", "metadata")]
    if any(len(value) != 32 for value in fields) or data["used"] not in (0, 1):
        raise ValueError("invalid ticket state")
    artifact = silverscript.compile(SOURCE, [*fields, data["used"]])
    result = {"bytecode": artifact.bytecode.hex()}
    if data.get("route") == "transfer":
        result["call"] = artifact.build_sig_script("transfer", [bytes.fromhex(data["recipient"]), MARKERS[0]]).hex()
    elif data.get("route") == "redeem":
        result["call"] = artifact.build_sig_script("redeem", MARKERS).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_ticket(json.load(sys.stdin))))
