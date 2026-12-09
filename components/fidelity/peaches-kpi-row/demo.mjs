import { METRICS, mountPeachesKpiRow } from './peaches-kpi-row.mjs';
import { BASE_INPUT, STRESS_INPUTS } from './fixtures.mjs';

const STATES = { Baseline: BASE_INPUT, 'Long labels': STRESS_INPUTS.longLabels, 'Surplus / decline': STRESS_INPUTS.surplusAndDecline, 'No media': STRESS_INPUTS.noMedia };
const params = new URLSearchParams(location.search);
let metric = METRICS.includes(params.get('metric')) ? params.get('metric') : 'Production';
let state = Object.hasOwn(STATES, params.get('state')) ? params.get('state') : 'Baseline';

function radios(fieldset, name, values, current, onChange) {
  for (const value of values) {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name, value, checked: value === current });
    const text = Object.assign(document.createElement('span'), { textContent: value });
    input.addEventListener('change', () => onChange(value));
    label.append(input, text);
    fieldset.append(label);
  }
}

const target = document.querySelector('#kpi');
const input = () => ({ ...STATES[state], activeMetric: metric });
const view = mountPeachesKpiRow(target, input(), { idPrefix: 'demo' });
const rerender = () => view.update(input());
radios(document.querySelector('#metric'), 'metric', METRICS, metric, (value) => { metric = value; rerender(); });
radios(document.querySelector('#state'), 'state', Object.keys(STATES), state, (value) => { state = value; rerender(); });
window.__wopDemo = { view, STATES, METRICS };
