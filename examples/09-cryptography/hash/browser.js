const $ = id => document.getElementById(id);
const encoder = new TextEncoder();
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const hash = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
const bits = digest => Array.from({ length: 256 }, (_, i) => (digest[i >> 3] >> (7 - (i & 7))) & 1);
let secret, publicKey, signature, busy = false;

$('hash-run').onclick = async () => {
  const input = encoder.encode($('hash-input').value);
  const domain = encoder.encode($('hash-domain').value);
  const message = domain.length ? new Uint8Array([1, domain.length, ...domain, ...input]) : input;
  $('hash-result').textContent = `SHA-256 · ${message.length} bytes\n${hex(await hash(message))}`;
};
async function run(handler) {
  if (busy) return;
  busy = true;
  $('lamport-generate').disabled = $('lamport-sign').disabled = $('lamport-verify').disabled = true;
  try { await handler(); }
  catch (error) { $('lamport-status').textContent = error.message; }
  finally {
    busy = false;
    $('lamport-generate').disabled = false;
    $('lamport-sign').disabled = !secret;
    $('lamport-verify').disabled = !signature;
  }
}
function clearSecret() {
  for (const value of secret ?? []) value.fill(0);
  secret = null;
}
$('lamport-generate').onclick = () => run(async () => {
  clearSecret();
  publicKey = signature = null;
  $('lamport-signature').textContent = '';
  const start = performance.now();
  secret = Array.from({ length: 512 }, () => crypto.getRandomValues(new Uint8Array(32)));
  publicKey = await Promise.all(secret.map(hash));
  $('lamport-status').textContent = 'Unused';
  $('lamport-result').textContent = `Public key 16384 bytes · Secret key 16384 bytes · Generation ${(performance.now() - start).toFixed(2)} ms`;
});
$('lamport-sign').onclick = () => run(async () => {
  if (!secret) return;
  const start = performance.now();
  const digest = await hash(encoder.encode($('lamport-input').value));
  signature = bits(digest).map((bit, index) => secret[index * 2 + bit].slice());
  clearSecret();
  $('lamport-status').textContent = 'Consumed · Browser only';
  $('lamport-signature').textContent = signature.map(hex).join('\n');
  $('lamport-result').textContent = `Digest ${hex(digest)}\nPublic key 16384 bytes · Signature 8192 bytes · Signing ${(performance.now() - start).toFixed(2)} ms`;
});
$('lamport-verify').onclick = () => run(async () => {
  const start = performance.now();
  const digest = await hash(encoder.encode($('lamport-input').value));
  const opened = await Promise.all(signature.map(hash));
  const valid = bits(digest).every((bit, index) => hex(opened[index]) === hex(publicKey[index * 2 + bit]));
  $('lamport-status').textContent = `${valid ? 'Valid signature' : 'Invalid signature'} · Browser only · ${(performance.now() - start).toFixed(2)} ms`;
});
