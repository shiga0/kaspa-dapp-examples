import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createDevnetApi } from './wallet/devnet.mjs';

const sdk = createRequire(import.meta.url)('./sdk/kaspa.js');
const { RpcClient, Encoding, ConnectStrategy } = sdk;
const {
  KASPA_RPC_HOST: host = 'host.docker.internal',
  KASPA_RPC_PORT: port = '17310',
  KASPA_RPC_ENCODING: encoding = 'borsh',
  KASPA_NETWORK: network = 'devnet',
} = process.env;

if (!/^(devnet|simnet|testnet-[0-9]+)$/.test(network)) {
  throw new Error('KASPA_NETWORK must be devnet, simnet, or testnet-<suffix>');
}
if (!/^[a-zA-Z0-9.-]+$/.test(host) || !/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  throw new Error('Invalid RPC host or port');
}
if (!['borsh', 'json'].includes(encoding)) {
  throw new Error('KASPA_RPC_ENCODING must be borsh or json');
}

const url = new URL(process.env.KASPA_RPC_URL || `ws://${host}:${port}`);
if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password) {
  throw new Error('KASPA_RPC_URL must be a WebSocket URL without credentials.');
}
const restUrl = new URL(process.env.KASPA_REST_URL || 'http://host.docker.internal:8000');
if (!['http:', 'https:'].includes(restUrl.protocol) || restUrl.username || restUrl.password) {
  throw new Error('KASPA_REST_URL must be an HTTP URL without credentials.');
}
const assets = new Map([
  ['/', ['home.html', 'text/html']],
  ['/node-connection', ['node-connection/index.html', 'text/html']],
  ['/wallet', ['wallet/index.html', 'text/html']],
  ['/balance', ['balance/index.html', 'text/html']],
  ['/utxo-management', ['utxo-management/index.html', 'text/html']],
  ['/transfer', ['transfer/index.html', 'text/html']],
  ['/faucet', ['faucet/index.html', 'text/html']],
  ['/counter', ['counter/index.html', 'text/html']],
  ['/speedrun', ['speedrun/index.html', 'text/html']],
  ['/speedrun.js', ['speedrun/browser.js', 'text/javascript']],
  ['/speedrun/student/hello.mjs', ['speedrun/student/hello.mjs', 'text/javascript']],
  ['/speedrun/student/transfer.mjs', ['speedrun/student/transfer.mjs', 'text/javascript']],
  ['/speedrun/lesson/00-hello-kaspa', ['speedrun/lessons/00-hello-kaspa.txt', 'text/plain']],
  ['/speedrun/lesson/01-wallet-transfer', ['speedrun/lessons/01-wallet-transfer.txt', 'text/plain']],
  ['/speedrun/lesson/02-counter', ['speedrun/lessons/02-counter.txt', 'text/plain']],
  ['/scaffold', ['scaffold/index.html', 'text/html']],
  ['/scaffold.js', ['scaffold/browser.js', 'text/javascript']],
  ['/scaffold.css', ['scaffold/style.css', 'text/css']],
  ['/hash-authorization', ['09-cryptography/hash-authorization/index.html', 'text/html']],
  ['/hash-authorization.js', ['09-cryptography/hash-authorization/scripts/browser.js', 'text/javascript']],
  ['/cryptography', ['09-cryptography/hash/index.html', 'text/html']],
  ['/cryptography.js', ['09-cryptography/hash/browser.js', 'text/javascript']],
  ['/prediction-market', ['08-games/prediction-market/index.html', 'text/html']],
  ['/prediction.js', ['08-games/prediction-market/scripts/prediction.js', 'text/javascript']],
  ['/dice', ['08-games/dice/index.html', 'text/html']],
  ['/lottery', ['08-games/lottery/index.html', 'text/html']],
  ['/draw.js', ['08-games/dice/scripts/draw.js', 'text/javascript']],
  ['/tic-tac-toe', ['08-games/tic-tac-toe/index.html', 'text/html']],
  ['/tic-tac-toe.js', ['08-games/tic-tac-toe/scripts/tic-tac-toe.js', 'text/javascript']],
  ['/tic-tac-toe.css', ['08-games/tic-tac-toe/style.css', 'text/css']],
  ['/commit-reveal', ['07-privacy/commit-reveal/index.html', 'text/html']],
  ['/secret-voting', ['07-privacy/secret-voting/index.html', 'text/html']],
  ['/privacy.js', ['07-privacy/commit-reveal/scripts/privacy.js', 'text/javascript']],
  ['/recovery', ['06-security/recovery/index.html', 'text/html']],
  ['/treasury', ['05-governance/treasury/index.html', 'text/html']],
  ['/dao', ['05-governance/dao/index.html', 'text/html']],
  ['/voting', ['05-governance/voting/index.html', 'text/html']],
  ['/timelock', ['06-security/timelock/index.html', 'text/html']],
  ['/multisig', ['06-security/multisig/index.html', 'text/html']],
  ['/advanced-amm', ['04-defi/amm/index.html', 'text/html']],
  ['/lending', ['04-defi/lending/index.html', 'text/html']],
  ['/stablecoin', ['04-defi/stablecoin/index.html', 'text/html']],
  ['/stablecoin-oracle', ['04-defi/oracle/index.html', 'text/html']],
  ['/oracle', ['04-defi/oracle/index.html', 'text/html']],
  ['/amm', ['04-defi/amm/index.html', 'text/html']],
  ['/orderbook', ['04-defi/orderbook/index.html', 'text/html']],
  ['/atomic-swap', ['04-defi/atomic-swap/index.html', 'text/html']],
  ['/ticket', ['03-assets/ticket/index.html', 'text/html']],
  ['/ticket/metadata.json', ['03-assets/ticket/metadata.json', 'application/json']],
  ['/marketplace', ['03-assets/marketplace/index.html', 'text/html']],
  ['/nft', ['03-assets/nft/index.html', 'text/html']],
  ['/nft/crystal.png', ['03-assets/nft/assets/crystal.png', 'image/png']],
  ['/nft/metadata.json', ['03-assets/nft/assets/metadata.json', 'application/json']],
  ['/asset-composability', ['03-assets/token/index.html', 'text/html']],
  ['/token', ['03-assets/token/index.html', 'text/html']],
  ['/subscription', ['02-payments/subscription/index.html', 'text/html']],
  ['/payment', ['02-payments/payment/index.html', 'text/html']],
  ['/tipping', ['02-payments/tipping/index.html', 'text/html']],
  ['/micropayment', ['02-payments/micropayment/index.html', 'text/html']],
  ['/crowdfunding', ['02-payments/crowdfunding/index.html', 'text/html']],
  ['/escrow', ['02-payments/escrow/index.html', 'text/html']],
  ['/post-quantum-vault', ['06-security/post-quantum-vault/index.html', 'text/html']],
  ['/vault', ['06-security/vault/index.html', 'text/html']],
  ['/basics.js', ['basics.js', 'text/javascript']],
  ['/browser.js', ['node-connection/browser.js', 'text/javascript']],
  ['/style.css', ['node-connection/style.css', 'text/css']],
].map(([path, [file, type]]) => [path, [readFileSync(new URL(file, import.meta.url)), type]]));

