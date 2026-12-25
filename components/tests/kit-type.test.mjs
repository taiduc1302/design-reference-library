import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FONT_FAMILY, FONT_STACK, TYPE_STEPS, SOURCE, whenFontReady, renderTypeSpecimen, EXAMPLE_SPECIMEN } from '../kit/type/index.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../kit/type/type.css');
const plain = (text) => text.replace(/\s+/g, '').toUpperCase();

test('the stylesheet, the build script and the pin name the same font files, ranges and commit', () => {
  const script = read('../../scripts/build_kit_type.py');
  const pinned = JSON.parse(read('../../catalog/upstreams.json')).vendored.find((v) => v.used_in === 'components/kit/type/');
  assert.equal(pinned.upstream_sha, SOURCE.commit);
  for (const text of [css, script]) assert.ok(text.includes(SOURCE.commit));
  const ranges = [...css.matchAll(/unicode-range:([^;]+);/g)].map((m) => plain(m[1]));
  assert.equal(ranges.length, 2);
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
});

test('the specimen escapes text, leaves out steps without a sample and refuses what it does not know', () => {
  assert.equal((renderTypeSpecimen(EXAMPLE_SPECIMEN).match(/kt-specimen__row/g) ?? []).length, TYPE_STEPS.length);
  const one = renderTypeSpecimen({ samples: { body: '<img src=x onerror=1>' } });
  assert.ok(one.includes('&lt;img src=x onerror=1&gt;') && !one.includes('<img')); assert.equal(one.match(/<dt>/g).length, 1);
  for (const bad of [null, {}, { samples: null }, { samples: [] }]) assert.throws(() => renderTypeSpecimen(bad), /input\.samples must be an object/);
  assert.throws(() => renderTypeSpecimen({ samples: { huge: 'x' } }), /samples\.huge is not a step/);
  assert.throws(() => renderTypeSpecimen({ samples: { body: 5 } }), /samples\.body must be a string/);
});
