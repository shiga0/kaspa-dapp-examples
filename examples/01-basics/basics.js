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

async function initialize() {
  const wallet = await api('wallet');
  if ($('faucet-form')) return initializeFaucet(wallet);
  if ($('counter-current')) return initializeCounter(wallet);
  if ($('voting-current')) return initializeVoting(wallet);
  if ($('timelock-form')) return initializeTimelock(wallet);
  if ($('multisig-form')) return initializeMultisig(wallet);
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
