/**
 * Dashboard kit — insight panel: a headline and a short text with highlighted values beside a coloured
 * rule, and an optional explanation line.
 *
 * Drawn from the measure "Page 2 - Insight - Performance Analysis" of "City Sustainability Scorecard" by
 * Gus Bavia (MIT License, Copyright (c) 2026 Gus Bavia) as ported in
 * components/fidelity/city-performance-insight/ (`renderPerformanceInsight`). The port's function composes
 * the author's sentence from five scores, so this module writes the same markup from plain JSON; the tests
 * and scripts/qa_kit_dashboard.py hold the two identical for the report's own sentences.
 * Styles: city-performance-insight.css + kit-panels.css.
 *
 * Input (plain JSON):
 *   {
 *     title,
 *     body:         inline content,
 *     explanation?: inline content — a quieter second paragraph (how the statement was reached),
 *     tone?:        'accent' (default) | 'good' | 'bad' — colour of the rule
 *   }
 * Inline content is text or an array of: text | { value, tone?: 'accent' (default) | 'good' | 'bad' }
 * (a highlighted value) | { strong }.
 * Options: { bare, width, height, contrast, headingLevel: 2–6 (default 3) }.
 */
import { derivedFrom, escapeHtml, object, text, number, oneOf, rich, host, mountItem } from './kit-core.mjs';

export const DERIVED_FROM = derivedFrom('city', {
  fidelityId: 'city-performance-insight',
  module: 'components/fidelity/city-performance-insight/city-performance-insight.mjs',
  reuses: ['markup of renderPerformanceInsight', '.cpi-* (city-performance-insight.css)'],
  paths: ['dax/14-helpers/Page-2---Insight---Performance-Analysis.dax'],
});

/** Reference box of the port: the "Insight Card" container on the Performance page (canvas px). */
export const INSIGHT_PANEL_SIZE = Object.freeze({ width: 471, height: 210 });
/** The author's colours: blue rule and values, green for a good and red for an adverse statement. */
export const INSIGHT_TONES = Object.freeze({ accent: '#0066CC', good: '#059669', bad: '#DC2626' });
const TONES = Object.keys(INSIGHT_TONES);

function inline(value, path, fallback) {
  return rich(value, path, {
    value: (seg, p) => {
      const tone = oneOf(seg.tone, TONES, `${p}.tone`, 'accent');
      return `<span class="cpi-em"${tone === 'accent' ? '' : ` data-tone="${tone}"`}>${escapeHtml(text(seg.value, `${p}.value`))}</span>`;
    },
    strong: (seg, p) => `<span class="cpi-strong">${escapeHtml(text(seg.strong, `${p}.strong`))}</span>`,
  }, fallback === undefined ? {} : { fallback });
}

/** The panel's markup (what the port's renderPerformanceInsight returns). */
export function insightPanelBody(input, opts = {}) {
  object(input, 'insight');
  const level = number(opts.headingLevel, 'opts.headingLevel', { min: 2, max: 6, fallback: 3 });
  if (!Number.isInteger(level)) throw new RangeError('opts.headingLevel must be a whole number from 2 to 6');
  const tone = oneOf(input.tone, TONES, 'insight.tone', 'accent');
  const why = inline(input.explanation, 'insight.explanation', null);
  return `<section class="cpi"${tone === 'accent' ? '' : ` data-kd-tone="${tone}"`}><div class="cpi-box">`
    + `<h${level} class="cpi-head">${escapeHtml(text(input.title, 'insight.title'))}</h${level}>`
    + `<p class="cpi-text">${inline(input.body, 'insight.body')}</p>`
    + (why === null ? '' : `<p class="cpi-text kd-insight__why">${why}</p>`)
    + '</div></section>';
}

export function renderInsightPanel(input, opts = {}) {
  return host(insightPanelBody(input, opts), { item: 'insight-panel', boxClass: 'kd-box--insight' }, opts);
}

export function mountInsightPanel(target, input, opts = {}) {
  return mountItem(target, renderInsightPanel, input, opts);
}

// ---------------------------------------------------------------- example (fictional ferry network)
export const EXAMPLE_INSIGHT_PANEL = Object.freeze({
  title: 'Kestrel Sound runs ahead of the network',
  body: ['On-time departures reached ', { value: '92.4 %' }, ', ', { value: '3.3 points above', tone: 'good' }, ' the network average, while ', { value: 'emissions per crossing' }, ' (412 kg) stay the weak point. ', { strong: '3 of 4 measures' }, ' beat the average.'],
  explanation: 'Each measure is compared with the mean of the nine routes for the same months.',
});
