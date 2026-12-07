const $ = id => document.getElementById('game-' + id);
const outcomes = ['Active', 'X won', 'O won', 'Draw'];
const marks = ['·', 'X', 'O'];
let data;
let busy = false;

async function api(action, body) {
  const response = await fetch('/api/devnet/tic-tac-toe/' + action, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Request failed.');
  return result;
}

const cells = Array.from({ length: 9 }, (_, cell) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.disabled = true;
  button.textContent = '·';
  button.onclick = () => perform('move', { cell: String(cell) });
  return button;
});
$('board').replaceChildren(...cells);

function render() {
  if (!data) return;
  const { live, keys, roles, history, sweeps, uncertain } = data;
  const last = history.at(-1);
  const ready = !busy && !uncertain.length && (!last || last.confirmation?.state === 'accepted');
  const state = live?.state;
  const active = ready && state?.result === 0;
  const remaining = state ? BigInt(live.readyDaa) - BigInt(data.daa) : 0n;
  const result = state ? outcomes[state.result] : last ? last.confirmation?.state === 'accepted' ? last.action : last.confirmation?.state ?? last.state : '';
  $('turn').textContent = state ? `${result} · ${state.moves} moves${state.result ? '' : ' · Turn ' + marks[state.turn]}` : result;
  cells.forEach((button, cell) => {
    const mark = state ? Math.floor(state.board / 3 ** cell) % 3 : 0;
    button.textContent = marks[mark];
    button.setAttribute('aria-label', `Row ${Math.floor(cell / 3) + 1}, column ${cell % 3 + 1}, ${mark ? marks[mark] : 'empty'}`);
    button.disabled = !active || mark !== 0;
  });
  $('state').textContent = [
    `Current DAA ${data.daa}`,
    live && `Game ID ${state.id}\nCovenant ID ${live.covenantId}\nOutpoint ${live.outpoint}\nPrincipal ${live.kas} sompi\nScript ${live.bytes} bytes`,
    live && `Timeout eligible at DAA ${live.readyDaa} · ${remaining > 0n ? remaining : 0n} remaining`,
    uncertain.length && `Reconcile TXIDs ${uncertain.map(row => row.txid).join(', ')}`,
  ].filter(Boolean).join('\n');
  $('roles').replaceChildren(...Object.entries(roles).map(([name, address]) => {
    const item = document.createElement('li');
    item.textContent = `${name} · ${address} · ${keys[name]}`;
    return item;
  }));
  const selected = $('role').value;
  $('role').replaceChildren(...Object.keys(roles).map(name => new Option(name, name, false, name === selected)));
  $('history').textContent = [...history, ...sweeps].map(row => [
    `${row.action ?? 'Return'} · ${row.txid} · ${row.confirmation?.state ?? row.state}`,
    row.gameId && `Game ID ${row.gameId}`,
    `Inputs ${row.inputCount ?? '—'} · Outputs ${row.outputCount ?? '—'} · Mass ${row.mass ?? '—'} · Fee ${row.fee} sompi`,
    row.computeBudget && `Compute budget per input ${row.computeBudget}`, row.spent && `Spent ${row.spent}`,
    row.feeInput && `Fee input ${row.feeInput}`, row.previous && `Previous ${JSON.stringify(row.previous)}`,
    ...(row.created ?? []).map(item => `${item.outpoint} · ${item.kas} sompi · ${item.covenantId ?? item.address}${item.state ? '\n' + JSON.stringify(item.state) : ''}`),
  ].filter(Boolean).join('\n')).join('\n\n');
  $('source').textContent = data.source;
  const enabled = {
    generate: ready && !keys, create: ready && keys && !live, close: ready && state?.result > 0,
    timeout: active && remaining <= 0n, cancel: active && $('x').checked && $('o').checked,
    sweep: ready && keys && !live, refresh: !busy,
  };
  for (const [id, available] of Object.entries(enabled)) $(id).disabled = !available;
}

async function perform(action, extras = {}) {
  if (busy) return;
  busy = true;
  $('status').textContent = '';
  render();
  try {
    const result = action === 'status' ? null : await api(action, {
      outpoint: data?.live?.outpoint, delay: $('delay').value, role: $('role').value, x: $('x').checked, o: $('o').checked, ...extras,
    });
    if (result?.txid) {
      $('status').textContent = `${result.txid} · ${result.state}`;
      $('x').checked = false;
      $('o').checked = false;
    }
    data = await api('status');
  } catch (error) {
    $('status').textContent = error.message;
  } finally {
    busy = false;
    render();
  }
}
for (const action of ['generate', 'create', 'cancel', 'timeout', 'close', 'sweep']) $(action).onclick = () => perform(action);
$('refresh').onclick = () => perform('status');
$('x').onchange = render;
$('o').onchange = render;
perform('status');
