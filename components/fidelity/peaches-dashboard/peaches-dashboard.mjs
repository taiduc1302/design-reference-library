// The World of Peaches - report pages assembled from the report layout (VF-05).
// Source: gusbavia/the-world-of-peaches@0692068e53acf75550c0290824f0fc0aa6090a8a (MIT, Copyright (c) 2026 Gus Bavia).
// Geometry: src/Report/sections/{000_Welcome,001_Overview,002_Production,003_Trade,004_Tabular View}/visualContainers/*
//   (catalog/visual-fidelity/report-layouts/peaches.json, `abs` boxes and z order); page backgrounds redrawn (peaches-native.mjs).
// Each page is a 1280 x 720 canvas scaled to its container; below 1000 px it reflows into a stack (SOURCE.md D4).
import { idStem, toggleExplanation, wireDismissReset } from '../peaches-kpi-row/peaches-kpi-row.mjs';
import { createModel, context, isYear, FIRST_YEAR, P1_METRICS, P2_METRICS } from './peaches-data.mjs';
import { trendTooltip, esc } from './peaches-measures.mjs';
import { frameSvg, renderPageNavigator, renderDropdownSlicer, renderHowToRead, yearOptions, regionOptions, PAGES } from './peaches-native.mjs';
import { OVERVIEW } from './peaches-page-overview.mjs';
import { TRADE } from './peaches-page-trade.mjs';
import { PRODUCTION, TABULAR, WELCOME } from './peaches-page-production.mjs';

export const SOURCE = Object.freeze({
  repository: 'gusbavia/the-world-of-peaches',
  commit: '0692068e53acf75550c0290824f0fc0aa6090a8a',
  license: 'MIT',
  copyright: 'Copyright (c) 2026 Gus Bavia',
  canvas: Object.freeze({ width: 1280, height: 720 }),
  sections: Object.freeze({ Welcome: '000_Welcome', Overview: '001_Overview', Production: '002_Production', Trade: '003_Trade', 'Tabular View': '004_Tabular View' }),
});
export { PAGES };

/**
 * Page modules. Contract: { name, layout: { key: { x, y, w, h, z, src } }, compute(model, ctx, state) -> JSON-serialisable
 * values, visuals: { key: (m, state, idPrefix) => html }, afterRender?(root, m, state, idPrefix), bind?(target, api) -> unbind }.
 * `layout` keys nav / howto / year / region are the shared native visuals; every other key must have a renderer.
 */
export const PAGE_MODULES = Object.freeze(Object.fromEntries([OVERVIEW, TRADE, PRODUCTION, TABULAR, WELCOME].filter(Boolean).map((m) => [m.name, m])));
/** Absolute boxes per page (report-layouts/peaches.json). */
export const LAYOUTS = Object.freeze(Object.fromEntries(Object.values(PAGE_MODULES).map((m) => [m.name, m.layout])));

const box = (b) => `style='--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h};--z:${b.z ?? 0}'`;
const visual = (key, b, html, attrs = '') => `<div class='wopd-v' data-visual='${key}' ${box(b)}${attrs}>${html}</div>`;
const SHARED_KEYS = ['nav', 'howto', 'year', 'region'];

/** Normalised page state. */
export function normaliseState(input = {}) {
  if (!input || !input.data) throw new TypeError('input.data is required (see fixtures.mjs buildDataset)');
  const page = PAGES.includes(input.page) ? input.page : 'Overview';
  const year = Number.isFinite(input.year) ? input.year : null;
  if (year !== null && !isYear(year)) throw new TypeError('year must be a whole year from 1 to 9999');
  const { credit, firstYear } = input;
  if (credit != null && (!Array.isArray(credit) || credit.some((line) => typeof line !== 'string'))) throw new TypeError('credit must be an array of strings');
  if (firstYear != null && !isYear(firstYear)) throw new TypeError('firstYear must be a whole year from 1 to 9999');
  return {
    ...input, page, year, firstYear: firstYear ?? FIRST_YEAR,
    continent: typeof input.continent === 'string' && input.continent ? input.continent : null,
    country: typeof input.country === 'string' && input.country ? input.country : null,
    metric: P1_METRICS.includes(input.metric) ? input.metric : 'Production',
    prodMetric: P2_METRICS.includes(input.prodMetric) ? input.prodMetric : 'Production',
    viewMode: input.viewMode === 'Table' ? 'Table' : 'Waffle',
    tradeFlow: input.tradeFlow === 'Import' ? 'Import' : 'Export',
  };
}

