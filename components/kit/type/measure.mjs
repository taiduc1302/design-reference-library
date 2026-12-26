/** Text widths of the type kit's Inter without a browser: for SVG drawn as a string, where a box must fit its words. */
import { W400, W600 } from './metrics.mjs';

const TABLES = { 400: W400, 600: W600 };
const widths = Object.fromEntries(Object.entries(TABLES).map(([w, t]) => [w, new Map(Object.entries(t).flatMap(([n, chars]) => [...chars].map((c) => [c, Number(n)])))]));

// Drawn on top of a letter or not at all: marks, joiners, a soft hyphen, and what a joiner makes part of the emoji before it.
const NOTHING = /\u200d\p{Extended_Pictographic}|\p{Emoji_Modifier}|[\p{M}\p{Cf}]/gu;

/**
 * Width in pixels. weight: 400 or 600. Characters outside Latin and Cyrillic count as one em (a fallback font draws them).
 * Kerning is not counted, and the widths are those of small text: see README.md for how far that is from the browser.
 */
export function measureText(text, { size = 14, weight = 400 } = {}) {
  const table = widths[weight];
  if (!table) throw new RangeError('weight must be 400 or 600');
  if (!(size > 0 && size < Infinity)) throw new RangeError('size must be a number of pixels above 0');
  let sum = 0;
  for (const c of String(text).normalize('NFC').replace(NOTHING, '').replace(/[\t\r\n]/g, ' ')) sum += table.get(c) ?? 1000;
  return (sum * size) / 1000;
}

// What a reader sees as one letter. Without Intl.Segmenter (Firefox before 125): two letters that make a flag, or a letter with all that belongs to it.
const SIGN = /\p{RI}\p{RI}|[^](?:[\p{M}\p{Cf}\p{Emoji_Modifier}]|(?<=\u200d)\p{Extended_Pictographic})*/gu;
const letters = typeof Intl.Segmenter === 'function' ? ((s) => (word) => [...s.segment(word)].map((g) => g.segment))(new Intl.Segmenter()) : (word) => word.match(SIGN) ?? [];

/**
 * Words on lines no wider than `max` pixels; a word that is longer alone is cut between letters. Line breaks in the text
 * stay, other runs of spaces become one, as on a page; a non-breaking space stays and holds its words together.
 */
export function wrapText(text, max, options) {
  if (!(max > 0)) throw new RangeError('max must be a number of pixels above 0');
  const lines = [];
  for (const part of String(text).split(/\r?\n/)) {
    let line = '';
    for (let word of part.split(/[^\S\u00a0\u2007\u202f\ufeff]+/).filter(Boolean)) {
      if (measureText(line ? `${line} ${word}` : word, options) <= max) { line = line ? `${line} ${word}` : word; continue; }
      if (line) lines.push(line);
      while (measureText(word, options) > max && letters(word).length > 1) {
        let n = 1; const chars = letters(word);
        while (n < chars.length && measureText(chars.slice(0, n + 1).join(''), options) <= max) n += 1;
        lines.push(chars.slice(0, n).join('')); word = chars.slice(n).join('');
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}
