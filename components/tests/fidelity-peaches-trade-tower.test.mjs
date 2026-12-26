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

test('each flow needs its own total and list; the other side may be left out but is checked when given (TWR-4)', () => {
  const strip = (html) => html.replace(/wtt-\d+/g, 'wtt-N');
  const without = (input, ...keys) => Object.fromEntries(Object.entries(input).filter(([k]) => !keys.includes(k)));
  const imp = TOWER_STATES.importFlow;
  // The side a flow does not read can be left out: the tower is the same.
  assert.equal(strip(renderTradeTower(without(BASE_TOWER, 'importers', 'globalImportTonnes'))), strip(renderTradeTower(BASE_TOWER)));
  assert.equal(strip(renderTradeTower(without(imp, 'exporters', 'globalExportTonnes'))), strip(renderTradeTower(imp)));
  assert.equal(strip(renderTradeTower({ ...imp, exporters: null, globalExportTonnes: null })), strip(renderTradeTower(imp)));
  // The side it reads is required, with the same two messages in both flows.
  assert.throws(() => computeTowerModel(without(BASE_TOWER, 'globalExportTonnes')), { name: 'TypeError', message: 'globalExportTonnes must be a finite number' });
  assert.throws(() => computeTowerModel(without(imp, 'globalImportTonnes')), { name: 'TypeError', message: 'globalImportTonnes must be a finite number' });
  assert.throws(() => computeTowerModel(without(BASE_TOWER, 'exporters')), { name: 'TypeError', message: 'exporters must be an array' });
  assert.throws(() => computeTowerModel(without(imp, 'importers')), { name: 'TypeError', message: 'importers must be an array' });
  // A value that is given is checked, also on the side the flow does not read.
  assert.throws(() => computeTowerModel({ ...imp, globalExportTonnes: '2.3M' }), { name: 'TypeError', message: 'globalExportTonnes must be a finite number' });
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, globalImportTonnes: '2.3M' }), { name: 'TypeError', message: 'globalImportTonnes must be a finite number' });
  assert.throws(() => computeTowerModel({ ...imp, exporters: 'Veloria' }), { name: 'TypeError', message: 'exporters must be an array' });
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, importers: [{ name: '' }] }), { name: 'TypeError', message: 'importers[0].name must be a non-empty string' });
});

test('selected country: a short form is refused, a name found in no list is reported (TWR-5)', () => {
  const select = (name, base = BASE_TOWER) => ({ ...base, selectedCountry: { name, productionTonnes: 1_010_000 } });
  // A listed country, and a producer that does not import: drawn as the source draws it, nothing to report.
  assert.deepEqual(computeTowerModel(BASE_TOWER).warnings, []);
  assert.deepEqual(computeTowerModel(TOWER_STATES.singleCountry).warnings, []);
  const quiet = computeTowerModel(select('Marisol', TOWER_STATES.importFlow));
  assert.equal(quiet.topTip, 'Marisol: $0 (0K tonnes), #– of 6.');
  assert.deepEqual(quiet.warnings, []);
  // A name that is in none of the three lists: the tile is unchanged (zero trade, as in the source), and the model says so.
  const typo = computeTowerModel(select('Marisoll'));
  assert.equal(typo.topTip, 'Marisoll: $0 (0K tonnes), #– of 9.');
  assert.equal(typo.rankRows[0].pos, '');
  assert.deepEqual(typo.warnings, ['selectedCountry.name "Marisoll" is in none of the lists (producers, exporters, importers): it is shown with $0 and no rank. Check the spelling.']);
  // The short form of a listed country can only be a mistake.
  const wide = { ...BASE_TOWER, exporters: [{ name: 'United States of America', valueUsd: 2e9, quantityTonnes: 1e6 }, ...BASE_TOWER.exporters] };
  assert.equal(computeTowerModel(select('United States of America', wide)).topValue, 'USA');
  assert.throws(() => computeTowerModel(select('USA', wide)), { name: 'RangeError', message: 'selectedCountry.name must be the full name "United States of America", not its short form "USA"' });
  assert.throws(() => computeTowerModel({ ...select('Vel'), aliases: { Veloria: 'Vel' } }), { name: 'RangeError', message: 'selectedCountry.name must be the full name "Veloria", not its short form "Vel"' });
  // A country that is listed under exactly this name is no short form, even when another listed name shortens to it.
  const both = { ...BASE_TOWER, producers: [...BASE_TOWER.producers, ...['China', 'China, mainland'].map((name) => ({ name, productionTonnes: 1000, exportTonnes: 0 }))], aliases: { 'China, mainland': 'China' } };
  assert.equal(computeTowerModel(select('China', both)).topTip, 'China: $0 (0K tonnes), #– of 9.');
  assert.deepEqual(computeTowerModel(select('China', both)).warnings, []);
  // The warning is not drawn.
  assert.ok(!renderTradeTower(select('Marisoll'), { idPrefix: 't5' }).includes('Check the spelling'));
});

