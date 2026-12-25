// VF-07 design systems: tokens equal source values, every token traces to a source,
// colour-engine outputs for the documented examples, contrast computations.
// Run: node --test components/tests/fidelity-design-systems.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { DESIGN_SYSTEMS } from '../fidelity/design-systems/tokens.mjs';
import {
  ENGINE_ROWS, SLOT_IDS, generatePalette, hexToHsl, hslToHex, contrastRatio, ratio, relativeLuminance, adjustForContrast,
  TEXT_CLASSES_PT, scaleByFormula, isWarm, paletteToCssVariables,
} from '../fidelity/design-systems/pbi-theme-engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const DIR = join(ROOT, 'components', 'fidelity', 'design-systems');
const text = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n'); // tolerate CRLF checkouts
const read = (p) => text(join(ROOT, p));
const json = JSON.parse(read('catalog/visual-fidelity/design-systems.json'));
const { city, peaches } = DESIGN_SYSTEMS.systems;
const pbi = DESIGN_SYSTEMS.systems['pbi-theme'];

/** Parse `--name: value;` declarations of the first block matching selector start. */
function cssVars(css, selectorStart) {
  const i = css.indexOf(`${selectorStart} {`);
  assert.ok(i >= 0, `selector ${selectorStart} not found`);
  const body = css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
  const vars = {};
  for (const m of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  return vars;
}

test('tokens.mjs and the catalog JSON carry identical data', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(DESIGN_SYSTEMS)), json);
  assert.deepEqual(Object.keys(json.systems).sort(), ['city', 'pbi-theme', 'peaches']);
});

test('pins equal catalog/upstreams.json', () => {
  const pins = Object.fromEntries(JSON.parse(read('catalog/upstreams.json')).forks.map((f) => [f.upstream, f.upstream_sha]));
  for (const s of Object.values(json.systems)) {
    assert.equal(pins[s.repository], s.commit, s.repository);
    assert.equal(s.license, 'MIT');
  }
});

test('every token traces to a source location (or is an explicit, noted choice)', () => {
  const all = [...city.tokens, ...peaches.tokens, ...pbi.modes_tokens.light.tokens, ...pbi.modes_tokens.dark.tokens];
  for (const t of all) {
    assert.ok(['source', 'derived', 'engine', 'choice'].includes(t.status), `${t.name}: status ${t.status}`);
    if (t.status === 'choice') {
      assert.ok(t.note || t.role, `${t.name}: choice without a note`);
      continue;
    }
    if (t.group === 'semantic') continue; // aliases of engine tokens, checked below
    assert.ok(t.sources.length > 0, `${t.name}: no source`);
    for (const s of t.sources) {
      assert.ok(s.path, `${t.name}: source without path`);
      assert.ok(Number.isInteger(s.line) || typeof s.pointer === 'string', `${t.name}: no line or JSON pointer`);
    }
  }
  for (const mode of ['light', 'dark']) {
    const byName = Object.fromEntries(pbi.modes_tokens[mode].tokens.map((t) => [t.name, t]));
    for (const t of pbi.modes_tokens[mode].tokens.filter((x) => x.group === 'semantic' && x.status !== 'choice')) {
      const target = t.role.replace('alias of ', '');
      assert.equal(t.value, byName[target].value, `${mode} ${t.name} -> ${target}`);
    }
  }
});

test('derived City tokens were found in the source with usage counts', () => {
  for (const t of city.tokens.filter((x) => x.status === 'derived')) {
    assert.ok(t.usage && t.usage.count >= 1, `${t.name} has no usage`);
  }
  const v = Object.fromEntries(city.tokens.map((t) => [t.name, t.value]));
  // spot checks against values read by hand from the pinned files
  assert.equal(v.canvas, '#F7F7F9'); // Page_*.svg content <path fill>
  assert.equal(v.accent, '#0066CC'); // Bar-Chart-Color measures
  assert.equal(v.positive, '#4A9B9B'); // Page-2 "improving"
  assert.equal(v.negative, '#C75B5B'); // Page-2 "declining"
  assert.equal(v['nav-bg'], '#0A1628');
  assert.equal(v['radius-card'], '15px');
});

