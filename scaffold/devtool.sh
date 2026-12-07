#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"
port=${SCAFFOLD_PORT:-8850}
container=${SCAFFOLD_CONTAINER:-kaspa-scaffold-workspace}

case ${1:-help} in
  setup) docker compose build node-connection ;;
  dev)
    docker compose run -d --rm --no-deps -p "127.0.0.1:$port:8787" --name "$container" node-connection
    printf 'http://127.0.0.1:%s/scaffold\n' "$port" ;;
  compile)
    if [ "$#" -ne 2 ]; then printf 'Usage: sh scaffold/devtool.sh compile arguments.json\n' >&2; exit 2; fi
    docker exec -i "$container" python3 -I /app/scaffold/lib/compile.py < "$2" ;;
  genesis)
    printf 'Open http://127.0.0.1:%s/scaffold, select a starter, then Preview Genesis, Sign Preview and Submit.\n' "$port" ;;
  test)
    docker exec -i -w /app "$container" node --input-type=module < examples/scaffold/tests/client.test.mjs
    docker exec -i -w /app "$container" python3 -c 'import sys; path=sys.argv.pop(); globals()["__file__"]=path; exec(compile(sys.stdin.read(),path,"exec"))' /app/scaffold/tests/policy.py < examples/scaffold/tests/policy.py ;;
  verify)
    if [ "$#" -eq 2 ]; then
      curl --fail --silent --show-error --get --data-urlencode "txid=$2" "http://127.0.0.1:$port/api/devnet/acceptance"
    else
      curl --fail --silent --show-error "http://127.0.0.1:$port/api/devnet/scaffold/status"
    fi
    printf '\n' ;;
  *)
    printf 'Usage: sh scaffold/devtool.sh {setup|dev|compile <arguments.json>|genesis|test|verify [TXID]}\n' ;;
esac
