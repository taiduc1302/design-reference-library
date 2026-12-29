import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FONT_FAMILY, FONT_STACK, TYPE_STEPS, SOURCE, measureText, wrapText, whenFontReady, renderTypeSpecimen, EXAMPLE_SPECIMEN } from '../kit/type/index.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../kit/type/type.css');
const plain = (text) => text.replace(/\s+/g, '').toUpperCase();

test('the stylesheet, the build script and the pin name the same font files, ranges and commit', () => {
  const script = read('../../scripts/build_kit_type.py');
  const pinned = JSON.parse(read('../../catalog/upstreams.json')).vendored.find((v) => v.used_in === 'components/kit/type/');
  assert.equal(pinned.upstream_sha, SOURCE.commit);
  for (const text of [css, script]) assert.ok(text.includes(SOURCE.commit));
  const ranges = [...css.matchAll(/unicode-range:([^;]+);/g)].map((m) => plain(m[1]));
  assert.equal(ranges.length, 3);
  const inScript = plain(script.replace(/'\s*\n\s*'/g, ''));
  for (const range of ranges) assert.ok(inScript.includes(range), range.slice(0, 40));
  for (const [, file] of css.matchAll(/url\('\.\/([^']+)'\)/g)) {
    assert.equal(readFileSync(new URL(`../kit/type/${file}`, import.meta.url)).subarray(0, 4).toString('latin1'), 'wOF2', file);
  }
  assert.match(read('../kit/type/OFL-Inter.txt'), /Copyright 2020 The Inter Project Authors[\s\S]*SIL OPEN FONT LICENSE Version 1\.1/);
});

test('every step of the scale has its rule and the stylesheet requests nothing external', () => {
  for (const step of TYPE_STEPS) assert.ok(css.includes(`.${step.className} {`), step.name);
  assert.ok(css.includes(`--kt-font: ${FONT_STACK};`));
  assert.doesNotMatch(css, /https?:|@import/);
});

test('the legacy tokens load the vendored face first', () => {
  const tokens = read('../../tokens/design-tokens.css');
  const rules = tokens.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  assert.ok(rules.startsWith("@import url('../components/kit/type/type.css');"), 'an @import counts only before every other rule');
  assert.match(tokens, /--font: Inter,/);
});

test('whenFontReady: true only when both weights loaded, false without a font API, on an error and after the wait', async () => {
  const doc = (load) => ({ fonts: { load } });
  const asked = [];
  assert.equal(await whenFontReady(doc(async (font) => { asked.push(font); return [{}]; })), true);
  assert.deepEqual(asked, [`400 16px ${FONT_FAMILY}`, `700 16px ${FONT_FAMILY}`]);
  assert.equal(await whenFontReady(doc(async (font) => (font.startsWith('700') ? [] : [{}]))), false);
  assert.equal(await whenFontReady(doc(async () => { throw new Error('network'); })), false);
  assert.equal(await whenFontReady(doc(() => new Promise(() => {})), { timeout: 5 }), false);
  assert.equal(await whenFontReady(undefined), false);
  const texts = []; await whenFontReady(doc(async (font, text) => { texts.push(text); return [{}]; }), { text: 'Причал' }); assert.deepEqual(texts, ['Причал', 'Причал'], 'the file that holds the text is asked for');
});

test('the specimen escapes text, leaves out steps without a sample and refuses what it does not know', () => {
  assert.equal((renderTypeSpecimen(EXAMPLE_SPECIMEN).match(/kt-specimen__row/g) ?? []).length, TYPE_STEPS.length);
  const one = renderTypeSpecimen({ samples: { body: '<img src=x onerror=1>' } });
  assert.ok(one.includes('&lt;img src=x onerror=1&gt;') && !one.includes('<img')); assert.equal(one.match(/<dt>/g).length, 1);
  for (const bad of [null, {}, { samples: null }, { samples: [] }]) assert.throws(() => renderTypeSpecimen(bad), /input\.samples must be an object/);
  assert.throws(() => renderTypeSpecimen({ samples: { huge: 'x' } }), /samples\.huge is not a step/);
  assert.throws(() => renderTypeSpecimen({ samples: { body: 5 } }), /samples\.body must be a string/);
});

