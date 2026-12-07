import { describeNode } from '/speedrun/student/hello.mjs';
import { sumSpendable, verifyPlan } from '/speedrun/student/transfer.mjs';

const cards = [
  { id: '00', title: 'Hello Kaspa', level: 'Introductory', needs: 'No prerequisite',
    tasks: ['Run your edited describeNode on live data.', 'Show node version, network, sync status and the separate Indexer check.'],
    hints: ['wRPC reports node status. REST reports indexed data.', 'Open hello.mjs in your learner directory.',
      'Map the node and indexed objects into the view documented in the starter tests.'], anchor: '/scaffold',
    docs: '00-hello-kaspa', reference: '/node-connection' },
  { id: '01', title: 'Wallet & Transfer', level: 'Introductory', needs: 'Challenge 00',
    tasks: ['Edit sumSpendable and verifyPlan. Fund a development wallet.',
      'Use Transfer to send 1 KAS to the displayed Faucet address. Check while change is still live.',
      'Return the remaining change with Scaffold, then check again.'],
    hints: ['Use integer sompi throughout.', 'Only spendable rows contribute to the sum.',
      'Input total must equal payment plus fee plus change. Reject invalid values.'], anchor: '/transfer',
    docs: '01-wallet-transfer', reference: '/transfer' },
  { id: '02', title: 'Build a Counter', level: 'Intermediate', needs: 'Challenges 00 and 01',
    tasks: ['Complete only the marked guard in counter.sil and pass the VM tests before deployment.',
      'Use Scaffold to compile and create count 0. Run Unexpected successor from the Verification section.',
      'Increment to 1 and check before closing. Close and return the remaining funds, then check again.'],
    hints: ['A valid update consumes one current state UTXO.', 'Edit the guard before checkSig.',
      'Bound both the increment and the resulting count. Keep Close and the successor checks intact.'], anchor: '/scaffold',
    docs: '02-counter', reference: '/counter' },
];
const $ = id => document.getElementById(id);
const base = 'https://github.com/shiga0/mastering-kaspa/blob/57e5e8b/src/SUMMARY.md';
const localKey = 'speedrun-kaspa/progress/v1';
const labels = ['Not started', 'Learning', 'Testing', 'Verified', 'Completed'];
let stored = {};
try { stored = JSON.parse(localStorage.getItem(localKey) ?? '{}'); } catch { /* ignore obsolete local values */ }

function nodeMatches(snapshot) {
  const actual = describeNode(snapshot);
  return actual.network === 'devnet' && actual.network === snapshot.node.network &&
    Boolean(actual.version) && actual.version === snapshot.node.version &&
    actual.synced === true && snapshot.node.synced === true && actual.indexer === 'verified' && snapshot.indexed.state === 'verified';
}

function challengeResults(snapshot) {
  const outcomes = {};
  try {
    const valid = snapshot.learner && nodeMatches(snapshot);
    outcomes['00'] = valid ? { rank: 4, note: 'Learner output agrees with the live Devnet and Indexer.' }
      : { rank: 2, note: 'Deploy your tested learner directory and check the live node.' };
  } catch (error) { outcomes['00'] = { rank: 2, note: error.message }; }
  const transfer = snapshot.transfer;
  try {
    if (!snapshot.learner || !snapshot.wallet) throw new Error('Use a wallet on the deployed learner app.');
    const correct = sumSpendable(snapshot.wallet.utxos) === snapshot.wallet.spendable;
    const valid = correct && transfer?.acceptance === 'accepted' && transfer.observed && verifyPlan(transfer.plan) === true;
    outcomes['01'] = valid ? { rank: transfer.returned ? 4 : 3, note: 'Payment and change were reconciled on Devnet.' }
      : { rank: 2, note: 'Check the balance logic and verify before spending the change.' };
  } catch (error) { outcomes['01'] = { rank: 2, note: error.message }; }
  const counter = snapshot.counter;
  outcomes['02'] = snapshot.learner && counter?.observed && counter.rejected
    ? { rank: counter.close && counter.returned ? 4 : 3, note: 'Count 1, Covenant ID and negative test are verified.' }
    : { rank: 2, note: 'Verify the live Counter at 1 and run the successor rejection test before Close.' };
  return outcomes;
}

function link(text, href) {
  const item = document.createElement('a');
  item.href = href;
  item.textContent = text;
  return item;
}
function render(outcomes = {}) {
  $('challenges').replaceChildren(...cards.map(card => {
    const section = document.createElement('section');
    const header = document.createElement('h2');
    const outcome = outcomes[card.id];
    const rank = Math.max(stored[card.id] ?? 0, outcome?.rank ?? 0);
    section.id = 'challenge-' + card.id;
    header.textContent = `${card.id} · ${card.title}`;
    const status = document.createElement('p');
    status.textContent = `${card.level} · ${card.needs} · ${labels[rank]}${outcome ? ' · ' + outcome.note : ''}`;
    const tasks = document.createElement('ol');
    for (const task of card.tasks) {
      const item = document.createElement('li');
      item.textContent = task;
      tasks.append(item);
    }
    const hints = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Hints';
    hints.append(summary);
    for (const text of card.hints) {
      const item = document.createElement('p');
      item.textContent = text;
      hints.append(item);
    }
    const start = document.createElement('button');
    start.textContent = 'Start learning';
    start.onclick = () => {
      stored[card.id] = Math.max(stored[card.id] ?? 0, 1);
      localStorage.setItem(localKey, JSON.stringify(stored));
      render(outcomes);
    };
    const references = document.createElement('p');
    references.append(link('Open practice workspace', card.anchor), document.createTextNode(' · '),
      link('Mastering Kaspa contents', base), document.createTextNode(' · '),
      link('Starter instructions', '/speedrun/lesson/' + card.docs), document.createTextNode(' · '),
      link('Completed reference', card.reference));
    section.append(header, status, tasks, hints, start, references);
    return section;
  }));
}

async function check() {
  $('check').disabled = true;
  try {
    const response = await fetch('/api/devnet/speedrun/check', { method: 'POST' });
    const snapshot = await response.json();
    if (!response.ok) throw new Error(snapshot.error ?? 'Unable to check Devnet.');
    const outcomes = challengeResults(snapshot);
    const learnerId = snapshot.wallet?.address ?? 'node-only';
    if (stored.wallet !== learnerId) {
      stored = { wallet: learnerId, '00': stored['00'] ?? 0 };
    }
    for (const [id, outcome] of Object.entries(outcomes)) stored[id] = Math.max(stored[id] ?? 0, outcome.rank);
    localStorage.setItem(localKey, JSON.stringify(stored));
    $('status').textContent = `${snapshot.node.network} · Node ${snapshot.node.version} · ${snapshot.node.synced ? 'Synced' : 'Not synced'} · REST ${snapshot.indexed.state} · ${snapshot.learner ? 'Learner build · Starter tests passed' : 'Catalog only'}`;
    $('evidence').textContent = JSON.stringify({ wallet: snapshot.wallet?.address, transfer: snapshot.transfer, counter: snapshot.counter }, null, 2);
    if (snapshot.wallet) {
      const faucet = await fetch('/api/devnet/faucet').then(response => response.json());
      if (faucet.address) $('faucet-address').textContent = `Challenge 01 recipient · ${faucet.address}`;
    }
    render(outcomes);
  } catch (error) {
    $('status').textContent = error.message;
  } finally {
    $('check').disabled = false;
  }
}
$('check').onclick = check;
render();
check();
