"""Compile fixed-member Treasury contracts using the pinned Python SDK."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

CONTRACTS = Path(__file__).resolve().parents[1] / "contracts"
MARKERS = [bytes(range(1, 65)) + b"\x01", bytes(range(65, 129)) + b"\x01"]


def decode(values):
    return [bytes.fromhex(value) if isinstance(value, str) else value for value in values]


def compile_contract(data):
    name = data["contract"]
    if name == "governance":
        parameters = data["keys"] + [data[key] for key in (
            "kind", "dao", "id", "target", "recipient", "amount", "description", "close", "delay", "yes", "no", "bitmap")]
    else:
        parameters = [data["governanceId"], data["template"], data["dao"], *data["span"], data["founder"]]
    contract = silverscript.compile((CONTRACTS / (name + ".sil")).read_text(), decode(parameters))
    result = {"bytecode": contract.bytecode.hex()}
    if name == "governance":
        start, size = contract.state_span
        result.update(template=contract.template_hash.hex(), span=[start, len(contract.bytecode) - start - size])
    if route := data.get("route"):
        args = decode(data.get("args", [])) + MARKERS[:data.get("signatures", 0)]
        result["call"] = contract.build_sig_script(route, args).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_contract(json.load(sys.stdin))))
