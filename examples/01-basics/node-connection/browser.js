const refresh = document.querySelector('#refresh');
const status = document.querySelector('#status');
const details = document.querySelector('#details');

async function loadStatus() {
  refresh.disabled = true;
  details.hidden = true;
  status.textContent = 'Connecting…';
  try {
    const response = await fetch('/api/node', { signal: AbortSignal.timeout(10000) });
    const data = await response.json();
    if (!response.ok || !data.connected) {
      throw new Error(data.error ?? 'Unable to retrieve node information');
    }
    const values = {
      ...data,
      synced: data.synced ? 'Synced' : 'Not synced',
      utxoIndexed: data.utxoIndexed ? 'Enabled' : 'Disabled',
      tips: data.tips.join('\n'),
    };
    for (const field of details.querySelectorAll('dd')) {
      field.textContent = values[field.id] ?? 'Unavailable';
    }
    status.textContent = 'Connected';
    details.hidden = false;
  } catch (error) {
    status.textContent = `Connection failed. ${error.message}`;
  } finally {
    refresh.disabled = false;
  }
}

refresh.addEventListener('click', loadStatus);
loadStatus();
