import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTowerModel, renderTradeTower, SOURCE } from '../fidelity/peaches-trade-tower/peaches-trade-tower.mjs';
import { formatFixed } from '../fidelity/peaches-kpi-row/peaches-kpi-row.mjs';
import { BASE_TOWER, TOWER_STATES } from '../fidelity/peaches-trade-tower/fixtures.mjs';

test('source pin and reference size', () => {
  assert.equal(SOURCE.commit, '0692068e53acf75550c0290824f0fc0aa6090a8a');
  assert.deepEqual({ ...SOURCE.referenceSize }, { width: 198, height: 551 });
});

test('"0.##" follows DAX rounding without trailing zeros', () => {
  assert.equal(formatFixed(1.105, '0.##'), '1.11');
  assert.equal(formatFixed(1.1, '0.##'), '1.1');
  assert.equal(formatFixed(2, '0.##'), '2');
});

test('global export view matches the source formulas', () => {
  const m = computeTowerModel(BASE_TOWER);
  assert.equal(m.k1Value, '7%');
  assert.equal(m.k1Delta, '2.0M tonnes of 26.5M tonnes produced');
  assert.equal(m.k1Tip, '7% of 26.5M tonnes traded. 93% consumed domestically.');
  assert.deepEqual(m.gap.map((g) => [g.name, g.share, g.rate, g.low]), [
    ['Calvera', '63%', '1%', true], ['Veloria', '5%', '50%', false], ['Marisol', '4%', '13%', false], ['Ostrel', '4%', '22%', false],
  ]);
  assert.equal(m.topLabel, 'TOP EXPORTER');
  assert.equal(m.topDelta, '$1.08B/year');
  assert.equal(m.topTip, 'Veloria leads at $1.08B (690.9K tonnes).');
  assert.deepEqual(m.rankRows.map((r) => `${r.pos} ${r.name} ${r.val} ${r.pct}`), ['1 Veloria $1.08B 51.7', '2 Ostrel $251.3M 12', '3 Sundar $176.2M 8.4']);
});

test('import flow switches label, ranking list and accent', () => {
  const m = computeTowerModel(TOWER_STATES.importFlow);
  assert.equal(m.topLabel, 'TOP IMPORTER');
  assert.equal(m.rankRows[0].name, 'Nordhaven');
  assert.match(renderTradeTower(TOWER_STATES.importFlow, { idPrefix: 't' }), /data-flow="import"/);
});

test('single-country view shows its rank first, then #1 and #2 (source behaviour)', () => {
  const m = computeTowerModel(TOWER_STATES.singleCountry);
  assert.equal(m.k1Value, '13% / 7%');
  assert.equal(m.k1Delta, 'Marisol exports vs production');
  assert.equal(m.topLabel, 'EXPORTER');
  assert.equal(m.rankTitle, 'GLOBAL RANKING');
  assert.deepEqual(m.rankRows.map((r) => r.pos + ' ' + r.name), ['4 Marisol', '1 Veloria', '2 Ostrel']);
  assert.equal(m.topTip, 'Marisol: $160M (131K tonnes), #4 of 9.');
});

test('country aliases follow the source SUBSTITUTE chains', () => {
  const input = { ...BASE_TOWER, exporters: [{ name: 'Türkiye', valueUsd: 2e9, quantityTonnes: 1e6 }, ...BASE_TOWER.exporters] };
  assert.equal(computeTowerModel(input).topValue, 'Turkey');
});

test('markup is escaped and keeps the three rows plus ranking', () => {
  const evil = { ...BASE_TOWER, exporters: [{ name: '<b onmouseover=x>', valueUsd: 2e9, quantityTonnes: 1e6, flagUrl: 'javascript:alert(1)' }, ...BASE_TOWER.exporters] };
  const html = renderTradeTower(evil, { idPrefix: 't' });
  assert.ok(!html.includes('<b onmouseover'));
  assert.ok(!html.includes('javascript:'));
  assert.equal((html.match(/class="wtt-row"/g) ?? []).length, 3);
  assert.equal((html.match(/class="wtt-rank"/g) ?? []).length, 3);
  for (const ref of html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) assert.ok(html.includes(`id="${ref[1]}"`));
});

test('producers that are not a list are refused by name, like the two trade lists (TWR-2)', () => {
  const notArray = { name: 'TypeError', message: 'producers must be an array' };
  for (const producers of ['Maren Isles', 7, { 0: BASE_TOWER.producers[0] }, null, undefined]) {
    assert.throws(() => computeTowerModel({ ...BASE_TOWER, producers }), notArray, JSON.stringify(producers));
  }
  const { producers: _left, ...without } = BASE_TOWER;
  assert.throws(() => computeTowerModel(without), notArray);
  // A list that is too short is still a RangeError.
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, producers: [] }), { name: 'RangeError', message: 'producers must contain at least 4 countries with production > 0' });
});

test('invalid or too-small inputs throw instead of rendering blanks', () => {
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, flow: 'both' }), RangeError);
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, producers: BASE_TOWER.producers.slice(0, 3) }), /at least 4/);
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, exporters: BASE_TOWER.exporters.slice(0, 2) }), /at least 3/);
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, globalProductionTonnes: '26M' }), /globalProductionTonnes/);
});
