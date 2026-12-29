import { mountPeachesDashboard } from './peaches-dashboard.mjs';
import { BASE, STATES } from './fixtures.mjs';

const all = { base: BASE, ...STATES };
const stateSel = document.querySelector('#state');
const status = document.querySelector('#status');
stateSel.append(...Object.keys(all).map((k) => new Option(k, k)));
const params = new URLSearchParams(location.search);
stateSel.value = Object.hasOwn(all, params.get('state')) ? params.get('state') : 'base';
let handle;
function start() {
  handle?.destroy();
  handle = mountPeachesDashboard(document.querySelector('#page'), { ...all[stateSel.value], page: params.get('page') ?? 'Overview' }, {
    onChange: (s) => { status.textContent = `${s.page} · ${s.year} · ${s.country ?? s.continent ?? 'All'}`; },
    onAction: (a, p) => { if (a !== 'page') status.textContent = `action: ${a}${p ? ' ' + p : ''}`; },
  });
}
stateSel.addEventListener('change', start);
start();
document.fonts.ready.then(() => { document.body.dataset.ready = '1'; });
