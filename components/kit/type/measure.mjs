/** Text widths of the type kit's Inter without a browser: for SVG drawn as a string, where a box must fit its words. */
import { W400, W600 } from './metrics.mjs';

const TABLES = { 400: W400, 600: W600 };
const widths = Object.fromEntries(Object.entries(TABLES).map(([w, t]) => [w, new Map(Object.entries(t).flatMap(([n, chars]) => [...chars].map((c) => [c, Number(n)])))]));

/** Width in pixels. weight: 400 or 600. Characters outside Latin and Cyrillic count as one em (a fallback font draws them). */
export function measureText(text, { size = 14, weight = 400 } = {}) {
  const table = widths[weight];
  if (!table) throw new RangeError('weight must be 400 or 600');
  let sum = 0;
  for (const c of String(text).normalize('NFC')) sum += table.get(c) ?? (/\p{M}|\u200b|\ufe0f/u.test(c) ? 0 : 1000);
  return (sum * size) / 1000;
}

/** Words on lines no wider than `max` pixels; a word that is longer alone is cut into pieces. Line breaks in the text stay. */
export function wrapText(text, max, options) {
  const lines = [];
  for (const part of String(text).split(/\r?\n/)) {
    let line = '';
    for (let word of part.split(/\s+/).filter(Boolean)) {
      if (measureText(line ? `${line} ${word}` : word, options) <= max) { line = line ? `${line} ${word}` : word; continue; }
      if (line) lines.push(line);
      while (measureText(word, options) > max && [...word].length > 1) {
        let n = 1; const chars = [...word];
        while (n < chars.length && measureText(chars.slice(0, n + 1).join(''), options) <= max) n += 1;
        lines.push(chars.slice(0, n).join('')); word = chars.slice(n).join('');
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}
