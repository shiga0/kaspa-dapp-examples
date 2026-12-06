"""Compile the NFT contract and construct its transfer ABI from public values."""
import json
import sys
from pathlib import Path

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "singleton.sil").read_text()
MARKER = bytes(range(1, 65)) + b"\x01"


def fixed_bytes(value):
    result = bytes.fromhex(value)
    if len(result) != 32:
        raise ValueError("expected 32 bytes")
    return result


def compile_nft(request):
    artifact = silverscript.compile(SOURCE, [fixed_bytes(request["owner"]), fixed_bytes(request["metadata"])])
    result = {"bytecode": artifact.bytecode.hex()}
    if "recipient" in request:
        result["call"] = artifact.build_sig_script("transfer", [fixed_bytes(request["recipient"]), MARKER]).hex()
    return result


if __name__ == "__main__":
    print(json.dumps(compile_nft(json.load(sys.stdin))))
