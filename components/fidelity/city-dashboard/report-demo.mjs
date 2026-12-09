import { mountCityReport } from './city-report.mjs';
import { REPORT_STATES } from './report-fixtures.mjs';

const stateSel = document.querySelector('#state');
stateSel.append(...Object.keys(REPORT_STATES).map((k) => new Option(k, k)));
const params = new URLSearchParams(location.search);
stateSel.value = REPORT_STATES[params.get('state')] ? params.get('state') : 'welcome';

let handle;
function start() {
  handle?.destroy();
  handle = mountCityReport(document.querySelector('#report'), REPORT_STATES[stateSel.value]);
}
stateSel.addEventListener('change', start);
start();
document.body.dataset.ready = '1';