test('selected country: a name that is itself listed is a full name, also when it is the short form of another one', () => {
  // The FAOSTAT shape: the total "China" produces, only the part "China, mainland" exports; DEFAULT aliases shorten the part to "China".
  const row = (name, valueUsd) => ({ name, valueUsd, quantityTonnes: valueUsd / 1000 });
  const input = {
    globalProductionTonnes: 20e6, globalExportTonnes: 2e6,
    producers: ['China', 'Spain', 'Italy', 'Chile'].map((name, i) => ({ name, productionTonnes: 4e6 - i, exportTonnes: 1e5 })),
    exporters: [row('China, mainland', 5e8), row('Spain', 4e8), row('Italy', 3e8)],
    selectedCountry: { name: 'China', productionTonnes: 4e6 },
  };
  for (const aliases of [undefined, { 'China, mainland': 'China' }]) {
    const m = computeTowerModel({ ...input, aliases });
    assert.equal(m.topTip, 'China: $0 (0K tonnes), #– of 3.');
    // Drawn as the measure draws it: two rows with one name. The model says so, with the names as they are in the lists.
    assert.deepEqual(m.rankRows.map((r) => `${r.pos} ${r.name} ${r.val}`), [' China $0', '1 China $500M', '2 Spain $400M']);
    const twins = ['The ranking names two countries "China": "China" and "China, mainland" have the same short form. Give one of them another name in aliases.'];
    assert.deepEqual(m.warnings, twins);
    assert.deepEqual(computeTowerModel({ ...input, aliases, ranking: 'distinct' }).warnings, twins);
  }
  assert.deepEqual(computeTowerModel({ ...input, aliases: { 'China, mainland': 'China (mainland)' } }).warnings, []);
  const both = { ...input, selectedCountry: null, exporters: [row('China', 6e8), ...input.exporters] };
  assert.match(computeTowerModel(both).warnings.join(), /^The ranking names two countries "China": "China" and "China, mainland"/);
  // A short form that no list holds is still refused.
  assert.throws(() => computeTowerModel({ ...input, producers: input.producers.map((p) => (p.name === 'China' ? { ...p, name: 'Greece' } : p)) }), { name: 'RangeError', message: 'selectedCountry.name must be the full name "China, mainland", not its short form "China"' });
});

test('a country named like a member of Object.prototype keeps its name', () => {
  for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const rename = (list) => list.map((c, i) => (i === 0 ? { ...c, name } : c));
    const input = { ...BASE_TOWER, producers: rename(BASE_TOWER.producers), exporters: rename(BASE_TOWER.exporters), selectedCountry: { name, productionTonnes: 1e6 } };
    const m = computeTowerModel(input);
    assert.deepEqual([m.topValue, m.rankRows[0].name], [name, name]);
    assert.ok(m.gap.some((g) => g.name === name));
    assert.doesNotMatch(renderTradeTower(input, { idPrefix: 'p' }), /native code|\[object/);
  }
});

