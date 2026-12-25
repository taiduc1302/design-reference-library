/**
 * Dashboard kit — page header with context items, and chart header ("HTML Header V2").
 *
 * Generalised from the page-title measures and the three "HTML Header V2" chart headers of "City
 * Sustainability Scorecard" by Gus Bavia (MIT License, Copyright (c) 2026 Gus Bavia), as ported in
 * components/fidelity/city-dashboard/city-page-html.mjs (`pageHeaderMarkup`, HEADER_ROOT / PILL / LINE1 / SUB,
 * `trendIcon`). Styles: components/fidelity/city-dashboard/city-dashboard.css + kit-dashboard.css.
 *
 * Page header input:
 *   { title, context?: 0–6 of { label, value, accent?: boolean } }
 * Chart header input:
 *   {
 *     pill?:     { text, variant?: 'solid' | 'gradient' },
 *     title:     inline content (line 1, 17 px bold),
 *     headline?: inline content (line 2, 17 px bold),
 *     sub?:      inline content (11 px),
 *     reserve?:  px kept free at the right of both lines for a control laid over the header (author: 250),
 *     animate?:  false drops the author's 0.8 s fade-in-up
 *   }
 * Inline content is text or an array of: text | { text, tone?, weight?: 500|600|700, size?: 'small',
 * keep?: boolean } | { icon: 'trend-up' | 'trend-down', tone? }. Tones: accent, good, bad, muted, strong, ink.
 */
import { pageHeaderMarkup, HEADER_ROOT, PILL, LINE1, SUB, trendIcon } from '../../fidelity/city-dashboard/city-page-html.mjs';
import { derivedFrom, escapeHtml, object, text, number, oneOf, list, rich, palette, resolveTone, host, mountItem, isMissing } from './kit-core.mjs';

export const DERIVED_FROM = derivedFrom('city', {
  fidelityId: 'city-dashboard',
  module: 'components/fidelity/city-dashboard/city-page-html.mjs',
  reuses: ['pageHeaderMarkup', 'HEADER_ROOT', 'PILL', 'LINE1', 'SUB', 'trendIcon'],
  paths: [
    'dax/12-titles-and-text/Page-1---Header---Title-and-Context.dax',
    'dax/12-titles-and-text/Page-2---Header---Title-and-Context.dax',
    'dax/12-titles-and-text/Page-3---Header---Title-and-Context.dax',
    'dax/10-temporal-analysis/Page-4---Header---Temporal-Analysis.dax',
    'dax/10-temporal-analysis/Page-4---Header---10-Year-Overview.dax',
    'dax/06-html-visuals/Page-1---Line-Chart---HTML-Header-V2.dax',
    'dax/06-html-visuals/Page-1---Bar-Chart---HTML-Header-V2.dax',
    'dax/06-html-visuals/Page-1---Table---HTML-Header-V2.dax',
  ],
});

// ---------------------------------------------------------------- page header
export const PAGE_HEADER_PALETTE = Object.freeze({ value: '#0A1628', accent: '#0066CC' });
/** Reference box of the port: the "Page Title and Context" visual (canvas px, including its padding). */
export const PAGE_HEADER_SIZE = Object.freeze({ width: 817, height: 63.33 });

/** The header measure's markup (what the port's renderPageHeader returns), from any title and context items. */
export function pageHeaderBody(input, opts = {}) {
  object(input, 'pageHeader');
  const colors = palette(PAGE_HEADER_PALETTE, opts.palette, 'opts.palette', opts);
  const placeholder = opts.placeholder ?? '–';
  const items = list(input.context, 'pageHeader.context', { max: 6, fallback: [] }).map((item, i) => {
    const p = `pageHeader.context[${i}]`;
    object(item, p);
    return { label: escapeHtml(text(item.label, `${p}.label`)), value: escapeHtml(text(item.value, `${p}.value`, { fallback: placeholder })), color: item.accent ? colors.accent : colors.value };
  });
  return pageHeaderMarkup(escapeHtml(text(input.title, 'pageHeader.title')), items);
}

export function renderPageHeader(input, opts = {}) {
  return host(pageHeaderBody(input, opts), { item: 'page-header', boxClass: 'kd-box--header' }, opts);
}

export function mountPageHeader(target, input, opts = {}) {
  return mountItem(target, renderPageHeader, input, opts);
}

