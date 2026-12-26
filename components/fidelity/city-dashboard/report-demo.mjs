import { mountCityReport } from './city-report.mjs';
import { REPORT_STATES } from './report-fixtures.mjs';
import { createReportTutorial } from './city-report-tutorial.mjs';

const stateSel = document.querySelector('#state');
stateSel.append(...Object.keys(REPORT_STATES).map((k) => new Option(k, k)));
const params = new URLSearchParams(location.search);
stateSel.value = Object.hasOwn(REPORT_STATES, params.get('state')) ? params.get('state') : 'welcome';

let handle;
const reportEl = document.querySelector('#report');
const tutorial = createReportTutorial(reportEl, document.querySelector('#tutorial-host'));
function start() {
  tutorial.destroy();
  handle?.destroy();
  handle = mountCityReport(reportEl, REPORT_STATES[stateSel.value], { onAction: tutorial.onAction });
}
stateSel.addEventListener('change', start);
start();
document.body.dataset.ready = '1';