async function withNode(action, timeoutMs = 5000) {
  const rpc = new RpcClient({ url: url.href, networkId: network, encoding: encoding === 'borsh' ? Encoding.Borsh : Encoding.SerdeJson });
  let timer;
  const deadline = new AbortController();
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      deadline.abort(new Error('Node request timed out'));
      reject(deadline.signal.reason);
    }, timeoutMs);
  });

  async function readStatus() {
    await rpc.connect({ strategy: ConnectStrategy.Fallback, timeoutDuration: 4000 });
    deadline.signal.throwIfAborted();
    const info = await rpc.getServerInfo();
    deadline.signal.throwIfAborted();
    if (info.networkId !== network) {
      throw new Error(`Network mismatch: expected ${network}, node reported ${info.networkId}`);
    }

    return action(rpc, info, deadline.signal);
  }

  try {
    return await Promise.race([readStatus(), timeout]);
  } finally {
    clearTimeout(timer);
    try {
      await rpc.disconnect();
    } finally {
      rpc.free();
    }
  }
}

function queryNode() {
  return withNode(async (rpc, info) => {
    const dag = await rpc.getBlockDagInfo();
    return {
      connected: true,
      version: info.serverVersion,
      network: info.networkId,
      synced: info.isSynced,
      utxoIndexed: info.hasUtxoIndex,
      daaScore: String(dag.virtualDaaScore),
      blockCount: String(dag.blockCount),
      headerCount: String(dag.headerCount),
      tips: dag.tipHashes,
      sink: dag.sink,
    };
  });
}

const localRpc = ['host.docker.internal', '127.0.0.1', 'localhost'].includes(url.hostname);
const faucetConfig = localRpc && process.env.KASPA_FAUCET_DIRECTORY ? {
  directory: process.env.KASPA_FAUCET_DIRECTORY,
  defaultAmount: process.env.KASPA_FAUCET_DEFAULT_KAS ?? '100',
  maxAmount: process.env.KASPA_FAUCET_MAX_KAS ?? '1000',
} : undefined;
const devnetApi = createDevnetApi({ sdk, network, restUrl, faucetConfig, localRpc,
  withNode: action => withNode(action, 9000) });

let pending;
createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  const route = new URL(request.url, 'http://localhost');
  response.setHeader('Content-Security-Policy', route.pathname === '/payment'
    ? "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'"
    : "default-src 'self'; frame-ancestors 'none'");
  if (route.pathname.startsWith('/api/devnet/')) {
    await devnetApi(request, response, route);
    return;
  }
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end();
    return;
  }

  if (request.url === '/api/node') {
    response.setHeader('Content-Type', 'application/json');
    try {
      pending ??= queryNode().finally(() => { pending = undefined; });
      response.end(JSON.stringify(await pending));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      response.writeHead(502).end(JSON.stringify({ connected: false, error: reason }));
    }
    return;
  }

  const asset = assets.get(route.pathname);
  if (asset) {
    const [body, type] = asset;
    response.writeHead(200, { 'Content-Type': type.startsWith('image/') ? type : `${type}; charset=utf-8` }).end(body);
  } else {
    response.writeHead(404).end();
  }
}).listen(8787, '0.0.0.0', () => console.log('Node connection sample listening on port 8787'));
