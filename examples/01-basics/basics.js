const $ = id => document.getElementById(id);
const status = $('status');

function kas(value) {
  const amount = BigInt(value);
  const fraction = String(amount % 100_000_000n).padStart(8, '0').replace(/0+$/, '');
  return `${amount / 100_000_000n}${fraction ? '.' + fraction : ''} KAS`;
}

async function api(path, body) {
  const options = { signal: AbortSignal.timeout(12_000) };
  if (body !== undefined) {
    Object.assign(options, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  }
  const response = await fetch('/api/devnet/' + path, options);
  const result = await response.json();
  if (!response.ok) {
    if (result.lastTransfer && $('txid')) $('txid').value = result.lastTransfer.txid;
    if (result.lastTransfer && $('faucet-form')) {
      window.dispatchEvent(new CustomEvent('faucet-submission', { detail: result.lastTransfer }));
    }
    throw new Error(result.error);
  }
  return result;
}

async function perform(event, operation) {
  event?.preventDefault();
  const control = event?.submitter ?? event?.currentTarget;
  if (control) control.disabled = true;
  status.textContent = '';
  try {
    await operation();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    if (control) control.disabled = control.dataset.available === 'false';
  }
}

const lookup = (address, page = 1) => api('account?' + new URLSearchParams({ address, page }));

function showWallet(wallet) {
  $('generate').hidden = Boolean(wallet);
  $('wallet').hidden = !wallet;
  if (!wallet) return;
  $('address').textContent = wallet.address;
  $('request-funds').href = '/faucet?' + new URLSearchParams({ address: wallet.address });
  $('copy-address').onclick = event => perform(event, async () => {
    await navigator.clipboard.writeText(wallet.address);
    status.textContent = 'Address copied.';
  });
  $('refresh-account').onclick = event => perform(event, async () => {
    const data = await lookup(wallet.address);
    $('funds').textContent = `${kas(data.spendable)} spendable · ${kas(data.total)} total · ${data.utxoCount} UTXOs`;
  });
}

function showAccount(data, wallet) {
  for (const [id, value] of Object.entries({
    total: kas(data.total), spendable: kas(data.spendable), count: data.utxoCount, score: data.virtualDaaScore,
  })) $(id).textContent = value;
  $('account-summary').hidden = false;
  if (!$('utxos')) return;
  const rows = data.utxos.map(utxo => {
    const row = document.createElement('tr');
    const state = utxo.covenantId ? `Covenant ${utxo.covenantId}`
      : utxo.spendable ? 'Spendable' : `Coinbase · ${utxo.remaining} DAA remaining`;
    for (const value of [utxo.outpoint, kas(utxo.amount), utxo.blockDaaScore, state]) {
      row.insertCell().textContent = value;
    }
    const action = row.insertCell();
    if (wallet?.address === data.address && utxo.spendable) {
      const link = document.createElement('a');
      link.href = '/transfer?' + new URLSearchParams({ input: utxo.outpoint });
      link.textContent = 'Use input';
      action.append(link);
    }
    return row;
  });
  $('utxos').replaceChildren(...rows);
  $('page-number').textContent = `Page ${data.page} of ${data.pages}`;
  $('previous-page').disabled = data.page === 1;
  $('next-page').disabled = data.page === data.pages;
  async function changePage(next) {
    try {
      const updated = await lookup(data.address, next);
      showAccount(updated, wallet);
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message;
    }
  }
  $('previous-page').onclick = () => changePage(data.page - 1);
  $('next-page').onclick = () => changePage(data.page + 1);
  $('utxo-list').hidden = false;
}

let draft;
function showDraft(value) {
  draft = value;
  $('draft').hidden = !draft;
  $('submit').disabled = !draft?.signed;
  if (!draft) return;
  $('preview-address').textContent = draft.to;
  $('preview-amount').textContent = kas(draft.amount);
  $('preview-fee').textContent = kas(draft.fee);
  $('preview-change').textContent = kas(draft.change);
  $('preview-inputs').textContent = draft.inputs.join('\n');
  $('sign').hidden = draft.signed;
}

function acceptanceText(result) {
  if (result.state === 'accepted') return `Accepted in virtual chain block ${result.block}`;
  if (result.state === 'indexer-unavailable') return 'Acceptance lookup unavailable. Check the REST indexer and try again.';
  return 'Acceptance has not been observed. Check again after the next blocks are indexed.';
}

async function initializeFaucet(wallet) {
  const recipient = new URLSearchParams(location.search).get('address');
  $('faucet-recipient').value = recipient ?? wallet?.address ?? '';
  async function refresh() {
    const faucet = await api('faucet');
    $('faucet-address').textContent = faucet.address;
    $('faucet-spendable').textContent = kas(faucet.spendable);
    $('faucet-total').textContent = kas(faucet.total);
    return faucet;
  }
  const faucet = await refresh();
  $('faucet-amount').value = faucet.defaultAmount;
  $('faucet-maximum').textContent = `Maximum per request: ${faucet.maxAmount} KAS`;
  $('request-kas').disabled = false;
  let txid;
  function showTransaction(result) {
    txid = result.txid;
    $('faucet-result').hidden = false;
    $('faucet-txid').textContent = txid;
    $('faucet-acceptance').textContent = result.state === 'submitted'
      ? 'Submitted. Waiting for acceptance.' : 'Submission outcome is unknown. Check acceptance before retrying.';
  }
  $('faucet-form').onsubmit = event => perform(event, async () => {
    const result = await api('faucet', {
      destination: $('faucet-recipient').value.trim(), amount: $('faucet-amount').value.trim(),
    });
    showTransaction(result);
  });
  window.addEventListener('faucet-submission', event => showTransaction(event.detail));
  $('faucet-check').onclick = event => perform(event, async () => {
    const result = await api('acceptance?' + new URLSearchParams({ txid }));
    $('faucet-acceptance').textContent = acceptanceText(result);
    await refresh();
  });
}

async function initializeCounter(wallet) {
  let displayedOutpoint;
  function showHistory(history) {
    $('counter-history-section').hidden = history.length === 0;
    const entries = history.toReversed().map(step => {
      const item = document.createElement('article');
      const heading = document.createElement('h3');
      heading.textContent = step.before ? `Count ${step.before.count} → ${step.after.count}` : 'Genesis · count 0';
      item.append(heading);
      for (const label of [
        `Transaction ID: ${step.txid}`,
        `Previous UTXO: ${step.spent} · ${kas(step.inputAmount)}`,
        `New Counter UTXO: ${step.after.outpoint} · ${kas(step.after.amount)}`,
        ...(BigInt(step.change) > 0n ? [`New change UTXO: ${step.txid}:1 · ${kas(step.change)}`] : []),
        `Covenant ID: ${step.after.covenantId}`,
        `Fee: ${kas(step.fee)} · SilverScript: ${step.local}`,
      ]) {
        const line = document.createElement('p');
        line.className = 'hashes';
        line.textContent = label;
        item.append(line);
      }
      return item;
    });
    $('counter-history').replaceChildren(...entries);
  }

  async function refresh() {
    const data = await api('counter/status');
    $('counter-source').textContent = data.source;
    const current = data.current;
    displayedOutpoint = current?.outpoint;
    $('counter-current').hidden = !current;
    for (const [id, available] of [
      ['counter-create', Boolean(wallet && !current)],
      ['counter-add', Boolean(current?.unspent)],
      ['counter-check', Boolean(current?.unspent)],
    ]) {
      $(id).dataset.available = String(available);
      $(id).disabled = !available;
    }
    $('counter-status-source').textContent = current
      ? acceptanceText(current.confirmation) + (current.unspent === false ? ' The recorded UTXO is spent.' : '')
      : wallet ? 'Create the initial Counter from a funded Devnet input.' : 'Create and fund a wallet first.';
    if (current) {
      $('counter-value').textContent = current.count;
      $('counter-amount').textContent = kas(current.amount);
      $('counter-outpoint').textContent = current.outpoint;
      $('counter-id').textContent = current.covenantId;
      $('counter-address').textContent = current.address;
    }
    showHistory(data.history);
  }

  $('counter-compile').onclick = event => perform(event, async () => {
    const artifact = await api('counter/compile');
    $('counter-artifact').textContent = `${artifact.bytes} bytes · ${artifact.address}\n${artifact.bytecode}`;
  });
  $('counter-refresh').onclick = event => perform(event, refresh);
  $('counter-create').onclick = event => perform(event, async () => {
    await api('counter/create', {});
    await refresh();
    status.textContent = 'Genesis submitted.';
  });
  $('counter-add').onclick = event => perform(event, async () => {
    await api('counter/add', { outpoint: displayedOutpoint });
    await refresh();
    status.textContent = 'Update submitted.';
  });
  $('counter-check').onclick = event => perform(event, async () => {
    const result = await api('counter/check', {});
    status.textContent = result.valid ? 'Unexpected validation result.'
      : `SilverScript rejected ${result.before} → ${result.proposed} locally.`;
  });
  await refresh();
}

async function initializeVoting(wallet) {
  let current;
  let acting = false;
  let hasFunding = false;
  $('voting-wallet').textContent = wallet ? 'Wallet connected' : 'Wallet not connected';

  function controls() {
    const canVote = Boolean(current?.unspent);
    for (const [id, available] of [
      ['voting-create', Boolean(wallet && hasFunding && !current)], ['vote-yes', canVote],
      ['vote-no', canVote], ['voting-check', canVote],
    ]) {
      $(id).dataset.available = String(available && !acting);
      $(id).disabled = !available || acting;
    }
  }

  const describe = ({ yes, no }) => `YES ${yes} / NO ${no}`;
  async function refresh() {
    const { source, history, current: updated } = await api('voting/status');
    $('voting-source').textContent = source;
    current = updated;
    const confirmed = current?.confirmation.state === 'accepted' && current.unspent;
    $('voting-current').hidden = !current;
    const setup = $('voting-setup-link');
    $('voting-next-step').hidden = true;
    if (current) {
      $('voting-state').textContent = current.unspent
        ? acceptanceText(current.confirmation) + ' You can vote now.'
        : current.unspent === false
          ? 'The recorded output is spent or unavailable.'
          : acceptanceText(current.confirmation) + ' Select Refresh before voting again.';
    } else if (!wallet) {
      $('voting-state').textContent = 'Create a Devnet wallet, then get test KAS to set up voting.';
      setup.href = '/wallet';
      setup.textContent = 'Open Wallet';
      $('voting-next-step').hidden = false;
    } else {
      const account = await lookup(wallet.address);
      hasFunding = BigInt(account.spendable) > 100_000_000n;
      $('voting-state').textContent = hasFunding
        ? 'Select Create Voting, then Refresh until the initial state is accepted.'
        : 'Get test KAS first. Creating a voting state locks 1 KAS plus a transaction fee.';
      setup.href = '/faucet?' + new URLSearchParams({ address: wallet.address });
      setup.textContent = 'Get test KAS from Faucet';
      $('voting-next-step').hidden = hasFunding;
    }
    if (current) {
      $('voting-yes').textContent = confirmed ? current.yes : '—';
      $('voting-no').textContent = confirmed ? current.no : '—';
      $('voting-total').textContent = confirmed ? current.yes + current.no : '—';
      $('voting-amount').textContent = confirmed ? kas(current.amount) : '—';
      $('voting-outpoint').textContent = current.outpoint;
      $('voting-id').textContent = current.covenantId;
    }
    $('voting-transactions').hidden = history.length === 0;
    $('voting-sequence').textContent = history.filter(step => step.choice).map(step =>
      step.choice.toUpperCase() + (step.txid === current?.confirmation.txid && current.confirmation.state !== 'accepted' ? ' (unconfirmed)' : '')).join(' → ');
    $('voting-history').replaceChildren(...history.toReversed().map(step => {
      const article = document.createElement('article');
      const heading = document.createElement('h3');
      heading.textContent = step.before ? `${describe(step.before)} → ${describe(step.after)}` : 'Genesis · YES 0 / NO 0';
      article.append(heading);
      for (const label of [
        `TXID: ${step.txid}`, `Input: ${step.spent} · ${kas(step.inputAmount)}`,
        `State output: ${step.after.outpoint} · ${kas(step.after.amount)}`,
        ...(BigInt(step.change) > 0n ? [`Change output: ${step.txid}:1 · ${kas(step.change)}`] : []),
        `Covenant ID: ${step.after.covenantId}`, `Fee: ${kas(step.fee)}`,
        step.txid === current?.confirmation.txid ? acceptanceText(current.confirmation)
          : step.observedAcceptance ? `Previously observed: ${acceptanceText(step.observedAcceptance)}`
            : 'Acceptance not recorded in this session.',
      ]) {
        const line = document.createElement('p');
        line.className = 'hashes';
        line.textContent = label;
        article.append(line);
      }
      return article;
    }));
    controls();
  }

  async function mutate(path, body) {
    acting = true;
    controls();
    try {
      await api('voting/' + path, body);
      await refresh();
    } finally {
      acting = false;
      controls();
    }
  }
  $('voting-create').onclick = event => perform(event, () => mutate('create', {}));
  for (const choice of ['yes', 'no']) {
    $('vote-' + choice).onclick = event => perform(event,
      () => mutate('vote', { choice, outpoint: current.outpoint }));
  }
  $('voting-refresh').onclick = event => perform(event, refresh);
  $('voting-compile').onclick = event => perform(event, async () => {
    const artifact = await api('voting/compile');
    $('voting-artifact').textContent = `${artifact.bytes} bytes · ${artifact.address}\n${artifact.bytecode}`;
  });
  $('voting-check').onclick = event => perform(event, async () => {
    $('voting-check-result').textContent = '';
    const result = await api('voting/check', {});
    $('voting-check-result').textContent = `${describe(result.before)} → ${describe(result.proposed)}: `
      + (result.valid ? 'unexpectedly accepted' : 'rejected by SilverScript locally');
  });
  await refresh();
}

async function initializeTimelock(wallet) {
  let lock;
  let busy = false;
  const setup = $('timelock-setup');
  if (wallet) {
    setup.href = '/faucet?' + new URLSearchParams({ address: wallet.address });
    setup.textContent = 'Get Devnet test KAS from Faucet';
  }

  function controls() {
    for (const [id, enabled] of [
      ['timelock-create', Boolean(wallet && !lock)],
      ['timelock-compile', Boolean(wallet && !lock)],
      ['timelock-test', Boolean(lock?.unspent && !lock?.recovery)],
      ['timelock-unlock', Boolean(lock?.ready)],
      ['timelock-refresh', true],
    ]) {
      $(id).dataset.available = String(enabled && !busy);
      $(id).disabled = !enabled || busy;
    }
  }

  function showArtifact(artifact) {
    $('timelock-artifact').textContent =
      `Target DAA ${artifact.unlockDaa} · ${artifact.bytecode.length / 2} bytes\n${artifact.address}\n${artifact.bytecode}`;
  }

  function renderHistory() {
    $('timelock-history-section').hidden = !lock;
    if (!lock) return;
    $('timelock-history').replaceChildren(...[
      ['Lock', lock.funding, lock.outpoint, lock.amount],
      ...(lock.recovery ? [['Recovery', lock.recovery, lock.recovery.outpoint, lock.recovery.amount]] : []),
    ].map(([label, tx, outpoint, amount]) => {
      const article = document.createElement('article');
      const heading = document.createElement('h3');
      heading.textContent = label;
      article.append(heading);
      for (const text of [
        `TXID: ${tx.txid}`, `Output: ${outpoint} · ${kas(amount)}`, `Fee: ${kas(tx.fee)}`,
        ...(tx.spent ? [`Consumed input: ${tx.spent}`] : []), acceptanceText(tx.confirmation),
      ]) {
        const line = document.createElement('p');
        line.className = 'hashes';
        line.textContent = text;
        article.append(line);
      }
      return article;
    }));
  }

  async function refresh() {
    const data = await api('timelock/status');
    lock = data.lock;
    for (const [id, value] of Object.entries({
      'timelock-owner': data.owner, 'timelock-daa': data.daa, 'timelock-target': lock?.unlockDaa,
      'timelock-remaining': lock?.remaining, 'timelock-locked': lock && kas(lock.amount),
      'timelock-outpoint': lock?.outpoint,
    })) $(id).textContent = value ?? '—';
    let state = wallet ? 'Create a lock from your funded wallet.' : 'Create and fund a wallet first.';
    if (lock) {
      showArtifact(lock);
      if (lock.recovery) state = acceptanceText(lock.recovery.confirmation);
      else if (lock.funding.confirmation.state !== 'accepted') state = acceptanceText(lock.funding.confirmation);
      else if (!lock.unspent) state = 'The recorded UTXO is spent or unavailable.';
      else state = lock.ready ? 'Ready to unlock.' : 'Locked. Refresh as the DAA score advances.';
    }
    $('timelock-state').textContent = state;
    $('timelock-source').textContent = data.source;
    renderHistory();
    controls();
  }

  async function mutate(path, body) {
    busy = true;
    controls();
    try {
      return await api('timelock/' + path, body);
    } finally {
      busy = false;
      controls();
    }
  }

  $('timelock-form').onsubmit = event => perform(event, async () => {
    await mutate('create', { amount: $('timelock-amount').value.trim(), delay: $('timelock-delay').value });
    await refresh();
  });
  $('timelock-compile').onclick = event => perform(event, async () => {
    showArtifact(await api('timelock/compile', { delay: $('timelock-delay').value }));
    status.textContent = 'Preview compiled. Creating a lock recalculates the target from the current DAA score.';
  });
  $('timelock-refresh').onclick = event => perform(event, refresh);
  $('timelock-test').onclick = event => perform(event, async () => {
    const result = await mutate('test', { outpoint: lock.outpoint });
    $('timelock-test-results').textContent =
      `Local script simulation: ${result.local.detail}\nDevnet node: ${result.reason}\nRejected TXID: ${result.txid}`;
  });
  $('timelock-unlock').onclick = event => perform(event, async () => {
    await mutate('unlock', { outpoint: lock.outpoint });
    await refresh();
  });
  await refresh();
}

async function initializeMultisig(wallet) {
  let data;
  let busy = false;
  let edited = false;
  const setup = $('multisig-setup');
  if (wallet) {
    setup.href = '/faucet?' + new URLSearchParams({ address: wallet.address });
    setup.textContent = 'Fund this session with Faucet';
  }

  function controls() {
    const lock = data?.lock;
    const signers = data?.signers ?? [];
    const proposal = data?.proposal;
    const canPropose = Boolean(data?.unspent && !lock?.spend);
    const active = canPropose && proposal && !edited;
    const available = [
      ['multisig-generate', Boolean(wallet && !signers.length)],
      ['multisig-compile', Boolean(signers.length)],
      ['multisig-create', Boolean(signers.length && (!lock ||
        (!data.unspent && lock.spend?.confirmation?.state === 'accepted')))],
      ['multisig-propose', canPropose],
      ['multisig-test', Boolean(active)],
      ['multisig-submit', Boolean(active && proposal.signed.length >= data.threshold)],
      ['multisig-refresh', true],
      ...signers.map(({ label }) => [
        'multisig-sign-' + label.toLowerCase(), Boolean(active && !proposal.signed.includes(label)),
      ]),
    ];
    for (const [id, enabled] of available) {
      $(id).dataset.available = String(enabled && !busy);
      $(id).disabled = !enabled || busy;
    }
  }

  function render() {
    const { lock, proposal, signers, history } = data;
    $('multisig-source').textContent = data.source;
    $('multisig-bytecode').textContent = data.bytecode ? `${data.bytecode.length / 2} bytes\n${data.bytecode}` : '';
    $('multisig-locked').textContent = lock && data.unspent ? kas(lock.amount) : lock ? '—' : '0 KAS';
    $('multisig-address').textContent = data.address ?? '—';
    $('multisig-outpoint').textContent = lock?.outpoint ?? '—';
    $('multisig-state').textContent = lock
      ? lock.spend ? acceptanceText(lock.spend.confirmation) : acceptanceText(lock.confirmation)
      : signers.length ? 'Lock 10 KAS from the funded wallet.' : 'Generate the three signers to begin.';

    $('multisig-signers').replaceChildren(...signers.map(signer => {
      const group = document.createElement('div');
      group.className = 'hashes';
      const name = document.createElement('dt');
      name.textContent = signer.label + (proposal?.signed.includes(signer.label) && !edited ? ' · Signed' : ' · Unsigned');
      const value = document.createElement('dd');
      value.textContent = `Public key: ${signer.publicKey}\nAddress: ${signer.address}`;
      group.append(name, value);
      return group;
    }));

    $('multisig-proposal').textContent = !proposal ? '' : edited
      ? 'Create a new transaction to apply the edits and collect new signatures.'
      : `UTXO: ${proposal.outpoint}\nRecipient: ${proposal.destination}\nAmount: ${kas(proposal.amount)}\n`
        + `Fee: ${kas(proposal.fee)}\nTXID: ${proposal.txid}\nSignatures: ${proposal.signed.length}/${data.threshold} required`;
    $('multisig-transactions').hidden = !lock && !history.length;
    $('multisig-history').replaceChildren(...[...history, ...(lock ? [lock] : [])].toReversed().map(round => {
      const paragraph = document.createElement('p');
      paragraph.className = 'hashes';
      paragraph.textContent = `Lock: ${round.outpoint} · ${kas(round.amount)} · fee ${kas(round.fee)}\n`
        + (round.confirmation ? acceptanceText(round.confirmation) : 'Submitted')
        + (round.spend ? `\nSpend: ${round.spend.txid} · ${round.spend.pair.join(' + ')}\n`
          + `Output: ${round.spend.output} → ${round.spend.destination} · ${kas(round.spend.amount)} · fee ${kas(round.spend.fee)}\n`
          + (round.spend.confirmation ? acceptanceText(round.spend.confirmation) : 'Submitted') : '');
      return paragraph;
    }));
    controls();
  }

  async function refresh() {
    data = await api('multisig/status');
    render();
  }

  async function mutate(path, body = {}) {
    busy = true;
    controls();
    try {
      return await api('multisig/' + path, body);
    } finally {
      busy = false;
      controls();
    }
  }

  for (const [id, operation] of [['generate', 'generate'], ['compile', 'compile'], ['create', 'create']]) {
    $('multisig-' + id).onclick = event => perform(event, async () => {
      await mutate(operation);
      await refresh();
    });
  }
  $('multisig-refresh').onclick = event => perform(event, refresh);
  $('multisig-form').oninput = () => {
    edited = true;
    render();
  };
  $('multisig-form').onsubmit = event => perform(event, async () => {
    await mutate('propose', { destination: $('multisig-recipient').value.trim(), amount: $('multisig-amount').value.trim() });
    edited = false;
    $('multisig-test-results').textContent = '';
    await refresh();
  });
  for (const signer of ['Alice', 'Bob', 'Carol']) {
    $('multisig-sign-' + signer.toLowerCase()).onclick = event => perform(event, async () => {
      await mutate('sign', { id: data.proposal.id, signer });
      await refresh();
    });
  }
  $('multisig-submit').onclick = event => perform(event, async () => {
    await mutate('submit', { id: data.proposal.id });
    await refresh();
  });
  $('multisig-test').onclick = event => perform(event, async () => {
    const result = await mutate('test', { id: data.proposal.id });
    $('multisig-test-results').textContent = `Local script · duplicate signer: ${result.local.detail}\n`
      + result.results.map(test => `Devnet rejected ${test.scenario}: ${test.reason}`).join('\n');
  });
  await refresh();
}

async function initializeVault(wallet) {
  let data;
  let busy = false;
  const setup = $('vault-setup');
  if (wallet) {
    setup.href = '/faucet?' + new URLSearchParams({ address: wallet.address });
    setup.textContent = 'Get Devnet test KAS for the deposit and separate fees';
  }

  function controls() {
    const step = data?.history.at(-1);
    const stage = step?.stage;
    const terminal = ['Withdrawn', 'Recovered'].includes(stage) && step.confirmation?.state === 'accepted';
    for (const [id, allowed] of [
      ['generate', Boolean(wallet && !data?.roles)], ['compile', Boolean(data?.roles && !step)],
      ['create', Boolean(data?.roles && !step)], ['deposit', Boolean(data?.artifacts && !step)],
      ['request', stage === 'Vaulted' && data.unspent],
      ['finalize', stage === 'Pending' && data.unspent && data.remaining === '0'],
      ['recover', stage === 'Pending' && data.unspent],
      ['test-unauthorized', stage === 'Vaulted' && data.unspent],
      ['test-early', stage === 'Pending' && data.unspent && data.remaining !== '0'],
      ['test-recovery', stage === 'Pending' && data.unspent],
      ['sweep-cold', terminal && BigInt(data.balances.cold) > 0n],
      ['sweep-funding', terminal && BigInt(data.balances.funding) > 0n],
      ['refresh', true],
    ]) {
      const button = $('vault-' + id);
      button.dataset.available = String(Boolean(allowed && !busy));
      button.disabled = !allowed || busy;
    }
  }

  function showCompiler(artifacts) {
    $('vault-bytecode').textContent = ['vaulted', 'pending'].map(stage => {
      const result = artifacts[stage];
      return `${stage} · ${result.address} · ${result.bytecode.length / 2} bytes\n${result.bytecode}`;
    }).join('\n\n');
  }

  async function refresh() {
    data = await api('vault/status');
    const step = data.history.at(-1);
    const confirmed = step?.confirmation?.state === 'accepted';
    const values = {
      stage: step ? (confirmed ? step.stage : `Awaiting approval · ${step.stage}`) : data.artifacts ? 'Configured' : '—',
      balance: data.unspent ? kas(step.amount) : (confirmed && ['Withdrawn', 'Recovered'].includes(step.stage) ? '0 KAS' : null),
      daa: data.daa, remaining: data.remaining, outpoint: step?.outpoint,
      id: data.history[0]?.covenantId, hot: data.roles?.hot.publicKey, recovery: data.roles?.recovery.publicKey,
      cold: data.roles?.cold.address, owner: data.owner,
      'funding-balance': data.balances.funding && kas(data.balances.funding),
      'cold-balance': data.balances.cold && kas(data.balances.cold),
    };
    for (const [id, value] of Object.entries(values)) $('vault-' + id).textContent = value ?? '—';
    $('vault-state').textContent = step ? (step.confirmation ? acceptanceText(step.confirmation) : 'Checking approval…') : 'Generate keys and configure a Vault.';
    $('vault-source').textContent = data.source;
    if (data.artifacts) {
      showCompiler(data.artifacts);
      $('vault-config').textContent = `Configured relative delay: ${data.artifacts.delay} DAA units from the Pending UTXO.`;
    }
    $('vault-history-section').hidden = !step && !data.sweeps.length;
    $('vault-history').replaceChildren(...[...data.history, ...data.sweeps].toReversed().map(record => {
      const article = document.createElement('p');
      article.className = 'hashes';
      article.textContent = [record.stage ?? 'Return to Faucet', `TXID: ${record.txid}`,
        ...(record.spent ? [`Consumed UTXO: ${record.spent}`] : []),
        `Output: ${record.outpoint} · ${kas(record.amount)}`, `Destination: ${record.address}`,
        ...(record.feeInput ? [`Fee input: ${record.feeInput}`] : []), `Fee: ${kas(record.fee)}`,
        record.confirmation ? acceptanceText(record.confirmation) : record.state,
      ].join('\n');
      return article;
    }));
    controls();
  }

  async function mutate(action, body) {
    busy = true;
    controls();
    try {
      return await api('vault/' + action, body);
    } finally {
      busy = false;
      controls();
    }
  }

  for (const action of ['generate', 'compile', 'create', 'deposit', 'request', 'finalize', 'recover']) {
    $('vault-' + action).onclick = event => perform(event, async () => {
      const result = await mutate(action, { delay: $('vault-delay').value, outpoint: data.history.at(-1)?.outpoint });
      await refresh();
      if (action === 'compile') showCompiler(result);
    });
  }
  $('vault-refresh').onclick = event => perform(event, refresh);
  for (const [id, scenario] of [['unauthorized', 'immediate'], ['early', 'early'], ['recovery', 'changed-recovery']]) {
    $('vault-test-' + id).onclick = event => perform(event, async () => {
      const result = await mutate('test', { scenario, outpoint: data.history.at(-1).outpoint });
      $('vault-test-results').textContent = `Devnet rejected ${result.scenario} · ${result.txid}\n${result.reason}`;
    });
  }
  for (const role of ['cold', 'funding']) {
    $('vault-sweep-' + role).onclick = event => perform(event, async () => {
      const result = await mutate('sweep', { role });
      await refresh();
      status.textContent = `Return submitted: ${result.txid}`;
    });
  }
  await refresh();
}

async function initialize() {
  const wallet = await api('wallet');
  if ($('faucet-form')) return initializeFaucet(wallet);
  if ($('counter-current')) return initializeCounter(wallet);
  if ($('voting-current')) return initializeVoting(wallet);
  if ($('timelock-form')) return initializeTimelock(wallet);
  if ($('multisig-form')) return initializeMultisig(wallet);
  if ($('recovery-generate')) return initializeRecovery(wallet);
  if ($('treasury-generate')) return initializeTreasury(wallet);
  if ($('stablecoin-generate')) return initializeStablecoin(wallet);
  if ($('lending-generate')) return initializeLending(wallet);
  if ($('oracle-generate')) return initializeOracle(wallet);
  if ($('amm-initialize')) return initializeAmm(wallet);
  if ($('dao-proposal')) return initializeDao(wallet);
  if ($('pq-algorithm')) return initializePqLab(wallet);
  if ($('payments-suite')) return initializePaymentSuite(wallet);
  if ($('sub-setup')) return initializeSubscription(wallet);
  if ($('book-place')) return initializeOrderbook(wallet);
  if ($('swap-plan')) return initializeSwap(wallet);
  if ($('ticket-issue')) return initializeTicket(wallet);
  if ($('market-mint')) return initializeMarketplace(wallet);
  if ($('nft-mint')) return initializeNft(wallet);
  if ($('ket-deploy')) return initializeToken(wallet);
  if ($('crowd-create')) return initializeCrowdfunding(wallet);
  if ($('escrow-create')) return initializeEscrow(wallet);
  if ($('vault-create')) return initializeVault(wallet);
  if ($('generate')) {
    showWallet(wallet);
    $('generate').disabled = false;
    $('generate').onclick = event => perform(event, async () => showWallet(await api('wallet', {})));
  }
  if ($('account-form')) {
    $('account').value = new URLSearchParams(location.search).get('address') ?? wallet?.address ?? '';
    $('account-form').onsubmit = event => perform(event, async () => {
      $('account-summary').hidden = true;
      if ($('utxo-list')) $('utxo-list').hidden = true;
      showAccount(await lookup($('account').value.trim()), wallet);
    });
  }
  if (!$('transfer-form')) return;
  $('sender').textContent = wallet ? `From ${wallet.address}` : 'Generate a wallet on the Wallet page first.';
  $('sender').classList.add('hashes');
  $('preview').disabled = !wallet;
  const input = new URLSearchParams(location.search).get('input');
  if (input) {
    $('selected-input').hidden = false;
    $('selected-input').textContent = `Selected input: ${input}`;
  }
  showDraft(wallet?.draft);
  if (wallet?.lastTransfer) $('txid').value = wallet.lastTransfer.txid;
  $('transfer-form').onsubmit = event => perform(event, async () => {
    showDraft(null);
    showDraft(await api('preview', { destination: $('destination').value.trim(), amount: $('amount').value.trim(), input }));
  });
  $('transfer-form').oninput = () => showDraft(null);
  $('sign').onclick = event => perform(event, async () => {
    showDraft(await api('sign', { id: draft.id }));
    status.textContent = 'Signed. Review the payment before broadcasting.';
  });
  $('submit').onclick = event => perform(event, async () => {
    const result = await api('submit', { id: draft.id });
    showDraft(null);
    $('txid').value = result.txid;
    status.textContent = 'Submitted to the Devnet node. Check acceptance after mining.';
  });
  $('acceptance-form').onsubmit = event => perform(event, async () => {
    $('acceptance').textContent = '';
    const result = await api('acceptance?' + new URLSearchParams({ txid: $('txid').value.trim() }));
    $('acceptance').textContent = acceptanceText(result);
  });
}

perform(null, initialize);

async function initializeEscrow(wallet) {
  let data;
  const actions = ['release', 'refund', 'arbitrate_buyer', 'arbitrate_seller'];
  const element = id => $('escrow-' + id);
  const enable = (id, allowed) => {
    element(id).dataset.available = String(Boolean(allowed));
    element(id).disabled = !allowed;
  };
  function render() {
    const latest = data.history.at(-1);
    const accepted = latest?.confirmation?.state === 'accepted';
    const settled = accepted && latest.stage !== 'Funded';
    const proposal = data.proposal;
    const active = Boolean(data.unspent);
    const role = element('role').value;
    enable('generate', wallet && !data.roles);
    enable('compile', data.roles);
    enable('create', data.roles && (!latest || settled));
    enable('deposit', data.ready && (!latest || settled));
    for (const action of actions) enable(action, active);
    enable('sign', active && proposal?.required.includes(role) && !proposal.signed.includes(role));
    enable('approve', active && proposal?.route === 'refund' && !proposal.signed.includes('seller'));
    enable('submit', active && proposal && proposal.signed.length === proposal.required.length);
    enable('test', active);
    enable('buyer', settled);
    enable('seller', settled);
    element('wallet').textContent = wallet ? `Buyer wallet expires at ${wallet.expiresAt}.` : 'Create a Wallet, then fund Buyer from Faucet.';
    if (data.buyer) element('faucet').href = '/faucet?' + new URLSearchParams({ address: data.buyer });
    element('participants').innerText = Object.entries(data.roles ?? {}).map(([name, role]) =>
      `${name}: ${role.address}\nPublic key: ${role.publicKey}`).join('\n');
    element('source').textContent = data.source;
    if (data.artifact && !element('bytecode').textContent) element('bytecode').textContent = data.artifact.bytecode;
    element('state').textContent = latest
      ? `${accepted ? latest.stage : 'Awaiting confirmation'} · ${latest.confirmation ? acceptanceText(latest.confirmation) : 'Submitted'}`
      : 'No deposit.';
    element('proposal').textContent = proposal ? [
      `Route: ${proposal.route}`, `Recipient: ${proposal.destination}`,
      `Required: ${proposal.required.join(', ')} · Signed: ${proposal.signed.join(', ') || '—'}`,
      `Inputs: ${proposal.outpoint}, ${proposal.feeInput}`,
      `Outputs: ${kas(proposal.amount)} to ${proposal.recipient}; ${kas(proposal.change)} to Buyer`,
      `Fee: ${kas(proposal.fee)}`,
    ].join('\n') : '';
    element('history').textContent = [...data.history, ...data.sweeps].toReversed().map(row => [
      row.confirmation?.state === 'accepted' ? row.stage : row.confirmation ? acceptanceText(row.confirmation) : row.state,
      row.description, row.route, row.txid, `Output: ${row.outpoint} → ${row.address} · ${kas(row.amount)}`,
      row.covenantId && `Covenant: ${row.covenantId}`,
      `Inputs: ${row.spent ?? '—'} ${row.feeInput ?? '—'} · Fee: ${kas(row.fee)}`,
    ].filter(Boolean).join('\n')).join('\n\n');
  }
  async function refresh() {
    data = await api('escrow/status');
    render();
  }
  function bind(id, action, params = () => ({})) {
    element(id).onclick = event => perform(event, async () => {
      const result = await api('escrow/' + action, {
        outpoint: data.history.at(-1)?.outpoint, proposal: data.proposal?.id, ...params(),
      });
      if (result.bytecode) element('bytecode').textContent = result.bytecode;
      if (action === 'test') element('results').textContent = `${result.state} · ${result.txid}\n${result.reason}`;
      await refresh();
    });
  }
  for (const action of ['generate', 'compile', 'deposit', 'submit']) bind(action, action);
  bind('create', 'create', () => ({ description: element('description').value }));
  for (const route of actions) bind(route, 'propose', () => ({ route }));
  bind('approve', 'sign', () => ({ role: 'seller' }));
  bind('sign', 'sign', () => ({ role: element('role').value }));
  bind('test', 'test', () => ({ route: 'release' }));
  for (const role of ['buyer', 'seller']) bind(role, 'sweep', () => ({ role }));
  element('role').onchange = render;
  element('refresh').onclick = event => perform(event, refresh);
  await refresh();
}

async function initializeCrowdfunding(wallet) {
  let data;
  const roles = ['alice', 'bob', 'carol'];
  const element = id => $('crowd-' + id);
  const enable = (id, allowed) => {
    element(id).dataset.available = String(Boolean(allowed));
    element(id).disabled = !allowed;
  };
  function render() {
    const { summary, history, unspent } = data;
    const latest = history.at(-1);
    const amounts = latest?.amounts ?? ['0', '0', '0'];
    const role = element('role').value;
    const eligible = roles.includes(role);
    const balance = BigInt(amounts[roles.indexOf(role)] ?? '0');
    const total = BigInt(data.total);
    const now = BigInt(data.now);
    const remaining = summary ? BigInt(summary.deadline) - now : 0n;
    enable('generate', wallet && !data.roles);
    enable('compile', data.roles);
    enable('create', data.roles && (!latest || (latest.terminal && latest.confirmation?.state === 'accepted')));
    enable('contribute', unspent && eligible && data.stage === 'Open');
    enable('claim', unspent && role === 'creator' && data.stage === 'Funded');
    enable('refund', unspent && eligible && balance && ['Expired', 'Refunding'].includes(data.stage));
    enable('cancel', unspent && role === 'creator' && total === 0n);
    enable('sweep', data.roles && (!latest || latest.terminal));
    enable('testclaim', unspent);
    enable('testrefund', unspent && balance);
    element('wallet').textContent = wallet ? `Creator session expires at ${wallet.expiresAt}.` : 'Create the Creator wallet first.';
    element('roles').replaceChildren(...Object.entries(data.roles ?? {}).map(([name, entry]) => {
      const item = document.createElement('li');
      item.className = 'hashes';
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address: entry.address });
      link.textContent = 'Fund ' + name;
      item.append(`${name} · ${entry.address} · `, link);
      return item;
    }));
    element('source').textContent = data.source;
    element('summary').textContent = summary ? [
      summary.name, summary.description, data.stage,
      `${kas(total)} / ${kas(summary.goal)} · ${total * 100n / BigInt(summary.goal)}%`,
      `Contributors with a recorded balance: ${amounts.filter(value => BigInt(value) > 0n).length}`,
      ...roles.map((name, index) => `${name}: ${kas(amounts[index])}`),
      `Current DAA ${now} · Refund threshold ${summary.deadline} · Remaining ${remaining > 0n ? remaining : 0n}`,
      `Campaign ID: ${summary.id ?? '—'}`,
      `State UTXO: ${unspent?.outpoint ?? '—'}`,
    ].filter(Boolean).join('\n') : 'No campaign';
    element('history').textContent = [...history, ...data.sweeps].toReversed().map(row => [
      `${row.action ?? 'Return funds'} ${row.role ?? ''} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`,
      row.txid, `Output: ${row.outpoint} · ${kas(row.amount)}`,
      row.contribution && `Contribution or refund: ${kas(row.contribution)}`,
      `Inputs: ${row.spent ?? ''} ${row.feeInput ?? ''} · Fee: ${kas(row.fee)}`,
    ].filter(Boolean).join('\n')).join('\n\n');
  }
  async function refresh() {
    data = await api('crowdfunding/status');
    render();
  }
  for (const action of ['generate', 'compile', 'create', 'contribute', 'claim', 'refund', 'cancel', 'testclaim', 'testrefund', 'sweep']) {
    element(action).onclick = event => perform(event, async () => {
      const role = element('role').value;
      const result = await api('crowdfunding/' + action, { name: element('name').value, description: element('description').value,
        goal: element('goal').value, delay: element('delay').value, role, amount: element('amount').value,
        outpoint: data.history.at(-1)?.outpoint });
      if (result.bytecode) element('bytecode').textContent = result.bytecode;
      if (result.reason) element('test').textContent = `${result.state} · ${result.txid}\n${result.reason}`;
      await refresh();
    });
  }
  element('role').onchange = () => {
    const value = { alice: '30', bob: '50', carol: '20' }[element('role').value];
    if (value) element('amount').value = value;
    render();
  };
  element('refresh').onclick = event => perform(event, refresh);
  await refresh();
}

