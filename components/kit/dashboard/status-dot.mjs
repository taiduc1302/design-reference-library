/**
 * Dashboard kit — status dot: a small coloured mark with its status in words, alone or as a list.
 *
 * Original code of this repository; nothing is taken from a port, and no third-party code was copied or read
 * for it. The idea is addition No. 6 of docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md (the status dot of
 * tabler/tabler). Styles: kit-blocks.css.
 *
 * Input (plain JSON): one status
 *   { label, tone?: 'good' | 'warning' | 'bad' | 'accent' | 'neutral' (default), detail?: text, pulse?: boolean,
 *     hideLabel?: boolean (the words stay for screen readers and as a tooltip) }
 * or a list
 *   { title: the list's name for assistive technology, items: 1–24 of the above }
 * Each tone has a shape of its own (disc, triangle, square, target, ring), so that it reads without colour.
 * Options: { bare, width, contrast }.
 */
import { object, text, oneOf, list, escapeHtml, isMissing, host, mountItem } from './kit-core.mjs';
import { BLOCK_TONES, originalBlock } from './blocks.mjs';

export const DERIVED_FROM = originalBlock(['tabler/tabler']);

/** One shape per tone, on a 12 × 12 grid. */
export const STATUS_SHAPES = Object.freeze({
  good: "<circle cx='6' cy='6' r='5'/>",
  warning: "<path d='M6 .8L11.6 11H.4z'/>",
  bad: "<rect x='1.2' y='1.2' width='9.6' height='9.6' rx='1.4'/>",
  accent: "<circle cx='6' cy='6' r='4.6' fill='none' stroke-width='1.8'/><circle cx='6' cy='6' r='2'/>",
  neutral: "<circle cx='6' cy='6' r='4.4' fill='none' stroke-width='2'/>",
});

function one(input, path, tag) {
  object(input, path);
  const tone = oneOf(input.tone, BLOCK_TONES, `${path}.tone`, 'neutral');
  const label = escapeHtml(text(input.label, `${path}.label`));
  const detail = isMissing(input.detail) ? '' : ` <span class='kd-status__detail'>${escapeHtml(text(input.detail, `${path}.detail`))}</span>`;
  return `<${tag} class='kd-status' data-tone='${tone}'${input.pulse === true ? " data-pulse=''" : ''}${input.hideLabel === true ? ` title='${label}'` : ''}>` +
    `<span class='kd-status__mark' aria-hidden='true'><svg viewBox='0 0 12 12' width='12' height='12'>${STATUS_SHAPES[tone]}</svg></span>` +
    `<span class='kd-status__text'><span class='${input.hideLabel === true ? 'cty-sr' : 'kd-status__label'}'>${label}</span>${detail}</span></${tag}>`;
}

export function statusDotBody(input) {
  object(input, 'status');
  if (isMissing(input.items)) return one(input, 'status', 'span');
  const items = list(input.items, 'status.items', { min: 1, max: 24 });
  const marks = items.every((s) => s?.hideLabel === true && isMissing(s.detail)) ? " data-marks=''" : ''; // marks alone stand side by side
  return `<ul class='kd-statuses'${marks} role='list' aria-label='${escapeHtml(text(input.title, 'status.title'))}'>${items.map((s, i) => one(s, `status.items[${i}]`, 'li')).join('')}</ul>`;
}

export function renderStatusDot(input, opts = {}) {
  return host(statusDotBody(input), { item: 'status-dot', boxClass: 'kd-box--status' }, opts);
}

export function mountStatusDot(target, input, opts = {}) {
  return mountItem(target, renderStatusDot, input, opts);
}

/** Example input (fictional ferry network). */
export const EXAMPLE_STATUS_DOT = Object.freeze({
  title: 'Service status',
  items: [
    { tone: 'good', label: 'Kestrel Sound', detail: 'In service', pulse: true }, { tone: 'warning', label: 'Tidewater Loop', detail: 'Delays of 10 to 15 minutes' },
    { tone: 'bad', label: 'North Skerries', detail: 'Suspended' }, { tone: 'neutral', label: 'Outer Banks Night Service', detail: 'Not running today' },
  ],
});
