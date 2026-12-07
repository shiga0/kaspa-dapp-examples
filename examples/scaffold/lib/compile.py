"""Build allowlisted starter artifacts using the pinned kaspa Python SDK."""
from importlib.metadata import version
from pathlib import Path
import json
import sys

from kaspa.experimental import silverscript

ROOT = Path(__file__).resolve().parents[1] / "templates"
MARKER = bytes(range(1, 65)) + b"\x01"
data = json.load(sys.stdin)
name = data["template"]
if name not in {"counter", "timelock"} or version("kaspa") != "2.1.0":
    raise ValueError("Unsupported starter or SDK version")
contract = silverscript.compile((ROOT / f"{name}.sil").read_text(), [
    bytes.fromhex(data["owner"]), data["value"],
])
result = {"bytecode": contract.bytecode.hex(), "templateHash": contract.template_hash.hex(), "sdkVersion": "2.1.0"}
if not data.get("route"):
    artifact = json.loads(contract.artifact_json())
    definition = artifact["contracts"][contract.contract_name]
    result.update(compilerVersion=contract.compiler_version, abi=definition["entries"], state=definition["runtime_state"])
if route := data.get("route"):
    result["call"] = contract.build_sig_script(route, [*data["args"], MARKER]).hex()
print(json.dumps(result))