async function initializeToken(wallet) {
  let data;
  const element = name => $('ket-' + name);
  const composable = location.pathname === '/asset-composability';
  const endpoint = composable ? 'composability/' : 'token/';
  const symbol = composable ? 'KCT' : 'KET';
  if (composable) {
    document.title = 'Asset Composability · Kaspa DApp Examples';
    element('heading').textContent = 'Asset Composability';
    element('description').textContent = 'Local Devnet · Kaspa Composable Token · KCT · 0 decimals · 1,000 KCT fixed supply.';
    element('quantity-label').textContent = 'Quantity (KCT)';
    element('composability').hidden = false;
    element('recipient').add(new Option('Carol', 'carol'));
  }
  const enable = (name, allowed) => {
    element(name).dataset.available = String(Boolean(allowed));
    element(name).disabled = !allowed;
  };
  function controls() {
    const primary = element('primary').value;
    const secondary = element('secondary').value;
    const pending = data.history.length && data.history.at(-1).confirmation?.state !== 'accepted';
    enable('generate', wallet && !data.roles);
    enable('compile', data.roles);
    enable('deploy', data.roles && !data.history.length);
    enable('mint', data.deployed && !data.history.length);
    for (const name of ['transfer', 'split', 'testowner', 'testmint', 'testid']) enable(name, primary && !pending);
    enable('merge', primary && secondary && primary !== secondary && !pending);
    enable('sweep', data.roles);
    if (composable) {
      const token = data.utxos.find(row => row.outpoint === primary);
      const ready = !pending && token?.role === 'bob' && token.quantity === data.terms.amount && element('funding').value;
      enable('swap', ready);
      enable('testswap', ready);
      enable('testburn', primary && !pending);
    }
  }
  function selector(name, hint) {
    const select = element(name);
    const previous = select.value;
    select.replaceChildren(new Option(hint, ''), ...data.utxos.map(row =>
      new Option(`${row.role} · ${row.quantity} ${symbol} · ${row.outpoint}`, row.outpoint)));
    if (data.utxos.some(row => row.outpoint === previous)) select.value = previous;
  }
  async function refresh() {
    data = await api(endpoint + 'status');
    element('wallet').textContent = wallet ? `Wallet expires at ${wallet.expiresAt}.` : 'Create the Issuer wallet first.';
    element('id').textContent = data.tokenId ? `Token ID (Covenant ID): ${data.tokenId} · Genesis: ${data.history[0].outpoint} · Verified live supply in this session: ${data.total} ${symbol}`
      : 'No token issuance recorded.';
    element('source').textContent = data.source;
    if (data.bytecode) element('code').textContent = data.bytecode;
    element('roles').replaceChildren(...Object.entries(data.roles ?? {}).map(([name, role]) => {
      const total = data.utxos.filter(item => item.role === name).reduce((sum, item) => sum + item.quantity, 0);
      const item = document.createElement('li');
      item.className = 'hashes';
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address: role.address });
      link.textContent = 'Fund ' + name;
      item.append(`${name} · ${total} ${symbol} · ${kas(role.kas)} unlocked · ${role.address} · `, link);
      return item;
    }));
    if (composable) {
      const funding = element('funding');
      const previous = funding.value;
      funding.replaceChildren(new Option('Choose 2.08 KAS input', ''), ...data.buyers.map(point => new Option(point, point)));
      if (data.buyers.includes(previous)) funding.value = previous;
    }
    selector('primary', 'Choose token input');
    selector('secondary', 'Choose second token input');
    element('utxos').textContent = data.utxos.map(row =>
      `${row.role} · ${row.quantity} ${symbol} · ${kas(row.kas)} held\n${row.outpoint}`).join('\n\n');
    element('history').textContent = [...data.history, ...data.sweeps].toReversed().map(row => [
      `${row.action ?? 'KAS returned'} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`,
      row.txid, `Fee: ${kas(row.fee)} · Mass: ${row.mass}`,
      ...(composable ? [
        `Inputs: ${[...(row.spent ?? []), row.feeInput].filter(Boolean).join(', ')}`,
        ...(row.payment ? [`KAS settlement: ${kas(row.payment)} → ${row.payee} · ${row.txid}:1`] : []),
        ...(row.covenantId ? [`Covenant ID: ${row.covenantId}`] : []),
      ] : []),
      ...(row.outputs ?? []).map(output => `${output.quantity} ${symbol} → ${output.role} · ${output.outpoint}`),
    ].join('\n')).join('\n\n');
    controls();
  }
  const actions = ['generate', 'compile', 'deploy', 'mint', 'transfer', 'split', 'merge', 'testowner', 'testmint', 'testid', 'sweep'];
  if (composable) {
    actions.push('swap', 'testswap', 'testburn');
    element('funding').onchange = controls;
  }
  for (const action of actions) {
    element(action).onclick = event => perform(event, async () => {
      const inputs = [element('primary').value];
      if (action === 'merge') inputs.push(element('secondary').value);
      const result = await api(endpoint + action, { inputs, recipient: element('recipient').value,
        quantity: element('quantity').value, role: element('recipient').value,
        ...(composable ? { funding: element('funding').value, scenario: element('scenario').value } : {}) });
      if (result.bytecode) element('code').textContent = result.bytecode;
      if (result.reason) element('tests').textContent = `${result.state} · ${result.txid}\n${result.reason}`;
      await refresh();
    });
  }
  element('primary').onchange = controls;
  element('secondary').onchange = controls;
  element('refresh').onclick = event => perform(event, refresh);
  await refresh();
}