test('measureText: figures share one width, widths add up, other scripts count one em, marks count nothing', () => {
  const figures = [...'0123456789'].map((c) => measureText(c)); assert.equal(new Set(figures).size, 1); assert.ok(figures[0] > 7 && figures[0] < 11);
  assert.ok(Math.abs(measureText('North Quay') - [...'North Quay'].reduce((a, c) => a + measureText(c), 0)) < 1e-9);
  assert.equal(measureText('\u6e2f', { size: 20 }), 20); assert.equal(measureText('e\u0301'), measureText('\u00e9')); assert.ok(measureText('Quay', { weight: 600 }) > measureText('Quay'));
  assert.ok(measureText('\u041f\u0440\u0438\u0447\u0430\u043b') < 6 * 14 * 0.8, 'Cyrillic is in the table'); assert.throws(() => measureText('x', { weight: 500 }), /weight must be/);
  for (const c of 'ŁódźĞğİıŞşČčŘřŐőŰűȘșȚțĀāŽž₺₴₽') assert.ok(measureText(c, { size: 1 }) < 1, `${c} is in the table`);
  assert.equal(measureText('Quay\u00adside'), measureText('Quayside')); assert.equal(measureText('a\tb\nc'), measureText('a b c'));
  assert.equal(measureText('\u{1f468}\u200d\u{1f469}\u200d\u{1f467}', { size: 20 }), 20, 'a joined emoji is one sign'); assert.equal(measureText('\u{1f44d}\u{1f3fd}', { size: 20 }), 20);
  for (const size of ['abc', 0, NaN, Infinity]) assert.throws(() => measureText('x', { size }), /size must be/);
});

test('wrapText: no line is wider than asked, no letter is lost', () => {
  for (const text of ['Check whether the berth is free for the larger ferries', 'Unbreakableunbreakableunbreakable word', 'a', '', 'one\ntwo three']) for (const max of [40, 90, 200]) {
    const lines = wrapText(text, max); assert.equal(lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
    for (const line of lines) assert.ok(measureText(line) <= max || [...line].length === 1, `${line} at ${max}`);
  }
  assert.deepEqual(wrapText('one\ntwo three', 200), ['one', 'two three']);
  assert.deepEqual(wrapText('Share on time 94.2\u00a0% this winter', 130), ['Share on time', '94.2\u00a0% this winter']); assert.deepEqual(wrapText('10\u202f000\u00a0m²', 200, { size: 20 }), ['10\u202f000\u00a0m²']);
  assert.deepEqual(wrapText(' one \t  two ', 200), ['one two']);
  for (const max of [undefined, 0, '']) assert.throws(() => wrapText('one two three', max), /max must be/);
});

test('wrapText does not cut an emoji or an accented letter into its parts, with Intl.Segmenter and without it', async () => {
  const { Segmenter } = Intl; let plainWrap;
  try { delete Intl.Segmenter; ({ wrapText: plainWrap } = await import('../kit/type/measure.mjs?without-segmenter')); } finally { Object.defineProperty(Intl, 'Segmenter', { value: Segmenter, writable: true, configurable: true }); }
  const signs = { family: '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}', flag: '\u{1f1e8}\u{1f1e6}', skin: '\u{1f44d}\u{1f3fd}', heart: '\u2764\ufe0f\u200d\u{1f525}', keycap: '1\ufe0f\u20e3', region: '\u{1f3f4}\u{e0067}\u{e0062}\u{e007f}', accent: 'x\u0301' };
  for (const wrap of [wrapText, plainWrap]) {
    for (const [name, sign] of Object.entries(signs)) assert.deepEqual(wrap(sign.repeat(3), 1), [sign, sign, sign], `${name} is one sign`);
    assert.deepEqual(wrap(`Team${signs.family}${signs.family}`, 20, { size: 20 }).slice(-2), [signs.family, signs.family], 'at the end of a word that is cut');
  }
});
