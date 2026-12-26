import { mountReportShell } from '../report-shell.mjs';
import { ferryDashboard } from './ferry.mjs';

// Page state lives with the caller; the shell reports intent through callbacks and re-renders on update().
const q = new URLSearchParams(location.search);
const num = (key) => (q.get(key) === null ? undefined : Number(q.get(key)));
let state = { page: 'overview', metric: 'm0', view: 'trend', pages: num('pages'), actions: num('actions'), height: num('height'), longNames: q.get('long') === '1', panel: q.get('panel') ?? null };
const log = document.querySelector('#log');
const say = (text) => { log.textContent = text; };
const handle = mountReportShell(document.querySelector('#page'), ferryDashboard(state), {
  contrast: q.get('contrast') === 'aa' ? 'aa' : undefined, // ?contrast=aa: every text of the page reaches 4.5:1
  onNavigate(page) { state = { ...state, page }; handle.update(ferryDashboard(state)); say(`Page: ${page}`); },
  onSelect({ control, id }) {
    state = control === 'toggle' ? { ...state, view: id } : { ...state, metric: id };
    handle.update(ferryDashboard(state));
    say(`${control === 'toggle' ? 'View' : 'Metric'}: ${id}`);
  },
  onAction(action) {
    if (['filter', 'notifications', 'close'].includes(action)) { state = { ...state, panel: action === 'close' ? null : action }; handle.update(ferryDashboard(state)); }
    say(`Action: ${action}`);
  },
  onFilter({ values }) { state = { ...state, filters: values }; handle.update(ferryDashboard(state)); say(`Filters: ${JSON.stringify(values)}`); },
});
window.__handle = handle;
document.body.dataset.ready = '1';
