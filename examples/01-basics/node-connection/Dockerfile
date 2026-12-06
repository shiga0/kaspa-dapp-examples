FROM node:24.11.1-alpine@sha256:682368d8253e0c3364b803956085c456a612d738bd635926d73fa24db3ce53d7 AS sdk
ADD --checksum=sha256:ba674e109ff5dd8bedc4dc2ee8a5ecdf4b600b1178a541d77888ec58310b6124 https://github.com/kaspanet/rusty-kaspa/releases/download/v2.1.0/kaspa-wasm32-sdk-v2.1.0.zip /tmp/sdk.zip
RUN mkdir /sdk && \
    unzip -j /tmp/sdk.zip 'kaspa-wasm32-sdk/nodejs/kaspa/kaspa.js' \
       'kaspa-wasm32-sdk/nodejs/kaspa/kaspa_bg.wasm' \
       'kaspa-wasm32-sdk/nodejs/kaspa/LICENSE' -d /sdk

FROM node:24.11.1-bookworm-slim@sha256:48abc13a19400ca3985071e287bd405a1d99306770eb81d61202fb6b65cf0b57 AS node-runtime

FROM python:3.13.11-slim-bookworm@sha256:20080e807bfc404f8450b185cf0fc95d553462673598549613735f70a5b4d5d0
COPY counter/requirements.txt /tmp/counter-requirements.txt
RUN pip install --no-cache-dir --no-deps --only-binary=:all: --require-hashes -r /tmp/counter-requirements.txt && \
    rm /tmp/counter-requirements.txt
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
RUN groupadd -g 1000 node && useradd -u 1000 -g node node && node --version
WORKDIR /app
COPY --from=sdk /sdk ./sdk
COPY node-connection/server.mjs home.html basics.js ./
COPY node-connection/index.html node-connection/browser.js node-connection/style.css ./node-connection/
COPY wallet/devnet.mjs wallet/index.html ./wallet/
COPY balance/index.html ./balance/
COPY utxo-management/index.html ./utxo-management/
COPY transfer/index.html ./transfer/
RUN install -d -m 700 -o node -g node /app/faucet-state
COPY faucet/key.mjs faucet/index.html ./faucet/
COPY counter/counter.mjs counter/counter.sil counter/silverscript.py counter/index.html ./counter/
USER node
CMD ["node", "server.mjs"]
