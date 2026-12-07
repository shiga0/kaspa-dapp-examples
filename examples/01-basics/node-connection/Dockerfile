FROM node:24.11.1-alpine@sha256:682368d8253e0c3364b803956085c456a612d738bd635926d73fa24db3ce53d7 AS sdk
ADD --checksum=sha256:ba674e109ff5dd8bedc4dc2ee8a5ecdf4b600b1178a541d77888ec58310b6124 https://github.com/kaspanet/rusty-kaspa/releases/download/v2.1.0/kaspa-wasm32-sdk-v2.1.0.zip /tmp/sdk.zip
RUN mkdir /sdk && \
    unzip -j /tmp/sdk.zip 'kaspa-wasm32-sdk/nodejs/kaspa/kaspa.js' \
       'kaspa-wasm32-sdk/nodejs/kaspa/kaspa_bg.wasm' \
       'kaspa-wasm32-sdk/nodejs/kaspa/LICENSE' -d /sdk

FROM node:24.11.1-bookworm-slim@sha256:48abc13a19400ca3985071e287bd405a1d99306770eb81d61202fb6b65cf0b57 AS node-runtime

FROM python:3.13.11-slim-bookworm@sha256:20080e807bfc404f8450b185cf0fc95d553462673598549613735f70a5b4d5d0
COPY 01-basics/counter/requirements.txt /tmp/counter-requirements.txt
COPY 02-payments/payment/requirements.txt /tmp/payment-requirements.txt
RUN pip install --no-cache-dir --no-deps --only-binary=:all: --require-hashes -r /tmp/counter-requirements.txt -r /tmp/payment-requirements.txt && \
    rm /tmp/counter-requirements.txt /tmp/payment-requirements.txt
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
RUN groupadd -g 1000 node && useradd -u 1000 -g node node && node --version
WORKDIR /app
COPY --from=sdk /sdk ./sdk
COPY 01-basics/node-connection/server.mjs 01-basics/home.html 01-basics/basics.js ./
COPY 01-basics/node-connection/index.html 01-basics/node-connection/browser.js 01-basics/node-connection/style.css ./node-connection/
COPY 01-basics/wallet/devnet.mjs 01-basics/wallet/index.html ./wallet/
COPY 01-basics/balance/index.html ./balance/
COPY 01-basics/utxo-management/index.html ./utxo-management/
COPY 01-basics/transfer/index.html ./transfer/
RUN install -d -m 700 -o node -g node /app/faucet-state
COPY 01-basics/faucet/key.mjs 01-basics/faucet/index.html ./faucet/
COPY 01-basics/counter/counter.mjs 01-basics/counter/counter.sil 01-basics/counter/silverscript.py 01-basics/counter/index.html ./counter/
COPY 06-security/recovery/index.html ./06-security/recovery/
COPY 06-security/recovery/contracts/*.sil ./06-security/recovery/contracts/
COPY 06-security/recovery/scripts/*.mjs 06-security/recovery/scripts/compile.py ./06-security/recovery/scripts/
COPY 05-governance/treasury/index.html ./05-governance/treasury/
COPY 05-governance/treasury/contracts/*.sil ./05-governance/treasury/contracts/
COPY 05-governance/treasury/scripts/treasury.mjs 05-governance/treasury/scripts/compile.py ./05-governance/treasury/scripts/
COPY 05-governance/dao/index.html ./05-governance/dao/
COPY 05-governance/dao/contracts/proposal.sil ./05-governance/dao/contracts/
COPY 05-governance/dao/scripts/dao.mjs 05-governance/dao/scripts/compile.py ./05-governance/dao/scripts/
COPY 05-governance/voting/index.html ./05-governance/voting/
COPY 05-governance/voting/contracts/simple-voting.sil ./05-governance/voting/contracts/
COPY 05-governance/voting/scripts/voting.mjs 05-governance/voting/scripts/silverscript.py ./05-governance/voting/scripts/
COPY 06-security/timelock/index.html ./06-security/timelock/
COPY 06-security/timelock/contracts/timelock.sil ./06-security/timelock/contracts/
COPY 06-security/timelock/scripts/timelock.mjs 06-security/timelock/scripts/silverscript.py ./06-security/timelock/scripts/
COPY 06-security/multisig/index.html ./06-security/multisig/
COPY 06-security/multisig/contracts/multisig.sil ./06-security/multisig/contracts/
COPY 06-security/multisig/scripts/multisig.mjs 06-security/multisig/scripts/silverscript.py ./06-security/multisig/scripts/
COPY 04-defi/lending/index.html ./04-defi/lending/
COPY 04-defi/lending/contracts/*.sil ./04-defi/lending/contracts/
COPY 04-defi/lending/scripts/lending.mjs 04-defi/lending/scripts/compile.py ./04-defi/lending/scripts/
COPY 04-defi/stablecoin/index.html ./04-defi/stablecoin/
COPY 04-defi/stablecoin/contracts/*.sil ./04-defi/stablecoin/contracts/
COPY 04-defi/stablecoin/scripts/stablecoin.mjs 04-defi/stablecoin/scripts/compile.py ./04-defi/stablecoin/scripts/
COPY 04-defi/oracle/index.html ./04-defi/oracle/
COPY 04-defi/oracle/contracts/*.sil ./04-defi/oracle/contracts/
COPY 04-defi/oracle/scripts/*.mjs 04-defi/oracle/scripts/compile.py ./04-defi/oracle/scripts/
COPY 04-defi/amm/index.html ./04-defi/amm/
COPY 04-defi/amm/contracts/pool.sil 04-defi/amm/contracts/advanced.sil ./04-defi/amm/contracts/
COPY 04-defi/amm/scripts/amm.mjs 04-defi/amm/scripts/compile.py 04-defi/amm/scripts/compile_advanced.py ./04-defi/amm/scripts/
COPY 04-defi/orderbook/index.html ./04-defi/orderbook/
COPY 04-defi/orderbook/contracts/order.sil ./04-defi/orderbook/contracts/
COPY 04-defi/orderbook/contracts/bid.sil ./04-defi/orderbook/contracts/
COPY 04-defi/orderbook/scripts/compile_bid.py ./04-defi/orderbook/scripts/
COPY 04-defi/orderbook/scripts/orderbook.mjs 04-defi/orderbook/scripts/compile.py ./04-defi/orderbook/scripts/
COPY 04-defi/atomic-swap/index.html ./04-defi/atomic-swap/
COPY 04-defi/atomic-swap/contracts/token.sil ./04-defi/atomic-swap/contracts/
COPY 04-defi/atomic-swap/scripts/swap.mjs 04-defi/atomic-swap/scripts/compile.py ./04-defi/atomic-swap/scripts/
COPY 03-assets/shared/transactions.mjs ./03-assets/shared/
COPY 03-assets/ticket/index.html 03-assets/ticket/metadata.json ./03-assets/ticket/
COPY 03-assets/ticket/contracts/ticket.sil ./03-assets/ticket/contracts/
COPY 03-assets/ticket/scripts/ticket.mjs 03-assets/ticket/scripts/compile.py ./03-assets/ticket/scripts/
COPY 03-assets/marketplace/index.html ./03-assets/marketplace/
COPY 03-assets/marketplace/contracts/listing.sil ./03-assets/marketplace/contracts/
COPY 03-assets/marketplace/scripts/marketplace.mjs 03-assets/marketplace/scripts/compile.py ./03-assets/marketplace/scripts/
COPY 03-assets/nft/index.html ./03-assets/nft/
COPY 03-assets/nft/contracts/singleton.sil ./03-assets/nft/contracts/
COPY 03-assets/nft/scripts/nft.mjs 03-assets/nft/scripts/compile.py ./03-assets/nft/scripts/
COPY 03-assets/nft/assets/metadata.json 03-assets/nft/assets/crystal.png ./03-assets/nft/assets/
COPY 03-assets/token/index.html ./03-assets/token/
COPY 03-assets/token/contracts/fixed-supply.sil ./03-assets/token/contracts/
COPY 03-assets/token/scripts/token.mjs 03-assets/token/scripts/compile.py ./03-assets/token/scripts/
COPY 02-payments/subscription/index.html ./02-payments/subscription/
COPY 02-payments/subscription/contracts/subscription.sil ./02-payments/subscription/contracts/
COPY 02-payments/subscription/scripts/compile.py 02-payments/subscription/scripts/subscription.mjs ./02-payments/subscription/scripts/
COPY 02-payments/payment/index.html 02-payments/payment/suite.mjs 02-payments/payment/qr.py ./02-payments/payment/
COPY 02-payments/tipping/index.html ./02-payments/tipping/
COPY 02-payments/micropayment/index.html ./02-payments/micropayment/
COPY 02-payments/crowdfunding/index.html ./02-payments/crowdfunding/
COPY 02-payments/crowdfunding/contracts/crowdfunding.sil ./02-payments/crowdfunding/contracts/
COPY 02-payments/crowdfunding/scripts/crowdfunding.mjs 02-payments/crowdfunding/scripts/compile.py ./02-payments/crowdfunding/scripts/
COPY 02-payments/escrow/index.html ./02-payments/escrow/
COPY 02-payments/escrow/contracts/escrow.sil ./02-payments/escrow/contracts/
COPY 02-payments/escrow/scripts/escrow.mjs 02-payments/escrow/scripts/silverscript.py ./02-payments/escrow/scripts/
COPY 06-security/post-quantum-vault/index.html ./06-security/post-quantum-vault/
COPY 06-security/post-quantum-vault/scripts/lab.mjs ./06-security/post-quantum-vault/scripts/
COPY 06-security/vault/index.html ./06-security/vault/
COPY 06-security/vault/contracts/vault.sil ./06-security/vault/contracts/
COPY 06-security/vault/scripts/vault.mjs 06-security/vault/scripts/silverscript.py ./06-security/vault/scripts/
COPY 07-privacy/commit-reveal/index.html ./07-privacy/commit-reveal/
COPY 07-privacy/commit-reveal/contracts/*.sil ./07-privacy/commit-reveal/contracts/
COPY 07-privacy/commit-reveal/scripts/ ./07-privacy/commit-reveal/scripts/
COPY 07-privacy/secret-voting/index.html ./07-privacy/secret-voting/
COPY 07-privacy/secret-voting/contracts/*.sil ./07-privacy/secret-voting/contracts/
COPY 08-games/tic-tac-toe/index.html 08-games/tic-tac-toe/style.css ./08-games/tic-tac-toe/
COPY 08-games/tic-tac-toe/contracts/board.sil ./08-games/tic-tac-toe/contracts/
COPY 08-games/tic-tac-toe/scripts/ ./08-games/tic-tac-toe/scripts/
COPY 08-games/shared/transactions.mjs ./08-games/shared/
COPY 08-games/dice/index.html ./08-games/dice/
COPY 08-games/dice/contracts/draw.sil ./08-games/dice/contracts/
COPY 08-games/dice/scripts/ ./08-games/dice/scripts/
COPY 08-games/lottery/index.html ./08-games/lottery/
COPY 08-games/prediction-market/index.html ./08-games/prediction-market/
COPY 08-games/prediction-market/contracts/prediction.sil ./08-games/prediction-market/contracts/
COPY 08-games/prediction-market/scripts/ ./08-games/prediction-market/scripts/
COPY 09-cryptography/hash-authorization/index.html ./09-cryptography/hash-authorization/
COPY 09-cryptography/hash-authorization/contracts/authorization.sil ./09-cryptography/hash-authorization/contracts/
COPY 09-cryptography/hash-authorization/scripts/ ./09-cryptography/hash-authorization/scripts/
COPY 09-cryptography/hash/index.html 09-cryptography/hash/browser.js ./09-cryptography/hash/
COPY scaffold/index.html scaffold/style.css scaffold/browser.js ./scaffold/
COPY scaffold/lib/ ./scaffold/lib/
COPY scaffold/templates/*.sil ./scaffold/templates/
COPY speedrun/browser.js speedrun/index.html speedrun/evidence.mjs ./speedrun/
COPY speedrun/starters/ ./speedrun/starters/
COPY speedrun/starters/hello.mjs speedrun/starters/transfer.mjs ./speedrun/student/
COPY speedrun/lessons/*.txt ./speedrun/lessons/
USER node
CMD ["node", "server.mjs"]
