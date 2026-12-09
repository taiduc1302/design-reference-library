// The World of Peaches - report pages assembled from the report layout (VF-05).
// Source: gusbavia/the-world-of-peaches@0692068e53acf75550c0290824f0fc0aa6090a8a (MIT, Copyright (c) 2026 Gus Bavia).
// Geometry: src/Report/sections/{000_Welcome,001_Overview,002_Production,003_Trade,004_Tabular View}/visualContainers/*
//   (catalog/visual-fidelity/report-layouts/peaches.json, `abs` boxes and z order); page backgrounds redrawn (peaches-native.mjs).
// Each page is a 1280 x 720 canvas scaled to its container; below 1000 px it reflows into a stack (SOURCE.md D4).
import { createModel, context, overviewKpiInput, overviewTrend, continentalShare, overviewMapValues, P1_METRICS } from './peaches-data.mjs';
import { renderTrendChart, renderContinentalShare, buildTrendSvg, trendTooltip, esc } from './peaches-measures.mjs';
import { frameSvg, renderPageNavigator, renderDropdownSlicer, renderButtonSlicer, renderHowToRead, renderTileMap, yearOptions, regionOptions, PAGES } from './peaches-native.mjs';
import { renderPeachesKpiRow } from '../peaches-kpi-row/peaches-kpi-row.mjs';

export const SOURCE = Object.freeze({
  repository: 'gusbavia/the-world-of-peaches',
  commit: '0692068e53acf75550c0290824f0fc0aa6090a8a',
  license: 'MIT',
  copyright: 'Copyright (c) 2026 Gus Bavia',
  canvas: Object.freeze({ width: 1280, height: 720 }),
  sections: Object.freeze({ Welcome: '000_Welcome', Overview: '001_Overview', Production: '002_Production', Trade: '003_Trade', 'Tabular View': '004_Tabular View' }),
});
export { PAGES };

// Absolute boxes from report-layouts/peaches.json. Keys name the visual; `src` is the visual container folder.
const SHARED = (sec) => ({
  nav: { x: 10.91, y: 132.27, w: 217.27, h: 210, z: 10000, src: `${sec}: pageNavigator` },
  howto: { x: 11.08, y: 497.54, w: 217.85, h: 183.69, z: 7000, src: `${sec}: image (How to Read)` },
  year: { x: 952, y: 53, w: 113, h: 43, z: 0, src: `${sec}: slicer Year.Year` },
  region: { x: 1087, y: 53, w: 163, h: 43, z: 1000, src: `${sec}: slicer Countries.Continent/Country` },
});
export const LAYOUTS = Object.freeze({
  Overview: {
    ...SHARED('001_Overview'),
    nav: { x: 10.91, y: 132.27, w: 217.27, h: 210, z: 10000, src: '10000_pageNavigator (e7a85)' },
    howto: { x: 11.08, y: 497.54, w: 217.85, h: 183.69, z: 7000, src: '07000_image (e1dda)' },
    year: { x: 952, y: 53, w: 113, h: 43, z: 0, src: '06000_slicer (a64cf)' },
    region: { x: 1087, y: 53, w: 163, h: 43, z: 1000, src: '05000_slicer (3820d)' },
    trend: { x: 280, y: 381.11, w: 565.56, h: 300, z: 2000, src: '03000_htmlContent… (c77b3) Page 1 - 002 Overview Trend Chart' },
    metric: { x: 515.08, y: 418.15, w: 319.38, h: 36.92, z: 3000, src: '02000_advancedSlicerVisual (c12ef) Page 1 - Metrics Slicer' },
    share: { x: 875, y: 373, w: 375, h: 296, z: 4000, src: '01000_htmlContent… (ad44f) Page 1 - 003 Continental Share' },
    map: { x: 883.38, y: 497.54, w: 359.08, h: 186.46, z: 5000, src: '00000_shapeMap (728d0) Page 1 - 004 Map Value' },
    kpi: { x: 272.22, y: 141.11, w: 977.78, h: 210, z: 6000, src: '04000_htmlContent… (7fd3a) Page 1 - 001 KPI Row' },
  },
});

const box = (b) => `style='--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h};--z:${b.z ?? 0}'`;
const visual = (key, b, html, attrs = '') => `<div class='wopd-v' data-visual='${key}' ${box(b)}${attrs}>${html}</div>`;

