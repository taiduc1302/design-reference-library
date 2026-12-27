// City Sustainability Scorecard — page assembly (VF-05).
// Source: gusbavia/city-sustainability-scorecard@87020be37c73b8b5e34c91407919987e55e75780 (MIT).
// Geometry: src/Report/sections/001_Executive Summary/{section.json,config.json,visualContainers/*}
//   (catalog/visual-fidelity/report-layouts/city.json, `abs` boxes), page background
//   src/StaticResources/RegisteredResources/Page_17161849696096181.svg (vector parts only).
// The page is a 1280 × 720 canvas, scaled to the container; below 1000 px it reflows (SOURCE.md D3).
import { executiveSummaryMeasures, trendMeasures, compareMeasures, rankingMeasures, checkCityState, cityStateWarnings, METRICS } from './city-data.mjs';
import { renderPageHeader, renderLivabilityCard, renderRankCard, renderDimensionCard, renderLineHeader, renderBarHeader, renderTableHeader, escapeHtml } from './city-page-html.mjs';
import { renderPageNavigator, renderNavIcons, renderViewToggle, renderMetricTiles, renderTutorialButton, renderLineChart, renderColumnChart, renderRankTable, FILTER_ICON, BELL_ICON } from './city-native.mjs';
import { SIDEBAR_ART, EMBLEM, TILE_ART } from './city-art.mjs';
import { renderRankTableWithCells } from './city-rank-table.mjs';
import { idStem, requireInput, safeImageUrl, toggleExplanation, wireDismissReset } from '../city-shared/city-shared.mjs';

export const SOURCE = {
  repository: 'https://github.com/gusbavia/city-sustainability-scorecard',
  commit: '87020be37c73b8b5e34c91407919987e55e75780',
  license: 'MIT',
  canvas: { width: 1280, height: 720 },
  page: 'src/Report/sections/001_Executive Summary',
  background: 'src/StaticResources/RegisteredResources/Page_17161849696096181.svg',
};

// Absolute boxes from report-layouts/city.json (Executive Summary). Keys name the visual container folder.
// The three chart headers sit 2 px above their container y (330) in the author's screenshot (MEASURED); y = 328.
export const EXEC_LAYOUT = {
  header: { x: 266, y: 17, w: 817, h: 63.33, padTop: 9, z: 2000, src: '20000_Page Title and Context' },
  filter: { x: 1148.82, y: 28.57, w: 21.18, h: 34.71, z: 3000, src: '19500_Filter Icon' },
  bell: { x: 1181.9, y: 28.57, w: 21.43, h: 35.24, z: 3500, src: '17500_Notifications Icon' },
  livability: { x: 243, y: 114.44, w: 222, h: 173, z: 4000, src: '16000_Livability Card' },
  rank: { x: 498.15, y: 114.44, w: 222, h: 173, z: 6000, src: '15000_City Rank' },
  strongest: { x: 751.85, y: 114.44, w: 222, h: 173, z: 7000, src: '14000_Strong Dimension' },
  weakest: { x: 1005.56, y: 114.44, w: 222, h: 173, z: 8000, src: '13000_Weak Dimension' },
  tiles: { x: 254, y: 326, w: 369, h: 345, z: 8500, src: '12500_advancedSlicerVisual (3166c)' },
  toggle: { x: 996, y: 336, w: 220, h: 25, z: 12000, src: '11000_Visual Toogle Button' },
  lineHeader: { x: 689, y: 328, w: 560, h: 158.75, z: 9000, src: '11006_htmlContent… (66df9) in 10000_Trend' },
  lineChart: { x: 669.12, y: 446.25, w: 560, h: 225, z: 9000, src: '07000_lineChart (20caf) in 10000_Trend' },
  barHeader: { x: 689, y: 328, w: 541.43, h: 128.57, z: 10000, src: '11005_htmlContent… (9ec39) in 09000_Compare' },
  columnChart: { x: 670.43, y: 446, w: 557.14, h: 212.86, z: 10000, src: '10000_clusteredColumnChart (7cc4e) in 09000_Compare' },
  tableHeader: { x: 689, y: 328, w: 567.25, h: 161.25, z: 11000, src: '00000_htmlContent… (d7d60) in 08000_Ranking' },
  table: { x: 669, y: 456.67, w: 558.89, h: 202.22, z: 11000, src: '02000_tableEx (214e0) in 08000_Ranking' },
  nav: { x: 46.78, y: 131.07, w: 150.36, h: 161.07, z: 25001, src: '21001_Choose a Page' },
  navIcons: { x: 19.56, y: 161.1, w: 20, h: 129.58, z: 25001, src: '25001_Navigation Icons' },
  tutorial: { x: 28.89, y: 591.11, w: 100, h: 40, z: 500, src: '21000_Button Tutorial' },
};