const modelCache = new WeakMap();
export function modelFor(data) {
  if (!modelCache.has(data)) modelCache.set(data, createModel(data));
  return modelCache.get(data);
}
function pageModel(s) {
  const mod = PAGE_MODULES[s.page];
  const model = modelFor(s.data);
  const ctx = context(model, s);
  return { mod, model, ctx, m: mod?.compute ? mod.compute(model, ctx, s) : {} };
}
/** Input that is drawn without an error but probably not meant: sentences for the caller, never printed on the page. */
function pageWarnings(s, model, ctx, m) {
  const out = [];
  if (s.page === 'Welcome') {
    const last = model.production.reduce((max, r) => Math.max(max, r.year), 0); // the cover shows the last production year
    if (!last) out.push('data.production has no row: the cover shows no years and zero totals.');
    else if (!model.trade.some((r) => r.year === last)) out.push(`data.trade has no row for ${last}, the last year of data.production: the cover shows a trade balance of zero.`);
    return out;
  }
  const name = JSON.stringify(s.country ?? s.continent); // the choice of the Region slicer; a country wins over a continent
  const selected = (r) => !ctx.set || ctx.set.has(r.country);
  const chosen = ctx.set?.size > 0;
  if (s.country && !model.byName.has(s.country)) out.push(`country ${name} is not in data.countries: nothing is selected, and the figures that follow the Region slicer are empty.`);
  else if (!s.country && s.continent && !ctx.names.length) out.push(`continent ${name} has no country in data.countries: nothing is selected, and the figures that follow the Region slicer are empty.`);
  for (const table of s.page === 'Production' ? ['production'] : ['production', 'trade']) {
    const rows = model[table].filter((r) => r.year === ctx.year);
    if (!rows.length) out.push(`data.${table} has no row for ${ctx.year}: its figures are empty.`);
    else if (chosen && !rows.some(selected)) out.push(`data.${table} has no row of ${name} for ${ctx.year}: its figures that follow the Region slicer are empty.`);
  }
  if (s.page === 'Overview' && ctx.year <= s.firstYear) out.push(`The trend chart is empty: it needs two years, and ${ctx.year} is not after its first year ${s.firstYear}.`);
  // The source starts the trend chart and the Trade page's growth rate in 2010, whatever the data hold (_MinYear, _StartYear).
  const drawn = s.page === 'Trade' ? ['trade', 'The growth rate of the map header'] : s.page === 'Overview' ? [s.metric === 'Production' ? 'production' : 'trade', 'The trend chart'] : null;
  const rows = drawn && ctx.year > s.firstYear ? model[drawn[0]].filter(selected) : [];
  if (rows.length) {
    const start = rows.reduce((min, r) => Math.min(min, r.year), Infinity);
    const data = chosen ? `the data of ${name}` : 'the data';
    if (start > s.firstYear) out.push(`${drawn[1]} starts in ${s.firstYear}, ${data} in ${start}: the years between are empty and the growth is printed as 0 %. Pass firstYear: ${start}.`);
    if (start < s.firstYear) out.push(`${drawn[1]} starts in ${s.firstYear}, ${data} in ${start}: the earlier years are not shown. Pass firstYear: ${start}.`);
  }
  // The sentences of the Trade insight card name a rank or three countries, whether or not there are any (SOURCE.md N10).
  if (s.page === 'Trade') {
    const t = m.insight;
    const traders = [t.c1Raw, t.c2Raw, t.c3Raw].filter((c) => c != null).length;
    const value = `${t.isImport ? 'import' : 'export'} value for ${ctx.year}`;
    if (t.single && t.selRank == null) out.push(`The Trade insight card prints "#" without a rank: ${JSON.stringify(t.selCountryRaw)} has no ${value}.`);
    if (!t.single && t.totalRanked && traders < 3) out.push(`The Trade insight card names the three largest countries of ${t.singleRegion ? t.selRegion : t.topRegionName}, but ${traders} of them ${traders === 1 ? 'has' : 'have'} an ${value}: its sentences have empty places.`);
  }
  return out;
}
const plainCtx = ({ set, ...rest }) => rest;
/**
 * JSON-serialisable model of one page (QA: the DAX reconstruction is fed from these values), with `warnings`: sentences about
 * input that is drawn but probably not meant (an unknown country, a year without rows, data that do not start in 2010).
 */
export function computePage(input) {
  const s = normaliseState(input);
  const { model, ctx, m, mod } = pageModel(s);
  if (!mod) return null;
  return JSON.parse(JSON.stringify({ state: { ...s, data: undefined }, ctx: plainCtx(ctx), ...m, warnings: pageWarnings(s, model, ctx, m) }));
}
/** One visual of a page as HTML (QA harness, static export). */
export function renderVisual(key, input, options = {}) {
  const { idPrefix = 'wopd' } = options ?? {};
  const s = normaliseState(input);
  const { mod, m } = pageModel(s);
  const fn = mod?.visuals?.[key];
  if (!fn) throw new RangeError(`unknown visual ${key} on page ${s.page}`);
  return fn(m, s, idPrefix);
}
/** Draw the script-built charts of a rendered page or visual at their real size. */
export function drawCharts(root, input, options = {}) {
  const { idPrefix = 'wopd' } = options ?? {};
  const s = normaliseState(input);
  const { mod, m } = pageModel(s);
  mod?.afterRender?.(root, m, s, idPrefix);
}

