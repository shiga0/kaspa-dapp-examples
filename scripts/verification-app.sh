#!/bin/sh
set -eu
cd "$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"

compose() {
  docker compose -p kaspa-dapp-verification -f compose.yaml -f compose.verification.yaml "$@"
}

case ${1:-help} in
  build) compose build node-connection ;;
  start)
    [ "$#" -eq 3 ] || { printf 'Usage: sh scripts/verification-app.sh start NAME PORT\n' >&2; exit 2; }
    case "$3" in
      ''|*[!0-9]*) printf 'Use a numeric host port.\n' >&2; exit 2 ;;
    esac
    volume=${KASPA_VERIFICATION_FAUCET_VOLUME:-kaspa-dapp-examples_faucet-state}
    docker volume create "$volume" >/dev/null
    KASPA_VERIFICATION_FAUCET_VOLUME=$volume KASPA_NETWORK=devnet compose run -d --no-deps \
      -p "127.0.0.1:$3:8787" --name "$2" node-connection
    ;;
  ps) compose ps --all ;;
  *) printf 'Usage: sh scripts/verification-app.sh {build|start NAME PORT|ps}\n' >&2; exit 2 ;;
esac