test('Peaches tokens equal the author variables and the author theme', () => {
  const v = Object.fromEntries(peaches.tokens.map((t) => [t.name, t.value]));
  assert.equal(v.canvas, '#F5F5F4'); // _BgCanvas and theme page background
  assert.equal(v['text-primary'], '#3D2F28'); // _Ink
  assert.equal(v.accent, '#C96A3A'); // _Accent, theme maximum, dataColors[0]
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map((i) => v[`chart-${i}`]),
    ['#C96A3A', '#E8906A', '#D4892A', '#3D2F28', '#8C7B6B', '#6B8F5E', '#D4892A', '#B84040']);
  for (const t of peaches.tokens.filter((x) => x.status === 'source' && ['surface', 'text', 'border', 'accent', 'status'].includes(x.group))) {
    assert.ok(t.usage.author_variables >= 1, `${t.name}: not an author variable`);
  }
  assert.equal(peaches.theme.dataColors_total, 480);
});

test('CSS files expose exactly the catalogued values (author values unchanged)', () => {
  const cityCss = text(join(DIR, 'city.css'));
  const peachCss = text(join(DIR, 'peaches.css'));
  const cv = cssVars(cityCss, ':root');
  for (const t of city.tokens) assert.equal(cv[t.css], t.value, t.css);
  assert.ok(Object.keys(cv).every((k) => k.startsWith('--city-')));
  const pv = cssVars(peachCss, ':root');
  for (const t of peaches.tokens) assert.equal(pv[t.css], t.value, t.css);
  // the opt-in variant only touches failing foregrounds and is labelled
  assert.match(cityCss, /OPT-IN accessible variant - NOT author colours/);
  const acc = cssVars(cityCss, '.city-contrast-aa, [data-city-contrast="aa"]');
  for (const a of city.accessible_variant) {
    assert.equal(acc[a.css], a.accessible_value);
    assert.ok(city.contrast.some((r) => r.fg === a.name && !r.pass), `${a.name} was not failing`);
    assert.ok(contrastRatio(a.accessible_value, a.against[0]) >= a.target - 1e-9);
  }
});

test('City custom-property names are stable (other agents import city.css)', () => {
  const names = city.tokens.map((t) => t.css);
  for (const n of ['--city-canvas', '--city-surface', '--city-text-primary', '--city-text-secondary', '--city-text-muted', '--city-accent',
    '--city-positive', '--city-negative', '--city-nav-bg', '--city-nav-text', '--city-radius-card', '--city-font', '--city-focus', '--city-chart-1']) {
    assert.ok(names.includes(n), n);
  }
});

// ------------------------------------------------------------------ pbi-theme engine
test('engine rows in the JS port equal the rows parsed from color-engine.md', () => {
  const parsed = pbi.engine_rows.filter((r) => r.hue).map((r) => [r.id, r.mode, r.hue, r.s, r.l, r.line]);
  const ours = ENGINE_ROWS.map((r) => [r.id, r.mode, r.hue, r.s, r.l, r.line]);
  assert.deepEqual(ours, parsed);
});

