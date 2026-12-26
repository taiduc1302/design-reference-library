import test from 'node:test';
import assert from 'node:assert/strict';
import { fixedDigits, roundHalfAway } from '../fidelity/peaches-kpi-row/rounding.mjs';
import * as KPI from '../fidelity/peaches-kpi-row/peaches-kpi-row.mjs';
import { fmt as peachesFmt } from '../fidelity/peaches-dashboard/peaches-data.mjs';
import { formatDax as cityShared } from '../fidelity/city-shared/city-shared.mjs';
import { formatDax as cityData } from '../fidelity/city-dashboard/city-data.mjs';
import { numberFormat } from '../kit/charts/core.mjs';
import { formatNumber as tableNumber } from '../kit/dashboard/data-table.mjs';
import { formatShare } from '../kit/dashboard/progress-ring.mjs';
import { formatNumber as toggleNumber } from '../concepts/with-without-toggle/with-without-toggle.mjs';
import { renderSchedule } from '../kit/schedule/index.mjs';

const generator = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
/** Half away from zero by integers on the printed digits: the reference. */
const exact = (value, decimals) => {
  const [whole, fraction = ''] = String(value).split('.');
  const scaled = BigInt(whole + fraction.slice(0, decimals).padEnd(decimals, '0')) + ((fraction[decimals] ?? '0') >= '5' ? 1n : 0n);
  const digits = String(scaled).padStart(decimals + 1, '0');
  return decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits;
};

test('rounding: a number of up to fifteen digits is rounded on its digits, from 0 to a trillion', () => {
  const random = generator(20261226);
  let compared = 0;
  for (const power of [0, 2, 4, 6, 7, 8, 10, 12]) {
    for (let i = 0; i < 30000; i += 1) {
      const places = i % 5; const decimals = (i >> 3) % 4;
      if (power + places > 15) continue;
      const value = Number((random() * 10 ** power).toFixed(places));
      compared += 1;
      const want = exact(value, decimals);
      if (fixedDigits(value, decimals) !== want) assert.equal(fixedDigits(value, decimals), want, `${value} to ${decimals}`);
      if (roundHalfAway(-value, decimals) !== -Number(want)) assert.equal(roundHalfAway(-value, decimals), -Number(want), `-${value} to ${decimals}`);
    }
  }
  assert.ok(compared > 2e5, `${compared} compared`);
});

test('rounding: a half reached by a computation is still a half', () => {
  assert.notEqual(0.285 * 100, 28.5);
  assert.equal(roundHalfAway(0.285 * 100), 29);
  assert.equal(roundHalfAway(1.005 * 1000, 0), 1005);
  assert.equal(roundHalfAway(1000.25 - 1000.2, 1), 0.1); // 0.04999999999995453: a difference keeps the error of its large terms
  const random = generator(7);
  for (let i = 0; i < 60000; i += 1) {
    const decimals = i % 3; const k = Math.floor(random() * 10 ** (1 + (i % 6)));
    const half = (2 * k + 1) / 2 / 10 ** decimals; const by = [100, 1000, 3, 7, 1.1, 0.01][i % 6];
    const value = [(half / by) * by, (half * by) / by, half + 0.1 - 0.1][(i >> 4) % 3];
    if (roundHalfAway(value, decimals) !== (k + 1) / 10 ** decimals) assert.equal(roundHalfAway(value, decimals), (k + 1) / 10 ** decimals, `${value} to ${decimals}`);
  }
});

test('rounding: a number short of a half by more than an error stays below it', () => {
  assert.equal(fixedDigits(123456.7849, 2), '123456.78');
  assert.equal(fixedDigits(1234567890123.449, 1), '1234567890123.4');
  assert.equal(fixedDigits(2.4999999, 0), '2');
  assert.equal(fixedDigits(915593250398524.1, 0), '915593250398524');
});

test('rounding: zero, signs, huge and tiny numbers, and what is no number', () => {
  assert.ok(Object.is(roundHalfAway(-0.2), -0));
  assert.deepEqual([-2.5, 2.5, -0.04, 1.5e-7].map((v) => roundHalfAway(v)), [-3, 3, -0, 0]);
  assert.equal(fixedDigits(-2.675, 2), '2.68');
  assert.equal(fixedDigits(1.5, '2'), '1.50');
  assert.equal(roundHalfAway(1.255, '2'), 1.26);
  assert.equal(fixedDigits(1.25e-7, 8), '0.00000013');
  assert.equal(fixedDigits(1e21, 1), '1000000000000000000000.0');
  assert.equal(fixedDigits(2 ** 53, 2), '9007199254740992.00');
  assert.deepEqual([NaN, Infinity, -Infinity, undefined].map((v) => roundHalfAway(v, 1)), [NaN, Infinity, -Infinity, NaN]);
});

test('rounding: the toggle, which has no imports, rounds like everything else', () => {
  const random = generator(5);
  for (let i = 0; i < 60000; i += 1) {
    const decimals = i % 3; const value = Number(((random() - 0.5) * 10 ** (i % 16)).toFixed(i % 5)) * (i % 7 ? 1 : 100 / 3 * 0.03);
    const want = roundHalfAway(value, decimals); const got = Number(toggleNumber(value, decimals).replaceAll(',', ''));
    if (got !== (want === 0 ? 0 : want)) assert.equal(got, want, `${value} to ${decimals}`);
  }
  assert.equal(toggleNumber(36214310203114.73, 2), '36,214,310,203,114.73');
  assert.equal(toggleNumber(1125899906842624, 0), '1,125,899,906,842,624');
});

test('rounding: every place that prints a number prints the same one', () => {
  const chart = numberFormat('test', { format: { decimals: 2 } });
  const all = { kpi: (v) => (KPI.formatFixed(v, '0.##')), peaches: (v) => peachesFmt(v, '0.00'), cityShared: (v) => cityShared(v, '0.00'), cityData: (v) => cityData(v, '0.00'), chart, table: (v) => tableNumber(v, { decimals: 2, group: '' }), toggle: (v) => toggleNumber(v, 2).replaceAll(',', '') };
  for (const [value, want] of [[5523611.76, '5523611.76'], [2.675, '2.68'], [1.005, '1.01'], [8.575, '8.58'], [123456.7849, '123456.78'], [1234567.845, '1234567.85'], [98765432.125, '98765432.13'], [250000000.34, '250000000.34']]) {
    for (const [name, print] of Object.entries(all)) assert.equal(print(value), want, `${name} prints ${value}`);
  }
  assert.equal(formatShare(0.285), '29%');
  const plan = renderSchedule({ title: 'Paint', tasks: [{ id: 'a', name: 'Paint', start: '2026-03-02', days: 5, done: 0.285 }] });
  assert.match(plan, /29\s?%/);
  assert.doesNotMatch(plan, /28\s?%/);
  const words = (done) => /(\S+)% done/.exec(renderSchedule({ title: 'Paint', tasks: [{ id: 'a', name: 'Paint', start: '2026-03-02', days: 5, done }] }).replace(/<[^>]+>/g, ' '))[1];
  assert.deepEqual([0, 0.004, 0.5, 0.996, 1].map((v) => words(v).replaceAll('&lt;', '<').replaceAll('&gt;', '>')), ['0', '<1', '50', '>99', '100']);
});
