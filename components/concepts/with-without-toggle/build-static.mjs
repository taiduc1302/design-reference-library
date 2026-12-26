#!/usr/bin/env node
/**
 * Regenerate the static (no-JavaScript) snapshot inside demo.html from the
 * renderer, between the wwt:static markers. Usage, from the repository root:
 *   node components/concepts/with-without-toggle/build-static.mjs [--check]
 * --check exits 1 when demo.html is out of date (the Node test does the same).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { renderWithWithoutToggle } from './with-without-toggle.mjs';
import { BASE_INPUT } from './fixtures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEMO = join(HERE, 'demo.html');
export const MARK_START = '<!-- wwt:static:start -->';
export const MARK_END = '<!-- wwt:static:end -->';

export function staticSnapshot() {
  return renderWithWithoutToggle(BASE_INPUT, { idPrefix: 'demo' });
}

export function withSnapshot(html, snapshot = staticSnapshot()) {
  const start = html.indexOf(MARK_START);
  const end = html.indexOf(MARK_END);
  if (start < 0 || end < start) throw new Error('demo.html: static markers not found');
  return html.slice(0, start + MARK_START.length) + snapshot + html.slice(end);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const current = readFileSync(DEMO, 'utf8').replace(/\r\n/g, '\n'); // checkouts may use CRLF
  const next = withSnapshot(current);
  if (process.argv.includes('--check')) {
    if (next !== current) { console.error('demo.html static snapshot is out of date'); process.exit(1); }
    console.log('demo.html static snapshot is up to date');
  } else {
    writeFileSync(DEMO, next);
    console.log(next === current ? 'demo.html unchanged' : 'demo.html static snapshot updated');
  }
}
