const $ = id => document.getElementById('market-' + id);
const choices = ['—', 'NO', 'YES'];
let data;
let busy = false;

async function api(action, body) {
  const response = await fetch('/api/devnet/prediction-market/' + action, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Request failed.');
  return result;
}

function render() {
  if (!data) return;
  const { keys, roles, feed, live, history, oracleHistory, sweeps } = data;
  const last = history.at(-1);
  const oracleLast = oracleHistory.at(-1);
  const ready = !busy && (!last || last.confirmation?.state === 'accepted') &&
    (!oracleLast || oracleLast.confirmation?.state === 'accepted');
  const state = live?.state;
  const result = state?.outcome ? state.outcome : last?.action === 'recover' ? last.previous?.outcome : 0;
  $('feed').textContent = feed
    ? `Oracle ID ${feed.covenantId}\nIdentity ${data.identity}\n${data.pair} · Scale ${data.scale} · Round ${feed.round} · Price ${feed.price}\nOutpoint ${feed.outpoint}`
    : 'No live Oracle';
  $('state').textContent = [
    `Target round ${data.targetRound} · Threshold ${data.target} · Current DAA ${data.daa}`,
    state && `${['Open', 'Sealed', 'Resolved'][state.phase]} · Alice ${choices[state.choices[0]]} · Bob ${choices[state.choices[1]]}`,
    result > 0 && `Outcome ${choices[result]}`,
    state && `Market ${state.id}\nCovenant ID ${live.covenantId}\nOutpoint ${live.outpoint}\nPrincipal ${live.kas} sompi`,
    state && state.phase !== 2 && `Unresolved refund eligible at DAA ${live.readyDaa}`,
  ].filter(Boolean).join('\n');
  $('roles').replaceChildren(...Object.entries(roles).map(([name, address]) => {
    const item = document.createElement('li');
    item.textContent = `${name} · ${address} · ${keys[name]}`;
    return item;
  }));
  const selected = $('role').value;
  $('role').replaceChildren(...Object.keys(roles).map(name => new Option(name, name, false, name === selected)));
  const rows = new Map([...oracleHistory, ...history, ...sweeps].map(row => [row.txid, row]));
  $('history').textContent = [...rows.values()].map(row => [
    `${row.action ?? 'Return'} · ${row.txid} · ${row.confirmation?.state ?? row.state}`,
    `Inputs ${row.inputCount ?? '—'} · Outputs ${row.outputCount ?? '—'} · Mass ${row.mass ?? '—'} · Fee ${row.fee} sompi`,
    row.spent?.length && `Spent ${row.spent}`, row.previous && `Previous ${JSON.stringify(row.previous)}`,
    ...((row.created ?? []).map(item => `${item.outpoint} · ${item.kas} sompi · ${item.covenantId ?? item.address}${item.state ? '\n' + JSON.stringify(item.state) : ''}`)),
  ].filter(Boolean).join('\n')).join('\n\n');
  $('source').textContent = data.source;
  const member = $('member').value === 'alice' ? 0 : 1;
  const enabled = {
    generate: ready && !keys, feedinitialize: ready && keys && !oracleLast, create: ready && feed && !state && feed.round < data.targetRound,
    predict: ready && state?.phase === 0 && !state.choices[member],
    seal: ready && state?.phase === 0 && state.choices.every(Boolean) && feed?.round < data.targetRound,
    feedpublish: ready && state?.phase === 1 && feed && feed.round < data.targetRound,
    resolve: ready && state?.phase === 1 && feed?.round === data.targetRound,
    recover: ready && state && (state.phase === 2 || BigInt(data.daa) >= BigInt(live.readyDaa)),
    feedclose: ready && !state && feed, sweep: ready && keys && !state && !feed, refresh: !busy,
  };
  for (const [id, available] of Object.entries(enabled)) $(id).disabled = !available;
}

async function perform(action) {
  if (busy) return;
  busy = true;
  render();
  $('status').textContent = '';
  try {
    if (action !== 'status') {
      const result = await api(action, {
        outpoint: action.startsWith('feed') ? data?.feed?.outpoint : data?.live?.outpoint,
        price: $('price').value, approvals: ['a', 'b'], member: $('member').value, choice: $('choice').value, role: $('role').value,
      });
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
for (const action of ['generate', 'feedinitialize', 'create', 'predict', 'seal', 'feedpublish', 'resolve', 'recover', 'feedclose', 'sweep']) {
  $(action).onclick = () => perform(action);
}
$('refresh').onclick = () => perform('status');
$('member').onchange = render;
perform('status');
