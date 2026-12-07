"""Compile the Loan or the token using the pinned Kaspa Python SDK."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

CONTRACTS = Path(__file__).resolve().parents[1] / "contracts"
MARKER = bytes(range(1, 65)) + b"\x01"


def compile_contract(data):
    name = data["contract"]
    if name == "token":
        params = [data["quantity"], bytes.fromhex(data["owner"])]
    else:
        params = [bytes.fromhex(data[key]) for key in ("borrower", "lender", "asset", "paymentScript")]
        params += [data["debt"], data["deadline"]]
        params += [bytes.fromhex(data[key]) for key in ("oracleId", "oracleTemplate", "oracleIdentity")]
        params += [*data["span"], data["minimumRound"]]
    contract = silverscript.compile((CONTRACTS / f"{name}.sil").read_text(), params)
    result = {"bytecode": contract.bytecode.hex()}
    if route := data.get("route"):
        args = [bytes.fromhex(value) if isinstance(value, str) else value for value in data.get("args", [])]
        if data.get("signed", True):
            args.append(MARKER)
        result["call"] = contract.build_sig_script(route, args).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_contract(json.load(sys.stdin))))