test('37 colour slots: 25 table ids + 8 data colours + 4 filter-pane colours', () => {
  assert.equal(SLOT_IDS.length, 37);
  assert.equal(pbi.slot_count.total, 37);
  assert.deepEqual([...SLOT_IDS].sort(), [...pbi.slot_count.ids].sort());
  for (const mode of ['light', 'dark']) {
    const { palette } = generatePalette({ primary: '#20252e', secondary: '#f5b833', tertiary: '#3b82f6', mode });
    for (const id of SLOT_IDS) assert.match(palette[id], /^#[0-9a-f]{6}$/, `${mode} ${id}`);
  }
});

test('JS engine equals the Python engine on every recorded vector (5 inputs x 2 modes x 5 accessibility modes)', () => {
  assert.equal(pbi.engine_vectors.length, 50);
  for (const v of pbi.engine_vectors) {
    const [primary, secondary, tertiary] = v.inputs;
    const { palette, meta } = generatePalette({ primary, secondary, tertiary, mode: v.mode, accessibility: v.accessibility });
    assert.deepEqual(palette, v.palette, `${v.inputs} ${v.mode} ${v.accessibility}`);
    assert.deepEqual(meta.data_hue_shifts, v.shifts);
    assert.deepEqual(meta.accessibility_adjustments.map((a) => a.token), v.adjusted);
  }
});

test('documented rules hold for the questionnaire example (#20252e, #f5b833, #3b82f6)', () => {
  for (const mode of ['light', 'dark']) {
    const { palette: p } = generatePalette({ primary: '#20252e', secondary: '#f5b833', tertiary: '#3b82f6', mode });
    assert.equal(p.data_1, '#f5b833'); // dataColors[0] = SECONDARY
    assert.equal(p.data_2, '#3b82f6'); // dataColors[1] = TERTIARY
    const [hp] = hexToHsl('#20252e');
    const [h3, , l3] = hexToHsl(p.data_3); // primary too dark -> lighter shade at L 45-55
    assert.ok(Math.abs(h3 - hp) < 2 && l3 >= 44.5 && l3 <= 55.5, `data_3 ${p.data_3}`);
    assert.equal(p.accent_500, '#f5b833');
    assert.equal(p.warn, '#f5b833'); // secondary is warm (hue ~41)
    assert.equal(p.good, '#22c55e');
    assert.equal(p.bad, '#ef4444');
    for (const k of ['data_4', 'data_5', 'data_6', 'data_7', 'data_8']) {
      const [, , l] = hexToHsl(p[k]);
      const band = mode === 'light' ? [45, 65] : [55, 75];
      assert.ok(l >= band[0] - 0.5 && l <= band[1] + 0.5, `${mode} ${k} L=${l}`);
    }
  }
  const light = generatePalette({ primary: '#20252e', secondary: '#f5b833', tertiary: '#3b82f6' }).palette;
  assert.equal(light.white, '#ffffff');
  assert.equal(light.bg1, '#fcfcfd');
});

test('documented "Example" background values: within 2/255 per channel at hue 210; no single hue reproduces all (observation N-pbi-1)', () => {
  assert.equal(pbi.documented_examples.length, 7);
  const rows = Object.fromEntries(ENGINE_ROWS.map((r) => [`${r.id}/${r.mode}`, r]));
  let exactAtSomeHue = 0;
  for (const ex of pbi.documented_examples) {
    const r = rows[`${ex.id}/${ex.mode}`];
    const got = hslToHex(210, parseFloat(r.s), parseFloat(r.l));
    assert.equal(got, ex.engine_at_hue_210);
    const delta = Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(got.slice(i, i + 2), 16) - parseInt(ex.example.slice(i, i + 2), 16))));
    assert.ok(delta <= 2, `${ex.id} ${ex.mode}: ${got} vs ${ex.example}`);
    if (ex.best_delta === 0) exactAtSomeHue += 1;
  }
  const hues = new Set(pbi.documented_examples.filter((e) => e.best_delta === 0).map((e) => e.best_integer_hue));
  assert.ok(exactAtSomeHue < 7 || hues.size > 1, 'examples would be reproducible by one hue');
});

test('accent family and data-colour derivations follow the formulas', () => {
  const [hs, ss, ls] = hexToHsl('#f5b833');
  const { palette: p } = generatePalette({ primary: '#20252e', secondary: '#f5b833', tertiary: '#3b82f6' });
  assert.equal(p.accent_50, hslToHex(hs, ss * 0.9, 97));
  assert.equal(p.accent_200, hslToHex(hs, ss * 0.85, 87));
  assert.equal(p.accent_400, hslToHex(hs, ss * 0.8, 65));
  assert.equal(p.accent_700, hslToHex(hs, Math.min(100, ss * 1.1), ls * 0.65));
  const d = generatePalette({ primary: '#20252e', secondary: '#f5b833', tertiary: '#3b82f6', mode: 'dark' }).palette;
  assert.equal(d.accent_50, hslToHex(hs, ss * 0.3, 15));
  assert.equal(d.accent_200, hslToHex(hs, ss * 0.5, 25));
  assert.equal(p.data_4, hslToHex(hs + 40, ss, ls)); // within band, no clash
  // cool secondary -> warn falls back to #f59e0b
  assert.equal(generatePalette({ primary: '#777777', secondary: '#22aa44', tertiary: '#cc2244' }).palette.warn, '#f59e0b');
  assert.equal(isWarm(41, 91), true);
  assert.equal(isWarm(140, 67), false);
});

test('SOURCE.md D4 names exactly the presets whose values the source does not give', () => {
  const chosen = (list) => Object.entries(list).filter(([, p]) => p.basis === 'choice').map(([name]) => name);
  const { presets } = json.systems['pbi-theme'];
  const shapes = chosen(presets.shapes);
  const buttons = chosen(presets.buttons);
  assert.deepEqual([shapes.length, Object.keys(presets.shapes).length, buttons.length, Object.keys(presets.buttons).length], [6, 21, 5, 9]);
  const d4 = text(join(DIR, 'SOURCE.md')).split('\n').find((l) => l.startsWith('| D4 |'));
  const [, givenShapes, givenButtons] = /11 of 30 presets are not specified in the docs: 6 of the 21 shapes \(([^)]+)\) and 5 of the 9 buttons \(([^)]+)\)\./.exec(d4);
  const names = (list) => list.replaceAll('`', '').split(', ').sort();
  assert.deepEqual(names(givenShapes), shapes.sort());
  assert.deepEqual(names(givenButtons), buttons.sort());
});

