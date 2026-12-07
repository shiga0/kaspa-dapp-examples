import { readChallengeEvidence } from '../speedrun/evidence.mjs';
import { createWorkspace, freeWorkspace } from '../scaffold/lib/workspace.mjs';
import { createReadClient } from '../scaffold/lib/client.mjs';
import { createAuthorization } from '../09-cryptography/hash-authorization/scripts/authorization.mjs';
import { createMarket } from '../08-games/prediction-market/scripts/market.mjs';
import { createDraw } from '../08-games/dice/scripts/draw.mjs';
import { createGame } from '../08-games/tic-tac-toe/scripts/game.mjs';
import { createPrivacy } from '../07-privacy/commit-reveal/scripts/privacy.mjs';
import { createRecovery } from '../06-security/recovery/scripts/recovery.mjs';
import { createTreasury } from '../05-governance/treasury/scripts/treasury.mjs';
import { createStablecoin, stableOracleOptions } from '../04-defi/stablecoin/scripts/stablecoin.mjs';
import { createLending } from '../04-defi/lending/scripts/lending.mjs';
import { createOracle } from '../04-defi/oracle/scripts/oracle.mjs';
import { createSubscription } from '../02-payments/subscription/scripts/subscription.mjs';
import { createPaymentSuite } from '../02-payments/payment/suite.mjs';
import { runLab } from '../06-security/post-quantum-vault/scripts/lab.mjs';
import { createDao } from '../05-governance/dao/scripts/dao.mjs';
import { createAmm } from '../04-defi/amm/scripts/amm.mjs';
import { createOrderbook } from '../04-defi/orderbook/scripts/orderbook.mjs';
import { createSwap } from '../04-defi/atomic-swap/scripts/swap.mjs';
import { createTicket } from '../03-assets/ticket/scripts/ticket.mjs';
import { createMarketplace } from '../03-assets/marketplace/scripts/marketplace.mjs';
import { createNft } from '../03-assets/nft/scripts/nft.mjs';
import { createToken } from '../03-assets/token/scripts/token.mjs';
import { createCrowdfunding } from '../02-payments/crowdfunding/scripts/crowdfunding.mjs';
import { createEscrow } from '../02-payments/escrow/scripts/escrow.mjs';
import { createVault } from '../06-security/vault/scripts/vault.mjs';
import { createMultisig } from '../06-security/multisig/scripts/multisig.mjs';
import { createTimelock } from '../06-security/timelock/scripts/timelock.mjs';
import { randomBytes } from 'node:crypto';
import { loadFaucetWallet } from '../faucet/key.mjs';
import { createCounter, createStateCovenant } from '../counter/counter.mjs';
import { voting } from '../05-governance/voting/scripts/voting.mjs';

const COINBASE_MATURITY = 1000n;
const MAX_SOMPI = 2_870_000_000_000_000_000n;
const SESSION_MS = 8 * 60 * 60 * 1000;
const DRAFT_MS = 2 * 60 * 1000;
const UTXOS_PER_PAGE = 100;
const HASH = /^[0-9a-f]{64}$/;

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readBody(request) {
  if (request.headers['content-type'] !== 'application/json') {
    throw new RequestError(415, 'Expected application/json.');
  }
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 2048) {
      request.resume();
      throw new RequestError(413, 'Request is too large.');
    }
  }
  try {
    const data = JSON.parse(body);
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {
    // Invalid JSON is handled by the same response as a non-object body.
  }
  throw new RequestError(400, 'Expected a JSON object.');
}

function parseAmount(value) {
  if (typeof value !== 'string' || !/^\d{1,11}(?:\.\d{1,8})?$/.test(value)) {
    throw new RequestError(400, 'Enter a positive KAS amount with up to eight decimal places.');
  }
  const [whole, fraction = ''] = value.split('.');
  const amount = BigInt(whole) * 100_000_000n + BigInt(fraction.padEnd(8, '0'));
  if (amount === 0n || amount > MAX_SOMPI) throw new RequestError(400, 'Amount is outside the allowed range.');
  return amount;
}

function inputId(entry) {
  const outpoint = entry.outpoint;
  try {
    return `${outpoint.transactionId}:${outpoint.index}`;
  } finally {
    outpoint.free();
  }
}

function utxoRow(entry, score) {
  const utxo = entry.entry;
  try {
    const covenant = utxo.covenantId;
    const covenantId = covenant?.toString() ?? null;
    covenant?.free();
    const maturityScore = entry.blockDaaScore + COINBASE_MATURITY;
    const remaining = entry.isCoinbase && score < maturityScore ? maturityScore - score : 0n;
    return {
      outpoint: inputId(entry),
      amount: String(entry.amount),
      blockDaaScore: String(entry.blockDaaScore),
      coinbase: entry.isCoinbase,
      remaining: String(remaining),
      covenantId,
      spendable: remaining === 0n && !covenantId,
    };
  } finally {
    utxo.free();
  }
}