async function initializeNft(wallet) {
  let data;
  let metadataCheck;
  const element = name => $('nft-' + name);
  const tests = ['testduplicate', 'testowner', 'testmetadata', 'testid'];
  const selected = () => data.assets.find(asset => asset.id === element('asset').value);
  function enable(name, allowed) {
    element(name).dataset.available = String(Boolean(allowed));
    element(name).disabled = !allowed;
  }
  async function digest(bytes) {
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map(value => value.toString(16).padStart(2, '0')).join('');
  }
  function renderAsset() {
    const asset = selected();
    const latest = asset?.history.at(-1);
    for (const action of ['transfer', ...tests]) enable(action, asset?.live);
    element('summary').textContent = asset ? [
      `Asset ID / Covenant ID: ${asset.id}`,
      `Genesis outpoint: ${asset.genesis}`,
      `Issuer: ${data.roles.issuer.address}`,
      asset.live ? `Current owner: ${latest.role} · ${latest.owner}` : 'Awaiting an accepted live NFT output.',
      `Current UTXO: ${asset.live ? latest.outpoint : '—'}`,
      `KAS held: ${kas(latest.kas)}`,
      `Metadata SHA-256: ${latest.metadataHash}`,
    ].join('\n') : 'No NFT recorded in this session.';
    const verify = asset?.verification;
    element('metadata-status').textContent = verify && metadataCheck
      ? `Genesis ${verify.genesis ? 'verified' : 'unverified'} · Lineage ${verify.lineage && verify.current ? 'verified' : 'unverified'} · Metadata JSON ${metadataCheck.json === latest.metadataHash ? 'verified' : 'mismatch'} · Image ${metadataCheck.image ? 'verified' : 'mismatch'}`
      : 'Use Verify NFT to check genesis, lineage, and metadata.';
  }
  async function refresh(verify = false) {
    data = await api('nft/' + (verify ? 'verify' : 'status'));
    const parsed = JSON.parse(data.metadata);
    if (verify) {
      const responses = await Promise.all([fetch('/nft/metadata.json'), fetch(parsed.image)]);
      if (responses.some(response => !response.ok)) throw new Error('Local metadata or image is unavailable.');
      const [json, image] = await Promise.all(responses.map(async response => digest(await response.arrayBuffer())));
      metadataCheck = { json, image: image === parsed.image_sha256 };
    }
    element('wallet').textContent = wallet ? `Wallet expires at ${wallet.expiresAt}.` : 'Create the Issuer wallet first.';
    element('title').textContent = `${parsed.name} · ${parsed.attributes[0].value} · #${parsed.attributes[1].value}`;
    element('roles').replaceChildren(...Object.entries(data.roles ?? {}).map(([role, item]) => {
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address: item.address });
      link.textContent = 'Fund ' + role;
      const line = document.createElement('li');
      line.className = 'hashes';
      line.append(`${role} · ${kas(item.kas)} ordinary KAS · ${item.address} · `, link);
      return line;
    }));
    const previous = element('asset').value;
    element('asset').replaceChildren(...data.assets.map(asset =>
      new Option(`${asset.live ? asset.history.at(-1).role : 'Awaiting confirmation'} · ${asset.id}`, asset.id)));
    if (data.assets.some(asset => asset.id === previous)) element('asset').value = previous;
    element('source').textContent = data.source;
    element('metadata').textContent = data.metadata;
    element('history').textContent = [...data.assets.flatMap(asset => asset.history), ...data.sweeps].toReversed().map(row => [
      `${row.action ?? 'KAS returned'} · ${row.role} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`,
      row.txid, row.covenantId && `Asset: ${row.covenantId}`,
      row.spent && `Spent: ${row.spent}`, `Output: ${row.outpoint} · Fee: ${kas(row.fee)} · Mass: ${row.mass}`,
    ].filter(Boolean).join('\n')).join('\n\n');
    enable('generate', wallet && !data.roles);
    enable('compile', data.roles);
    enable('mint', data.roles && data.assets.length < 2 && (!data.assets.length || data.assets[0].live));
    enable('verify', data.assets.length);
    enable('sweep', data.roles);
    renderAsset();
  }
  for (const action of ['generate', 'compile', 'mint', 'transfer', 'sweep', ...tests]) {
    element(action).onclick = event => perform(event, async () => {
      const asset = selected();
      const role = element('recipient').value;
      const result = await api('nft/' + action, { asset: asset?.id, outpoint: asset?.history.at(-1)?.outpoint,
        recipient: role, role });
      if (result.bytecode) element('code').textContent = result.bytecode;
      if (result.reason) {
        const tampered = action === 'testmetadata'
          ? `\nAltered JSON SHA-256: ${await digest(new TextEncoder().encode(data.metadata + ' '))}` : '';
        element('tests').textContent = `${result.state} · ${result.txid}\n${result.reason}${tampered}`;
      }
      await refresh();
    });
  }
  element('asset').onchange = renderAsset;
  element('verify').onclick = event => perform(event, () => refresh(true));
  element('refresh').onclick = event => perform(event, () => refresh());
  await refresh();
}