/** Vector parts of Page_17161849696096181.svg (Figma export), verbatim except the two raster patterns. */
function frameSvg() {
  const card = (x) => `<rect x='${x}' y='110' width='234' height='182' rx='15' fill='white' stroke='#F5F5F5' stroke-width='2'/>`;
  return `<svg class='cty__frame' viewBox='0 0 1280 720' width='1280' height='720' aria-hidden='true' focusable='false'>
<defs><clipPath id='cty-clip'><rect width='1280' height='720' rx='32'/></clipPath></defs>
<g clip-path='url(#cty-clip)'>
<rect width='1280' height='720' rx='32' fill='#EFEDED'/>
<rect width='281' height='720' fill='black'/>
<g opacity='0.77'>${SIDEBAR_ART}</g>
<path d='M197 32C197 14.3269 211.327 0 229 0H1280V720H229C211.327 720 197 705.673 197 688V32Z' fill='#F7F7F9'/>
<text x='29' y='580.4' fill='white' font-family='Segoe UI, system-ui, sans-serif' font-size='12.3'>SUPPORT</text>
<rect x='235.5' y='14.5' width='999' height='65' rx='32.5' fill='white' stroke='#F5F5F5'/>
<rect x='236' y='315' width='401' height='369' rx='15' fill='white' stroke='#F5F5F5' stroke-width='2'/>
<rect x='656' y='315' width='584' height='369' rx='15' fill='white' stroke='#F5F5F5' stroke-width='2'/>
${card(236)}${card(491)}${card(1001)}${card(746)}
${EMBLEM}
</g></svg>`;
}

// z = the container's z order in the report (visualContainer.json); groups pass theirs to children.
const box = (b, extra = '') => `style='--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h};--z:${b.z ?? 0}${extra}'`;
const visual = (key, b, html, attrs = '') => `<div class='cty-v' data-visual='${key}' ${box(b)}${attrs}>${html}</div>`;

export const VIEWS = ['Trend', 'Compare', 'Ranking'];
// Visual-level filter on the metric slicer excludes Green Space (Parameter Order 3).
export const TILE_ORDERS = [0, 1, 2, 4];

/** Every figure of the page under the names of the source measures, with a list of `warnings` about the input.
 *  A warning is a sentence about input that is drawn as the source draws it but is probably not meant (never printed).
 *  Throws an error that names the field when the input is plainly wrong. */
export function computeExecutiveModel(data, state) {
  checkCityState({ ...state, data });
  return { ...executiveModel(data, state ?? {}), warnings: cityStateWarnings({ ...state, data }) };
}

function executiveModel(data, state) {
  const ctx = { city: state.city ?? null, year: state.year ?? null, metricOrder: state.metricOrder ?? 0 };
  return {
    ctx,
    summary: executiveSummaryMeasures(data, ctx),
    trend: trendMeasures(data, ctx),
    compare: compareMeasures(data, ctx),
    ranking: rankingMeasures(data, ctx),
  };
}

/** Gives the fixed `cty-…` ids of the markup (frame clip path, gradients of the sidebar, tile and cover art, the
 *  titles that label regions) the prefix, together with the references to them, so that two City pages on one
 *  page share no id. Without a prefix the markup is returned as it is. The caller's text cannot be taken for an
 *  id: after escaping it holds no quote. */