test('a wrong brand colour is named (PBI-2); a grey primary is reported and its palette is unchanged (PBI-3)', () => {
  const good = { primary: '#20252e', secondary: '#f5b833', tertiary: '#3b82f6' };
  for (const name of Object.keys(good)) {
    assert.throws(() => generatePalette({ ...good, [name]: undefined }), { name: 'TypeError', message: `${name} must be a hex colour such as #c96a3a, got undefined` });
    assert.throws(() => generatePalette({ ...good, [name]: 'orange' }), { name: 'TypeError', message: `${name} must be a hex colour such as #c96a3a, got orange` });
  }
  assert.deepEqual(generatePalette(good).meta.warnings, []);
  assert.deepEqual(generatePalette({ ...good, secondary: '#808080' }).meta.warnings, []); // its saturation scales the accent family: grey stays grey
  for (const primary of ['#808080', '#000', '#ffffff']) assert.match(generatePalette({ ...good, primary }).meta.warnings.join(), /^primary #[0-9a-f]{6} has no hue: /);
  assert.equal(generatePalette({ ...good, primary: '#808080' }).palette.text_black, '#1a1414');
});

test('clash rule shifts derived hues by +30 until distinct', () => {
  const { palette, meta } = generatePalette({ primary: '#ffeeaa', secondary: '#ff0000', tertiary: '#ff3300' });
  assert.ok(meta.data_hue_shifts.length > 0);
  const hsl = Object.values(palette).length && [1, 2, 3, 4, 5, 6, 7, 8].map((i) => hexToHsl(palette[`data_${i}`]));
  for (let i = 3; i < 8; i += 1) {
    for (let j = 0; j < i; j += 1) {
      const dh = Math.min(Math.abs(hsl[i][0] - hsl[j][0]) % 360, 360 - (Math.abs(hsl[i][0] - hsl[j][0]) % 360));
      assert.ok(!(dh < 24 && Math.abs(hsl[i][2] - hsl[j][2]) < 9.5), `data_${i + 1} clashes with data_${j + 1}`);
    }
  }
});

test('accessibility modes: AA/AAA/low-vision targets are met; colour-blind modes are refused', () => {
  const base = { primary: '#20252e', secondary: '#f5b833', tertiary: '#3b82f6' };
  for (const mode of ['light', 'dark']) {
    const aa = generatePalette({ ...base, mode, accessibility: 'wcag-aa' }).palette;
    assert.ok(contrastRatio(aa.text_secondary, aa.bg1) >= 4.5);
    for (let i = 1; i <= 8; i += 1) {
      assert.ok(contrastRatio(aa[`data_${i}`], aa.bg1) >= 3, `${mode} data_${i}`);
      assert.ok(contrastRatio(aa[`data_${i}`], aa.white) >= 3, `${mode} data_${i} on white`);
    }
    const aaa = generatePalette({ ...base, mode, accessibility: 'wcag-aaa' }).palette;
    assert.ok(contrastRatio(aaa.text_secondary, aaa.bg1) >= 7);
    const lv = generatePalette({ ...base, mode, accessibility: 'low-vision' }).palette;
    assert.ok(contrastRatio(lv.text_muted, lv.bg1) >= 7);
    const ach = generatePalette({ ...base, mode, accessibility: 'achromatopsia' }).palette;
    const ls = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => hexToHsl(ach[`data_${i}`])[2]);
    assert.ok(Math.abs(ls[0] - 25) < 0.6 && Math.abs(ls[7] - 75) < 0.6);
    // the documented "minimum 10 % lightness difference" cannot hold for 8 evenly spaced colours (50/7 = 7.1): N-pbi-8
    assert.ok(ls[1] - ls[0] < 10);
  }
  for (const m of ['protanopia', 'deuteranopia', 'tritanopia']) assert.throws(() => generatePalette({ ...base, accessibility: m }), RangeError);
  // hue is preserved when lightness is adjusted
  const [h0] = hexToHsl('#f5b833');
  const adj = adjustForContrast('#f5b833', ['#ffffff'], 3, true);
  assert.ok(Math.abs(hexToHsl(adj)[0] - h0) < 2 && contrastRatio(adj, '#ffffff') >= 3);
});