async function initializeMarketplace(wallet) {
  const el = id => $('market-' + id);
  let data;
  let metadataVerified;
  const current = () => data.assets.find(asset => asset.id === el('asset').value);
  function enable(id, value) {
    el(id).disabled = !value;
    el(id).dataset.available = String(Boolean(value));
  }
  function render() {
    const asset = current();
    const row = asset?.history.at(-1);
    const listed = asset?.live && row.price !== '0';
    const buyer = ['buyer', 'buyer2'].includes(el('role').value);
    for (const id of ['buy', 'testbuy']) enable(id, listed && buyer);
    for (const id of ['cancel', 'testcancel']) enable(id, listed);
    for (const id of ['transfer', 'list']) enable(id, asset?.live && !listed);
    enable('verify', asset?.live);
    el('state').textContent = row ? [
      `Asset / Covenant ID: ${asset.id}`,
      `Status: ${asset.live ? row.stage : 'Awaiting live output'}`,
      `Owner / seller: ${row.role} · ${data.roles[row.role].address}`,
      `Current NFT UTXO: ${row.outpoint}`,
      `Listing ID / UTXO: ${listed ? row.outpoint : row.listing ?? '—'}`,
      `Price: ${kas(row.price)} · NFT collateral: ${kas(row.kas)}`,
      `Metadata hash: ${row.metadataHash}`,
      asset.verified && metadataVerified ? 'Listing state and metadata verified' : '',
    ].filter(Boolean).join('\n') : 'No Marketplace NFT in this session.';
  }
  async function refresh(verify = false) {
    data = await api('marketplace/' + (verify ? 'verify' : 'status'));
    if (verify) {
      const response = await fetch('/nft/metadata.json');
      if (!response.ok) throw new Error('Metadata unavailable.');
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await response.arrayBuffer()));
      metadataVerified = [...hash].map(byte => byte.toString(16).padStart(2, '0')).join('') === data.metadataHash;
    }
    const listings = data.assets.filter(asset => asset.live && asset.history.at(-1).price !== '0');
    el('explore').textContent = listings.length ? listings.map(asset => {
      const row = asset.history.at(-1);
      return `${JSON.parse(data.metadata).name} · ${row.role} · ${kas(row.price)} · ${asset.id}`;
    }).join('\n') : 'No accepted listings in this session.';
    el('wallet').textContent = wallet ? `Wallet expires at ${wallet.expiresAt}.` : 'Create the Issuer wallet first.';
    el('roles').replaceChildren(...Object.entries(data.roles ?? {}).map(([role, item]) => {
      const li = document.createElement('li');
      li.className = 'hashes';
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address: item.address });
      link.textContent = 'Fund ' + role;
      li.append(role + ' · ' + item.address + ' · ', link);
      return li;
    }));
    const selection = el('asset').value;
    el('asset').replaceChildren(...data.assets.map(asset => {
      const row = asset.history.at(-1);
      return new Option(`${row.stage} · ${row.role} · ${asset.id}`, asset.id);
    }));
    if (data.assets.some(asset => asset.id === selection)) el('asset').value = selection;
    el('source').textContent = data.source;
    el('history').textContent = [...data.assets.flatMap(asset => asset.history), ...data.sweeps].toReversed()
      .map(row => [
        `${row.stage ?? 'KAS return'} · ${row.role} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`,
        `TXID: ${row.txid}`,
        `Inputs: ${row.spent ?? '—'} ${row.feeInput ?? ''}`,
        `Output: ${row.outpoint} · ${kas(row.amount)}`,
        row.paid && `Seller output: ${row.txid}:1 · ${kas(row.paid)} → ${row.seller} · Buyer paid ${kas(BigInt(row.paid) + BigInt(row.fee))}`,
        `Change: ${kas(row.change)} · Fee: ${kas(row.fee)} · Mass: ${row.mass}`,
      ].filter(Boolean).join('\n')).join('\n\n');
    enable('generate', wallet && !data.roles);
    enable('compile', data.roles);
    enable('mint', data.roles && data.assets.length < 3);
    enable('sweep', data.roles);
    render();
  }
  for (const action of ['generate', 'compile', 'mint', 'transfer', 'list', 'buy', 'cancel', 'testbuy', 'testcancel', 'sweep']) {
    el(action).onclick = event => perform(event, async () => {
      const asset = current();
      const result = await api('marketplace/' + action, { asset: asset?.id, outpoint: asset?.history.at(-1)?.outpoint,
        role: el('role').value, price: el('price').value, scenario: el('scenario').value });
      if (result.bytecode) el('code').textContent = result.bytecode;
      if (result.reason) el('tests').textContent = `${result.state} · ${result.txid}\n${result.reason}`;
      await refresh();
    });
  }
  el('asset').onchange = render;
  el('role').onchange = render;
  el('verify').onclick = event => perform(event, () => refresh(true));
  el('refresh').onclick = event => perform(event, () => refresh());
  await refresh();
}

async function initializeTicket(wallet) {
  const el = id => $('ticket-' + id);
  let data;
  let metadataVerified;
  const selected = () => data.assets.find(asset => asset.id === el('asset').value);
  function enable(id, value) {
    el(id).disabled = !value;
    el(id).dataset.available = String(Boolean(value));
  }
  function render() {
    const asset = selected();
    const row = asset?.history.at(-1);
    const unused = asset?.live && !row.used;
    const draft = data.draft?.outpoint === row?.outpoint ? data.draft : null;
    for (const id of ['transfer', 'signowner', 'signvalidator', 'unauthorized']) enable(id, unused);
    enable('redeem', unused && draft?.owner && draft.validator);
    enable('verify', asset?.live);
    enable('double', asset?.live && row.used);
    el('summary').textContent = [
      data.event && `Event ID: ${data.event}`,
      asset && `Ticket / Covenant ID: ${asset.id}`,
      asset && `Genesis TXID: ${asset.history[0].txid}`,
      row && `Organizer: ${data.roles.organizer.publicKey}\nValidator: ${data.roles.validator.publicKey}\nOwner: ${row.role} · ${row.owner}`,
      row && `Status: ${asset.live ? row.used ? 'Used' : 'Unused' : 'Awaiting live output'}`,
      row && `Current UTXO: ${row.outpoint} · ${kas(row.kas)}`,
      row && `Metadata SHA-256: ${row.metadataHash}`,
      asset?.verified && metadataVerified && 'Genesis, live covenant and metadata verified.',
      draft && `Approval for ${draft.txid}\nOwner: ${draft.owner ? 'signed' : 'waiting'} · Validator: ${draft.validator ? 'signed' : 'waiting'}`,
    ].filter(Boolean).join('\n');
  }
  async function refresh(verify = false) {
    data = await api('ticket/' + (verify ? 'verify' : 'status'));
    if (verify) {
      const response = await fetch('/ticket/metadata.json');
      if (!response.ok) throw new Error('Metadata unavailable.');
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await response.arrayBuffer()));
      metadataVerified = [...digest].map(value => value.toString(16).padStart(2, '0')).join('') === data.metadataHash;
    }
    el('wallet').textContent = wallet ? `Wallet expires at ${wallet.expiresAt}.` : 'Create the Organizer wallet first.';
    el('roles').replaceChildren(...Object.entries(data.roles ?? {}).map(([role, item]) => {
      const line = document.createElement('li');
      line.className = 'hashes';
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address: item.address });
      link.textContent = 'Fund ' + role;
      line.append(role + ' · ' + item.address + ' · ', link);
      return line;
    }));
    const previous = el('asset').value;
    el('asset').replaceChildren(...data.assets.map(asset => {
      const row = asset.history.at(-1);
      return new Option(`${row.used ? 'Used' : 'Unused'} · ${row.role} · ${asset.id}`, asset.id);
    }));
    if (data.assets.some(asset => asset.id === previous)) el('asset').value = previous;
    el('source').textContent = data.source;
    el('history').textContent = [...data.assets.flatMap(asset => asset.history), ...data.sweeps].toReversed().map(row => [
      `${row.action ?? 'Return KAS'} · ${row.role} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`,
      row.txid, `Output: ${row.outpoint} · Fee: ${kas(row.fee)} · Mass: ${row.mass}`,
    ].join('\n')).join('\n\n');
    enable('generate', wallet && !data.roles);
    enable('create', data.roles && !data.event);
    enable('compile', data.event);
    enable('issue', data.event && data.assets.length < 3);
    enable('sweep', data.event);
    render();
  }
  for (const id of ['generate', 'create', 'compile', 'issue', 'transfer', 'signowner', 'signvalidator', 'redeem', 'unauthorized', 'double', 'sweep']) {
    el(id).onclick = event => perform(event, async () => {
      const asset = selected();
      const scenario = id === 'unauthorized' ? 'owner-only' : id === 'double' ? 'rollback' : undefined;
      const result = await api('ticket/' + (scenario ? 'test' : id), { asset: asset?.id,
        outpoint: asset?.history.at(-1)?.outpoint, role: el('role').value, scenario });
      if (result.bytecode) el('code').textContent = result.bytecode;
      if (result.state === 'node-rejected') el('tests').textContent = `Devnet rejected ${scenario} · ${result.txid}`;
      await refresh();
    });
  }
  el('asset').onchange = render;
  el('verify').onclick = event => perform(event, () => refresh(true));
  el('refresh').onclick = event => perform(event, () => refresh());
  await refresh();
}

async function initializeSwap(wallet) {
  const el = id => $('swap-' + id);
  let data;
  const enable = (id, allowed) => {
    el(id).dataset.available = String(Boolean(allowed));
    el(id).disabled = !allowed;
  };
  function describe(row) {
    return [
      row.txid, `Inputs: ${[...row.spent, row.feeInput].join(', ')}`,
      ...row.outputs.map(out => `Output: ${out.quantity} ${out.symbol} → ${out.role} · ${out.outpoint}\nCovenant: ${out.covenantId}`),
      row.payment && `Payment: ${kas(row.paymentAmount)} → ${row.payment}`,
      row.payment && `Buyer pays: ${kas(BigInt(row.paymentAmount) + BigInt(row.fee))}`,
      `Fee: ${kas(row.fee)} · Change: ${kas(row.change)} · Mass: ${row.mass}`,
    ].filter(Boolean).join('\n');
  }
  function render() {
    const pending = data.history.at(-1)?.confirmation?.state;
    const ready = data.roles && (!data.history.length || pending === 'accepted');
    const draft = data.draft;
    const mode = el('mode').value;
    el('rate').textContent = mode === 'kas' ? 'Alice → taker: 100 KET · Taker → Alice: 50 KAS · Rate: 0.5 KAS per KET'
      : 'Alice → Bob: 100 KET · Bob → Alice: 200 KEU · Rate: 2 KEU per KET';
    enable('generate', wallet && !data.roles);
    for (const id of ['deploy', 'distribute', 'plan', 'test']) enable(id, ready);
    enable('preview', draft);
    enable('sigalice', draft && !draft.alice);
    enable('signbob', draft && !draft.takerSigned);
    el('signbob').textContent = draft?.taker === 'carol' ? 'Sign as Carol' : 'Sign as Bob';
    enable('execute', draft?.alice && draft.takerSigned);
    enable('sweep', data.roles);
    el('draft').textContent = draft
      ? `${describe(draft.record)}\nAlice: ${draft.alice ? 'signed' : 'waiting'} · ${draft.taker}: ${draft.takerSigned ? 'signed' : 'waiting'}`
      : '';
  }
  async function refresh(verify = false) {
    data = await api('swap/' + (verify ? 'verify' : 'status'));
    el('wallet').textContent = wallet ? `Wallet expires at ${wallet.expiresAt}.` : 'Create the Issuer wallet first.';
    el('balances').replaceChildren(...Object.entries(data.roles ?? {}).map(([role, item]) => {
      const li = document.createElement('li');
      const balances = ['KET', 'KEU'].map(symbol => `${data.live.filter(row => row.role === role && row.symbol === symbol)
        .reduce((sum, row) => sum + row.quantity, 0)} ${symbol}`);
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address: item.address });
      link.textContent = 'Fund ' + role;
      li.append(`${role} · ${kas(item.kas)} · ${balances.join(' · ')} · `, link);
      return li;
    }));
    el('utxos').textContent = ['KET', 'KEU'].map(symbol => {
      const rows = data.live.filter(row => row.symbol === symbol);
      return `${symbol} verified live supply: ${rows.reduce((sum, row) => sum + row.quantity, 0)}\n` +
        rows.map(row => `${row.quantity} · ${row.role} · ${row.outpoint} · ${row.covenantId}`).join('\n');
    }).join('\n\n');
    el('history').textContent = data.history.toReversed().map(row =>
      `${row.action} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}\n${describe(row)}`).join('\n\n');
    el('source').textContent = data.source;
    render();
  }
  for (const id of ['generate', 'deploy', 'distribute', 'plan', 'sigalice', 'signbob', 'execute', 'test', 'sweep']) {
    el(id).onclick = event => perform(event, async () => {
      const result = await api('swap/' + id, { symbol: el('symbol').value, mode: el('mode').value,
        role: el('role').value, taker: el('role').value, txid: data.draft?.record.txid, scenario: el('scenario').value });
      if (result.reason) el('tests').textContent = `${result.state} · ${result.txid}\n${result.reason}`;
      await refresh();
    });
  }
  el('mode').onchange = render;
  el('preview').onclick = () => el('draft').scrollIntoView();
  el('verify').onclick = event => perform(event, () => refresh(true));
  el('refresh').onclick = event => perform(event, () => refresh());
  await refresh();
}