/** Normalised page state. */
export function normaliseState(input = {}) {
  if (!input.data) throw new TypeError('input.data is required (see fixtures.mjs buildDataset)');
  const page = PAGES.includes(input.page) ? input.page : 'Overview';
  return {
    ...input, page,
    metric: P1_METRICS.includes(input.metric) ? input.metric : 'Production',
    prodMetric: ['Production', 'Harvested', 'Yield'].includes(input.prodMetric) ? input.prodMetric : 'Production',
    viewMode: input.viewMode === 'Table' ? 'Table' : 'Waffle',
    tradeFlow: input.tradeFlow === 'Import' ? 'Import' : 'Export',
  };
}

const modelCache = new WeakMap();
export function modelFor(data) {
  if (!modelCache.has(data)) modelCache.set(data, createModel(data));
  return modelCache.get(data);
}

/** Everything the Overview page computes (for QA and static export). */
export function computeOverview(input) {
  const s = normaliseState(input);
  const model = modelFor(s.data);
  const ctx = context(model, s);
  return {
    state: s, ctx,
    kpi: overviewKpiInput(model, ctx, s.metric, { sourceLabel: s.sourceLabel, heroImageUrl: s.heroImageUrl }),
    trend: overviewTrend(model, ctx, s.metric),
    share: continentalShare(model, ctx, s.metric),
    map: overviewMapValues(model, ctx, s.metric),
  };
}

function slicers(s, model, L, idp) {
  const region = s.country ? `n:${s.country}` : s.continent ? `c:${s.continent}` : null;
  return visual('year', L.year, renderDropdownSlicer({ id: `${idp}-year`, label: 'Year', field: 'year', options: yearOptions(model.years), selected: s.year ?? model.years[model.years.length - 1] })) +
    visual('region', L.region, renderDropdownSlicer({ id: `${idp}-region`, label: 'Region', field: 'region', options: regionOptions(model), selected: region }));
}

function renderOverview(s, idp) {
  const m = computeOverview(s);
  const L = LAYOUTS.Overview;
  const model = modelFor(s.data);
  return visual('trend', L.trend, renderTrendChart(m.trend, { idPrefix: `${idp}-tc` })) +
    visual('metric', L.metric, renderButtonSlicer({ label: 'Metric', field: 'metric', selected: s.metric, items: P1_METRICS.map((v) => ({ value: v, label: v })) })) +
    visual('share', L.share, renderContinentalShare(m.share)) +
    visual('map', L.map, renderTileMap(m.map, { label: `${s.metric} by country, ${m.ctx.year} (tile map placeholder)` })) +
    visual('kpi', L.kpi, renderPeachesKpiRow(m.kpi, { idPrefix: `${idp}-kpi` })) +
    slicers(s, model, L, idp);
}

const RENDERERS = { Overview: renderOverview };

let counter = 0;
/** One report page as an HTML string. `input` = { data, page, year, continent, country, metric, prodMetric, viewMode, tradeFlow, ... }. */
export function renderPeachesPage(input, { idPrefix } = {}) {
  const s = normaliseState(input);
  const idp = idPrefix ?? `wopd${++counter}`;
  const L = LAYOUTS[s.page] ?? LAYOUTS.Overview;
  const body = (RENDERERS[s.page] ?? renderOverview)(s, idp);
  return `<div class='wopd' data-page='${esc(s.page)}' data-layout='canvas'>` +
    `<div class='wopd__stage'><div class='wopd__canvas'>${frameSvg(s.page, { idPrefix: idp, credit: s.credit })}` +
    (L.nav ? visual('nav', L.nav, renderPageNavigator(s.page)) : '') +
    (L.howto ? visual('howto', L.howto, renderHowToRead()) : '') +
    `<main class='wopd__main' aria-label='${esc(s.page)}'>${body}</main>` +
    '</div></div></div>';
}