test('text-class table vs documented scale formula (observation N-pbi-5)', () => {
  for (const [name, [a, b, c]] of Object.entries(TEXT_CLASSES_PT)) {
    const parsed = pbi.text_classes[name];
    assert.deepEqual([parsed['1280x720'], parsed['1920x1080'], parsed['1440x1080']], [a, b, c], name);
  }
  // the formula (height/720) gives 31.5 pt for callout at 1080 p, the table says 28 (1920x1080) and 24 (1440x1080)
  assert.equal(scaleByFormula(21, 1080), 31.5);
  assert.notEqual(scaleByFormula(21, 1080), TEXT_CLASSES_PT.callout[1]);
  assert.notEqual(TEXT_CLASSES_PT.callout[1], TEXT_CLASSES_PT.callout[2]); // same height, different sizes
});

test('pbi-theme.css: light and dark blocks equal the engine; 21 shapes and 9 buttons as classes', () => {
  const css = text(join(DIR, 'pbi-theme.css'));
  const light = cssVars(css, ':root,\n.pbi-theme');
  const dark = cssVars(css, '.pbi-theme[data-mode="dark"]');
  for (const [mode, vars] of [['light', light], ['dark', dark]]) {
    const { palette } = generatePalette({ primary: '#20252e', secondary: '#f5b833', tertiary: '#3b82f6', mode });
    for (const [k, v] of Object.entries(paletteToCssVariables(palette))) assert.equal(vars[k], v, `${mode} ${k}`);
  }
  // no var() self-reference cycles
  for (const [k, v] of Object.entries(light)) assert.notEqual(v, `var(${k})`, k);
  assert.equal(pbi.presets.shapes.length, 21);
  assert.equal(pbi.presets.buttons.length, 9);
  for (const p of [...pbi.presets.shapes, ...pbi.presets.buttons]) {
    if (p.name === '*') continue;
    assert.ok(css.includes(`.${p.class} {`), `${p.class} missing`);
    assert.ok(['doc', 'choice'].includes(p.basis));
    if (p.basis === 'doc') assert.ok(p.doc && Number.isInteger(p.doc.line), `${p.name}: doc line`);
  }
  // mood and border-style tables reach the CSS
  assert.equal(cssVars(css, '.pbi-theme[data-mood="bold"]')['--pbi-radius'], '4px');
  assert.equal(cssVars(css, '.pbi-theme[data-mood="minimal"]')['--pbi-padding'], '20px');
  assert.equal(cssVars(css, '.pbi-theme[data-border="rounded"]')['--pbi-radius'], '12px');
  assert.equal(cssVars(css, '.pbi-theme[data-border="rounded"]')['--pbi-border-color'], 'var(--pbi-border-light)');
  assert.equal(cssVars(css, '.pbi-theme[data-border="none"]')['--pbi-border-width'], '0px');
});

// ------------------------------------------------------------------ contrast maths
test('contrast computations: WCAG reference values and catalogued ratios', () => {
  assert.equal(ratio('#000000', '#ffffff'), 21);
  assert.equal(ratio('#ffffff', '#ffffff'), 1);
  assert.equal(ratio('#777777', '#ffffff'), 4.47); // well-known: #777 fails AA on white
  assert.equal(ratio('#767676', '#ffffff'), 4.54);
  assert.ok(Math.abs(relativeLuminance('#808080') - 0.2158605) < 1e-6);
  for (const s of [city, peaches]) {
    const v = Object.fromEntries(s.tokens.map((t) => [t.name, t.value]));
    for (const r of s.contrast) {
      assert.equal(r.ratio, ratio(v[r.fg], v[r.bg]), `${r.fg}/${r.bg}`);
      assert.equal(r.pass, r.ratio >= r.threshold);
    }
  }
  for (const r of pbi.contrast) assert.equal(r.ratio, ratio(r.fg_value, r.bg_value));
  // VF-03 observation N1 reproduced: Peaches accent on the warm overlay = 3.27-3.28:1
  const n1 = peaches.contrast.find((r) => r.fg === 'accent' && r.bg === 'surface-warm-strong');
  assert.ok(n1.ratio >= 3.27 && n1.ratio < 3.29 && !n1.pass);
});

test('generatePalette names a missing input instead of failing inside the engine', () => {
  for (const bad of [undefined, null, 'navy', 7]) {
    assert.throws(() => generatePalette(bad), { name: 'TypeError', message: 'input must be an object with primary, secondary and tertiary' }, String(bad));
  }
  assert.equal(generatePalette.length, 1);
});
