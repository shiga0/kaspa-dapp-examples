#!/bin/sh
set -eu
[ "$#" -eq 1 ] || { printf 'Usage: sh scripts/release-regression.sh CONTAINER\n' >&2; exit 2; }
container=$1
cd "$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
find examples -name '*.test.mjs' ! -path '*/speedrun/*' -print | while IFS= read -r test; do
  printf '\n%s\n' "$test"
  docker exec -i -w /app "$container" node --input-type=module < "$test" || exit 1
done
find examples -type f \( -name policy.py -o -name advanced_policy.py -o -name escrow_test.py -o -name script_probe.py -o -name winner.py \) -print | while IFS= read -r test; do
  printf '\n%s\n' "$test"
  docker exec -i -w /app "$container" python3 -c 'import sys; path=sys.argv.pop(); globals()["__file__"]=path; exec(compile(sys.stdin.read(),path,"exec"))' "/app/${test#examples/}" < "$test" || exit 1
done
PYTHONDONTWRITEBYTECODE=1 python3 examples/03-assets/shared/verification/test_session.py
