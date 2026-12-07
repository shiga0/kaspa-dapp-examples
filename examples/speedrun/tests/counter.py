"""Constrain the editable guard and exercise it with the pinned Script VM."""
import re
import sys
from pathlib import Path

from kaspa.experimental import silverscript

learner = Path(sys.argv[1]).read_text()
base = Path("/app/speedrun/starters/counter.sil").read_text()
start, end = "// BEGIN LEARNER GUARD", "// END LEARNER GUARD"
try:
    before, tail = learner.split(start)
    guards, after = tail.split(end)
    base_before, base_tail = base.split(start)
    _, base_after = base_tail.split(end)
except ValueError:
    raise SystemExit("Keep both guard markers exactly once.")
if (before, after) != (base_before, base_after):
    raise SystemExit("Only the marked guard can change. Genesis and Close must stay identical.")
guards = re.sub(r"//[^\n]*", "", guards)
# Only standalone boolean guards over the two integers may be supplied.
rules = re.findall(r"require\(([\w\s<>=+&|()!\-]+)\);", guards)
if not rules or re.sub(r"require\(([\w\s<>=+&|()!\-]+)\);", "", guards).strip():
    raise SystemExit("Use standalone require statements inside the marked guard.")
for rule in rules:
    if set(re.findall(r"[A-Za-z_]\w*", rule)) - {"count", "delta", "false", "true"}:
        raise SystemExit("The guard may reference only count and delta.")
    if re.search(r"(?<![=!<>])=(?!=)", rule):
        raise SystemExit("Assignments are unavailable in the guard.")

owner, cid = bytes([1])*32, bytes([2])*32
amount, maximum = 300_000_000, 2_147_483_647
# Use valid successor fixtures to get past transaction-context setup. A synthetic
# Schnorr signature fails, so reaching checkSig proves the arithmetic allowed it.
for count, delta, allowed in [(0, 1, True), (10, 100, True), (maximum-1, 1, True),
                             (0, 0, False), (1, -1, False), (0, 101, False),
                             (-1, 1, False), (maximum, 1, False), (maximum-99, 100, False)]:
    result = silverscript.debug_call(learner, "increment", constructor_args=[owner, count],
        args=[delta, bytes([1])*65], trace=True, tx={
            "inputs": [{"utxo_value": amount, "covenant_id": cid}, {"utxo_value": 100_000_000}],
            "outputs": [{"value": amount, "state": {"count": count + delta}, "covenant_id": cid, "authorizing_input": 0},
                        {"value": 90_000_000}],
        })
    reached_signature = any("checkSig(approval, owner)" in step.statement for step in result.trace)
    if reached_signature != allowed:
        raise SystemExit(f"Unexpected Counter guard for count={count}, delta={delta}: {result.error}")
print("Counter guard preserves the starter and passes 9 Script VM cases.")