async function initializeOrderbook(wallet) {
  const el = id => $('book-' + id);
  let data;
  const enable = (id, value) => {
    el(id).dataset.available = String(Boolean(value));
    el(id).disabled = !value;
  };
  const selected = () => data.live.find(row => row.outpoint === el('output').value);
  const bid = () => data.bids.find(row => row.id === el('bids').value);
  function render() {
    const token = selected();
    const open = token && token.price !== '0';
    const ready = data.balances && (!data.history.length || data.history.at(-1).confirmation?.state === 'accepted');
    enable('generate', wallet && !data.balances);
    enable('mint', ready && !data.history.length);
    enable('allocate', ready && token?.role === 'issuer' && !open);
    enable('place', ready && token && !open);
    enable('fill', ready && open);
    enable('cancel', ready && open);
    enable('test', ready && open);
    enable('sweep', data.balances);
    enable('bid', ready && open && el('role').value !== token.role);
    enable('match', ready && bid()?.status === 'Open');
    enable('cancelbid', ['Open', 'Stale'].includes(bid()?.status));
    const query = el('search').value.trim().toLowerCase();
    const matchText = row => [row.outpoint, row.role].some(value => value.toLowerCase().includes(query));
    const askRows = data.orders.filter(matchText);
    const bids = data.bids.filter(row => row.status === 'Open' && matchText(row)).sort((a, b) =>
      BigInt(a.price) > BigInt(b.price) ? -1 : BigInt(a.price) < BigInt(b.price) ? 1 : 0);
    const levels = rows => {
      const map = new Map();
      for (const row of rows) map.set(row.price, (map.get(row.price) ?? 0) + row.quantity);
      return [...map].map(([price, quantity]) => `${kas(price)}/KET · ${quantity} KET`).join('\n') || '—';
    };
    const spread = bids[0] && askRows[0] ? BigInt(askRows[0].price) - BigInt(bids[0].price) : null;
    el('depth').textContent = [
      `Best bid ${bids[0] ? kas(bids[0].price) : '—'} · Best ask ${askRows[0] ? kas(askRows[0].price) : '—'}`,
      spread === null ? '' : 'Spread ' + (spread < 0n ? '−' : '') + kas(spread < 0n ? -spread : spread),
      'BUY depth', levels(bids), 'SELL depth', levels(askRows),
      bid()?.status === 'Open' ? `Candidate ${bid().listing} · ${bid().quantity} KET · ${kas(bid().principal)} to seller · 0.1 KAS fee` : '',
      ...data.bids.filter(matchText).map(row => `${row.status} · ${row.role} · ${row.id}`),
    ].filter(Boolean).join('\n');
    const qty = el('amount').value;
    const ask = /^(\d{1,3})(?:\.(\d{1,8}))?$/.exec(el('price').value);
    const unit = open ? BigInt(token.price)
      : ask ? BigInt(ask[1]) * 100_000_000n + BigInt((ask[2] ?? '').padEnd(8, '0')) : 0n;
    const count = open && /^\d{1,4}$/.test(qty) ? BigInt(qty) : BigInt(token?.quantity ?? 0);
    el('total').textContent = token ? `Selected: ${token.quantity} KET · Order total: ${kas(unit * count)} · Network fee calculated at submission` : '';
  }
  async function refresh(verify = false) {
    data = await api('orderbook/' + (verify ? 'verify' : 'status'));
    el('wallet').textContent = wallet ? `Wallet expires at ${wallet.expiresAt}.` : 'Create the Issuer wallet first.';
    el('balances').replaceChildren(...Object.entries(data.balances ?? {}).map(([role, item]) => {
      const li = document.createElement('li');
      const balances = data.live.filter(row => row.role === role);
      const free = balances.filter(row => row.price === '0').reduce((sum, row) => sum + row.quantity, 0);
      const locked = balances.filter(row => row.price !== '0').reduce((sum, row) => sum + row.quantity, 0);
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address: item.address });
      link.textContent = 'Fund ' + role;
      li.append(`${role} · ${kas(item.kas)} · ${free} KET available · ${locked} KET on order · `, link);
      return li;
    }));
    const prior = el('output').value;
    el('output').replaceChildren(...data.live.map(row =>
      new Option(`${row.role} · ${row.quantity} KET · ${row.orderId ? 'Order' : 'Available'} · ${row.outpoint}`, row.outpoint)));
    if (data.live.some(row => row.outpoint === prior)) el('output').value = prior;
    const bidId = el('bids').value;
    el('bids').replaceChildren(...data.bids.map(row => new Option(`${row.status} · ${row.quantity} KET · ${kas(row.kas)} locked · ${row.id}`, row.id)));
    if (data.bids.some(row => row.id === bidId)) el('bids').value = bidId;
    el('bidsource').textContent = data.bidSource;
    el('buyhistory').textContent = data.bidHistory.map(row => [
      row.action + ' · ' + (row.confirmation?.state ?? row.state), row.txid,
      `Bid ID ${row.bidId} · Inputs ${[row.spent, row.feeInput].filter(Boolean).join(', ')}`,
      row.bid && `Asset ${row.bid.terms.asset} · Bid covenant ${row.bid.covenantId} · Locked ${kas(row.bid.kas)}`,
      row.refund && `Refund ${kas(row.refund)} · ${row.destination}`,
      row.paid && `Seller receives ${kas(row.paid)} · ${row.seller}`,
      `Mass ${row.mass} · Fee ${kas(row.fee)}`,
    ].filter(Boolean).join('\n')).join('\n\n');
    const last = data.history.findLast(row => ['fill', 'match'].includes(row.action) && row.confirmation?.state === 'accepted');
    el('market').textContent = `Best ask: ${data.orders.length ? kas(data.orders[0].price) : '—'} · Last trade: ${last ? kas(last.unit) : '—'}`;
    el('orders').textContent = data.orders.map(row =>
      `${row.quantity === row.original ? 'Open' : 'Partially Filled'} · ${row.role} · ${row.quantity}/${row.original} KET\n${kas(row.price)}/KET · Total ${kas(BigInt(row.price) * BigInt(row.quantity))}\nOrder ID ${row.orderId} · UTXO ${row.outpoint}`).join('\n\n') || 'No live sell orders.';
    el('history').textContent = [...data.history].reverse().map(row => [
      `${row.status ?? row.action} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`,
      row.txid, `Inputs: ${row.spent ?? '—'} ${row.feeInput}`,
      `Covenant / Token ID: ${row.covenantId}`, row.orderId && `Order ID: ${row.orderId}`,
      ...row.outputs.map(item => `Output: ${item.quantity} KET → ${item.role} · ${item.outpoint}`),
      row.paid && `Seller payment: ${kas(row.paid)} · ${row.txid}:${row.paymentIndex}`,
      `Fee: ${kas(row.fee)} · Change: ${kas(row.change)} · Mass: ${row.mass}`,
    ].filter(Boolean).join('\n')).join('\n\n');
    el('source').textContent = data.source;
    render();
  }
  for (const action of ['generate', 'mint', 'allocate', 'place', 'fill', 'cancel', 'test', 'sweep', 'bid', 'match', 'cancelbid']) {
    el(action).onclick = event => perform(event, async () => {
      const result = await api('orderbook/' + action, { outpoint: selected()?.outpoint, role: el('role').value,
        bidId: bid()?.id, price: el('price').value, amount: el('amount').value, scenario: el('case').value });
      if (result.reason) el('tests').textContent = `${result.state} · ${result.txid}\n${result.reason}`;
      await refresh();
    });
  }
  for (const id of ['price', 'amount', 'output', 'search', 'bids', 'role']) el(id).oninput = render;
  el('verify').onclick = event => perform(event, () => refresh(true));
  el('refresh').onclick = event => perform(event, () => refresh());
  await refresh();
}

async function initializeAmm(wallet) {
  const el = id => $('amm-' + id);
  const advanced = location.pathname === '/advanced-amm';
  const endpoint = advanced ? 'advancedamm/' : 'amm/';
  el('liquidity').hidden = !advanced;
  if (advanced) {
    document.title = 'Advanced Native AMM';
    document.querySelector('h1').textContent = 'Advanced Native AMM';
    el('fee-summary').textContent = 'Local Devnet · KET/KAS · 0.3% swap fee · Network fees apply';
  }
  let data;
  let quoteKey;
  function enable(id, allowed) {
    el(id).dataset.available = String(Boolean(allowed));
    el(id).disabled = !allowed;
  }
  function args() {
    return { outpoint: data.pool?.outpoint, direction: el('direction').value, role: el('role').value,
      amount: el('deposit').value, token: el('token').value, minimum: el('minimum').value, scenario: el('case').value };
  }
  function render() {
    const sell = el('direction').value === 'sell';
    const role = el('role').value;
    const previous = el('token').value;
    const tokens = data.live.filter(item => item.pool === 0 && item.role === role);
    el('token').replaceChildren(...tokens.map(item => new Option(`${item.quantity} KET · ${item.outpoint}`, item.outpoint)));
    if (tokens.some(item => item.outpoint === previous)) el('token').value = previous;
    el('deposit').disabled = sell;
    el('token').disabled = !sell;
    const eligible = data.pool && ['bob', 'carol', 'dave'].includes(role) && (!sell || tokens.length);
    enable('quote', eligible);
    enable('swap', eligible && quoteKey === JSON.stringify(args()));
    enable('test', eligible && !sell);
    if (advanced) {
      const member = el('member').value;
      const lots = data.live.filter(item => item.pool === 0 && item.role === member);
      const prior = el('lp-token').value;
      el('lp-token').replaceChildren(...lots.map(item => new Option(`${item.quantity} KET · ${item.outpoint}`, item.outpoint)));
      if (lots.some(item => item.outpoint === prior)) el('lp-token').value = prior;
      enable('allocate', data.pool && data.live.some(item => item.role === 'issuer' && item.quantity > 1));
      enable('add', data.pool && lots.length);
      enable('remove', data.pool?.[member === 'alice' ? 'a' : 'b'] > 0);
      enable('testlp', data.pool?.[member === 'alice' ? 'a' : 'b'] > 0);
      const shares = el('shares').value;
      const owned = data.pool?.[member === 'alice' ? 'a' : 'b'] ?? 0;
      el('withdrawal').textContent = data.pool && /^[1-9]\d{0,4}$/.test(shares) && Number(shares) <= owned
        ? `Estimated withdrawal: ${BigInt(data.pool.quantity) * BigInt(shares) / BigInt(data.pool.a + data.pool.b)} KET and ${kas(BigInt(data.pool.kas) * BigInt(shares) / BigInt(data.pool.a + data.pool.b))}.`
        : '';
    }
  }
  async function refresh() {
    data = await api(endpoint + 'status');
    el('wallet').textContent = wallet ? `Temporary wallet expires at ${wallet.expiresAt}.` : 'Create the Issuer wallet first.';
    el('roles').replaceChildren(...Object.entries(data.roles ?? {}).map(([role, addr]) => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      const total = data.live.filter(item => item.role === role).reduce((sum, item) => sum + item.quantity, 0);
      link.href = '/faucet?' + new URLSearchParams({ address: addr });
      link.textContent = 'Fund ' + role;
      li.append(`${role} · ${total} KET · `, link);
      return li;
    }));
    const pool = data.pool;
    el('pool').textContent = pool ? [
      `Pool ID: ${data.poolId}`, `Token / Covenant ID: ${pool.covenantId}`, `Pool UTXO: ${pool.outpoint}`,
      `Reserves: ${pool.quantity} KET · ${kas(pool.kas)}`,
      `Spot: ${pool.kas} / ${pool.quantity} sompi per KET`,
      `Constant product: ${BigInt(pool.quantity) * BigInt(pool.kas)} KET·sompi`,
      ...(advanced ? [`Genesis: ${data.genesisOutpoint} · Fee: 0.3%`,
        `LP shares: Alice ${pool.a} (${(100 * pool.a / (pool.a + pool.b)).toFixed(2)}%) · Bob ${pool.b} (${(100 * pool.b / (pool.a + pool.b)).toFixed(2)}%) · Total ${pool.a + pool.b}`] : []),
    ].join('\n') : data.closed ? 'Pool closed. All LP shares burned.' : 'No accepted pool.';
    enable('generate', wallet && !data.roles);
    enable('mint', data.roles && !data.history.length);
    enable('initialize', data.live.some(item => item.quantity === 10000));
    enable('sweep', data.roles);
    el('history').textContent = data.history.toReversed().map(row => [
      `${row.action} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`,
      row.txid, `Inputs: ${[...row.spent, row.feeInput].join(', ')}`,
      ...row.outputs.map(item => `Output: ${item.quantity} KET · ${kas(item.kas)} · ${item.outpoint}`),
      row.received && `Reserve before: ${row.previousQuantity} KET / ${kas(row.previousReserve)} · Product ${row.before} → ${row.after}`,
      row.feeInputAsset && `Trading fee: ${row.feeInputNumerator}/1000 ${row.feeInputAsset} (pricing) · retained in reserves`,
      row.shares && `Shares: ${row.previousShares.a}/${row.previousShares.b} → ${row.nextShares.a}/${row.nextShares.b} · KAS output: ${kas(row.payment)} to ${row.recipient}`,
      `Fee: ${kas(row.fee)} · Mass: ${row.mass}`,
    ].filter(Boolean).join('\n')).join('\n\n');
    el('source').textContent = data.source;
    render();
  }
  for (const action of ['generate', 'mint', 'initialize', 'quote', 'swap', 'test', 'sweep']) {
    el(action).onclick = event => perform(event, async () => {
      const parameters = args();
      const result = await api(endpoint + action, parameters);
      if (action === 'quote') {
        quoteKey = JSON.stringify(parameters);
        const sell = parameters.direction === 'sell';
        const input = BigInt(result.input);
        const out = BigInt(result.received);
        const x = BigInt(data.pool.quantity);
        const y = BigInt(data.pool.kas);
        const impact = sell ? (input * y - out * x) * 10_000n / (input * y)
          : (input * x - out * y) * 10_000n / (input * x);
        el('preview').textContent = `Expected: ${sell ? kas(out) : out + ' KET'} · Price impact: ${Number(impact) / 100}%\nPool output: ${result.nextX} KET · ${kas(result.nextY)} · Fee calculated at submission.`;
        render();
        return;
      }
      if (result.reason) el('tests').textContent = `${result.state} · ${result.txid}\n${result.reason}`;
      quoteKey = null;
      await refresh();
    });
  }
  for (const id of ['role', 'direction', 'deposit', 'minimum', 'token']) {
    el(id).oninput = () => {
      quoteKey = null;
      el('preview').textContent = '';
      render();
    };
  }
  if (advanced) {
    el('member').oninput = render;
    el('shares').oninput = render;
    for (const action of ['allocate', 'add', 'remove', 'testlp']) {
      el(action).onclick = event => perform(event, async () => {
        const result = await api(endpoint + action, {
          outpoint: data.pool?.outpoint,
          role: el('member').value,
          token: action === 'allocate' ? data.live.find(item => item.role === 'issuer' && item.quantity > 1)?.outpoint : el('lp-token').value,
          amount: el('allocate-units').value,
          shares: el('shares').value,
          scenario: el('lp-case').value,
        });
        if (result.reason) el('tests').textContent = `${result.state} · ${result.txid}\n${result.reason}`;
        await refresh();
      });
    }
  }
  el('refresh').onclick = event => perform(event, refresh);
  await refresh();
}

