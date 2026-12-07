# Third-party notices

This source tree uses third-party components under their upstream terms. This inventory records direct dependencies and their notices. Image distribution requires a full transitive inventory and attribution review.

| Component | Use | License or notice |
|---|---|---|
| Rusty Kaspa WASM SDK v2.1.0 | Build downloads a checksum-pinned ZIP and copies the SDK license into the image | ISC, verified in the image. [Rusty Kaspa v2.1.0](https://github.com/kaspanet/rusty-kaspa/tree/v2.1.0) |
| Kaspa Python SDK v2.1.0 | Hash-pinned wheel, includes the experimental Silverscript bindings | ISC. [PyPI metadata](https://pypi.org/project/kaspa/2.1.0/) |
| python-qrcode 8.2 | Hash-pinned QR generator for Payment | BSD, with the wheel’s LICENSE included. [PyPI metadata](https://pypi.org/project/qrcode/8.2/) |
| Node.js 24.11.1 and Python 3.13.11 | Digest-pinned Docker base/runtime images. Each image includes additional components | [Node.js notices](https://github.com/nodejs/node/blob/v24.11.1/LICENSE) · [Python notices](https://github.com/python/cpython/blob/v3.13.11/LICENSE) |
| Python websockets | Host-side browser automation, separate from the application image | [Upstream notices](https://github.com/python-websockets/websockets/blob/main/LICENSE) |
| kaspa-dev-lab services | Separately deployed Node, Miner, REST, Indexer and PostgreSQL | Refer to the separate deployments and each image’s own notices. This app does not package those services. |

Speedrun Ethereum and Scaffold-ETH 2 informed the learning design. The project-specific exercises and UI were written for this repository. [Reference and attribution record](docs/speedrun-kaspa/README.md)

The repository's own license awaits approval. Nothing in these notices grants a license to the project's own source or teaching content.
