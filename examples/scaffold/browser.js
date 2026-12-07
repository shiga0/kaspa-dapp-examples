const $ = id => document.getElementById(id);
const prefix = '/api/devnet/scaffold/';
let data;
let running = false;
let artifact;
const pretty = value => JSON.stringify(value, null, 2);
const template = () => $('template').value;
const current = () => data?.active.find(row => row.template === template());

async function api(action, body) {
  const response = await fetch(prefix + action, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Scaffold request failed.');
  return result;
}

function describe(row) {
  return pretty({
    operation: row.action, txid: row.txid, status: row.confirmation?.state ?? (row.id ? row.signed ? 'signed' : 'unsigned' : row.state),
    covenant: row.created?.[0]?.covenantId ?? current()?.covenantId, genesis: row.created?.[0]?.genesisOutpoint,
    fingerprint: row.fingerprint, inputs: row.inputs, outputs: row.outputs, previous: row.previous,
    successor: row.created?.[0]?.state, feeSompi: row.fee, mass: row.mass, sequence: row.sequence, computeBudget: row.computeBudget,
  });
}

function render() {
  if (!data) return;
  const { node, indexed, ledger, draft, history, sweeps, templates } = data;
  const spec = templates[template()];
  const instance = current();
  const counter = template() === 'counter';
  const pending = history.at(-1);
  const ready = Boolean(ledger && !running && (!pending || pending.confirmation?.state === 'accepted'));
  $('node').textContent = `${node.network} · ${node.version} · ${node.synced ? 'synced' : 'syncing'} · DAA ${node.daa}`;
  $('indexer').textContent = indexed.state === 'verified' ? 'Verified via REST and wRPC' : 'Unavailable or mismatched';
  $('wallet-status').textContent = ledger ? `${ledger.address} · ${ledger.spendable} spendable sompi · ${ledger.utxoCount} UTXOs` : 'Create a development wallet';
  $('setup').hidden = Boolean(ledger && BigInt(ledger.spendable) > 300_000_000n);
  $('faucet').href = ledger ? '/faucet?address=' + encodeURIComponent(ledger.address) : '/faucet';
  $('source').textContent = spec.source;
  const compiled = artifact?.template === template() ? artifact.result : null;
  $('abi').textContent = pretty({ constructor: spec.constructor, entrypoints: compiled?.abi ?? spec.entrypoints,
    ...compiled && { runtimeState: compiled.state } });
  $('artifact').textContent = compiled ? pretty({ sdk: compiled.sdkVersion, compiler: compiled.compilerVersion,
    templateHash: compiled.templateHash, bytes: compiled.bytes, bytecode: compiled.bytecode }) : '';
  $('instance').textContent = instance ? [
    instance.live ? 'Live' : 'Missing or changed', `Covenant ${instance.covenantId}`, `Genesis ${instance.genesisOutpoint}`,
    `Current ${instance.outpoint}`, `${instance.kas} sompi · Script ${instance.bytes} bytes · Template ${instance.templateHash}`,
    pretty(instance.state), instance.readyDaa && `Close eligible at DAA ${instance.readyDaa}`,
  ].filter(Boolean).join(' · ') : 'No active instance';
  $('preview').textContent = draft ? describe(draft) : 'Prepare a transaction to inspect inputs, outputs and fees.';
  $('history').replaceChildren(...[...history, ...sweeps].reverse().map(row => {
    const detail = document.createElement('details');
    const summary = document.createElement('summary');
    const pre = document.createElement('pre');
    summary.textContent = `${row.template ?? 'Faucet'} · ${row.action ?? 'Return'} · ${row.confirmation?.state ?? row.state} · ${row.txid}`;
    pre.textContent = describe(row);
    detail.append(summary, pre);
    return detail;
  }));
  const enabled = { compile: ready, genesis: ready && !instance, increment: ready && counter && instance?.live,
    close: ready && instance?.live && (!instance.readyDaa || BigInt(node.daa) >= BigInt(instance.readyDaa)),
    test: ready && counter && instance?.live, sweep: ready && !data.active.length && !draft && BigInt(ledger.spendable) > 0n,
    sign: ready && draft && !draft.signed, submit: ready && draft?.signed, discard: Boolean(draft) && !running, refresh: !running };
  for (const [id, can] of Object.entries(enabled)) $(id).disabled = !can;
  $('delta').disabled = !counter;
}

async function perform(action, extra) {
  if (running) return;
  running = true;
  $('status').textContent = '';
  render();
  try {
    if (action !== 'status') {
      const result = await api(action, { template: template(), outpoint: current()?.outpoint,
        id: data.draft?.id, txid: data.draft?.txid, ...extra });
      if (action === 'compile') artifact = { template: template(), result };
      if (action === 'test') $('test-result').textContent = pretty(result);
      if (action === 'submit' || action === 'sweep') $('status').textContent = `${result.txid} · ${result.state}`;
    }
    data = await api('status');
  } catch (error) {
    $('status').textContent = action === 'status' ? `${error.message} Check Devnet wRPC and the local application.` : error.message;
  } finally {
    running = false;
    $('refresh').disabled = false;
    render();
  }
}
$('template').onchange = () => {
  $('parameter-label').firstChild.textContent = template() === 'counter' ? 'Initial count ' : 'Delay (DAA) ';
  $('parameter').value = template() === 'counter' ? '0' : '300';
  render();
};
$('refresh').onclick = () => perform('status');
$('compile').onclick = () => perform('compile', { value: $('parameter').value });
for (const operation of ['genesis', 'increment', 'close']) {
  $(operation).onclick = () => perform('preview', { operation, value: $(operation === 'increment' ? 'delta' : 'parameter').value });
}
for (const action of ['sign', 'submit', 'discard', 'sweep']) $(action).onclick = () => perform(action);
$('test').onclick = () => perform('test', { scenario: $('scenario').value });
perform('status');