async function initializeDao(wallet) {
  const el = name => $('dao-' + name);
  const memberNames = ['alice', 'bob', 'carol', 'dave'];
  let data;
  let busy = false;
  const proposal = () => data?.proposals.find(item => item.id === el('proposal').value);
  const params = () => ({ proposalId: proposal()?.id, outpoint: proposal()?.current?.outpoint, member: el('member').value });
  const metadata = () => ({ title: el('title').value, description: el('description').value });

  function render() {
    const selected = proposal();
    const current = selected?.current;
    const member = memberNames.indexOf(el('member').value);
    const mayVote = current?.status === 'Active' && !(current.mask & (1 << member));
    el('wallet').textContent = wallet ? 'Founder wallet connected. Fund it via Faucet to create proposals and cover fees.'
      : 'Create a Devnet wallet first.';
    el('overview').textContent = data?.id ? 'DAO ID ' + data.id + ' · ' +
      ['Active', 'Approved', 'Rejected'].map(state => state + ' ' +
        data.proposals.filter(item => item.current?.status === state).length).join(' · ') : '';
    el('members').replaceChildren(...Object.entries(data?.roles ?? {}).map(([role, address]) => {
      const row = document.createElement('li');
      const index = memberNames.indexOf(role);
      const voting = index >= 0 ? ' · Weight 1' + (current ? (current.mask & (1 << index) ? ' · Voted' : ' · Eligible') : '') : '';
      row.textContent = role + voting + ' · ' + address + ' · ' + data.keys[role];
      return row;
    }));
    el('current').textContent = selected ? [
      selected.type + ' · ' + selected.title, 'Proposal ID ' + selected.id, 'Description hash ' + selected.descriptionHash,
      'Proposer ' + selected.proposer, 'Recipient ' + selected.recipient, 'Proposed payment ' + kas(selected.payment),
      'Genesis ' + selected.history[0]?.txid, current ? current.status + ' · YES ' + current.yes + ' · NO ' + current.no +
        '\nCovenant ID ' + current.covenantId + '\nCurrent UTXO ' + current.outpoint :
        'Awaiting acceptance and live UTXO verification.',
    ].join('\n') : '';
    el('history').textContent = selected?.history.map(row => [
      row.action + (row.member ? ' · ' + row.member + (row.choice ? ' YES · signed' : ' NO · signed') : ''),
      'TXID ' + row.txid, 'Inputs ' + [row.spent, row.feeInput].filter(Boolean).join(', '),
      'State output ' + row.outpoint + ' · ' + kas(row.kas) + ' · Change ' + kas(row.change),
      'Mass ' + row.mass + ' · Fee ' + kas(row.fee), 'Acceptance ' + (row.confirmation?.state ?? row.state),
    ].join('\n')).join('\n\n') ?? '';
    el('generate').disabled = busy || !wallet || Boolean(data?.id);
    el('compile').disabled = busy || !data?.id;
    el('create').disabled = busy || !data?.id || data.proposals.some(item => item.history.at(-1)?.confirmation?.state !== 'accepted');
    el('yes').disabled = el('no').disabled = busy || !mayVote;
    el('test').disabled = busy || !current;
    el('refresh').disabled = busy;
  }

  async function refresh(preferred) {
    const selected = preferred ?? el('proposal').value;
    data = await api('dao/status');
    el('source').textContent = data.source;
    el('proposal').replaceChildren(...data.proposals.map(item => new Option(item.title + ' · ' + item.id.slice(0, 10), item.id)));
    if (data.proposals.some(item => item.id === selected)) el('proposal').value = selected;
    render();
  }

  async function run(action, body) {
    if (busy) return;
    busy = true;
    render();
    try {
      $('status').textContent = '';
      const result = action ? await api('dao/' + action, body) : null;
      if (action === 'compile') el('artifact').textContent = result.address + '\n' + result.bytecode;
      if (action === 'test') el('result').textContent = result.state + ' · ' + result.txid;
      await refresh(result?.proposalId);
    } catch (error) {
      $('status').textContent = error.message;
    } finally {
      busy = false;
      render();
    }
  }

  el('generate').onclick = () => run('generate', {});
  el('create').onclick = () => run('create', metadata());
  el('compile').onclick = () => run('compile', metadata());
  el('refresh').onclick = () => run();
  el('proposal').onchange = el('member').onchange = render;
  el('yes').onclick = () => run('vote', { ...params(), choice: 1 });
  el('no').onclick = () => run('vote', { ...params(), choice: 0 });
  el('test').onclick = () => run('test', { ...params(), choice: 1, scenario: el('scenario').value });
  await run();
}

async function initializePqLab(wallet) {
  const el = name => $('pq-' + name);
  const timing = ms => ms.toFixed(3) + ' ms';
  let state;
  let busy = false;
  const values = {
    'ml-dsa-44': [1312, 2420],
    'slh-dsa-sha2-128s': [32, 7856],
  };

  function render() {
    const algorithm = el('algorithm').value;
    const ready = state?.algorithm === algorithm;
    const [publicKeyBytes, signatureBytes] = values[algorithm];
    el('wallet').textContent = wallet ? 'Local wallet session connected. No balance required.' : 'Create a Devnet wallet to start the session.';
    el('generate').disabled = busy || !wallet;
    el('sign').disabled = busy || !ready;
    el('verify').disabled = el('test').disabled = busy || !ready || !state.signed;
    el('details').textContent = [
      'Public key ' + publicKeyBytes + ' bytes · Signature ' + signatureBytes + ' bytes',
      ...(ready ? ['Public key fingerprint ' + state.keyFingerprint, 'Key generation ' + timing(state.keygenMs)] : []),
      ...(ready && state.signed ? ['Signed message SHA-256 ' + state.signed.hash,
        'Signature ' + state.signed.signatureBytes + ' bytes · Signing ' + timing(state.signed.signMs)] : []),
    ].join('\n');
  }

  async function run(action, body) {
    if (busy) return;
    busy = true;
    el('algorithm').disabled = true;
    el('results').textContent = '';
    $('status').textContent = '';
    render();
    try {
      const result = await api('pq-lab/' + action, body);
      if (action === 'verify') {
        el('results').textContent = (result.valid ? 'Valid signature' : 'Rejected signature') +
          ' · Verification ' + timing(result.ms) + '\nMessage SHA-256 ' + result.hash;
      } else if (action === 'test') {
        el('results').textContent = Object.entries(result).map(([name, check]) =>
          name.replaceAll('-', ' ') + ' · ' + (check.valid ? 'unexpectedly valid' : 'rejected') + ' · ' + timing(check.ms)).join('\n');
      } else {
        state = result;
        if (state && action === 'status') el('algorithm').value = state.algorithm;
      }
    } catch (error) {
      $('status').textContent = error.message;
    } finally {
      busy = false;
      el('algorithm').disabled = false;
      render();
    }
  }

  el('algorithm').onchange = () => {
    el('results').textContent = '';
    render();
  };
  el('generate').onclick = () => run('generate', { algorithm: el('algorithm').value });
  for (const action of ['sign', 'verify', 'test']) {
    el(action).onclick = () => run(action, { message: el('message').value });
  }
  await run('status');
}

async function initializePaymentSuite(wallet) {
  const el = name => $('pay-' + name);
  const kind = $('payments-suite').dataset.kind;
  let data;
  let draft;
  function enable(name, available) {
    el(name).dataset.available = String(Boolean(available));
    el(name).disabled = !available;
  }
  const invoice = () => data?.invoices.find(item => item.id === el('selected')?.value);
  const payload = () => ({
    kind, invoiceId: invoice()?.id, amount: el('amount').value,
    payer: el('payer')?.value, input: el('input')?.value || undefined, destination: el('destination')?.value || undefined,
  });
  const describe = row => [
    `${row.network} · ${row.from} → ${row.to}`, `${kas(row.amount)} · ${row.amount} sompi`,
    `Inputs ${row.inputs.join(', ')}`, ...row.outputs.map(item => `Output ${item.index} · ${kas(item.amount)} · ${item.to}`),
    `Change ${kas(row.change)} · Mass ${row.mass} · Fee ${kas(row.fee)} · ${(Number(row.fee) / Number(row.amount) * 100).toFixed(2)}%`,
  ].join('\n');
  const clear = () => {
    draft = null;
    enable('submit', false);
    el('details').textContent = '';
  };
  function renderInvoice() {
    if (kind !== 'payment') return;
    const current = invoice();
    el('request').textContent = current ? [
      `${current.description} · ${kas(current.amount)} · ${current.status}`,
      `Invoice ${current.id} · ${current.address}`,
      `Created ${new Date(current.createdAt).toISOString()} · Expires ${new Date(current.expiresAt).toISOString()}`,
      ...(current.receipt ? [`Output ${current.receipt.txid}:${current.receipt.outputIndex} · ${current.receipt.confirmation?.state ?? 'pending'}`] : []),
      JSON.stringify(current.request),
    ].join('\n') : 'No invoices in this session.';
    el('qr').hidden = !current;
    if (current) el('qr').src = current.qr;
    enable('verify', !(!current));
    enable('preview', !(!current || Boolean(current.receipt)));
  }

  async function refresh(preferred) {
    const prior = preferred ?? el('selected')?.value;
    data = await api('payments/status');
    el('wallet').textContent = wallet ? 'Local Devnet · temporary participant keys' : 'Create a Devnet wallet first.';
    enable('setup', !(!wallet || Boolean(data.roles)));
    enable('preview', !(!data.roles));
    if (el('measure')) enable('measure', !(!data.roles));
    el('roles').replaceChildren(...Object.entries(data.roles ?? {}).map(([role, address]) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address });
      link.textContent = 'Fund';
      item.append(`${role} · ${address} · `, link);
      return item;
    }));
    if (kind === 'payment') {
      enable('invoice', !(!data.roles));
      el('selected').replaceChildren(...data.invoices.map(item => new Option(`${item.description} · ${item.status}`, item.id)));
      if (data.invoices.some(item => item.id === prior)) el('selected').value = prior;
      renderInvoice();
    }
    if (kind === 'tipping') {
      const creator = data.creator;
      el('creator').textContent = creator ?
        `${creator.name}\n${creator.description}\n${creator.receivingAddress}\n${creator.count} accepted tips · ${kas(creator.total)} received` : '';
    }
    el('history').textContent = data.payments.filter(row => row.kind === kind).map(row =>
      `${row.txid} · ${row.confirmation?.state ?? row.state}\n${describe(row)}`).reverse().join('\n\n');
  }

  el('setup').onclick = event => perform(event, async () => {
    await api('payments/setup', {});
    await refresh();
  });
  el('refresh').onclick = event => perform(event, () => refresh());
  el('preview').onclick = event => perform(event, async () => {
    clear();
    draft = await api('payments/preview', payload());
    el('details').textContent = describe(draft);
    enable('submit', true);
  });
  el('submit').onclick = event => perform(event, async () => {
    if (!draft) return;
    const { id } = draft;
    clear();
    try {
      const row = await api('payments/submit', { id });
      el('details').textContent = `${row.state} · ${row.txid}\n${describe(row)}`;
    } finally {
      await refresh();
    }
  });
  if (kind === 'payment') {
    el('invoice').onclick = event => perform(event, async () => {
      const created = await api('payments/invoice', { description: el('description').value,
        amount: el('invoice-amount').value, seconds: Number(el('seconds').value) });
      clear();
      el('amount').value = el('invoice-amount').value;
      await refresh(created.id);
    });
    el('selected').onchange = () => {
      clear();
      const current = invoice();
      if (current) el('amount').value = kas(current.amount).split(' ')[0];
      renderInvoice();
    };
    el('verify').onclick = event => perform(event, async () => {
      const checked = await api('payments/verify', { invoiceId: invoice().id, txid: el('txid').value,
        outputIndex: Number(el('index').value) });
      el('details').textContent = checked.confirmation?.state ?? checked.status;
      await refresh();
    });
  }
  if (kind === 'tipping') {
    for (const button of el('presets').querySelectorAll('[data-tip]')) button.onclick = () => {
      el('amount').value = button.dataset.tip;
      clear();
    };
  }
  if (kind === 'micropayment') {
    el('measure').onclick = event => perform(event, async () => {
      clear();
      const rows = await api('payments/measure', payload());
      el('measurements').textContent = rows.map(row =>
        `${row.kas} KAS · ${row.sompi} sompi · SDK ${row.sdk} · node ${row.node}\n` +
        (row.reason ?? `${row.inputs.length} inputs / ${row.outputs.length} outputs · Change ${kas(row.change)} · Mass ${row.mass} · Fee ${kas(row.fee)} · ${row.feeRatio.toFixed(2)}%${row.withinFeeCap ? '' : ' · exceeds app fee cap'}`)).join('\n\n');
    });
  }
  for (const input of ['amount', 'destination', 'input', 'payer']) el(input)?.addEventListener('input', clear);
  await refresh();
}

async function initializeSubscription(wallet) {
  const el = name => $('sub-' + name);
  let data;
  let draftId;
  let busy = false;
  const selected = (list, id) => data?.[list].find(item => item.id === el(id).value);
  const manual = () => selected('manual', 'manual');
  const contract = () => selected('contracts', 'contract');
  const plan = () => selected('plans', 'plans');
  function options(id, items, label, preferred) {
    const value = preferred ?? el(id).value;
    el(id).replaceChildren(...items.map(item => new Option(label(item), item.id)));
    if (items.some(item => item.id === value)) el(id).value = value;
  }

  function render() {
    const item = manual();
    const active = contract();
    const live = active?.current;
    const invoice = item?.invoices.at(-1);
    el('setup').disabled = busy || !wallet || Boolean(data?.roles);
    el('plan').disabled = busy || !data?.roles;
    el('subscribe').disabled = el('deposit').disabled = busy || !plan();
    el('invoice').disabled = busy || item?.status !== 'Active' || Boolean(invoice && invoice.status !== 'Paid');
    el('preview').disabled = busy || item?.status !== 'Active' || !invoice || Boolean(invoice.receipt);
    el('submit').disabled = busy || !draftId;
    el('stop').disabled = busy || item?.status !== 'Active';
    el('cancel').disabled = busy || !live;
    el('pay').disabled = busy || !live || BigInt(data.daa) < BigInt(live.nextDaa);
    el('manual-details').textContent = item ? [
      `${item.mode} · ${item.status} · ${item.remaining} periods remaining`,
      item.paidThrough ? 'Paid through ' + new Date(item.paidThrough).toISOString() : '',
      ...item.invoices.map(row => `${row.id} · ${kas(row.amount)} · ${row.status} · ${row.address}` +
        (row.receipt ? `\n${row.receipt.txid}:${row.receipt.outputIndex} · ${row.receipt.confirmation?.state ?? 'pending'}` : '')),
    ].filter(Boolean).join('\n') : '';
    el('current').textContent = active ? [
      `Genesis ${active.id} · DAA ${data.daa}`,
      live ? `Active · ${live.remaining} remaining · ${active.history[0].remaining - live.remaining} completed · ${kas(live.kas)} remaining\nCurrent UTXO ${live.outpoint}\nEarliest next payment DAA ${live.nextDaa}` :
        `${active.uncertain ? 'Submission outcome unknown; refresh to reconcile candidate TXIDs.' : active.history.at(-1).confirmation?.state === 'accepted' ? active.history.at(-1).status : 'Pending'}`,
      ...(active.uncertain ?? []).map(row => row.txid),
      `Covenant ID ${active.history[0].covenantId}`,
    ].join('\n') : '';
    const billed = data?.manual.flatMap(sub => sub.invoices).filter(row => row?.receipt?.acceptedAt) ?? [];
    const paid = data?.contracts.flatMap(sub => sub.history).filter(row =>
      row.operation === 'pay' && row.confirmation?.state === 'accepted') ?? [];
    const claimable = data?.contracts.filter(sub => sub.current && BigInt(sub.current.nextDaa) <= BigInt(data.daa)).length ?? 0;
    const total = [...billed.map(row => row.receipt.amount), ...paid.map(row => row.paid)]
      .reduce((sum, amount) => sum + BigInt(amount), 0n);
    el('provider').textContent = data?.roles ? [
      data.roles.provider.address,
      `${data.manual.filter(sub => sub.status === 'Active').length} active invoice subscriptions · ${data.contracts.filter(sub => sub.current).length} active covenant subscriptions`,
      `${claimable} claimable now · ${kas(total)} confirmed receipts`,
    ].join('\n') : '';
    el('history').textContent = (active?.history ?? []).map(row => [
      `${row.operation} · ${row.txid} · ${row.confirmation?.state ?? row.state}`,
      `Inputs ${[row.spent, row.feeInput].filter(Boolean).join(', ')}`,
      ...(row.kas ? [`State output 0 · ${row.outpoint} · ${kas(row.kas)}`] : []),
      ...(row.paid ? [`Output ${row.payoutIndex} · ${kas(row.paid)} → ${row.destination}`] : []),
      `Change ${kas(row.change)} · Fee ${kas(row.fee)} · Mass ${row.mass} · Script ${row.scriptBytes} bytes`,
      `Locktime ${row.locktime} · State input sequence ${row.sequence}`,
    ].join('\n')).join('\n\n');
  }

  async function refresh(preferred) {
    data = await api('subscription/status');
    options('plans', data.plans, item => item.name, preferred?.delay && !preferred.history && !preferred.subscriptionId ? preferred.id : undefined);
    options('manual', data.manual, item => item.mode + ' · ' + item.id.slice(0, 8), preferred?.mode ? preferred.id : undefined);
    options('contract', data.contracts, item => item.id.slice(0, 12), preferred?.subscriptionId);
    el('source').textContent = data.source;
    el('roles').replaceChildren(...Object.entries(data.roles ?? {}).map(([name, role]) => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address: role.address });
      link.textContent = 'Fund';
      li.append(`${name} · ${role.address} · ${role.key} · `, link);
      return li;
    }));
  }

  async function run(action, body) {
    if (busy) return;
    busy = true;
    $('status').textContent = '';
    render();
    try {
      const result = action ? await api('subscription/' + action, body) : null;
      await refresh(result);
      if (action === 'preview') {
        draftId = result.id;
        $('status').textContent = `Devnet · ${kas(result.amount)} → ${result.to} · Fee ${kas(result.fee)} · Mass ${result.mass}`;
      } else {
        draftId = null;
      }
    } catch (error) {
      $('status').textContent = error.message;
    } finally {
      busy = false;
      render();
    }
  }
  const interval = () => ({ id: contract()?.id, outpoint: contract()?.current?.outpoint, executor: el('executor').value });
  el('setup').onclick = () => run('setup', {});
  el('refresh').onclick = () => run();
  el('plan').onclick = () => run('plan', { name: el('name').value, delay: Number(el('delay').value) });
  el('subscribe').onclick = () => run('subscribe', { planId: plan()?.id, mode: el('mode').value });
  el('deposit').onclick = () => run('deposit', { planId: plan()?.id });
  for (const action of ['invoice', 'preview', 'submit', 'stop']) {
    el(action).onclick = () => run(action, { id: manual()?.id, draftId });
  }
  for (const action of ['pay', 'cancel']) el(action).onclick = () => run(action, interval());
  for (const id of ['plans', 'manual', 'contract']) el(id).onchange = () => { draftId = null; render(); };
  await run();
}