export function ownIds(html, idPrefix) {
  if (idPrefix === '') return html;
  const stem = idStem(idPrefix, '');
  if (!stem) return html;
  return html
    .replace(/(\s(?:id|aria-labelledby)=)(['"])(cty-[\w-]+)\2/g, (m, attr, q, id) => `${attr}${q}${stem}-${id}${q}`)
    .replace(/(=['"]url\(#)(cty-[\w-]+\)['"])/g, (m, start, rest) => `${start}${stem}-${rest}`);
}

/** Executive Summary page. `input` = { data, city, year, metricOrder, view, tileImages?, decimal?, allYearsLabel? };
 *  `options` = { hrefFor?, idPrefix?, animate? }, or null. Set `idPrefix` when a second City page shares the document, so that their ids differ.
 *  `animate: false` draws the trend lines of the ranking at once. */
export function renderExecutiveSummary(input, options = {}) {
  checkCityState(requireInput(input));
  return executiveSummaryPage(input, options);
}

/** The page without the checks, for the report. It has checked its state, and draws an empty page for a city or a year without rows. */
export function executiveSummaryPage(input, options = {}) {
  const { hrefFor, idPrefix, animate } = options ?? {};
  return ownIds(executiveSummaryHtml(input, { hrefFor, animate }), idPrefix);
}

function executiveSummaryHtml(input, { hrefFor, animate } = {}) {
  const view = VIEWS.includes(input.view) ? input.view : 'Trend';
  const m = executiveModel(input.data, input);
  const L = EXEC_LAYOUT;
  const tiles = TILE_ORDERS.map((o) => ({ order: o, name: METRICS[o].name, art: tileArt(input.tileImages, o) }));
  const card = (key, html, label) => visual(key, L[key], `<div class='cty-card' tabindex='0' role='group' aria-label='${escapeHtml(label)}'>${html}</div>`);
  const views = {
    Trend: visual('lineHeader', L.lineHeader, renderLineHeader(m.trend, m.ctx)) +
      visual('lineChart', L.lineChart, renderLineChart({ series: m.trend.series, axis: m.trend.axis, decimal: input.decimal ?? '.', title: `${METRICS[m.ctx.metricOrder]?.name ?? 'Metric'}: selected city versus all-cities benchmark, ${m.trend.series[0]?.year ?? ''}–${m.trend.currentYear ?? ''}` })),
    Compare: visual('barHeader', L.barHeader, renderBarHeader(m.compare, m.ctx)) +
      visual('columnChart', L.columnChart, renderColumnChart({ columns: m.compare.columns, selectedCity: m.ctx.city, decimal: input.decimal ?? '.' })),
    Ranking: visual('tableHeader', L.tableHeader, renderTableHeader(m.ranking, m.ctx)) +
      visual('table', L.table, renderRankTableWithCells(m.ranking.rows, input.data, m.ctx, { decimal: input.decimal ?? '.', metricName: METRICS[m.ctx.metricOrder]?.name, animate })),
  };
  return `<div class='cty' data-page='Executive Summary' data-view='${view}'>` +
    "<div class='cty__stage'><div class='cty__canvas'>" + frameSvg() +
    visual('navIcons', L.navIcons, renderNavIcons('Executive Summary')) +
    visual('nav', L.nav, renderPageNavigator('Executive Summary', { hrefFor })) +
    visual('tutorial', L.tutorial, renderTutorialButton()) +
    visual('header', L.header, renderPageHeader({ title: 'Executive Summary', city: m.ctx.city, metricOrder: m.ctx.metricOrder, year: m.ctx.year, allYearsLabel: input.allYearsLabel }), " role='banner'") +
    visual('filter', L.filter, `<button type='button' class='cty-ico' data-action='filter' aria-label='Filters: choose a city or year'>${FILTER_ICON}</button>`) +
    visual('bell', L.bell, `<button type='button' class='cty-ico' data-action='notifications' aria-label='Notifications'>${BELL_ICON}</button>`) +
    card('livability', renderLivabilityCard(m.summary), 'Average livability score') +
    card('rank', renderRankCard(m.summary), 'City rank') +
    card('strongest', renderDimensionCard(m.summary.strongest, 'strongest'), 'Strongest dimension') +
    card('weakest', renderDimensionCard(m.summary.weakest, 'weakest'), 'Weakest dimension') +
    visual('tiles', L.tiles, renderMetricTiles(tiles, m.ctx.metricOrder)) +
    visual('toggle', L.toggle, renderViewToggle(VIEWS, view)) +
    `<div class='cty-viewpane' data-active-view='${view}'>${views[view]}</div>` +
    '</div></div></div>';
}

function tileArt(images, order) {
  // The image URL rule of every other port (https, a relative path, an image data URI); "//host/x.png" and "/\\host" name another host and are dropped.
  // A space, a quote, "<" or ">" is a character like any other: escaped, it cannot leave the attribute.
  const url = safeImageUrl(images?.[order] ?? null);
  if (url !== null) return `<img src='${escapeHtml(url)}' alt=''>`;
  return TILE_ART[order] ?? '';
}

let mounted = 0;
/** The id prefix of the next City page mounted in this document. None for the first, `cty2`, `cty3`, … for the others.
 *  The Executive Summary and the report count together. */
export const nextMountPrefix = () => (++mounted > 1 ? `cty${mounted}` : '');

/** Mounts the page with its interactions; returns { update, state, destroy }. `options` = { idPrefix?, hrefFor?, animate?, onChange?, onAction? }, or null.
 *  The second and later City pages of a document get their own ids; `options.idPrefix` sets the prefix yourself. */
export function mountExecutiveSummary(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const opts = options ?? {};
  let state = { view: 'Trend', metricOrder: 0, ...requireInput(input) };
  checkCityState(state);
  const idPrefix = opts.idPrefix ?? nextMountPrefix();
  const doc = target.ownerDocument;
  const media = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  const Observer = doc.defaultView?.ResizeObserver;
  const ro = typeof Observer === 'function' ? new Observer(() => fit()) : null;
  function fit() {
    const root = target.querySelector('.cty');
    const stage = target.querySelector('.cty__stage');
    if (!root || !stage) return;
    const w = root.clientWidth;
    root.dataset.layout = w >= 1000 ? 'canvas' : 'stack';
    root.style.setProperty('--cty-k', String(Math.min(w / 1280, 1.5)));
    root.toggleAttribute('data-scaled', w !== 1280); // see city-dashboard.css: SVG text in a scaled canvas
  }
  function render() {
    const active = doc.activeElement;
    const focusKey = active?.closest?.('[data-visual]')?.dataset.visual;
    const focusSel = active?.dataset?.view ? `[data-view='${active.dataset.view}']`
      : active?.dataset?.order ? `[data-order='${active.dataset.order}']` : null;
    const tpl = doc.createElement('template');
    tpl.innerHTML = renderExecutiveSummary(state, { hrefFor: opts.hrefFor, idPrefix, animate: opts.animate ?? !media?.matches });
    target.replaceChildren(tpl.content);
    fit();
    if (focusKey && focusSel) target.querySelector(`[data-visual='${focusKey}'] ${focusSel}`)?.focus();
  }
  function onClick(e) {
    const t = e.target.closest('button, .cty-card');
    if (!t || !target.contains(t)) return;
    if (t.dataset.view) { state = { ...state, view: t.dataset.view }; render(); opts.onChange?.(state); return; }
    if (t.dataset.order) { state = { ...state, metricOrder: Number(t.dataset.order) }; render(); opts.onChange?.(state); return; }
    if (t.classList.contains('cty-card') && e.pointerType !== 'mouse') {
      // Touch / pen: tap toggles the author's hover reveal; a second tap closes it although :hover stays on the card.
      toggleExplanation(target.querySelectorAll('.cty-card[data-open], .cty-card[data-dismissed]'), t, 'data-open');
      return;
    }
    if (t.dataset.action || t.dataset.page) opts.onAction?.(t.dataset.action ?? 'page', t.dataset.page ?? null);
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      target.querySelectorAll(".cty-card[data-open='true']").forEach((c) => { c.dataset.open = 'false'; });
      if (doc.activeElement?.classList.contains('cty-card')) doc.activeElement.blur();
      return;
    }
    const tile = e.target.closest?.('.cty-tile');
    if (tile && ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const all = [...target.querySelectorAll('.cty-tile')];
      const i = all.indexOf(tile) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
      const next = all[(i + all.length) % all.length];
      state = { ...state, metricOrder: Number(next.dataset.order) };
      render();
      target.querySelector(`.cty-tile[data-order='${next.dataset.order}']`)?.focus();
      opts.onChange?.(state);
    }
  }
  target.addEventListener('click', onClick);
  target.addEventListener('keydown', onKey);
  media?.addEventListener?.('change', render);
  const unwireDismiss = wireDismissReset(target, '.cty-card');
  render();
  ro?.observe(target);
  return {
    /** Merges `next` into the state; a state that is refused leaves the page as it is. */
    update(next) { const merged = { ...state, ...next }; checkCityState(merged); state = merged; render(); },
    get state() { return state; },
    destroy() { ro?.disconnect(); media?.removeEventListener?.('change', render); unwireDismiss(); target.removeEventListener('click', onClick); target.removeEventListener('keydown', onKey); target.replaceChildren(); },
  };
}