function matchesOutputs(sdk, pending, to, amount, changeAddress) {
  const tx = pending.transaction;
  const outputs = tx.outputs;
  const paymentScript = sdk.payToAddressScript(to);
  const changeScript = sdk.payToAddressScript(changeAddress);
  try {
    const expected = [[paymentScript, amount]];
    if (pending.changeAmount > 0n) expected.push([changeScript, pending.changeAmount]);
    if (outputs.length !== expected.length) return false;
    for (const output of outputs) {
      const script = output.scriptPublicKey;
      const covenant = output.covenant;
      try {
        const match = expected.findIndex(([key, value]) =>
          output.value === value && script.version === key.version && script.script === key.script);
        if (covenant || match < 0) return false;
        expected.splice(match, 1);
      } finally {
        script.free();
        covenant?.free();
      }
    }
    return true;
  } finally {
    for (const output of outputs) output.free();
    paymentScript.free();
    changeScript.free();
    tx.free();
  }
}

export function createDevnetApi({ sdk, withNode, network, restUrl, faucetConfig, localRpc }) {
  const sessions = new Map();
  let faucet;
  const defaultFaucetAmount = faucetConfig ? parseAmount(faucetConfig.defaultAmount) : 0n;
  const maxFaucetAmount = faucetConfig ? parseAmount(faucetConfig.maxAmount) : 0n;
  if (defaultFaucetAmount > maxFaucetAmount) throw new Error('Faucet default exceeds its maximum.');

  function getFaucet() {
    if (!faucetConfig) throw new RequestError(403, 'Faucet requires the local Devnet endpoint.');
    faucet ??= loadFaucetWallet(sdk, faucetConfig.directory);
    return faucet;
  }
  function address(value) {
    if (typeof value !== 'string' || !value.startsWith('kaspadev:') || value.length > 75 ||
        !sdk.Address.validate(value)) {
      throw new RequestError(400, 'Enter a valid Devnet address (kaspadev:…).');
    }
    return value;
  }

  function discardDraft(wallet) {
    wallet.draft?.pending.free();
    wallet.draft = undefined;
  }

  setInterval(() => {
    const now = Date.now();
    for (const [id, wallet] of sessions) {
      if (wallet.busy) continue;
      if (wallet.draft?.expires <= now) discardDraft(wallet);
      if (wallet.expires <= now) {
        freeWorkspace(wallet);
        wallet.key.free();
        for (const signer of wallet.multisig?.signers ?? []) signer.key.free();
        for (const role of Object.values(wallet.vault?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.escrow?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.crowdfunding?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.token?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.composableToken?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.nft?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.marketplace?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.ticket?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.atomicSwap?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.orderbook?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.amm?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.advancedAmm?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.oracle?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.lending?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.stablecoin?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.stableOracle?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.authorization?.roles ?? {})) role.key.free();
        for (const sample of [wallet.prediction, wallet.predictionOracle]) {
          for (const role of Object.values(sample?.roles ?? {})) role.key.free();
        }
        for (const draw of Object.values(wallet.draw ?? {})) {
          for (const role of Object.values(draw.roles)) role.key.free();
        }
        for (const role of Object.values(wallet.tictactoe?.roles ?? {})) role.key.free();
        for (const sample of Object.values(wallet.privacy ?? {})) {
          for (const role of Object.values(sample.roles)) role.key.free();
        }
        wallet.recovery?.draft?.built.tx.free();
        for (const role of Object.values(wallet.recovery?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.treasury?.roles ?? {})) role.key.free();
        for (const role of Object.values(wallet.dao?.participants ?? {})) role.key.free();
        for (const role of Object.values(wallet.payments?.roles ?? {})) {
          discardDraft(role);
          role.key.free();
        }
        for (const invoice of wallet.payments?.invoices ?? []) invoice.wallet.key.free();
        wallet.subscription?.roles.executor.key.free();
        wallet.subscription?.roles.attacker.key.free();
        sessions.delete(id);
      }
    }
  }, 30_000).unref();

  function publicWallet(wallet) {
    return wallet ? {
      address: wallet.address,
      expiresAt: new Date(wallet.expires).toISOString(),
      draft: wallet.draft?.summary ?? null,
      lastTransfer: wallet.lastTransfer ?? null,
    } : null;
  }

  function makeWallet() {
    const pair = sdk.Keypair.random();
    const payment = pair.toAddress('devnet');
    try {
      return {
        key: new sdk.PrivateKey(pair.privateKey),
        address: payment.toString(),
        expires: Date.now() + SESSION_MS,
      };
    } finally {
      payment.free();
      pair.free();
    }
  }

  async function withUtxos(rpc, info, account, action) {
    if (!info.hasUtxoIndex) throw new RequestError(503, 'UTXO Index is disabled on the Devnet node.');
    const { entries } = await rpc.getUtxosByAddresses([account]);
    try {
      return await action(entries, entries.map(entry => utxoRow(entry, info.virtualDaaScore)));
    } finally {
      for (const entry of entries) entry.free();
    }
  }

  async function accountInfo(rpc, info, account, requestedPage) {
    return withUtxos(rpc, info, account, (_, rows) => {
      const total = rows.reduce((sum, row) => sum + BigInt(row.amount), 0n);
      const spendable = rows.reduce((sum, row) => sum + (row.spendable ? BigInt(row.amount) : 0n), 0n);
      const pages = Math.max(1, Math.ceil(rows.length / UTXOS_PER_PAGE));
      const page = Math.min(requestedPage, pages);
      const offset = (page - 1) * UTXOS_PER_PAGE;
      return {
        address: account, total: String(total), spendable: String(spendable),
        virtualDaaScore: String(info.virtualDaaScore), utxoCount: rows.length, page, pages,
        utxos: rows.slice(offset, offset + UTXOS_PER_PAGE),
      };
    });
  }

  async function preview(rpc, info, signal, wallet, body) {
    const to = address(body.destination);
    const amount = parseAmount(body.amount);
    if (to === wallet.address) throw new RequestError(400, 'Choose a different receiving address.');
    const selected = body.input;
    if (selected != null && (typeof selected !== 'string' || !/^[0-9a-f]{64}:\d{1,10}$/.test(selected))) {
      throw new RequestError(400, 'Invalid UTXO outpoint.');
    }
    return withUtxos(rpc, info, wallet.address, async (entries, rows) => {
      const available = entries.filter((_, i) => rows[i].spendable && (!selected || rows[i].outpoint === selected));
      available.sort((a, b) => a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : 0);
      if (available.reduce((total, entry) => total + entry.amount, 0n) <= amount) {
        throw new RequestError(409, 'Insufficient spendable funds for the amount and fee.');
      }
      let result;
      try {
        signal.throwIfAborted();
        result = await sdk.createTransactions({
          entries: available, outputs: [{ address: to, amount }],
          changeAddress: wallet.address, networkId: 'devnet', priorityFee: 0n,
        });
      } catch {
        throw new RequestError(422, 'SDK could not build a standard transfer. Check funds, input selection and output size.');
      }
      const { transactions, summary } = result;
      summary.free();
      const [pending] = transactions;
      if (signal.aborted) {
        for (const tx of transactions) tx.free();
        signal.throwIfAborted();
      }
      if (transactions.length !== 1 || pending.type !== 'final' || pending.paymentAmount !== amount ||
          pending.aggregateInputAmount !== amount + pending.changeAmount + pending.feeAmount ||
          !matchesOutputs(sdk, pending, to, amount, wallet.address)) {
        for (const tx of transactions) tx.free();
        throw new RequestError(422, 'This sample only supports a single payment transaction.');
      }

      const inputs = [];
      for (const entry of pending.getUtxoEntries()) {
        try {
          inputs.push(inputId(entry));
        } finally {
          entry.free();
        }
      }
      discardDraft(wallet);
      wallet.draft = {
        pending, expires: Date.now() + DRAFT_MS,
        summary: { id: randomBytes(16).toString('hex'), to, amount: String(amount), inputs,
          fee: String(pending.feeAmount), change: String(pending.changeAmount), signed: false },
      };
      return wallet.draft.summary;
    });
  }

  async function updateDraft(rpc, info, signal, wallet, id, submit) {
    const draft = wallet.draft;
    if (!draft || draft.expires <= Date.now() || draft.summary.id !== id) {
      throw new RequestError(409, 'Preview a new transfer first.');
    }
    if (submit && !draft.summary.signed) throw new RequestError(409, 'Sign the preview first.');
    await withUtxos(rpc, info, wallet.address, (_, rows) => {
      const available = new Set(rows.filter(row => row.spendable).map(row => row.outpoint));
      if (draft.summary.inputs.some(input => !available.has(input))) {
        throw new RequestError(409, 'An input has changed. Refresh the UTXOs and preview again.');
      }
    });
    signal.throwIfAborted();
    if (!submit) {
      draft.pending.sign([wallet.key], true);
      draft.summary.signed = true;
      return draft.summary;
    }
    const txid = draft.pending.id;
    wallet.lastTransfer = { txid, state: 'submission-unknown' };
    try {
      const submittedId = await draft.pending.submit(rpc);
      if (submittedId !== txid) throw new Error('Unexpected transaction ID.');
    } catch {
      throw new RequestError(502, 'Submission was not confirmed by the node. Check the transaction ID before retrying.');
    }
    wallet.lastTransfer.state = 'submitted';
    if (wallet !== faucet) {
      const { to, amount, fee, change, inputs } = draft.summary;
      wallet.speedrunTransfer = { txid, to, payment: amount, fee, change, inputs, input: String(draft.pending.aggregateInputAmount) };
    }
    discardDraft(wallet);
    return wallet.lastTransfer;
  }

  const { rest, acceptance, indexer } = createReadClient(restUrl);

  const covenantDependencies = { sdk, RequestError, withUtxos, inputId, acceptance };
  const runCounter = createCounter(covenantDependencies);
  const runVoting = createStateCovenant(covenantDependencies, voting);
  const runTimelock = createTimelock({ ...covenantDependencies, preview, updateDraft, discardDraft });
  const runMultisig = createMultisig({ ...covenantDependencies, preview, updateDraft, discardDraft,
    makeWallet, address, parseAmount });

  const runPayments = createPaymentSuite({ ...covenantDependencies, makeWallet, parseAmount, address, preview,
    updateDraft, discardDraft, rest, getFaucet, acceptance: (rpc, signal, txid) => acceptance(rpc, signal, txid, true) });
  const runSubscription = createSubscription({ ...covenantDependencies, makeWallet, withNode, runPayments });
  const runDao = createDao({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runAdvancedAmm = createAmm({ ...covenantDependencies, makeWallet, getFaucet, withNode }, { advanced: true });
  const runOracle = createOracle({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runLending = createLending({ ...covenantDependencies, makeWallet, getFaucet, withNode, runOracle });
  const runStableOracle = createOracle({ ...covenantDependencies, makeWallet, getFaucet, withNode }, stableOracleOptions);
  const runStablecoin = createStablecoin({ ...covenantDependencies, makeWallet, getFaucet, withNode, runOracle: runStableOracle });
  const runWorkspace = createWorkspace({ ...covenantDependencies, withNode, indexer, accountInfo, getFaucet });
  const runAuthorization = createAuthorization({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runMarket = createMarket({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runDraw = createDraw({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runGame = createGame({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runPrivacy = createPrivacy({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runRecovery = createRecovery({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runTreasury = createTreasury({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runAmm = createAmm({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runOrderbook = createOrderbook({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runSwap = createSwap({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runTicket = createTicket({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runMarketplace = createMarketplace({ ...covenantDependencies, makeWallet, getFaucet, withNode });
  const runNft = createNft({ ...covenantDependencies, makeWallet, getFaucet });
  const runComposability = createToken({ ...covenantDependencies, makeWallet, getFaucet }, { composable: true });
  const runToken = createToken({ ...covenantDependencies, makeWallet, getFaucet });
  const runCrowdfunding = createCrowdfunding({ ...covenantDependencies, makeWallet, getFaucet });
  const runEscrow = createEscrow({ ...covenantDependencies, makeWallet, getFaucet });
  const runVault = createVault({ ...covenantDependencies, makeWallet, getFaucet });

  return async function handle(request, response, route) {
    function send(status, data) {
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    }
    let locked;
    let faucetAttempt;
    try {
      if (network !== 'devnet') throw new RequestError(403, 'Phase 1 requires Devnet.');
      const host = request.headers.host;
      if (!/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(host ?? '')) {
        throw new RequestError(403, 'Use a localhost address for Devnet samples.');
      }
      const method = request.method;
      if (method === 'POST' && request.headers.origin !== `http://${host}`) {
        throw new RequestError(403, 'Expected a same-origin request.');
      }
      const sid = /(?:^|;\s*)kaspaDevnet=([0-9a-f]{64})(?:;|$)/.exec(request.headers.cookie ?? '')?.[1];
      const session = sessions.get(sid);
      const wallet = session?.expires > Date.now() ? session : undefined;
      const path = route.pathname;

      const subscription = /^\/api\/devnet\/subscription\/(status|setup|plan|subscribe|invoice|preview|submit|stop|deposit|pay|cancel|test|race|racecancel|sweep)$/.exec(path);
      if (subscription) {
        if (!localRpc) throw new RequestError(403, 'Subscription requires local Devnet.');
        const action = subscription[1];
        const readOnly = action === 'status';
        if (method !== (readOnly ? 'GET' : 'POST')) throw new RequestError(405, 'Method not allowed.');
        if (!readOnly && !wallet) throw new RequestError(409, 'Generate a wallet first.');
        if (wallet) {
          if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
          wallet.busy = true;
          locked = wallet;
        }
        const body = readOnly ? undefined : await readBody(request);
        return send(200, await withNode((rpc, info, signal) => runSubscription({ action, rpc, info, signal, wallet, body })));
      }

      const paymentRoute = /^\/api\/devnet\/payments\/(status|setup|invoice|preview|submit|verify|measure|sweep)$/.exec(path);
      if (paymentRoute) {
        if (!localRpc) throw new RequestError(403, 'Payment samples require local Devnet.');
        const action = paymentRoute[1];
        const readOnly = action === 'status';
        if (method !== (readOnly ? 'GET' : 'POST')) throw new RequestError(405, 'Method not allowed.');
        if (!readOnly && !wallet) throw new RequestError(409, 'Generate a wallet first.');
        // Status reconciles pending receipts and shares the session lock.
        if (wallet) {
          if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
          wallet.busy = true;
          locked = wallet;
        }
        const body = readOnly ? undefined : await readBody(request);
        return send(200, await withNode((rpc, info, signal) => runPayments({ action, rpc, info, signal, wallet, body })));
      }

      const pqLab = /^\/api\/devnet\/pq-lab\/(status|generate|sign|verify|test)$/.exec(path);
      if (pqLab) {
        const action = pqLab[1];
        if (action === 'status' && method === 'GET') return send(200, await runLab(wallet, action));
        if (action === 'status' || method !== 'POST') throw new RequestError(405, 'Method not allowed.');
        if (!wallet) throw new RequestError(409, 'Generate a local Devnet wallet first.');
        if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
        wallet.busy = true;
        locked = wallet;
        return send(200, await runLab(wallet, action, await readBody(request), RequestError));
      }

      if (path === '/api/devnet/speedrun/status' || path === '/api/devnet/speedrun/check') {
        const checking = path.endsWith('/check');
        if (!localRpc) throw new RequestError(403, 'Speedrun requires the local Devnet endpoint.');
        if (method !== (checking ? 'POST' : 'GET')) throw new RequestError(405, 'Method not allowed.');
        if (checking && wallet) {
          if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
          wallet.busy = true;
          locked = wallet;
        }
        return send(200, await withNode((rpc, info, signal) => readChallengeEvidence({
          wallet: checking ? wallet : null, rpc, info, signal, acceptance, indexer, withUtxos, getFaucet, runWorkspace,
        })));
      }

      const workspaceRoute = /^\/api\/devnet\/scaffold\/([a-z]+)$/.exec(path);
      if (workspaceRoute) {
        const [, action] = workspaceRoute;
        if (!['status', 'compile', 'preview', 'sign', 'submit', 'discard', 'test', 'sweep'].includes(action)) {
          throw new RequestError(404, 'Unknown Scaffold action.');
        }
        if (!localRpc) throw new RequestError(403, 'Scaffold requires the local Devnet endpoint.');
        if (method !== (action === 'status' ? 'GET' : 'POST')) throw new RequestError(405, 'Method not allowed.');
        let body;
        if (action !== 'status') {
          if (!wallet) throw new RequestError(409, 'Generate a development wallet first.');
          if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
          wallet.busy = true;
          locked = wallet;
          body = await readBody(request);
        }
        return send(200, await withNode((rpc, info, signal) => runWorkspace({ action, rpc, info, signal, wallet, body, localRpc })));
      }

      const authorizationRoute = /^\/api\/devnet\/hash-authorization\/([a-z]+)$/.exec(path);
      if (authorizationRoute) {
        const [, action] = authorizationRoute;
        if (!['status', 'generate', 'create', 'redeem', 'recover', 'test', 'sweep'].includes(action)) {
          throw new RequestError(404, 'Unknown authorization action.');
        }
        if (!localRpc) throw new RequestError(403, 'Hash authorization requires the local Devnet endpoint.');
        if (method !== (action === 'status' ? 'GET' : 'POST')) throw new RequestError(405, 'Method not allowed.');
        let body;
        if (action !== 'status') {
          if (!wallet) throw new RequestError(409, 'Generate and fund a wallet first.');
          if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
          wallet.busy = true;
          locked = wallet;
          body = await readBody(request);
        }
        return send(200, await withNode((rpc, info, signal) => runAuthorization({ action, rpc, info, signal, wallet, body })));
      }

      const gameRoute = /^\/api\/devnet\/(tic-tac-toe|dice|lottery|prediction-market)\/([a-z]+)$/.exec(path);
      if (gameRoute) {
        const [, sample, action] = gameRoute;
        const actions = sample === 'tic-tac-toe' ? ['move', 'cancel', 'timeout']
          : sample === 'prediction-market' ? ['feedinitialize', 'feedpublish', 'feedclose', 'feedclone', 'feedcloseclone', 'predict', 'seal', 'resolve', 'recover']
          : [...(sample === 'lottery' ? ['register', 'seal'] : []), 'commit', 'open', 'reveal', 'resolve', 'refund'];
        const common = ['status', 'generate', 'create', 'test', 'sweep'];
        if (sample !== 'prediction-market') common.push('close', 'race');
        if (![...actions, ...common].includes(action)) {
          throw new RequestError(404, 'Unknown game action.');
        }
        if (!localRpc) throw new RequestError(403, 'Games require the local Devnet endpoint.');
        if (method !== (action === 'status' ? 'GET' : 'POST')) throw new RequestError(405, 'Method not allowed.');
        let body;
        if (action !== 'status') {
          if (!wallet) throw new RequestError(409, 'Generate and fund a wallet first.');
          if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
          wallet.busy = true;
          locked = wallet;
          body = await readBody(request);
        }
        const run = sample === 'tic-tac-toe' ? runGame : sample === 'prediction-market' ? runMarket : runDraw;
        return send(200, await withNode((rpc, info, signal) => run({ sample, action, rpc, info, signal, wallet, body })));
      }

      const privacyRoute = /^\/api\/devnet\/(commit-reveal|secret-voting)\/([a-z]+)$/.exec(path);
      if (privacyRoute) {
        const [, sample, action] = privacyRoute;
        const actions = sample === 'secret-voting' ? ['commit', 'open', 'finalize', 'close', 'refund'] : ['cancel'];
        if (![...actions, 'status', 'generate', 'create', 'reveal', 'test', 'race', 'sweep'].includes(action)) {
          throw new RequestError(404, 'Unknown Privacy action.');
        }
        if (!localRpc) throw new RequestError(403, 'This sample requires the local Devnet endpoint.');
        if (method !== (action === 'status' ? 'GET' : 'POST')) throw new RequestError(405, 'Method not allowed.');
        let body;
        if (action !== 'status') {
          if (!wallet) throw new RequestError(409, 'Generate and fund a wallet first.');
          if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
          wallet.busy = true;
          locked = wallet;
          body = await readBody(request);
        }
        return send(200, await withNode((rpc, info, signal) => runPrivacy({ sample, action, rpc, info, signal, wallet, body })));
      }

      const securityRoute = /^\/api\/devnet\/(timelock|multisig|vault|escrow|crowdfunding|composability|token|nft|marketplace|ticket|swap|orderbook|amm|advancedamm|oracle|stableoracle|stablecoin|lending|treasury|recovery|dao)\/([a-z]+)$/.exec(path);
      if (securityRoute) {
        const [, sample, action] = securityRoute;
        const timelock = sample === 'timelock';
        const actions = sample === 'recovery'
          ? ['status', 'generate', 'compile', 'create', 'deposit', 'pay', 'close', 'prepare', 'approve',
            'submit', 'cancel', 'finalize', 'test', 'race', 'sweep']
          : sample === 'treasury'
          ? ['status', 'generate', 'registry', 'initialize', 'deposit', 'propose', 'vote', 'execute', 'retire',
            'retireregistry', 'test', 'cloneregistry', 'clonetreasury', 'race', 'sweep']
          : sample === 'stablecoin'
          ? ['status', 'generate', 'genesis', 'clone', 'mint', 'repay', 'add', 'move', 'merge', 'close', 'test', 'sweep', 'race']
          : sample === 'lending'
          ? ['status', 'generate', 'mint', 'mintclone', 'allocate', 'merge', 'offer', 'cancel', 'accept', 'repay',
            'add', 'default', 'certify', 'retire', 'test', 'sweep', 'race']
          : ['oracle', 'stableoracle'].includes(sample)
          ? ['status', 'generate', 'message', 'sign', 'verifymessage', 'aggregate', 'initialize', 'publish', 'lock', 'pay', 'refund',
            'close', 'test', 'clone', 'closeclone', 'sweep', 'race']
          : sample === 'dao'
          ? ['status', 'verify', 'generate', 'compile', 'create', 'vote', 'test', 'race', 'sweep']
          : sample === 'advancedamm'
          ? ['status', 'verify', 'generate', 'mint', 'initialize', 'quote', 'swap', 'test', 'race', 'sweep', 'allocate', 'add', 'remove', 'testlp']
          : sample === 'amm'
          ? ['status', 'verify', 'generate', 'mint', 'initialize', 'quote', 'swap', 'test', 'race', 'sweep']
          : sample === 'orderbook'
          ? ['status', 'verify', 'generate', 'mint', 'allocate', 'place', 'fill', 'cancel', 'test', 'race', 'racecancel', 'sweep', 'bid', 'match', 'cancelbid', 'testbid']
          : sample === 'swap'
          ? ['status', 'verify', 'generate', 'deploy', 'distribute', 'plan', 'signalice', 'signbob', 'execute', 'test', 'race', 'sweep']
          : sample === 'ticket'
          ? ['status', 'verify', 'generate', 'create', 'compile', 'issue', 'transfer', 'signowner', 'signvalidator', 'redeem', 'test', 'race', 'sweep']
          : sample === 'marketplace'
          ? ['status', 'generate', 'compile', 'mint', 'transfer', 'list', 'buy', 'cancel', 'race', 'verify', 'testbuy', 'testcancel', 'sweep']
          : sample === 'nft'
          ? ['status', 'generate', 'compile', 'mint', 'transfer', 'verify', 'testduplicate', 'testowner', 'testsignature',
             'testmetadata', 'testid', 'testvalue', 'sweep']
          : sample === 'composability'
          ? ['status', 'generate', 'compile', 'deploy', 'mint', 'transfer', 'split', 'merge', 'swap', 'testswap', 'testburn', 'testowner', 'testmint', 'testid', 'sweep']
          : sample === 'token'
          ? ['status', 'generate', 'compile', 'deploy', 'mint', 'transfer', 'split', 'merge', 'testowner', 'testmint', 'testid', 'sweep']
          : sample === 'crowdfunding'
          ? ['status', 'generate', 'compile', 'create', 'contribute', 'claim', 'refund', 'cancel', 'testclaim', 'testrefund', 'sweep']
          : timelock ? ['status', 'compile', 'create', 'test', 'unlock']
          : sample === 'escrow' ? ['status', 'generate', 'compile', 'create', 'deposit', 'propose', 'sign', 'submit', 'test', 'sweep']
          : sample === 'vault' ? ['status', 'generate', 'compile', 'create', 'deposit', 'request', 'finalize', 'recover', 'test', 'sweep']
            : ['status', 'generate', 'compile', 'create', 'propose', 'sign', 'submit', 'test'];
        if (!actions.includes(action)) throw new RequestError(404, 'Unknown security sample action.');
        if (!localRpc) throw new RequestError(403, 'This sample requires the local Devnet endpoint.');
        const readOnly = action === 'status' || action === 'verify';
        if (method !== (readOnly ? 'GET' : 'POST')) throw new RequestError(405, 'Method not allowed.');
        let body;
        if (!readOnly) {
          if (!wallet) throw new RequestError(409, 'Generate and fund a wallet first.');
          if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
          wallet.busy = true;
          locked = wallet;
          body = await readBody(request);
        }
        const run = sample === 'recovery' ? runRecovery : sample === 'treasury' ? runTreasury : sample === 'stablecoin' ? runStablecoin : sample === 'stableoracle' ? runStableOracle : sample === 'lending' ? runLending : sample === 'oracle' ? runOracle : sample === 'composability' ? runComposability : sample === 'dao' ? runDao : sample === 'advancedamm' ? runAdvancedAmm : sample === 'amm' ? runAmm : sample === 'orderbook' ? runOrderbook : sample === 'swap' ? runSwap : sample === 'ticket' ? runTicket : sample === 'marketplace' ? runMarketplace : sample === 'nft' ? runNft : sample === 'token' ? runToken : sample === 'crowdfunding' ? runCrowdfunding : timelock ? runTimelock : sample === 'escrow' ? runEscrow : sample === 'vault' ? runVault : runMultisig;
        return send(200, await withNode((rpc, info, signal) => run({ action, rpc, info, signal, wallet, body })));
      }

      const covenantRoute = /^\/api\/devnet\/(counter|voting)\/(status|compile|create|add|vote|check)$/.exec(path);
      if (covenantRoute) {
        const [, sample, operation] = covenantRoute;
        if ((sample === 'counter' && operation === 'vote') || (sample === 'voting' && operation === 'add')) {
          throw new RequestError(404, 'Unknown covenant action.');
        }
        const readOnly = operation === 'status' || operation === 'compile';
        if (method !== (readOnly ? 'GET' : 'POST')) throw new RequestError(405, 'Method not allowed.');
        let body;
        if (!readOnly) {
          if (!wallet) throw new RequestError(409, 'Generate and fund a wallet first.');
          if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
          wallet.busy = true;
          locked = wallet;
          body = await readBody(request);
        }
        const run = sample === 'counter' ? runCounter : runVoting;
        return send(200, await withNode((rpc, info, signal) =>
          run({ action: operation === 'vote' ? 'add' : operation, rpc, info, signal, wallet,
            expectedOutpoint: body?.outpoint, choice: body?.choice })));
      }
      if (path === '/api/devnet/faucet' && method === 'GET') {
        const result = await withNode(async (rpc, info, signal) => {
          signal.throwIfAborted();
          const source = getFaucet();
          const balance = await accountInfo(rpc, info, source.address, 1);
          return { address: source.address, total: balance.total, spendable: balance.spendable,
            defaultAmount: faucetConfig.defaultAmount, maxAmount: faucetConfig.maxAmount };
        });
        return send(200, result);
      }
      if (path === '/api/devnet/faucet' && method === 'POST') {
        const body = await readBody(request);
        const destination = address(body.destination);
        const amount = body.amount ?? faucetConfig?.defaultAmount;
        if (!faucetConfig) throw new RequestError(403, 'Faucet requires the local Devnet endpoint.');
        if (parseAmount(amount) > maxFaucetAmount) throw new RequestError(400, 'Amount exceeds the Faucet maximum.');
        const result = await withNode(async (rpc, info, signal) => {
          signal.throwIfAborted();
          const source = getFaucet();
          if (source.busy) throw new RequestError(409, 'A Faucet request is already in progress.');
          source.busy = true;
          source.lastTransfer = undefined;
          faucetAttempt = source;
          try {
            const pool = await rpc.getMempoolEntriesByAddresses({
              addresses: [source.address], includeOrphanPool: false, filterTransactionPool: false,
            });
            signal.throwIfAborted();
            if (pool.entries.some(entry => entry.sending.length)) {
              throw new RequestError(409, 'Wait for the previous Faucet transaction to be mined.');
            }
            const draft = await preview(rpc, info, signal, source, { destination, amount });
            await updateDraft(rpc, info, signal, source, draft.id, false);
            return await updateDraft(rpc, info, signal, source, draft.id, true);
          } finally {
            discardDraft(source);
            source.busy = false;
          }
        });
        return send(200, result);
      }
      if (path === '/api/devnet/wallet' && method === 'GET') return send(200, publicWallet(wallet));
      if (path === '/api/devnet/wallet' && method === 'POST') {
        await readBody(request);
        if (wallet) return send(200, publicWallet(wallet));
        if (sessions.size >= 100) throw new RequestError(503, 'Too many active local wallets.');
        const created = await withNode((_, __, signal) => {
          signal.throwIfAborted();
          if (sessions.size >= 100) throw new RequestError(503, 'Too many active local wallets.');
          const id = randomBytes(32).toString('hex');
          const created = makeWallet();
          sessions.set(id, created);
          response.setHeader('Set-Cookie', `kaspaDevnet=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}`);
          return created;
        });
        return send(201, publicWallet(created));
      }
      if (path === '/api/devnet/account' && method === 'GET') {
        const account = address(route.searchParams.get('address') ?? wallet?.address);
        const page = route.searchParams.get('page') ?? '1';
        if (!/^[1-9]\d{0,8}$/.test(page)) throw new RequestError(400, 'Enter a valid UTXO page.');
        return send(200, await withNode((rpc, info) => accountInfo(rpc, info, account, Number(page))));
      }
      if (path === '/api/devnet/acceptance' && method === 'GET') {
        const txid = route.searchParams.get('txid');
        if (!txid || !HASH.test(txid)) throw new RequestError(400, 'Enter a 64-character transaction ID.');
        return send(200, await withNode((rpc, _, signal) => acceptance(rpc, signal, txid)));
      }
      if (method === 'POST' && ['/api/devnet/preview', '/api/devnet/sign', '/api/devnet/submit'].includes(path)) {
        if (!wallet) throw new RequestError(409, 'Generate a wallet first.');
        if (wallet.busy) throw new RequestError(409, 'A wallet operation is already in progress.');
        wallet.busy = true;
        locked = wallet;
        const body = await readBody(request);
        const result = await withNode((rpc, info, signal) => path === '/api/devnet/preview'
          ? preview(rpc, info, signal, wallet, body)
          : updateDraft(rpc, info, signal, wallet, body.id, path === '/api/devnet/submit'));
        return send(200, result);
      }
      send(404, { error: 'Unknown Devnet route.' });
    } catch (error) {
      send(error instanceof RequestError ? error.status : 502, {
        error: error instanceof RequestError ? error.message : 'Devnet RPC or SDK operation failed.',
        lastTransfer: (locked ?? faucetAttempt)?.lastTransfer,
      });
    } finally {
      if (locked) locked.busy = false;
    }
  };
}
