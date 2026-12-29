import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Refuses text that was written as UTF-8 and read back as Windows-1252 or Latin-1: an en dash then shows as three characters.
 * A reader of an exported page sees the damage; no other check notices it. Written with escapes, so this file passes itself.
 */
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['.git', '.qa-output', 'node_modules', '__pycache__']);
const TEXT = new Set(['.md', '.json', '.mjs', '.cjs', '.js', '.css', '.html', '.svg', '.txt', '.py', '.yml', '.yaml', '.ps1', '.sh', '.xml', '.dax', '.csv', '.ts', '.tsx', '']);

// Windows-1252 characters of the bytes 80 to 9F; the five bytes without a character stay control characters.
const CP1252 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';
const byteOf = (ch) => { const c = ch.charCodeAt(0); if (c < 256) return c; const k = CP1252.indexOf(ch); return k < 0 ? -1 : 0x80 + k; };
/** What mostly gets damaged: accented Latin letters and signs, typographic and mathematical characters, emoji. Other results are chance ("CAF\u00c9\u00bb"). */
const plausible = (cp) => (cp >= 0xa0 && cp <= 0xff) || (cp >= 0x2000 && cp <= 0x2bff) || cp >= 0x1f000;

/** @returns {{ index: number, damaged: string, meant: string }[]} */
export function damagedText(text) {
  const found = [];
  for (const m of text.matchAll(/\ufffd/g)) found.push({ index: m.index, damaged: m[0], meant: '(lost)' });
  for (const m of text.matchAll(/[\u00c2-\u00f4][\u0080-\uffff]{1,3}/g)) {
    const lead = m[0].charCodeAt(0);
    const need = lead < 0xe0 ? 1 : lead < 0xf0 ? 2 : 3;
    const bytes = [...m[0]].slice(0, need + 1).map(byteOf);
    if (bytes.length <= need || bytes.slice(1).some((b) => b < 0x80 || b > 0xbf)) continue;
    let meant;
    try { meant = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes)); } catch { continue; }
    if (plausible(meant.codePointAt(0))) found.push({ index: m.index, damaged: m[0].slice(0, need + 1), meant });
  }
  return found;
}

function* textFiles(dir, rel = '') {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP.has(e.name)) yield* textFiles(join(dir, e.name), `${rel}${e.name}/`); } else if (TEXT.has(extname(e.name).toLowerCase())) yield `${rel}${e.name}`;
  }
}

test('the check finds text that was decoded with the wrong code page, and only that', () => {
  const damage = (s, codePage) => [...new TextEncoder().encode(s)].map((b) => (codePage === 'latin1' || b < 0x80 || b > 0x9f ? String.fromCharCode(b) : CP1252[b - 0x80])).join('');
  for (const original of ['2017\u20132024', 'North Quay \u2014 express', 'S\u00e3o', '\u201cquoted\u201d', '10 \u00b0C \u00b7 5 \u00d7 3', 'a \u2192 b', '\u2212 5', '\u{1f6a2} ferry', 'na\u00efve']) {
    for (const codePage of ['cp1252', 'latin1']) {
      const found = damagedText(damage(original, codePage));
      assert.ok(found.length >= 1, `${original} (${codePage})`);
      assert.ok(original.includes(found[0].meant), `${original}: read as ${found[0].meant}`);
    }
    assert.deepEqual(damagedText(original), [], original);
  }
  assert.equal(damagedText('lost \ufffd here').length, 1);
  for (const fine of ['S\u00c3O PAULO', '\u00abCAF\u00c9\u00bb', 'na\u00efve caf\u00e9 \u2026', '\u00c2ngulo', '\u00e2ge \u20ac5', '\u65e5\u672c\u8a9e', '\u00fcber \u2013 \u00e4']) assert.deepEqual(damagedText(fine), [], fine);
});

test('no text file of the repository holds text decoded with the wrong code page', () => {
  const problems = [];
  let files = 0;
  for (const file of textFiles(ROOT)) {
    files += 1;
    const text = readFileSync(join(ROOT, file), 'utf8');
    for (const d of damagedText(text).slice(0, 3)) problems.push(`${file}:${text.slice(0, d.index).split('\n').length}: ${JSON.stringify(d.damaged)} is probably ${JSON.stringify(d.meant)}`);
  }
  assert.ok(files > 200, `${files} files read`);
  assert.deepEqual(problems, []);
});
