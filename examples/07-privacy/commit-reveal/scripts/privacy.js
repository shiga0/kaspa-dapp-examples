const sample = document.body.dataset.privacy;
const voting = sample === 'secret-voting';
const domain = voting ? '4b415350412d535601' : '4b415350412d435201';
const $ = id => document.getElementById('privacy-' + id);
const members = ['alice', 'bob', 'carol'];
let data;
let generatedSalt;

const toHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
async function api(action, body) {
  const response = await fetch('/api/devnet/' + sample + '/' + action, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Request failed.');
  return result;
}

function role() { return voting ? $('member').value : 'owner'; }
function openingKey() { return [sample, data?.context, data?.keys?.[role()]].join('/'); }
function storedOpening() { return JSON.parse(sessionStorage.getItem(openingKey()) ?? 'null'); }
function loadOpening() {
  const opening = storedOpening();
  generatedSalt = undefined;
  $('message').value = opening?.message ?? '01';
  $('salt').value = opening?.salt ?? '';
  $('digest').textContent = '';
}
async function digest(message, salt) {
  if (!data?.context) throw new Error('Generate participants first.');
  if (!/^[0-9a-f]{2}$/.test(message) || !/^[0-9a-f]{64}$/.test(salt)) throw new Error('Enter a one-byte message and 32-byte salt in lowercase hexadecimal.');
  if (voting && !['00', '01'].includes(message)) throw new Error('Choose a valid ballot.');
  const preimage = Uint8Array.from((domain + data.context + data.keys[role()] + message + salt).match(/../g), byte => parseInt(byte, 16));
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', preimage)));
}
function onChainDigest() {
  return voting ? data.live?.state.hashes[members.indexOf(role())] : data.live?.state.digest;
}
function privateFields() { return { message: $('message').value, salt: $('salt').value }; }
function randomSalt() { return toHex(crypto.getRandomValues(new Uint8Array(32))); }
function render() {
  const { live, history, keys, roles } = data;
  const state = live?.state;
  const last = history.at(-1);
  const ready = last?.confirmation?.state === 'accepted' && !data.uncertain?.length;
  const wait = live ? BigInt(live.readyDaa) - BigInt(data.daa) : 0n;
  const active = Boolean(live && ready);
  const bit = voting ? 2 ** members.indexOf(role()) : 0;
  const contextLabel = voting ? 'Proposal ID' : 'Context ID';
  $('domain').textContent = `SHA-256 · Domain and version ${domain} · ${contextLabel} ${data.context ?? '—'}`;
  $('state').textContent = [
    voting && data.dao && `DAO ID ${data.dao}`, `Current DAA ${data.daa}`,
    live && `Covenant ID ${live.covenantId}\nOutpoint ${live.outpoint}\nPrincipal ${live.kas} sompi\nRemaining DAA ${wait > 0n ? wait : 0n}`,
    state && (voting ? `${['Commit', 'Reveal', 'Finalized'][state.phase]} · Committed ${state.committed.toString(2).replaceAll('0', '').length}/3 · Revealed ${state.revealed.toString(2).replaceAll('0', '').length}/3\nYES ${state.yes} / NO ${state.no}` : `Committed · ${state.digest}`),
    data.uncertain?.length && `Reconcile submission: ${data.uncertain.map(row => row.txid).join(', ')}`,
    !live && last && (ready ? `Closed · ${last.action}` : last.confirmation?.state ?? last.state),
  ].filter(Boolean).join('\n');
  $('source').textContent = data.source;
  $('roles').replaceChildren(...Object.entries(roles).map(([key, address]) => {
    const item = document.createElement('li');
    item.textContent = `${key} · ${address} · ${keys[key]}`;
    return item;
  }));
  const selected = $('return').value;
  $('return').replaceChildren(...Object.keys(roles).map(key => new Option(key, key, false, key === selected)));
  $('history').textContent = [...history, ...data.sweeps].map(row => [
    `${row.action ?? 'Return'} · ${row.txid} · ${row.confirmation?.state ?? row.state}`,
    `Inputs ${row.inputCount ?? '—'} · Outputs ${row.outputCount ?? '—'} · Mass ${row.mass ?? '—'} · Fee ${row.fee} sompi`,
    row.spent && `Spent ${row.spent}`, row.feeInput && `Fee input ${row.feeInput}`,
    row.previous && `Previous ${JSON.stringify(row.previous)}`,
    ...(row.created ?? []).map(item => `${item.outpoint} · ${item.kas} sompi · ${item.covenantId ?? item.address}${item.state ? '\n' + JSON.stringify(item.state) : ''}`),
  ].filter(Boolean).join('\n')).join('\n\n');
  const enabled = {
    generate: !keys, create: keys && !last, test: active, sweep: keys && !live && (!last || ready),
    reveal: active && (voting ? state.phase === 1 && !(state.revealed & bit) : wait <= 0n),
    cancel: active, commit: active && state?.phase === 0 && !(state.committed & bit),
    open: active && state?.phase === 0 && state.committed === 7,
    finalize: active && state?.phase === 1 && state.revealed === 7,
    close: active && state?.phase === 2, refund: active && state?.phase !== 2 && wait <= 0n,
  };
  for (const [id, available] of Object.entries(enabled)) if ($(id)) $(id).disabled = !available;
}
async function refresh() {
  const previous = data?.context;
  data = await api('status');
  if (data.context !== previous) loadOpening();
  render();
}

function on(id, handler) {
  if (!$(id)) return;
  $(id).onclick = async () => {
    const button = $(id);
    button.disabled = true;
    $('status').textContent = '';
    try {
      await handler();
    } catch (error) {
      $('status').textContent = error.message;
    } finally {
      button.disabled = false;
      if (data) render();
    }
  };
}
on('refresh', refresh);
on('random', () => {
  generatedSalt = randomSalt();
  $('salt').value = generatedSalt;
});
on('verify', async () => {
  const { message, salt } = privateFields();
  const hash = await digest(message, salt);
  const expected = onChainDigest();
  $('digest').textContent = expected ? `${hash}\n${expected === hash ? 'Matches the live commitment' : 'Does not match the live commitment'}` : hash;
});
on('export', async () => {
  const { message, salt } = privateFields();
  const hash = await digest(message, salt);
  $('backup').value = JSON.stringify({ key: openingKey(), message, salt, hash });
});
on('import', async () => {
  const { key, message, salt, hash } = JSON.parse($('backup').value);
  if (key !== openingKey() || await digest(message, salt) !== hash || (onChainDigest() && onChainDigest() !== '00'.repeat(32) && onChainDigest() !== hash)) {
    throw new Error('This opening does not match the selected participant and commitment.');
  }
  sessionStorage.setItem(key, JSON.stringify({ message, salt, hash }));
  $('backup').value = '';
  loadOpening();
});
on('forget', () => {
  sessionStorage.removeItem(openingKey());
  $('backup').value = '';
  loadOpening();
});
if (voting) $('member').onchange = () => { loadOpening(); render(); };

for (const action of ['generate', 'create', 'commit', 'open', 'reveal', 'cancel', 'finalize', 'close', 'refund', 'test', 'sweep']) {
  on(action, async () => {
    const body = { outpoint: data?.live?.outpoint, delay: $('delay').value, member: role(), role: $('return').value };
    if (action === 'commit' || (action === 'create' && !voting)) {
      const opening = storedOpening();
      const message = $('message').value;
      const entered = $('salt').value;
      const salt = opening ? entered : generatedSalt && generatedSalt === entered ? generatedSalt : randomSalt();
      const hash = await digest(message, salt);
      if (opening && opening.hash !== hash) throw new Error('Preserve the pending opening until its transaction is reconciled.');
      sessionStorage.setItem(openingKey(), JSON.stringify({ message, salt, hash }));
      $('salt').value = salt;
      body.digest = hash;
    }
    if (action === 'reveal') Object.assign(body, privateFields());
    if (action === 'test') {
      body.scenario = $('scenario').value;
      if (['duplicate', 'id'].includes(body.scenario)) body.digest = 'dc'.repeat(32);
      else if (body.scenario !== 'phase') Object.assign(body, privateFields());
    }
    const result = await api(action, body);
    if (result.txid) $('status').textContent = `${result.txid} · ${result.state}`;
    await refresh();
  });
}
refresh().catch(error => { $('status').textContent = error.message; });