async function initializeOracle(wallet) {
  const el = id => $('oracle-' + id);
  const stable = location.pathname === '/stablecoin-oracle';
  const endpoint = stable ? 'stableoracle/' : 'oracle/';
  if (stable) {
    document.title = 'Stablecoin Oracle';
    document.querySelector('h1').textContent = 'Stablecoin Oracle';
    const link = document.createElement('a');
    link.href = '/stablecoin';
    link.textContent = 'Stablecoin';
    document.querySelector('nav').append(' ', link);
  }
  let data;
  let signedReport;
  const price = value => (value / 100_000_000).toFixed(8) + ' USD';
  function enable(id, available) {
    el(id).disabled = !available;
    el(id).dataset.available = String(Boolean(available));
  }
  function condition() {
    const payment = data.payments.find(row => row.outpoint === el('payment').value);
    const satisfied = payment && data.feed && data.feed.price <= payment.threshold && data.feed.round >= payment.minimumRound;
    el('condition').textContent = payment
      ? `Price ≤ ${price(payment.threshold)} · Round ≥ ${payment.minimumRound} · ${satisfied ? 'Satisfied' : 'Waiting for a qualifying price and round'}`
      : 'Select an accepted payment.';
    enable('pay', satisfied);
    enable('refund', payment);
  }
  async function refresh() {
    data = await api(endpoint + 'status');
    const feed = data.feed;
    const previous = data.history.filter(row => ['initialize', 'publish'].includes(row.action) &&
      row.confirmation?.state === 'accepted').at(-2)?.created[0];
    el('wallet').textContent = wallet ? `Temporary key session expires at ${wallet.expiresAt}.` : 'Create a temporary wallet first.';
    el('roles').replaceChildren(...Object.entries(data.roles ?? {}).map(([role, address]) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address });
      link.textContent = 'Fund ' + role;
      item.append(role, ' · ', link);
      if ('abc'.includes(role)) item.append(' · ' + data.publisherKeys['abc'.indexOf(role)]);
      return item;
    }));
    el('feed').textContent = feed ? [
      `Oracle ID: ${data.identity}`, `Covenant ID: ${feed.covenantId}`, `Current UTXO: ${feed.outpoint}`,
      `Price: ${price(feed.price)} · Round ${feed.round}`,
      previous && `Previous price: ${price(previous.price)}`,
      `Publisher observation: ${new Date(feed.observed * 1000).toISOString()}`,
      'Accepted · 1 KAS locked',
    ].filter(Boolean).join('\n') : 'No accepted feed.';
    const selected = el('payment').value;
    el('payment').replaceChildren(...data.payments.map(row =>
      new Option(`${price(row.threshold)} · ${row.outpoint}`, row.outpoint)));
    if (data.payments.some(row => row.outpoint === selected)) el('payment').value = selected;
    condition();
    enable('generate', wallet && !data.roles);
    for (const id of ['message', 'sign', 'sweep']) enable(id, data.roles);
    enable('aggregate', data.reports.length === 3);
    enable('verifymessage', signedReport);
    enable('initialize', data.roles && !data.history.some(row => row.action === 'initialize'));
    for (const id of ['publish', 'close', 'lock']) enable(id, feed);
    el('reports').textContent = data.reports.map(row => `Publisher ${row.role.toUpperCase()} · Round ${row.round} · ${price(row.price)}`).join('\n');
    el('median').textContent = data.median ? `Verified off-chain median: ${price(data.median)}` : '';
    el('source').textContent = [data.source.feed, data.source.consumer].join('\n\n');
    el('history').textContent = data.history.toReversed().map(row => [
      `${row.action} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`, row.txid,
      `Inputs: ${[...row.spent, row.feeInput].join(', ')}`,
      ...row.created.map(out => `Output: ${out.outpoint} · ${kas(out.kas)} · ${out.address}${out.round ? ` · Round ${out.round} · ${price(out.price)} · ${out.covenantId}` : ''}`),
      `Mass: ${row.mass} · Network fee: ${kas(row.fee)}`,
    ].join('\n')).join('\n\n');
  }
  el('payment').onchange = condition;
  el('refresh').onclick = event => perform(event, refresh);
  for (const action of ['generate', 'message', 'sign', 'verifymessage', 'aggregate', 'initialize', 'publish', 'close', 'lock', 'pay', 'refund', 'sweep']) {
    el(action).onclick = event => perform(event, async () => {
      const result = await api(endpoint + action, {
        outpoint: data.feed?.outpoint, payment: el('payment').value, price: el('price').value,
        round: el('round').value, threshold: el('threshold').value, minimumRound: el('minimum').value,
        report: signedReport, approvals: [...el('approvals').value], role: el(action === 'sweep' ? 'return-role' : 'publisher').value,
      });
      if (action === 'sign') signedReport = result;
      if (action === 'verifymessage') status.textContent = 'Signature, domain and round verified.';
      if (action === 'message' || action === 'sign') {
        el('report').textContent = [result.message, result.signature].filter(Boolean).join('\n\n');
      }
      if (result.txid) status.textContent = result.txid;
      await refresh();
    });
  }
  await refresh();
}

async function initializeLending(wallet) {
  const el = name => $('lending-' + name);
  let state;
  const dollars = scaled => {
    const units = BigInt(scaled) / 100_000_000n;
    return `${units / 100_000_000n}.${String(units % 100_000_000n).padStart(8, '0')} USD`;
  };
  const enable = (name, available) => {
    el(name).disabled = !available;
    el(name).dataset.available = String(Boolean(available));
  };
  function select(name, rows, key, label) {
    const value = el(name).value;
    el(name).replaceChildren(...rows.map(row => new Option(label(row), row[key])));
    if (rows.some(row => row[key] === value)) el(name).value = value;
  }
  function render() {
    const ready = Object.keys(state.roles).length > 0;
    const token = state.live.find(row => row.outpoint === el('token').value);
    const second = state.live.find(row => row.outpoint === el('second').value);
    const loan = state.live.find(row => row.outpoint === el('loan').value);
    const offer = state.offers.find(row => row.id === el('offer-choice').value);
    enable('generate', wallet && !ready);
    enable('mint', ready && !state.history.some(row => row.action === 'mint'));
    enable('allocate', token);
    enable('merge', token && second && token.outpoint !== second.outpoint && token.role === second.role &&
      token.covenantId === second.covenantId);
    enable('offer', token?.role === 'lender');
    enable('accept', offer?.status === 'offered');
    enable('cancel', offer?.status === 'offered');
    enable('add', loan);
    enable('repay', loan && token?.role === 'borrower' && token.quantity === loan.debt && token.covenantId === loan.asset);
    enable('default', loan && BigInt(state.daa) > BigInt(loan.deadline));
    enable('certify', loan?.valuation?.eligible);
    enable('retire', token && !state.live.some(row => row.name === 'loan'));
    enable('sweep', ready);
    el('position').textContent = loan ? [
      `Loan ID: ${loan.id}`, `Covenant ID: ${loan.covenantId} · Outpoint: ${loan.outpoint}`,
      `Asset ID: ${loan.asset}`, `Collateral: ${kas(loan.kas)} · Principal: ${loan.principal} · Interest: ${loan.interest} · Debt: ${loan.debt} units`,
      `Deadline DAA: ${loan.deadline} · Active`,
      loan.minimumRound && `Oracle ID: ${loan.oracleIdentity} · Minimum round: ${loan.minimumRound}`,
      loan.valuation && `Collateral value: ${dollars(loan.valuation.collateralValueScaled)} · Collateral ratio: ${Number(loan.valuation.collateralRatioBps) / 100}% · LTV: ${Number(loan.valuation.ltvBps) / 100}%`,
    ].filter(Boolean).join('\n') : 'No active loan selected.';
  }
  async function refresh() {
    state = await api('lending/status');
    el('wallet').textContent = wallet ? `Temporary wallet expires at ${wallet.expiresAt}.` : 'Create a temporary wallet first.';
    el('roles').replaceChildren(...Object.entries(state.roles).map(([role, addr]) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address: addr });
      link.textContent = 'Fund ' + role;
      item.append(role, ' · ', link);
      return item;
    }));
    const tokens = state.live.filter(row => row.name === 'token');
    const loans = state.live.filter(row => row.name === 'loan');
    const label = row => `${row.role} · ${row.quantity} units · ${row.outpoint}`;
    select('token', tokens, 'outpoint', label);
    select('second', tokens, 'outpoint', label);
    select('loan', loans, 'outpoint', row => `${row.id} · ${kas(row.kas)} · ${row.debt} units owed`);
    select('offer-choice', state.offers.filter(row => row.status === 'offered'), 'id',
      row => `${row.principal} units · ${row.interest} interest · ${kas(row.collateral)} collateral`);
    const total = loans.reduce((sum, row) => sum + BigInt(row.kas), 0n);
    el('overview').textContent = `DAA ${state.daa} · ${loans.length} active · ${kas(total)} locked · ${loans.reduce((sum, row) => sum + row.debt, 0)} units owed` +
      (state.oracle ? ` · Oracle ${(state.oracle.price / 1e8).toFixed(8)} USD · Round ${state.oracle.round}` : '');
    const outputs = new Map(state.history.flatMap(row => row.created.map(out => [out.outpoint, out])));
    const describeOutput = out => [
      `${kas(out.kas)} · ${out.outpoint}`,
      out.name === 'token' && `${out.quantity} units · ${out.role}`,
      out.name === 'loan' && `${out.debt} units owed · Loan ${out.id}`,
      out.name === 'feed' && `Oracle ${out.oracleIdentity ?? state.oracle?.identity ?? ''} · Round ${out.round}`,
      out.covenantId,
    ].filter(Boolean).join(' · ');
    el('history').textContent = state.history.toReversed().map(row => [
      `${row.action} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`, row.txid,
      row.loanId && `Loan ID: ${row.loanId}`,
      `Inputs: ${[...row.spent, row.feeInput].join(', ')}`,
      ...row.spent.filter(point => outputs.has(point)).map(point => `Spent: ${describeOutput(outputs.get(point))}`),
      ...row.created.map(out => `Output: ${describeOutput(out)} · ${out.address}`),
      `Mass: ${row.mass} · Network fee: ${kas(row.fee)}`,
    ].filter(Boolean).join('\n')).join('\n\n');
    el('source').textContent = [state.source.token, state.source.loan].join('\n\n');
    render();
  }
  for (const id of ['token', 'second', 'loan', 'offer-choice']) el(id).onchange = render;
  for (const action of ['generate', 'mint', 'allocate', 'merge', 'offer', 'cancel', 'accept', 'add', 'repay',
    'default', 'certify', 'retire', 'sweep']) {
    el(action).onclick = event => perform(event, async () => {
      const result = await api('lending/' + action, {
        token: el('token').value, second: el('second').value, loan: el('loan').value, offer: el('offer-choice').value,
        units: el('units').value, role: el(action === 'sweep' ? 'return-role' : 'recipient').value,
        interest: el('interest').value, collateral: el('collateral').value, delay: el('delay').value,
        amount: el('amount').value, oracle: el('oracle').checked,
      });
      if (result.txid) status.textContent = result.txid;
      await refresh();
    });
  }
  el('refresh').onclick = event => perform(event, refresh);
  await refresh();
}