// ---------------------------------------------------------------- mount
/** Mounts the dashboard with its interactions; returns { update, destroy, state }. */
export function mountPeachesDashboard(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  let state = normaliseState(input);
  const idp = options.idPrefix ?? `wopd${++counter}`;
  let trendMeta = null;
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fit()) : null;

  function fit() {
    const root = target.querySelector('.wopd');
    if (!root) return;
    const w = root.clientWidth;
    const layout = w >= 1000 ? 'canvas' : 'stack';
    if (root.dataset.layout !== layout) { root.dataset.layout = layout; drawCharts(); }
    root.style.setProperty('--wopd-k', String(Math.min(w / 1280, 1.5)));
  }
  function drawCharts() {
    const el = target.querySelector("[data-chart='trend']");
    if (!el) { trendMeta = null; return; }
    const t = computeOverview(state).trend;
    const W = el.offsetWidth || 566; const H = el.offsetHeight || 191;
    const { svg, meta } = buildTrendSvg(t, W, H, { idPrefix: `${idp}-tc` });
    el.querySelector('svg')?.remove();
    el.insertAdjacentHTML('beforeend', svg);
    trendMeta = meta;
  }
  function render() {
    const active = document.activeElement;
    const focusKey = active?.closest?.('[data-visual]')?.dataset.visual;
    const focusSel = active?.dataset?.value != null ? `[data-value='${CSS.escape(active.dataset.value)}']` : active?.classList?.contains('wopd-dd__btn') ? '.wopd-dd__btn' : active?.dataset?.page ? `[data-page='${CSS.escape(active.dataset.page)}']` : null;
    const tpl = document.createElement('template');
    tpl.innerHTML = renderPeachesPage(state, { idPrefix: idp }); // every input escaped in the renderers
    target.replaceChildren(tpl.content);
    const root = target.querySelector('.wopd');
    root.dataset.layout = '';
    fit();
    if (root.dataset.layout === 'canvas') drawCharts();
    if (focusKey && focusSel) target.querySelector(`[data-visual='${focusKey}'] ${focusSel}`)?.focus();
  }
  const set = (patch) => { state = normaliseState({ ...state, ...patch }); render(); options.onChange?.(state); };

  // ---- dropdown slicers
  function openList(dd, focusSelected = true) {
    closeLists(dd);
    const btn = dd.querySelector('.wopd-dd__btn'); const list = dd.querySelector('.wopd-dd__list');
    list.hidden = false; btn.setAttribute('aria-expanded', 'true'); dd.closest('.wopd-v').dataset.open = 'true';
    const sel = list.querySelector("[aria-selected='true']") ?? list.firstElementChild;
    if (focusSelected) activate(list, sel);
    list.focus();
  }
  function closeLists(except) {
    for (const dd of target.querySelectorAll('.wopd-dd')) {
      if (dd === except) continue;
      const list = dd.querySelector('.wopd-dd__list');
      if (!list.hidden) { list.hidden = true; dd.querySelector('.wopd-dd__btn').setAttribute('aria-expanded', 'false'); delete dd.closest('.wopd-v').dataset.open; }
    }
  }
  function activate(list, opt) {
    if (!opt) return;
    list.querySelectorAll('.is-active').forEach((o) => o.classList.remove('is-active'));
    opt.classList.add('is-active'); list.setAttribute('aria-activedescendant', opt.id); opt.scrollIntoView?.({ block: 'nearest' });
  }
  function choose(dd, opt) {
    const field = dd.dataset.field; const v = opt.dataset.value;
    closeLists();
    dd.querySelector('.wopd-dd__btn').focus();
    if (field === 'year') set({ year: Number(v) });
    else if (field === 'region') set(v.startsWith('n:') ? { country: v.slice(2), continent: null } : v.startsWith('c:') ? { continent: v.slice(2), country: null } : { continent: null, country: null });
  }

  function onClick(e) {
    const opt = e.target.closest('.wopd-dd__opt');
    if (opt && target.contains(opt)) { choose(opt.closest('.wopd-dd'), opt); return; }
    const ddBtn = e.target.closest('.wopd-dd__btn');
    if (ddBtn && target.contains(ddBtn)) { const dd = ddBtn.closest('.wopd-dd'); if (dd.querySelector('.wopd-dd__list').hidden) openList(dd); else closeLists(); return; }
    if (!e.target.closest('.wopd-dd')) closeLists();
    const cell = e.target.closest('.wopd-bs__cell');
    if (cell && target.contains(cell)) { set({ [cell.closest('.wopd-bs').dataset.field]: cell.dataset.value }); return; }
    const navBtn = e.target.closest('.wopd-nav__item');
    if (navBtn && target.contains(navBtn)) { const page = navBtn.dataset.page; if (page !== state.page) set({ page }); options.onAction?.('page', page); return; }
    const act = e.target.closest('[data-action]');
    if (act && target.contains(act)) options.onAction?.(act.dataset.action, null);
  }
  function onPointerUp(e) {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    const tile = e.target.closest?.('.wop-card, .wop-hero, .wtt-row, [data-explain-toggle]');
    if (!tile || !target.contains(tile)) return;
    const open = tile.getAttribute('data-explain') === 'true';
    target.querySelectorAll('[data-explain]').forEach((t) => t.removeAttribute('data-explain'));
    if (!open) tile.setAttribute('data-explain', 'true');
  }
  function onKey(e) {
    const list = e.target.closest?.('.wopd-dd__list');
    if (list) {
      const opts = [...list.children]; const cur = list.querySelector('.is-active') ?? opts[0]; let i = opts.indexOf(cur);
      if (e.key === 'ArrowDown') { e.preventDefault(); activate(list, opts[Math.min(i + 1, opts.length - 1)]); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activate(list, opts[Math.max(i - 1, 0)]); }
      else if (e.key === 'Home') { e.preventDefault(); activate(list, opts[0]); }
      else if (e.key === 'End') { e.preventDefault(); activate(list, opts[opts.length - 1]); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(list.closest('.wopd-dd'), cur); }
      else if (e.key === 'Escape' || e.key === 'Tab') { const dd = list.closest('.wopd-dd'); closeLists(); if (e.key === 'Escape') dd.querySelector('.wopd-dd__btn').focus(); }
      return;
    }
    if (e.target.classList?.contains('wopd-dd__btn') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openList(e.target.closest('.wopd-dd')); return; }
    const cell = e.target.closest?.('.wopd-bs__cell');
    if (cell && ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const cells = [...cell.parentElement.children];
      const next = cells[(cells.indexOf(cell) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + cells.length) % cells.length];
      set({ [cell.closest('.wopd-bs').dataset.field]: next.dataset.value });
      return;
    }
    const chart = e.target.closest?.("[data-chart='trend']");
    if (chart && trendMeta && ['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const n = trendMeta.vals.length; const cur = Number(chart.dataset.focusIndex ?? -1);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : Math.max(0, Math.min(n - 1, cur + (e.key === 'ArrowRight' ? 1 : -1) + (cur < 0 && e.key === 'ArrowLeft' ? n : 0)));
      chart.dataset.focusIndex = String(next); showTip(chart, next); return;
    }
    if (e.key === 'Escape') {
      target.querySelectorAll('[data-explain]').forEach((t) => t.removeAttribute('data-explain'));
      target.querySelectorAll("[data-chart='trend']").forEach((c) => { hideTip(c); delete c.dataset.focusIndex; });
      if (document.activeElement?.matches?.('.wop-card, .wop-hero, .wtt-row')) document.activeElement.blur();
    }
  }
  // ---- trend tooltip (the measure's mouseenter / mouseleave, plus keyboard)
  function showTip(chart, idx) {
    if (!trendMeta) return;
    chart.querySelectorAll('.wt-hdot.active').forEach((d) => d.classList.remove('active'));
    chart.querySelector(`.wt-hdot[data-i='${idx}']`)?.classList.add('active');
    const tip = chart.querySelector('.wt-hovertip');
    tip.innerHTML = trendTooltip(trendMeta, idx); // numbers and fixed copy only
    tip.style.opacity = '1';
    const svg = chart.querySelector('svg'); const pt = chart.querySelector(`.wt-hz[data-i='${idx}']`);
    const W = trendMeta.W; const H = trendMeta.H;
    const rect = { width: chart.offsetWidth, height: chart.offsetHeight };
    const sx = rect.width / W; const sy = rect.height / H;
    let tipX = Number(pt.getAttribute('cx')) * sx - 48; const tipY = Number(pt.getAttribute('cy')) * sy - 58;
    if (tipX < 4) tipX = 4; if (tipX + 100 > rect.width) tipX = rect.width - 104;
    tip.style.left = tipX + 'px'; tip.style.top = tipY + 'px';
    void svg;
  }
  function hideTip(chart) { chart.querySelectorAll('.wt-hdot.active').forEach((d) => d.classList.remove('active')); const tip = chart.querySelector('.wt-hovertip'); if (tip) tip.style.opacity = '0'; }
  function onOver(e) { const hz = e.target.closest?.('.wt-hz'); if (hz) showTip(hz.closest("[data-chart='trend']"), Number(hz.dataset.i)); }
  function onOut(e) { const hz = e.target.closest?.('.wt-hz'); if (hz) hideTip(hz.closest("[data-chart='trend']")); }
  function onDocClick(e) { if (!target.contains(e.target)) closeLists(); }

  target.addEventListener('click', onClick);
  target.addEventListener('pointerup', onPointerUp);
  target.addEventListener('keydown', onKey);
  target.addEventListener('mouseover', onOver);
  target.addEventListener('mouseout', onOut);
  target.ownerDocument.addEventListener('click', onDocClick);
  render();
  ro?.observe(target);
  return {
    update(next) { state = normaliseState({ ...state, ...next }); render(); },
    get state() { return state; },
    destroy() {
      ro?.disconnect();
      target.removeEventListener('click', onClick); target.removeEventListener('pointerup', onPointerUp); target.removeEventListener('keydown', onKey);
      target.removeEventListener('mouseover', onOver); target.removeEventListener('mouseout', onOut);
      target.ownerDocument.removeEventListener('click', onDocClick);
      target.replaceChildren();
    },
  };
}