// ---------------------------------------------------------------- chart header
/** The author's colours: blue accent and good, #C62828 for an adverse change. */
export const CHART_HEADER_PALETTE = Object.freeze({ accent: '#0066CC', good: '#0066CC', bad: '#C62828', muted: '#666666', strong: '#333333', ink: '#1a1a1a' });
export const CHART_HEADER_PILLS = Object.freeze({
  solid: Object.freeze({ background: '#0066CC', shadow: '0 2px 6px rgba(0,102,204,0.25)' }),
  gradient: Object.freeze({ background: 'linear-gradient(135deg,#0066CC,#004C99)', shadow: '0 1px 4px rgba(0,102,204,0.2)' }),
});
/** Reference box of the port's line-chart header (canvas px). */
export const CHART_HEADER_SIZE = Object.freeze({ width: 560, height: 158.75 });

const ROLES = Object.keys(CHART_HEADER_PALETTE);

function inline(value, path, colors, fallback) {
  return rich(value, path, {
    icon: (seg, p) => {
      const kind = oneOf(seg.icon, ['trend-up', 'trend-down'], `${p}.icon`);
      return trendIcon(kind === 'trend-up', colors[resolveTone(seg.tone, ROLES, `${p}.tone`, 'accent')]);
    },
    text: (seg, p) => {
      const style = [];
      const tone = resolveTone(seg.tone, ROLES, `${p}.tone`, null);
      if (tone) style.push(`color:${colors[tone]}`);
      if (seg.weight !== undefined) style.push(`font-weight:${oneOf(seg.weight, [500, 600, 700], `${p}.weight`)}`);
      if (seg.size !== undefined) { oneOf(seg.size, ['small'], `${p}.size`); style.push('font-size:14px'); }
      if (seg.keep) style.push('display:inline-block');
      const body = escapeHtml(text(seg.text, `${p}.text`, { fallback: '' }));
      return style.length ? `<span style='${style.join(';')}'>${body}</span>` : body;
    },
  }, { fallback });
}

/** The chart header's markup (what the port's render*Header functions return). */
export function chartHeaderBody(input, opts = {}) {
  object(input, 'chartHeader');
  const colors = palette(CHART_HEADER_PALETTE, opts.palette, 'opts.palette', opts);
  const reserve = number(input.reserve, 'chartHeader.reserve', { min: 0, max: 600, fallback: 0 });
  const pad = (html) => html.replace('padding-right:250px', `padding-right:${reserve}px`);
  let pill = '';
  if (!isMissing(input.pill)) {
    object(input.pill, 'chartHeader.pill');
    const name = oneOf(input.pill.variant, Object.keys(CHART_HEADER_PILLS), 'chartHeader.pill.variant', 'solid');
    const variant = CHART_HEADER_PILLS[name];
    pill = PILL(name === 'solid' ? colors.accent : variant.background, variant.shadow, escapeHtml(text(input.pill.text, 'chartHeader.pill.text', { fallback: opts.placeholder ?? '–' })));
  }
  const headline = inline(input.headline, 'chartHeader.headline', colors, null);
  const sub = inline(input.sub, 'chartHeader.sub', colors, null);
  return HEADER_ROOT(input.animate === false ? 'kd-still' : 'cty-fade') + pill +
    pad(LINE1) + inline(input.title, 'chartHeader.title', colors) + '</div>' +
    (headline === null ? '' : pad("<div style='font-size:17px;font-weight:700;color:#1a1a1a;margin-bottom:10px;padding-right:250px;line-height:1.3'>") + headline + '</div>') +
    (sub === null ? '' : SUB + sub + '</div>') +
  '</div>';
}

export function renderChartHeader(input, opts = {}) {
  return host(chartHeaderBody(input, opts), { item: 'chart-header', boxClass: 'kd-box--chart-header' }, opts);
}

export function mountChartHeader(target, input, opts = {}) {
  return mountItem(target, renderChartHeader, input, opts);
}

// ---------------------------------------------------------------- examples (fictional ferry network)
export const EXAMPLE_PAGE_HEADER = Object.freeze({
  title: 'Network Overview',
  context: [{ label: 'Route', value: 'All routes' }, { label: 'Metric', value: 'Punctuality', accent: true }, { label: 'Season', value: 'Summer 2026' }],
});

export const EXAMPLE_CHART_HEADER = Object.freeze({
  pill: { text: 'Kestrel Sound crossing' },
  title: ['Punctuality is improving', { icon: 'trend-up', tone: 'good' }],
  headline: [{ text: '+3.3 pts', tone: 'good', keep: true }, ' ', { text: 'over 12 months', tone: 'muted', weight: 500 }],
  sub: ['Last month: ', { text: '92.4%', tone: 'strong', weight: 600 }, ' • 9 of 12 months above the network average'],
});
