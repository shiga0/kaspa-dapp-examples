import { createHash, generateKeyPair, sign, verify } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';

const generate = promisify(generateKeyPair);
const signMessage = promisify(sign);
const verifyMessage = promisify(verify);
const algorithms = new Map([
  ['ml-dsa-44', { publicKeyBytes: 1312, signatureBytes: 2420 }],
  ['slh-dsa-sha2-128s', { publicKeyBytes: 32, signatureBytes: 7856 }],
]);
const context = Buffer.from('Kaspa Devnet educational PQ signature lab v1');
const digest = message => createHash('sha256').update(message).digest('hex');

async function timed(operation) {
  const start = performance.now();
  const result = await operation();
  return { result, ms: performance.now() - start };
}

async function check(publicKey, message, witness, domain = context) {
  const { result, ms } = await timed(() => verifyMessage(null, message, { key: publicKey, context: domain }, witness));
  return { valid: result, ms };
}

function view(state) {
  return state ? {
    algorithm: state.algorithm,
    ...algorithms.get(state.algorithm),
    keyFingerprint: state.keyFingerprint,
    keygenMs: state.keygenMs,
    signed: state.signed ? {
      hash: digest(state.signed.message),
      signatureBytes: state.signed.signature.length,
      signMs: state.signed.signMs,
    } : null,
  } : null;
}

export async function runLab(wallet, action, body, RequestError) {
  if (action === 'status') return view(wallet?.pqLab);
  if (action === 'generate') {
    const algorithm = body?.algorithm;
    if (!algorithms.has(algorithm)) throw new RequestError(400, 'Choose a supported signature algorithm.');
    const { result, ms } = await timed(() => generate(algorithm, {}));
    wallet.pqLab = {
      ...result, algorithm, keygenMs: ms,
      keyFingerprint: digest(result.publicKey.export({ type: 'spki', format: 'der' })),
    };
    return view(wallet.pqLab);
  }
  const state = wallet.pqLab;
  if (!state) throw new RequestError(409, 'Generate a laboratory key first.');
  if (typeof body?.message !== 'string' || !body.message.trim() || Buffer.byteLength(body.message) > 2048) {
    throw new RequestError(400, 'Enter a public message of 1–2048 UTF-8 bytes.');
  }
  const message = Buffer.from(body.message);
  if (action === 'sign') {
    const { result, ms } = await timed(() => signMessage(null, message, { key: state.privateKey, context }));
    state.signed = { message, signature: result, signMs: ms };
    return view(state);
  }
  const signed = state.signed;
  if (!signed) throw new RequestError(409, 'Sign a message first.');
  if (action === 'verify') return { ...await check(state.publicKey, message, signed.signature), hash: digest(message) };

  const damaged = Buffer.from(signed.signature);
  damaged[0] ^= 1;
  const wrongKey = (await generate(state.algorithm, {})).publicKey;
  const cases = [
    ['altered-message', state.publicKey, Buffer.concat([signed.message, Buffer.from('!')]), signed.signature],
    ['damaged-signature', state.publicKey, signed.message, damaged],
    ['missing-signature', state.publicKey, signed.message, Buffer.alloc(0)],
    ['different-public-key', wrongKey, signed.message, signed.signature],
    ['different-context', state.publicKey, signed.message, signed.signature, Buffer.from('another application')],
  ];
  return Object.fromEntries(await Promise.all(cases.map(async ([name, key, payload, witness, domain]) =>
    [name, await check(key, payload, witness, domain)])));
}
