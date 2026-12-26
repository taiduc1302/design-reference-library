import { mountExecutiveSummary } from './city-dashboard.mjs';
import { BASE, REPLICA, STATES } from './fixtures.mjs';

const all = { base: BASE, replica: REPLICA, ...STATES };
const stateSel = document.querySelector('#state');
const citySel = document.querySelector('#city');
stateSel.append(...Object.keys(all).map((k) => new Option(k, k)));
const params = new URLSearchParams(location.search);
stateSel.value = Object.hasOwn(all, params.get('state')) ? params.get('state') : 'base';

let handle;
function fillCities(input) {
  citySel.replaceChildren(new Option('All Cities', ''), ...input.data.cities.map((c) => new Option(c.city, c.city)));
  citySel.value = input.city ?? '';
}
function start() {
  const input = all[stateSel.value];
  fillCities(input);
  handle?.destroy();
  handle = mountExecutiveSummary(document.querySelector('#page'), input, { hrefFor: () => null });
}
stateSel.addEventListener('change', start);
citySel.addEventListener('change', () => handle.update({ city: citySel.value || null }));
start();
document.body.dataset.ready = '1';
