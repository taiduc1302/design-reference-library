import { mountWithWithoutToggle } from './with-without-toggle.mjs';
import { BASE_INPUT, STRESS_INPUTS } from './fixtures.mjs';

const FIXTURES = { Baseline: BASE_INPUT, 'Long labels': STRESS_INPUTS.longLabels, Minimal: STRESS_INPUTS.minimal };
const params = new URLSearchParams(location.search);
let fixture = Object.hasOwn(FIXTURES, params.get('fixture')) ? params.get('fixture') : 'Baseline';

// Replaces the static (no-JavaScript) snapshot that demo.html ships with.
const view = mountWithWithoutToggle(document.querySelector('#wwt'), FIXTURES[fixture], { idPrefix: 'demo' });

const fieldset = document.querySelector('#fixture');
for (const name of Object.keys(FIXTURES)) {
  const label = document.createElement('label');
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'fixture', value: name, checked: name === fixture });
  const text = Object.assign(document.createElement('span'), { textContent: name });
  input.addEventListener('change', () => { fixture = name; view.update(FIXTURES[name]); });
  label.append(input, text);
  fieldset.append(label);
}

window.__wwtDemo = { view, FIXTURES };
