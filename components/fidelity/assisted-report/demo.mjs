import { mountAssistedReport } from './assisted-report.mjs';
import { REPORT } from './fixtures.mjs';

const view = mountAssistedReport(document.querySelector('#report'), REPORT, { idPrefix: 'ar' });
window.__arDemo = { view, REPORT };
