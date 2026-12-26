/**
 * Dashboard kit — progress ring: one share of a whole as an arc with its figure in the middle, and a mark for a target.
 *
 * Original code of this repository; nothing is taken from a port, and no third-party code was copied or read
 * for it. The idea is addition No. 6 of docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md (the progress circle of
 * tremorlabs/tremor-npm). Styles: kit-blocks.css.
 *
 * Input (plain JSON):
 *   {
 *     label,
 *     value:     a number from 0 up | null,
 *     max?:      the whole (default 100),
 *     display?:  text in the ring (default: the percentage; at most 12 characters),
 *     decimals?: 0 (default) – 2 for the percentage,
 *     target?:   a number from 0 to max — a mark on the ring, and said in words,
 *     targetLabel?: wording before the target (default 'Target'),
 *     caption?:  text under the label,
 *     tone?:     'accent' (default) | 'good' | 'warning' | 'bad' | 'neutral',
 *     layout?:   'stack' (default: words under the ring) | 'row' (words beside it)
 *   }
 * The arc starts at twelve o'clock and runs clockwise. More than the whole fills the ring; the figure still says
 * 124%. The percentage is not rounded up to 100% or down to 0%: 99.7 of 100 reads ">99%", 0.2 reads "<1%".
 * Options: { bare, width, contrast, size: 64–240 px (default 112), placeholder }.
 */
import { roundHalfAway } from '../../fidelity/peaches-kpi-row/rounding.mjs';
import { object, text, number, oneOf, KitInputError, isMissing, escapeHtml, host, mountItem } from './kit-core.mjs';
import { BLOCK_TONES, originalBlock } from './blocks.mjs';

export const DERIVED_FROM = originalBlock(['tremorlabs/tremor-npm']);

/** A share (1 = the whole) as a percentage that never claims a full or an empty ring that is not one. */
export function formatShare(share, decimals = 0) {
  const unit = 10 ** -decimals;
  const pct = share * 100;
  const shown = roundHalfAway(pct, decimals);
  if (pct > 0 && shown === 0) return `<${unit.toFixed(decimals)}%`;
  if (pct < 100 && shown >= 100) return `>${(100 - unit).toFixed(decimals)}%`;
  return `${shown.toFixed(decimals)}%`;
}

const r2 = (v) => Math.round(v * 100) / 100;

export function progressRingBody(input, opts = {}) {
  object(input, 'ring');
  const e = escapeHtml;
  const max = number(input.max, 'ring.max', { fallback: 100 });
  if (max <= 0) throw new KitInputError('ring.max', 'more than 0', max);
  const value = isMissing(input.value) ? null : number(input.value, 'ring.value', { min: 0 });
  const decimals = number(input.decimals, 'ring.decimals', { min: 0, max: 2, fallback: 0 });
  if (!Number.isInteger(decimals)) throw new KitInputError('ring.decimals', '0, 1 or 2', decimals);
  const target = isMissing(input.target) ? null : number(input.target, 'ring.target', { min: 0, max });
  const tone = oneOf(input.tone, BLOCK_TONES, 'ring.tone', 'accent');
  const layout = oneOf(input.layout, ['stack', 'row'], 'ring.layout', 'stack');
  const size = number(opts.size, 'opts.size', { min: 64, max: 240, fallback: 112 });
  const shown = value === null ? text(input.display, 'ring.display', { fallback: opts.placeholder ?? '–', max: 12 }) : text(input.display, 'ring.display', { fallback: formatShare(value / max, decimals), max: 12 });
  const arc = value === null ? 0 : Math.min(1, value / max);
  const label = text(input.label, 'ring.label');
  // A target is a position on the ring; its wording uses the ring's own scale.
  const targetText = target === null ? '' : `<span class='kd-ring__target'>${e(text(input.targetLabel, 'ring.targetLabel', { fallback: 'Target' }))} ${e(formatShare(target / max, Number.isInteger(r2(target / max * 100)) ? 0 : 1))}</span>`;
  return `<div class='kd-ring' data-tone='${tone}' data-layout='${layout}' style='--kd-ring:${size}px'>` +
    `<div class='kd-ring__dial'><svg viewBox='0 0 100 100' aria-hidden='true' focusable='false'><circle class='kd-ring__track' cx='50' cy='50' r='43'/>` +
      (arc > 0 ? `<circle class='kd-ring__arc' cx='50' cy='50' r='43' pathLength='100' stroke-dasharray='${r2(arc * 100)} 100' transform='rotate(-90 50 50)'/>` : '') +
      (target === null ? '' : `<path class='kd-ring__mark' d='M50 0V14' transform='rotate(${r2(target / max * 360)} 50 50)'/>`) + '</svg>' +
      `<span class='kd-ring__value'${shown.length > 5 ? " data-long=''" : ''}>${e(shown)}</span></div>` +
    `<div class='kd-ring__text'><span class='kd-ring__label'>${e(label)}</span>${targetText}${isMissing(input.caption) ? '' : `<span class='kd-ring__caption'>${e(text(input.caption, 'ring.caption'))}</span>`}</div></div>`;
}

export function renderProgressRing(input, opts = {}) {
  return host(progressRingBody(input, opts), { item: 'progress-ring', boxClass: 'kd-box--ring' }, opts);
}

export function mountProgressRing(target, input, opts = {}) {
  return mountItem(target, renderProgressRing, input, opts);
}

/** Example input (fictional ferry network). */
export const EXAMPLE_PROGRESS_RING = Object.freeze({ label: 'On-time departures', value: 92.4, decimals: 1, target: 95, caption: 'Kestrel Sound, June 2026' });
