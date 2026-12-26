/**
 * Dashboard kit — what the original blocks share: bar list, status dot, tracker, progress ring, timeline, empty state,
 * skeleton. Tone names, the heading of a block, and the provenance record. Styles: kit-blocks.css.
 */
import { escapeHtml, text, number, KitInputError } from './kit-core.mjs';

/** Colour roles of the blocks. A tone never stands alone: every block says the same thing in words or by a shape. */
export const BLOCK_TONES = Object.freeze(['accent', 'good', 'warning', 'bad', 'neutral']);

/** Provenance of a block that is original code; `ideas` are records of the source sweep, by name only. */
export function originalBlock(ideas) {
  return Object.freeze({ original: true, ideasFrom: Object.freeze([...ideas]), record: 'catalog/high-star-opportunity-matrix.json', copied: Object.freeze([]) });
}

/** `opts.headingLevel` (2–6, default 3): the block's title takes its place in the outline of your page. */
export function headingLevel(opts) {
  const level = number(opts?.headingLevel, 'opts.headingLevel', { min: 2, max: 6, fallback: 3 });
  if (!Number.isInteger(level)) throw new KitInputError('opts.headingLevel', 'a whole number from 2 to 6', level);
  return level;
}

export function blockHead(title, path, stem, opts) {
  const level = headingLevel(opts);
  return `<h${level} class='kd-block__title' id='${stem}-h'>${escapeHtml(text(title, path))}</h${level}>`;
}
