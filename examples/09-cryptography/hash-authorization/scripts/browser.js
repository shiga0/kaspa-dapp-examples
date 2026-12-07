const $ = id => document.getElementById('auth-' + id);
let data;
let busy = false;
const toHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
async function hash(value) {
  const bytes = Uint8Array.from(value.match(/../g), byte => Number.parseInt(byte, 16));
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}
async function api(action, body) {
  const response = await fetch('/api/devnet/hash-authorization/' + action, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Request failed.');
  return result;
}
function storageKey() { return 'hash-authorization/' + data.context; }

function render() {
  if (!data) return;
  const { live, roles, keys, daa, history, sweeps, proof, root, leaves, context } = data;
  const last = history.at(-1);
  const ready = !busy && (!last || last.confirmation?.state === 'accepted');
  const remaining = live ? BigInt(live.readyDaa) - BigInt(daa) : 0n;
  $('tree').textContent = proof ? [
    `Context ${context}`, ...leaves.map((leaf, i) => `Leaf ${i + 1} ${leaf}`), `Root ${root}`,
    `Owner path ${proof.sibling}\n${proof.uncle}\nDirections ${proof.directions} (least significant bit first)`,
  ].join('\n') : '';
  $('state').textContent = [
    `Current DAA ${daa}`,
    live && `Covenant ID ${live.covenantId}\nOutpoint ${live.outpoint}\nCommitment ${live.state.commitment}\nRecovery remaining ${remaining > 0n ? remaining : 0n} DAA`,
    last && `${last.action} · ${last.confirmation?.state ?? last.state}`,
  ].filter(Boolean).join('\n');
  $('source').textContent = data.source;
  const selected = $('role').value;
  $('role').replaceChildren(...Object.keys(roles).map(name => new Option(name, name, false, name === selected)));
  $('roles').replaceChildren(...Object.entries(roles).map(([name, address]) => {
    const item = document.createElement('li');
    item.textContent = `${name} · ${address} · ${keys[name]}`;
    return item;
  }));
  $('history').textContent = [...history, ...sweeps].map(row => [
    `${row.action ?? 'Return'} · ${row.txid} · ${row.confirmation?.state ?? row.state}`,
    `Mass ${row.mass ?? '—'} · Fee ${row.fee} sompi · Inputs ${row.inputCount ?? '—'} · Outputs ${row.outputCount ?? '—'}`,
    row.spent && `Spent ${row.spent}`,
    ...(row.created ?? []).map(item => `${item.outpoint} · ${item.kas} sompi · ${item.covenantId ?? item.address}`),
  ].filter(Boolean).join('\n')).join('\n\n');
  const enabled = { generate: ready && !keys, verify: ready && proof, create: ready && keys && !live,
    redeem: ready && live, recover: ready && live && remaining <= 0n, sweep: ready && keys && !live, refresh: !busy };
  for (const [id, available] of Object.entries(enabled)) $(id).disabled = !available;
}

async function perform(action) {
  if (busy) return;
  $('status').textContent = '';
  busy = true;
  render();
  try {
    if (action === 'verify') {
      const { context, proof, root, keys } = data;
      const leaf = await hash('00' + context + keys.owner);
      const value = await hash('01' + await hash('01' + proof.sibling + leaf) + proof.uncle);
      $('status').textContent = value === root ? 'Proof verified in the browser.' : 'Proof failed browser verification.';
      return;
    }
    if (action !== 'status') {
      const body = { outpoint: data?.live?.outpoint, delay: $('delay').value, role: $('role').value };
      if (action === 'create') {
        const secret = sessionStorage.getItem(storageKey()) ?? toHex(crypto.getRandomValues(new Uint8Array(32)));
        sessionStorage.setItem(storageKey(), secret);
        body.commitment = await hash(data.domain + data.context + secret);
      }
      if (action === 'redeem') {
        body.secret = sessionStorage.getItem(storageKey());
        if (!body.secret) throw new Error('The opening is missing. Recover using Owner after the timeout.');
      }
      const result = await api(action, body);
      if (result.txid) $('status').textContent = `${result.txid} · ${result.state}`;
    }
    data = await api('status');
    if (data.context && ['redeem', 'recover'].includes(data.history.at(-1)?.action) && data.history.at(-1).confirmation?.state === 'accepted') {
      sessionStorage.removeItem(storageKey());
    }
  } catch (error) {
    $('status').textContent = error.message;
  } finally {
    busy = false;
    render();
  }
}
for (const action of ['generate', 'verify', 'create', 'redeem', 'recover', 'sweep']) $(action).onclick = () => perform(action);
$('refresh').onclick = () => perform('status');
perform('status');