async function initializeStablecoin(wallet) {
  const el = id => $('stablecoin-' + id);
  let data;
  const ratio = (amount, cents) => cents && data.oracle
    ? String(BigInt(amount) * BigInt(data.oracle.price) / (10000000000n * BigInt(cents))) : null;
  const percent = basis => basis === null ? '—' : (Number(basis) / 100).toFixed(2) + '%';
  const dollars = value => (value / 100_000_000).toFixed(8) + ' USD';
  const collateralValue = amount => {
    if (!data.oracle) return '—';
    const cents = BigInt(amount) * BigInt(data.oracle.price) / 100_000_000_000_000n;
    return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')} USD`;
  };
  function enable(id, allowed) {
    el(id).disabled = !allowed;
    el(id).dataset.available = String(Boolean(allowed));
  }
  function select(id, rows, format) {
    const chosen = el(id).value;
    el(id).replaceChildren(...rows.map(row => new Option(format(row), row.outpoint)));
    if (rows.some(row => row.outpoint === chosen)) el(id).value = chosen;
  }
  function render() {
    const positions = data.live.filter(row => row.name === 'position' && row.covenantId === data.protocol?.covenantId);
    const tokens = data.live.filter(row => row.name === 'token' && row.covenantId === data.protocol?.covenantId);
    const position = positions.find(row => row.outpoint === el('position').value);
    const token = tokens.find(row => row.outpoint === el('token').value);
    const second = tokens.find(row => row.outpoint === el('second').value);
    const possible = data.oracle && data.authority && data.oracle.price > 0 && data.oracle.price <= 100_000_000 &&
      /^[1-9]\d{0,10}$/.test(el('lock').value) && /^[1-9]\d{0,3}$/.test(el('mint-units').value);
    const amount = possible ? BigInt(el('lock').value) : 0n;
    const units = possible ? BigInt(el('mint-units').value) : 0n;
    const supply = data.authority ? data.authority.minted - data.authority.burned : 0;
    const maximum = possible ? Math.min(1000 - supply, Number(amount * BigInt(data.oracle.price) / 150_000_000_000_000n)) : 0;
    const total = positions.reduce((sum, row) => sum + BigInt(row.kas), 0n);
    const debt = positions.reduce((sum, row) => sum + row.units, 0);
    const audited = data.authority ?? data.history.flatMap(row => row.created).filter(row =>
      row.name === 'authority' && row.covenantId === data.protocol?.covenantId).at(-1);
    el('preview').textContent = possible
      ? `Preview · Lock ${kas(amount)} (${collateralValue(amount)}) · Mint ${units} units · ${percent(ratio(amount, units))} ratio · Maximum ${maximum} units`
      : 'An accepted authority and Oracle price are required.';
    el('overview').textContent = [
      `Asset ID: ${data.protocol?.covenantId ?? '—'}`,
      `Minted: ${audited?.minted ?? 0} · Burned: ${audited?.burned ?? 0} · Circulating supply: ${supply} units`,
      `Total collateral: ${kas(total)} · Outstanding debt: ${debt} units · Ratio: ${percent(ratio(total, debt))}`,
      data.oracle && `Oracle: ${dollars(data.oracle.price)} · Round ${data.oracle.round}`,
    ].filter(Boolean).join('\n');
    const positionRatio = position ? ratio(position.kas, position.units) : null;
    el('details').textContent = position
      ? `${position.role} · Position ${position.position} · ${kas(position.kas)} (${collateralValue(position.kas)}) · ${position.units} debt · Ratio ${percent(positionRatio)}` +
        (positionRatio !== null && BigInt(positionRatio) < 12500n ? ' · Below the 125% reference threshold' : '')
      : 'No active position selected.';
    el('balances').textContent = ['alice', 'bob', 'carol'].map(role =>
      `${role}: ${tokens.filter(row => row.role === role).reduce((sum, row) => sum + row.units, 0)} units`).join(' · ');
    enable('generate', wallet && !Object.keys(data.roles).length);
    enable('genesis', data.oracle && !data.protocol && Object.keys(data.roles).length);
    enable('mint', possible && amount >= 100_000_000n && amount <= 10_000_000_000n && units <= maximum);
    enable('add', position);
    enable('repay', data.authority && position && token && token.role === position.role && token.units <= position.units);
    enable('move', token);
    enable('merge', token && second && token.outpoint !== second.outpoint && token.role === second.role);
    enable('close', data.authority && !supply);
    enable('sweep', Object.keys(data.roles).length);
  }
  async function refresh() {
    data = await api('stablecoin/status');
    el('wallet').textContent = wallet ? `Temporary wallet expires at ${wallet.expiresAt}.` : 'Create a temporary wallet first.';
    el('roles').replaceChildren(...Object.entries(data.roles).map(([role, address]) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address });
      link.textContent = 'Fund ' + role;
      item.append(link);
      return item;
    }));
    const own = data.live.filter(row => row.covenantId === data.protocol?.covenantId);
    const tokens = own.filter(row => row.name === 'token');
    const label = row => `${row.role} · ${row.units} units · ${row.outpoint}`;
    select('token', tokens, label);
    select('second', tokens, label);
    select('position', own.filter(row => row.name === 'position'), label);
    el('history').textContent = data.history.toReversed().map(row => [
      `${row.action} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state} · ${row.txid}`,
      `Inputs: ${[...row.spent, row.feeInput].join(', ')}`,
      ...row.created.map(out => `Output: ${out.outpoint} · ${kas(out.kas)} · ${out.name ?? out.address}${out.covenantId ? ` · ${out.covenantId}` : ''}`),
      row.accounting && `Supply: ${row.accounting.previousMinted - (row.accounting.previousBurned ?? row.accounting.burned)} → ${row.accounting.minted - row.accounting.burned} · Position debt: ${row.accounting.previousDebt} → ${row.accounting.debt} · Minted ${row.accounting.minted} · Burned ${row.accounting.burned}`,
      `Mass: ${row.mass} · Network fee: ${kas(row.fee)}`,
    ].filter(Boolean).join('\n')).join('\n\n');
    el('source').textContent = data.source;
    render();
  }
  for (const id of ['position', 'token', 'second', 'lock', 'mint-units']) el(id).oninput = render;
  for (const action of ['generate', 'genesis', 'mint', 'add', 'repay', 'move', 'merge', 'close', 'sweep']) {
    el(action).onclick = event => perform(event, async () => {
      const role = action === 'mint' ? el('member').value : action === 'sweep' ? el('return-role').value : el('recipient').value;
      const result = await api('stablecoin/' + action, {
        role, authority: data.authority?.outpoint, position: el('position').value,
        token: el('token').value, second: el('second').value,
        units: el(action === 'mint' ? 'mint-units' : 'units').value,
        collateral: el(action === 'add' ? 'add-amount' : 'lock').value,
      });
      if (result.txid) status.textContent = result.txid;
      await refresh();
    });
  }
  el('refresh').onclick = event => perform(event, refresh);
  await refresh();
}

async function initializeTreasury(wallet) {
  const el = id => $('treasury-' + id);
  const members = ['Alice', 'Bob', 'Carol'];
  let data;
  function enable(id, available) {
    el(id).disabled = !available;
    el(id).dataset.available = String(Boolean(available));
  }

  function render() {
    const selected = data.live.find(row => row.outpoint === el('proposal').value);
    const bit = 2 ** members.findIndex(name => name.toLowerCase() === el('member').value);
    const delay = selected && selected.yes >= 2 ? BigInt(selected.daa) + BigInt(selected.delay) - BigInt(data.daa) : null;
    const available = data.treasury && selected ? BigInt(data.treasury.kas) - BigInt(selected.amount) : null;
    const funded = selected && available !== null && (selected.close ? available === 0n : available >= 100000000n);
    el('details').textContent = selected ? [
      `Proposal ID: ${selected.id}`, `Outpoint: ${selected.outpoint}`, `Treasury: ${selected.target}`,
      `${selected.title} · ${selected.text || 'No description'}`, `Description hash: ${selected.description}`,
      `YES ${selected.yes} · NO ${selected.no} · ${selected.yes >= 2 ? 'Approved' : selected.no >= 2 ? 'Rejected' : 'Active'}`,
      `Voted: ${members.filter((_, i) => selected.bitmap & (2 ** i)).join(', ') || '—'}`,
      `Pay ${kas(selected.amount)} to ${data.roles[selected.recipientRole]}`,
      available !== null && `Treasury before: ${kas(data.treasury.kas)} · After: ${funded ? kas(available) : 'Insufficient or changed funds'}`,
      delay !== null && `Remaining delay: ${delay > 0n ? delay : 0n} DAA`,
    ].filter(Boolean).join('\n') : 'No live Proposal selected.';
    enable('vote', selected && selected.yes < 2 && selected.no < 2 && !(selected.bitmap & bit));
    enable('execute', funded && selected.yes === 2 && delay <= 0n);
    enable('retire', selected?.no === 2);
    el('amount').disabled = el('close').checked;
  }

  async function refresh() {
    data = await api('treasury/status');
    const ready = Object.keys(data.roles).length > 0;
    const proposals = data.live.filter(row => row.name === 'proposal' && row.covenantId === data.registryGenesis?.covenantId);
    const chosen = el('proposal').value;
    el('proposal').replaceChildren(...proposals.map(row =>
      new Option(`${row.title} · ${kas(row.amount)} · ${row.outpoint}`, row.outpoint)));
    if (proposals.some(row => row.outpoint === chosen)) el('proposal').value = chosen;
    el('wallet').textContent = wallet ? `Temporary wallet expires at ${wallet.expiresAt}.` : 'Create a temporary wallet first.';
    el('roles').replaceChildren(...Object.entries(data.roles).map(([role, address]) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '/faucet?' + new URLSearchParams({ address });
      link.textContent = 'Fund ' + role;
      item.append(link);
      if (members.some(member => member.toLowerCase() === role)) item.append(' · ' + data.memberKeys[members.findIndex(member => member.toLowerCase() === role)]);
      return item;
    }));
    el('governance').textContent = [
      `DAO ID: ${data.dao ?? '—'}`, `Governance Covenant ID: ${data.registryGenesis?.covenantId ?? '—'}`,
      `Active: ${proposals.filter(row => row.yes < 2 && row.no < 2).length} · Approved: ${proposals.filter(row => row.yes === 2).length} · Executed: ${data.history.filter(row => row.action === 'execute' && row.confirmation?.state === 'accepted').length}`,
    ].join('\n');
    el('overview').textContent = [
      `Treasury ID: ${data.treasuryGenesis?.covenantId ?? '—'} · DAA: ${data.daa}`,
      `Balance: ${kas(data.treasury?.kas ?? '0')}`,
      `Approved spending: ${kas(proposals.filter(row => row.yes === 2).reduce((total, row) => total + BigInt(row.amount), 0n))} · no reserved balance`,
    ].join('\n');
    el('history').textContent = data.history.toReversed().map(row => [
      `${row.action} · ${row.confirmation ? acceptanceText(row.confirmation) : row.state}`, row.txid,
      row.proposalId && `Proposal: ${row.proposalId}`, `Inputs: ${[...row.spent, row.feeInput].join(', ')}`,
      ...row.created.map(out => `Output: ${out.outpoint} · ${kas(out.kas)} · ${out.covenantId ?? out.address}`),
      `Mass: ${row.mass} · Network fee: ${kas(row.fee)}`,
    ].filter(Boolean).join('\n')).join('\n\n');
    el('source').textContent = [data.source.governance, data.source.treasury].join('\n\n');
    enable('generate', wallet && !ready);
    enable('registry', ready && !data.registryGenesis);
    enable('initialize', data.registry && !data.treasuryGenesis);
    enable('deposit', data.treasury);
    enable('propose', data.treasury && data.registry);
    enable('retireregistry', data.registry && !data.treasury && proposals.length === 0);
    enable('sweep', ready);
    render();
  }

  for (const id of ['proposal', 'member', 'close']) el(id).onchange = render;
  for (const action of ['generate', 'registry', 'initialize', 'deposit', 'propose', 'vote', 'execute', 'retire', 'retireregistry', 'sweep']) {
    el(action).onclick = event => perform(event, async () => {
      const result = await api('treasury/' + action, {
        treasury: data.treasury?.outpoint, proposal: el('proposal').value,
        title: el('title').value, description: el('description').value, recipient: el('recipient').value,
        member: el('member').value, choice: el('choice').value, close: el('close').checked, delay: el('delay').value,
        amount: el(['initialize', 'deposit'].includes(action) ? 'deposit-amount' : 'amount').value,
        role: el('return-role').value,
      });
      if (result.txid) status.textContent = result.txid;
      await refresh();
    });
  }
  el('refresh').onclick = event => perform(event, refresh);
  await refresh();
}

async function initializeRecovery(wallet) {
  const el = id => $('recovery-' + id);
  const guardians = ['alice', 'bob', 'carol'];
  let data;
  function render() {
    const { live, draft, history, roles } = data;
    const pending = live?.state.pending;
    const remaining = pending ? BigInt(live.readyDaa) - BigInt(data.daa) : 0n;
    const last = history.at(-1);
    const ready = Boolean(last?.confirmation?.state === 'accepted' && !data.uncertain.length);
    const active = Boolean(live && ready && !pending);
    el('wallet').textContent = wallet?.address ? 'Development wallet connected' : 'Generate a development wallet on the Wallet page first.';
    el('state').textContent = [
      `Wallet ID: ${data.tag ?? "—"}\nGuardians: 2 of 3\nDAA score: ${data.daa}`,
      live ? `${pending ? 'Pending Recovery' : 'Active'} · ${kas(live.kas)} · Nonce ${live.state.nonce}`
        : ready && last.action === 'close' ? 'Closed' : last ? 'No matching live UTXO' : 'Wallet not funded',
      live && `Owner: ${live.state.owner} · ${data.keys[live.state.owner]}`,
      live && `Outpoint: ${live.outpoint}\nCovenant ID: ${live.covenantId}\nRecovery delay: ${live.state.delay} DAA`,
      pending && `Replacement: ${live.state.candidate}\nIncluded at: ${live.creationDaa}\nEligible at: ${live.readyDaa}\nRemaining: ${remaining > 0n ? remaining : 0n} DAA`,
      last && `Latest transaction: ${last.confirmation?.state ?? last.state}`,
      data.uncertain.length && `Reconciling: ${data.uncertain.map(row => row.txid).join(', ')}`,
    ].filter(Boolean).join('\n');
    el('source').textContent = data.source;
    el('history').textContent = [...history, ...data.sweeps].map(row =>
      [`${row.action ?? 'Return ' + row.role} · ${row.txid} · ${row.confirmation?.state ?? row.state}`,
        `Fee: ${kas(row.fee)} · Change: ${kas(row.change)}`, row.spent && `Spent: ${row.spent}`,
        row.mass && `Mass: ${row.mass} · Inputs: ${row.inputCount} · Outputs: ${row.outputCount}`,
        row.previous && `Previous state: ${JSON.stringify(row.previous)}`,
        row.feeInput && `Fee input: ${row.feeInput}`,
        ...(row.created ?? []).map(item => `${item.outpoint} · ${kas(item.kas)} · ${item.address}\n${item.state ? JSON.stringify(item.state) : ''}`),
      ].filter(Boolean).join('\n')).join('\n\n');
    const selectedRole = el('role').value;
    el('roles').replaceChildren(...Object.entries(roles).map(([role, address]) => {
      const item = document.createElement('li');
      item.textContent = `${role} · ${address} · ${data.keys[role]}`;
      return item;
    }));
    el('role').replaceChildren(...Object.keys(roles).map(role => new Option(role, role, false, role === selectedRole)));
    el('draft').textContent = draft ? [
      `Recovery commitment (TXID): ${draft.txid}\nState input: ${draft.spent}\nFee input: ${draft.feeInput}`,
      `Successor: ${draft.created[0].address} · ${kas(draft.created[0].kas)}\n${JSON.stringify(draft.created[0].state)}`,
      `Fee: ${kas(draft.fee)} · Change: ${kas(draft.change)} · Candidate proof present`,
      `Guardian approvals: ${draft.approvals.length}/2 · ${draft.approvals.join(', ')}`,
    ].join('\n') : '';
    const available = {
      generate: wallet?.address && !data.keys, compile: data.keys, create: data.keys && !last,
      deposit: active, pay: active, close: active, prepare: active, submit: active && draft?.approvals.length === 2,
      cancel: ready && pending, finalize: ready && pending && remaining <= 0n,
      test: live && ready, race: live && ready, sweep: ready && last.action === 'close',
    };
    for (const guardian of guardians) {
      available[guardian] = active && draft?.pair.includes(guardian) && !draft.approvals.includes(guardian);
    }
    for (const [id, enabled] of Object.entries(available)) el(id).disabled = !enabled;
  }
  async function refresh() {
    data = await api('recovery/status');
    render();
  }
  for (const id of ['generate', 'compile', 'create', 'deposit', 'pay', 'close', 'prepare', 'submit',
    ...guardians, 'cancel', 'finalize', 'test', 'race', 'sweep']) {
    el(id).onclick = event => perform(event, async () => {
      const action = guardians.includes(id) ? 'approve' : id;
      const result = await api('recovery/' + action, {
        outpoint: data.live?.outpoint, txid: data.draft?.txid, guardian: id,
        amount: el('amount').value, delay: el('delay').value, candidate: el('candidate').value,
        pair: el('pair').value, recipient: el('recipient').value, scenario: el('scenario').value,
        mode: el('mode').value, role: el('role').value,
      });
      if (action === 'compile') el('compiled').textContent = `${result.address} · ${result.bytecode.length / 2} bytes\n${result.bytecode}`;
      if (['test', 'race'].includes(action)) el('test-result').textContent = JSON.stringify(result, null, 2);
      if (result.txid) status.textContent = result.txid;
      await refresh();
    });
  }
  el('refresh').onclick = event => perform(event, refresh);
  await refresh();
}