test('sparse: true draws the rows there are; without it too few rows still throw (PPG-4)', () => {
  const few = { ...BASE_TOWER, producers: BASE_TOWER.producers.slice(0, 2), exporters: BASE_TOWER.exporters.slice(0, 1) };
  assert.throws(() => computeTowerModel(few), { name: 'RangeError', message: 'producers must contain at least 4 countries with production > 0' });
  assert.throws(() => computeTowerModel({ ...few, producers: BASE_TOWER.producers, sparse: false }), { name: 'RangeError', message: 'exporters must contain at least 3 countries with value > 0' });
  const m = computeTowerModel({ ...few, sparse: true });
  assert.equal(m.gap.length, 2);
  assert.deepEqual(m.rankRows.map((r) => `${r.pos} ${r.name} ${r.pct}`), ['1 Veloria 100']);
  assert.deepEqual(m.warnings, [
    'UNTAPPED lists 2 of 4 producers: no other country in producers has a production above 0.',
    'The ranking has 1 of 3 countries: no other country in exporters has a value above 0.',
  ]);
  const none = { globalProductionTonnes: 0, globalImportTonnes: 0, producers: [], importers: [], flow: 'import', sparse: true };
  const e = computeTowerModel(none);
  assert.deepEqual([e.k1Value, e.k1Tip, e.topLabel, e.topValue, e.topDelta, e.topTip, e.rankRows, e.gap], ['–', 'No production is recorded, so there is no trade share.', 'TOP IMPORTER', '–', '$0/year', 'No imports are recorded.', [], []]);
  assert.doesNotMatch(renderTradeTower(none, { idPrefix: 's' }) + renderTradeTower({ ...none, selectedCountry: { name: 'Veloria', productionTonnes: 0 } }, { idPrefix: 's' }), /undefined|null|NaN|Infinity/);
  // With enough rows the option changes nothing.
  assert.equal(renderTradeTower({ ...BASE_TOWER, sparse: true }, { idPrefix: 's' }), renderTradeTower(BASE_TOWER, { idPrefix: 's' }));
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, sparse: 'yes' }), { name: 'TypeError', message: 'sparse must be true or false' });
});

test('null options are no options', () => {
  assert.match(renderTradeTower(BASE_TOWER, null), /^<section class="wtt"/);
});

test('single-country ranking: the source repeats a selected #1 or #2; the model says so and ranking "distinct" lists the next rank (TWR-3)', () => {
  const select = (name, extra = {}) => ({ ...BASE_TOWER, ...extra, selectedCountry: { name, productionTonnes: 1_380_000 } });
  const rows = (input) => computeTowerModel(input).rankRows.map((r) => `${r.pos} ${r.name}`);
  const twice = (name) => [`GLOBAL RANKING lists "${name}" twice: the source prints the selected country and then ranks 1 and 2 (SOURCE.md, N1). Pass ranking: "distinct" to list the next rank instead.`];
  // Default: the rows of the source measure, unchanged.
  assert.deepEqual(rows(select('Veloria')), ['1 Veloria', '1 Veloria', '2 Ostrel']);
  assert.deepEqual(rows(select('Ostrel')), ['2 Ostrel', '1 Veloria', '2 Ostrel']);
  assert.deepEqual(rows(select('Veloria', { ranking: 'source' })), rows(select('Veloria')));
  assert.deepEqual(computeTowerModel(select('Veloria')).warnings, twice('Veloria'));
  assert.deepEqual(computeTowerModel(select('Ostrel')).warnings, twice('Ostrel'));
  assert.deepEqual(computeTowerModel(select('Marisol')).warnings, []);
  // "distinct": the selected country, then the two best of the others with their own ranks.
  assert.deepEqual(rows(select('Veloria', { ranking: 'distinct' })), ['1 Veloria', '2 Ostrel', '3 Sundar']);
  assert.deepEqual(rows(select('Ostrel', { ranking: 'distinct' })), ['2 Ostrel', '1 Veloria', '3 Sundar']);
  assert.deepEqual(rows(select('Marisol', { ranking: 'distinct' })), ['4 Marisol', '1 Veloria', '2 Ostrel']);
  assert.deepEqual(computeTowerModel(select('Veloria', { ranking: 'distinct' })).warnings, []);
  const third = computeTowerModel(select('Veloria', { ranking: 'distinct' })).rankRows[2];
  assert.deepEqual([third.val, third.pct], ['$176.2M', '8.4']); // Sundar: 176.2 of 2,089.1 million
  // Without a selected country the option changes nothing; a wrong value is refused.
  assert.deepEqual(rows({ ...BASE_TOWER, ranking: 'distinct' }), rows(BASE_TOWER));
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, ranking: 'unique' }), { name: 'RangeError', message: 'ranking must be "source" or "distinct"' });
});

test('invalid or too-small inputs throw instead of rendering blanks', () => {
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, flow: 'both' }), RangeError);
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, producers: BASE_TOWER.producers.slice(0, 3) }), /at least 4/);
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, exporters: BASE_TOWER.exporters.slice(0, 2) }), /at least 3/);
  assert.throws(() => computeTowerModel({ ...BASE_TOWER, globalProductionTonnes: '26M' }), /globalProductionTonnes/);
});