function slicers(s, model, ctx, L, idp) {
  const region = s.country ? `n:${s.country}` : s.continent ? `c:${s.continent}` : null;
  return (L.year ? visual('year', L.year, renderDropdownSlicer({ id: `${idp}-year`, label: 'Year', field: 'year', options: yearOptions(model.years.length ? model.years : [ctx.year]), selected: ctx.year, selectedLabel: String(ctx.year) })) : '') +
    (L.region ? visual('region', L.region, renderDropdownSlicer({ id: `${idp}-region`, label: 'Region', field: 'region', options: regionOptions(model), selected: region, selectedLabel: s.country ?? s.continent })) : '');
}

let counter = 0;
/** One report page as an HTML string. `input` = { data, page, year, continent, country, metric, prodMetric, viewMode, tradeFlow, ... }. */
export function renderPeachesPage(input, options = {}) {
  const { idPrefix } = options ?? {};
  const s = normaliseState(input);
  const idp = idStem(idPrefix, `wopd${++counter}`);
  const { mod, model, ctx, m } = pageModel(s);
  const L = mod?.layout ?? {};
  const keys = Object.keys(L).filter((k) => !SHARED_KEYS.includes(k)).sort((a, b) => (L[a].z ?? 0) - (L[b].z ?? 0));
  const body = keys.map((k) => visual(k, L[k], mod.visuals[k](m, s, idp))).join('') + slicers(s, model, ctx, L, idp);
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
  options ??= {};
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  let state = normaliseState(input);
  const idp = idStem(options.idPrefix, `wopd${++counter}`);
  let trendMeta = null;
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fit()) : null;

  function fit() {
    const root = target.querySelector('.wopd');
    if (!root) return;
    const w = root.clientWidth;
    const layout = w >= 1000 ? 'canvas' : 'stack';
    if (root.dataset.layout !== layout) { root.dataset.layout = layout; drawPageCharts(); }
    else if (layout === 'stack' && target.querySelector("[data-chart='trend']")?.offsetWidth !== drawnWidth) drawPageCharts();
    root.style.setProperty('--wopd-k', String(Math.min(w / 1280, 1.5)));
    root.toggleAttribute('data-scaled', w !== 1280); // see peaches-dashboard.css: SVG text in a scaled canvas
  }
  let drawnWidth = 0;
  let unbind = null;
  function drawPageCharts() {
    drawCharts(target, state, { idPrefix: idp });
    const el = target.querySelector("[data-chart='trend']");
    trendMeta = el?.__meta?.vals ? el.__meta : null; // fewer than two values: nothing is drawn, so there is no point to step to
    drawnWidth = el?.offsetWidth ?? 0;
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
    if (root.dataset.layout === 'canvas') drawPageCharts();
    unbind?.();
    unbind = PAGE_MODULES[state.page]?.bind?.(target, { getState: () => state, setState: set }) ?? null;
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
    toggleExplanation(target.querySelectorAll('[data-explain], [data-dismissed]'), tile); // a second tap closes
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
      const field = cell.closest('.wopd-bs').dataset.field;
      set({ [field]: next.dataset.value });
      target.querySelector(`.wopd-bs[data-field='${field}'] [data-value='${CSS.escape(next.dataset.value)}']`)?.focus();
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
    // A year without a value has no point: the tip stands over its place on the year axis.
    const cx = pt ? Number(pt.getAttribute('cx')) : 48 + idx * ((W - 92) / (trendMeta.vals.length - 1)); const cy = pt ? Number(pt.getAttribute('cy')) : H / 2;
    let tipX = cx * sx - 48; const tipY = cy * sy - 58;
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
  const unwireDismiss = wireDismissReset(target, '.wop-card, .wop-hero, .wtt-row, [data-explain-toggle]');
  render();
  ro?.observe(target);
  return {
    update(next) { state = normaliseState({ ...state, ...next }); render(); },
    get state() { return state; },
    destroy() {
      ro?.disconnect();
      unbind?.();
      unwireDismiss();
      target.removeEventListener('click', onClick); target.removeEventListener('pointerup', onPointerUp); target.removeEventListener('keydown', onKey);
      target.removeEventListener('mouseover', onOver); target.removeEventListener('mouseout', onOut);
      target.ownerDocument.removeEventListener('click', onDocClick);
      target.replaceChildren();
    },
  };
}
