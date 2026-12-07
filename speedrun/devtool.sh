#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"
port=${SPEEDRUN_PORT:-8854}
container=${SPEEDRUN_CONTAINER:-kaspa-speedrun}
[ "$(printf '%s' "$port" | tr -d '0-9')" = '' ] && [ -n "$port" ] || exit 2
case ${1:-list} in
  list) printf '%s\n' '00 Hello Kaspa' '01 Wallet & Transfer' '02 Build a Counter' ;;
  setup)
    docker build -t kaspa-speedrun-base -f examples/01-basics/node-connection/Dockerfile examples ;;
  start)
    [ "$#" -eq 2 ] || { printf 'Use start with a new working directory.\n' >&2; exit 2; }
    mkdir "$2"
    cp examples/speedrun/starters/hello.mjs examples/speedrun/starters/transfer.mjs examples/speedrun/starters/counter.sil "$2"
    ;;
  test|deploy)
    [ "$#" -eq 2 ] || { printf 'Specify your working directory.\n' >&2; exit 2; }
    work=$(CDPATH= cd -- "$2" && pwd)
    scratch=$(mktemp -d)
    trap 'rm -rf "$scratch"' EXIT
    # Capture only the three learner files and test the same bytes we build.
    for file in hello.mjs transfer.mjs counter.sil; do
      cp "$work/$file" "$scratch/$file"
    done
    js=0
    vm=0
    docker run --rm --network none --read-only -v "$scratch:/exercise:ro" -v "$root/examples/speedrun/tests:/tests:ro" \
      -e SPEEDRUN_EXERCISE=/exercise --entrypoint node kaspa-speedrun-base --test /tests/starter.test.mjs || js=$?
    docker run --rm --network none --read-only -v "$scratch:/exercise:ro" -v "$root/examples/speedrun/tests:/tests:ro" \
      --entrypoint python3 kaspa-speedrun-base -I /tests/counter.py /exercise/counter.sil || vm=$?
    [ "$js" -eq 0 ] && [ "$vm" -eq 0 ] || exit 1
    if [ "$1" = deploy ]; then
      docker build -t "$container" -f speedrun/Dockerfile "$scratch"
      docker run -d --name "$container" --init --read-only --cap-drop ALL --security-opt no-new-privileges:true \
        -p "127.0.0.1:$port:8787" -v "${SPEEDRUN_FAUCET_VOLUME:-kaspa-dapp-examples_faucet-state}:/app/faucet-state" \
        -e KASPA_FAUCET_DIRECTORY=/app/faucet-state -e KASPA_NETWORK=devnet \
        -e KASPA_RPC_HOST=host.docker.internal -e KASPA_RPC_PORT=17310 \
        -e KASPA_REST_URL=http://host.docker.internal:8000 "$container"
      printf 'http://127.0.0.1:%s/speedrun\n' "$port"
    fi
    ;;
  verify|status)
    curl --fail --silent --show-error "http://127.0.0.1:$port/api/devnet/speedrun/status"
    printf '\n'
    ;;
  *) printf 'Usage: sh speedrun/devtool.sh {list|setup|start DIR|test DIR|deploy DIR|status|verify}\n' ;;
esac
