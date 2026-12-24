import { mountReportShell } from '../report-shell.mjs';
import { ferryDashboard } from './ferry.mjs';

// Page state lives with the caller; the shell reports intent through callbacks and re-renders on update().
const q = new URLSearchParams(location.search);
const num = (key) => (q.get(key) === null ? undefined : Number(q.get(key)));
let state = { page: 'overview', metric: 'm0', view: 'trend', pages: num('pages'), actions: num('actions'), height: num('height'), longNames: q.get('long') === '1' };
const log = document.querySelector('#log');
const say = (text) => { log.textContent = text; };
const handle = mountReportShell(document.querySelector('#page'), ferryDashboard(state), {
  onNavigate(page) { state = { ...state, page }; handle.update(ferryDashboard(state)); say(`Page: ${page}`); },
  onSelect({ control, id }) {
    state = control === 'toggle' ? { ...state, view: id } : { ...state, metric: id };
    handle.update(ferryDashboard(state));
    say(`${control === 'toggle' ? 'View' : 'Metric'}: ${id}`);
  },
  onAction(action) { say(`Action: ${action}`); },
});
window.__handle = handle;
document.body.dataset.ready = '1';
