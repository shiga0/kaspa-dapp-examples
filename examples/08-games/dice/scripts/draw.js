const sample = document.body.dataset.draw;
const $ = id => document.getElementById('draw-' + id);
const phases = ['Registration', 'Commit', 'Reveal', 'Resolved'];
let data;
let busy = false;
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

async function api(action, body) {
  const response = await fetch('/api/devnet/' + sample + '/' + action, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Request failed.');
  return result;
}

function key(member) {
  return [sample, data.live.state.id, data.keys[member]].join('/');
}

async function opening(member) {
  const keyName = key(member);
  const saved = sessionStorage.getItem(keyName);
  if (saved) return JSON.parse(saved);
  const uniformBound = 256 - 256 % data.faces;
  const draw = new Uint8Array(1);
  do { crypto.getRandomValues(draw); } while (draw[0] >= uniformBound);
  const share = hex([draw[0] % data.faces]);
  const salt = hex(crypto.getRandomValues(new Uint8Array(32)));
  const preimage = data.domain + data.live.state.id + data.keys[member] + share + salt;
  const bytes = Uint8Array.from(preimage.match(/../g), value => parseInt(value, 16));
  const digest = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
  const result = { share, salt, digest };
  sessionStorage.setItem(keyName, JSON.stringify(result));
  return result;
}

function render() {
  if (!data) return;
  const { live, keys, roles, history, sweeps, uncertain, members } = data;
  const last = history.at(-1);
  const ready = !busy && !uncertain.length && (!last || last.confirmation?.state === 'accepted');
  const state = live?.state;
  const completed = state?.phase === 3 ? state : last?.action === 'close' ? last.previous : null;
  const remaining = state ? BigInt(live.readyDaa) - BigInt(data.daa) : 0n;
  for (const [list, names] of [['member', members], ['role', Object.keys(roles)]]) {
    const selected = $(list).value;
    $(list).replaceChildren(...names.map(name => new Option(name, name, false, name === selected)));
  }
  const member = $('member').value;
  const bit = 2 ** members.indexOf(member);
  $('state').textContent = [
    `Current DAA ${data.daa}`, state && `${phases[state.phase]} · Round ${state.id}`,
    live && `Covenant ID ${live.covenantId}\nOutpoint ${live.outpoint}\nPrincipal ${live.kas} sompi · Script ${live.bytes} bytes`,
    state && `Refund delay remaining ${remaining > 0n ? remaining : 0n} DAA`,
    ...(state ? members.map((name, i) => {
      const flag = 2 ** i;
      return `${name}${sample === 'lottery' ? ' · Ticket ' + (i + 1) : ''} · ${state.registered & flag ? 'Registered' : 'Unregistered'} · ${state.committed & flag ? 'Committed' : 'Awaiting commitment'} · ${state.revealed & flag ? 'Revealed' : 'Unopened'}`;
    }) : []),
    completed && `${sample === 'lottery' ? 'Winning ticket' : 'Die result'} ${completed.total + 1} · ${last.confirmation?.state ?? last.state}`,
    uncertain.length && `Reconcile TXIDs ${uncertain.map(row => row.txid).join(', ')}`,
  ].filter(Boolean).join('\n');
  $('roles').replaceChildren(...Object.entries(roles).map(([name, address]) => {
    const item = document.createElement('li');
    item.textContent = `${name} · ${address} · ${keys[name]}`;
    return item;
  }));
  $('history').textContent = [...history, ...sweeps].map(row => [
    `${row.action ?? 'Return'} · ${row.txid} · ${row.confirmation?.state ?? row.state}`,
    `Inputs ${row.inputCount ?? '—'} · Outputs ${row.outputCount ?? '—'} · Mass ${row.mass ?? '—'} · Fee ${row.fee} sompi`,
    row.spent && `Spent ${row.spent}`, row.feeInput && `Fee input ${row.feeInput}`,
    row.previous && `Previous ${JSON.stringify(row.previous)}`,
    ...(row.created ?? []).map(item => `${item.outpoint} · ${item.kas} sompi · ${item.covenantId ?? item.address}${item.state ? '\n' + JSON.stringify(item.state) : ''}`),
  ].filter(Boolean).join('\n')).join('\n\n');
  $('source').textContent = data.source;
  const enabled = {
    generate: ready && !keys, create: ready && keys && !state, register: ready && state?.phase === 0 && !(state.registered & bit),
    seal: ready && state?.phase === 0 && state.registered === 7, commit: ready && state?.phase === 1 && !(state.committed & bit),
    open: ready && state?.phase === 1 && state.committed === state.registered,
    reveal: ready && state?.phase === 2 && !(state.revealed & bit),
    resolve: ready && state?.phase === 2 && state.revealed === state.registered, close: ready && state?.phase === 3,
    refund: ready && state && state.phase !== 3 && remaining <= 0n, sweep: ready && keys && !state, refresh: !busy,
  };
  for (const [id, available] of Object.entries(enabled)) if ($(id)) $(id).disabled = !available;
}

async function perform(action) {
  if (busy) return;
  busy = true;
  $('status').textContent = '';
  render();
  try {
    if (action !== 'status') {
      const member = $('member').value;
      const body = { outpoint: data?.live?.outpoint, delay: $('delay').value, role: $('role').value, member };
      if (action === 'commit') body.digest = (await opening(member)).digest;
      if (action === 'reveal') {
        const saved = sessionStorage.getItem(key(member));
        if (!saved) throw new Error('The opening is missing from this tab. Recover the principal after the refund delay.');
        const { share, salt } = JSON.parse(saved);
        Object.assign(body, { share, salt });
      }
      const result = await api(action, body);
      if (result.txid) $('status').textContent = `${result.txid} · ${result.state}`;
    }
    data = await api('status');
  } catch (error) {
    $('status').textContent = error.message;
  } finally {
    busy = false;
    render();
  }
}
for (const id of ['generate', 'create', 'register', 'seal', 'commit', 'open', 'reveal', 'resolve', 'close', 'refund', 'sweep']) {
  if ($(id)) $(id).onclick = () => perform(id);
}
$('refresh').onclick = () => perform('status');
$('member').onchange = render;
perform('status');
