/**
 * Dashboard kit — report shell: sidebar navigation, header pill with actions, frames and visuals on the
 * author's scaling 1280-wide canvas, with a stacked layout below 1000 px.
 *
 * Generalised from the page assembly of "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia) as ported in components/fidelity/city-dashboard/ (city-dashboard.mjs,
 * city-report.mjs, city-native.mjs, city-art.mjs): the frame SVG (`shellFrameSvg`), page navigator
 * (`renderNavigator`), navigation icons (`renderNavIconSet`), action button (`renderActionButton`), icon
 * buttons and the visual-container boxes. Styles: city-dashboard.css + city-report.css + kit-dashboard.css.
 *
 * Input (plain JSON):
 *   {
 *     page?:    id of the active page (one of nav.pages),
 *     canvas?:  { height } — canvas height in px (default 720, the author's; the width is always 1280),
 *     brand?:   { lines: up to 3 short lines, monogram } — wording of the emblem (omit for none),
 *     nav:      { title?, ariaLabel?, pages: 1–12 of { id, label, icon?, href? } },
 *     support?: { label?, action?: { id, label, icon? } } — sidebar section with one action button,
 *     header:   page-header input ({ title, context }),
 *     actions?: 0–3 of { id, label, icon: 'filter' | 'bell' | { paths }, badge?, popup?: boolean,
 *                        expanded?: boolean (aria-expanded: the pane this button opens is showing) },
 *     frames?:  background shapes: { x, y, w, h, kind?: 'card' | 'outline' },
 *     visuals:  [{ id, x, y, w, h, z?, html | item: { type, input, opts? }, as?, pad?, label?,
 *                  stack?: { span?: 1 | 2, height?: px | 'auto', order?, surface?, hide? } }
 *                | { pane: id, visuals: [...] }],
 *     overlay?: { item: { type: 'filter-panel' | 'notification-panel', input, opts? } } — a kit panel as the
 *               pane over the page —
 *               or trusted markup laid over the canvas (your own panel or dialog)
 *   }
 * `html` slots are trusted markup (charts, your own components); everything else is escaped. `item` renders
 * another kit item into the frame (see items.mjs for the types).
 */
import { EXEC_LAYOUT } from '../../fidelity/city-dashboard/city-dashboard.mjs';
import { renderNavigator, renderNavIconSet, renderActionButton, INFO_ICON, NAV_ICONS, FILTER_ICON, BELL_ICON } from '../../fidelity/city-dashboard/city-native.mjs';
import { shellFrameSvg, FRAME_SHAPES } from '../../fidelity/city-dashboard/city-report.mjs';
import { emblemSvg } from '../../fidelity/city-dashboard/city-art.mjs';
import { derivedFrom, escapeHtml, safeLinkUrl, object, text, number, oneOf, list, ident, icon, contrastAttr, KitInputError, isMissing, wireDisclosures } from './kit-core.mjs';
import { pageHeaderBody } from './page-header.mjs';
import { wireControls } from './controls.mjs';
import { renderKitItem } from './items.mjs';
import { renderFilterOverlay, wireFilterPanel } from './filter-panel.mjs';
import { renderNotificationOverlay } from './notification-panel.mjs';

export const DERIVED_FROM = derivedFrom('city', {
  fidelityId: 'city-dashboard',
  module: 'components/fidelity/city-dashboard/city-dashboard.mjs',
  reuses: ['EXEC_LAYOUT', 'shellFrameSvg (city-report.mjs)', 'FRAME_SHAPES (city-report.mjs)', 'renderNavigator', 'renderNavIconSet', 'renderActionButton', 'NAV_ICONS', 'FILTER_ICON', 'BELL_ICON (city-native.mjs)', 'emblemSvg (city-art.mjs)'],
  paths: [
    'src/Report/sections/001_Executive Summary/section.json',
    'src/Report/sections/001_Executive Summary/visualContainers',
    'src/StaticResources/RegisteredResources/Page_17161849696096181.svg',
    'src/Report/sections/002_Performance/visualContainers',
  ],
});

/** The author's canvas and the boxes of the shell's own visuals (canvas px). */
export const SHELL_GEOMETRY = Object.freeze({
  canvas: Object.freeze({ width: 1280, height: 720 }),
  nav: EXEC_LAYOUT.nav, navIcons: EXEC_LAYOUT.navIcons, action: EXEC_LAYOUT.tutorial, header: EXEC_LAYOUT.header,
  /** Header action slots, right to left (the author's Notifications and Filter icons, then the same pitch). */
  actionSlots: Object.freeze([EXEC_LAYOUT.bell, EXEC_LAYOUT.filter, { ...EXEC_LAYOUT.filter, x: Math.round((2 * EXEC_LAYOUT.filter.x - EXEC_LAYOUT.bell.x) * 100) / 100 }]),
  /** Where content frames go: right of the sidebar, below the header pill. */
  content: Object.freeze({ x: 236, y: 98, width: 1004, bottomMargin: 28 }),
  navRow: 26,
});

/** The author's navigation icons under neutral names (filled glyphs). */
export const SHELL_NAV_ICONS = Object.freeze({
  home: NAV_ICONS.Welcome, document: NAV_ICONS['Executive Summary'], building: NAV_ICONS.Performance, trophy: NAV_ICONS.Ranking, clock: NAV_ICONS['Temporal Analysis'],
  dot: Object.freeze({ viewBox: '0 0 24 24', d: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z' }),
});
const NAV_ICON_REGISTRY = Object.fromEntries(Object.entries(SHELL_NAV_ICONS).map(([k, v]) => [k, { viewBox: v.viewBox, body: '', d: v.d }]));
const BELL_PLAIN = BELL_ICON.replace(/<circle class='cty-ico__dot'[^>]*\/>/, '');
const BELL_DOT = "<circle class='cty-ico__dot' cx='18' cy='6' r='4' fill='#E67E22'/>";

function navIcon(spec, path) {
  if (isMissing(spec)) return SHELL_NAV_ICONS.dot;
  const hit = icon(spec, NAV_ICON_REGISTRY, path);
  return { viewBox: hit.viewBox, d: hit.d ?? hit.paths.join(' ') };
}

function actionIcon(action, path) {
  const badge = action.badge ?? action.icon === 'bell';
  if (action.icon === 'filter') return badge ? FILTER_ICON.replace('</svg>', `${BELL_DOT}</svg>`) : FILTER_ICON;
  if (action.icon === 'bell') return badge ? BELL_ICON : BELL_PLAIN;
  if (typeof action.icon === 'string') throw new KitInputError(`${path}.icon`, 'one of the icons filter, bell or { paths: [...] }', action.icon);
  const hit = icon(action.icon, {}, `${path}.icon`);
  return `<svg viewBox='${hit.viewBox}' fill='none' aria-hidden='true'>${hit.paths.map((d) => `<path class='cty-ico__shape' d='${d}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/>`).join('')}${badge ? BELL_DOT : ''}</svg>`;
}

function sidebarActionIcon(spec, path) {
  if (isMissing(spec) || spec === 'info') return INFO_ICON;
  const hit = icon(spec, {}, path, { close: '/>' });
  return `<svg viewBox='${hit.viewBox}' width='17' height='17' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>${hit.body}</svg>`;
}

/** How an item stacks below 1000 px when the visual does not say (`stack` overrides any of these). */
export const STACK_DEFAULTS = Object.freeze({
  'stat-card': Object.freeze({ span: 1, surface: true }),
  'tile-slicer': Object.freeze({ surface: true }),
  'chart-header': Object.freeze({ height: 'auto' }),
  'insight-panel': Object.freeze({ height: 'auto', surface: true }),
  'data-table': Object.freeze({ height: 'auto' }),
  'bar-list': Object.freeze({ height: 'auto' }),
  'status-dot': Object.freeze({ height: 'auto' }),
  tracker: Object.freeze({ height: 'auto' }),
  'progress-ring': Object.freeze({ height: 'auto' }),
  timeline: Object.freeze({ height: 'auto' }),
  'empty-state': Object.freeze({ height: 'auto' }),
});

/** Kit panels that can lie over the page as the report's pane: type → render(input, opts). */
export const SHELL_OVERLAYS = Object.freeze({ 'filter-panel': renderFilterOverlay, 'notification-panel': renderNotificationOverlay });
function overlayHtml(overlay) {
  if (typeof overlay === 'string') return overlay;
  if (isMissing(overlay)) return '';
  const item = object(object(overlay, 'shell.overlay').item, 'shell.overlay.item');
  if (!Object.hasOwn(SHELL_OVERLAYS, item.type)) throw new KitInputError('shell.overlay.item.type', `one of ${Object.keys(SHELL_OVERLAYS).join(', ')}`, item.type);
  return SHELL_OVERLAYS[item.type](item.input, item.opts ?? {});
}

const r2 = (v) => Math.round(v * 100) / 100;
const boxStyle = (b, extra = '') => `style='--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h};--z:${b.z ?? 0}${extra}'`;
const visual = (key, b, html, attrs = '', extra = '') => `<div class='cty-v' data-visual='${key}' ${boxStyle(b, extra)}${attrs}>${html}</div>`;

function geometry(v, path, height) {
  return {
    x: number(v.x, `${path}.x`, { min: 0, max: 1280 }), y: number(v.y, `${path}.y`, { min: 0, max: height }),
    w: number(v.w, `${path}.w`, { min: 1, max: 1280 }), h: number(v.h, `${path}.h`, { min: 1, max: height }),
  };
}

function renderVisuals(visuals, path, ctx) {
  return list(visuals, path, { max: 80 }).map((v, i) => {
    const p = `${path}[${i}]`;
    object(v, p);
    if (!isMissing(v.pane)) {
      // A group that stacks as one white panel (the port's view pane: chart header + chart).
      const inner = renderVisuals(v.visuals, `${p}.visuals`, ctx);
      const order = isMissing(v.stack?.order) ? (v.visuals.some((c) => !isMissing(c.as)) ? null : 0) : Math.round(number(v.stack.order, `${p}.stack.order`, { min: -50, max: 50 }));
      return `<div class='cty-viewpane' data-active-view='${escapeHtml(ident(v.pane, `${p}.pane`))}'${order === null ? '' : ` style='--kd-order:${order}'`}>${inner}</div>`;
    }
    const id = ident(v.id, `${p}.id`);
    if (ctx.ids.has(id)) throw new KitInputError(`${p}.id`, 'unique among the visuals', id);
    ctx.ids.add(id);
    const box = { ...geometry(v, p, ctx.height), z: number(v.z, `${p}.z`, { min: 0, max: 20000, fallback: 4000 + 10 * ctx.ids.size }) };
    let html;
    let type = null;
    if (!isMissing(v.item)) {
      object(v.item, `${p}.item`);
      type = v.item.type;
      html = renderKitItem(type, v.item.input, { placeholder: ctx.opts.placeholder, contrast: ctx.opts.contrast, ...(v.item.opts ?? {}), bare: true }, `${p}.item`);
      if (type === 'skeleton') type = v.item.input.item; // it stacks like the item it stands for, so that nothing moves when that arrives
    } else if (typeof v.html === 'string') html = v.html;
    else throw new KitInputError(p, 'a visual with `html` (trusted markup) or `item: { type, input }`', v);
    // `as` opts into one of the port's named container styles (e.g. 'table': inset, scrolling); otherwise the
    // id is namespaced so it can never pick up a port rule by accident.
    const key = isMissing(v.as) ? `v-${id}` : ident(v.as, `${p}.as`);
    let attrs = ` data-kd-id='${escapeHtml(id)}'${isMissing(v.as) ? '' : " data-kd-as=''"}${type ? ` data-kd-type='${escapeHtml(type)}'` : ''}`;
    let extra = '';
    if (!isMissing(v.pad)) attrs += ` data-pad='${oneOf(v.pad, [5], `${p}.pad`)}'`;
    if (!isMissing(v.label)) attrs += ` role='group' aria-label='${escapeHtml(text(v.label, `${p}.label`))}'`;
    const stack = { ...(STACK_DEFAULTS[type] ?? {}), ...(isMissing(v.stack) ? {} : object(v.stack, `${p}.stack`)) };
    {
      const s = stack;
      if (s.hide) attrs += " data-kd-stack='hide'";
      if (!isMissing(s.span)) attrs += ` data-kd-span='${oneOf(s.span, [1, 2], `${p}.stack.span`)}'`;
      if (s.surface) attrs += " data-kd-surface=''";
      if (!isMissing(s.height)) extra += `;--kd-sh:${s.height === 'auto' ? 'auto' : `${number(s.height, `${p}.stack.height`, { min: 1, max: 4000 })}px`}`;
      if (!isMissing(s.order)) extra += `;--kd-order:${Math.round(number(s.order, `${p}.stack.order`, { min: -50, max: 50 }))}`;
    }
    return visual(escapeHtml(key), box, html, attrs, extra);
  }).join('');
}

/** The shell as HTML. Without the mount the canvas renders at 1:1 (it scales from a ResizeObserver). */
export function renderReportShell(input, opts = {}) {
  object(input, 'shell');
  const G = SHELL_GEOMETRY;
  const height = isMissing(input.canvas) ? G.canvas.height : number(object(input.canvas, 'shell.canvas').height, 'shell.canvas.height', { min: 480, max: 2400, fallback: G.canvas.height });

  // ---- navigation
  const nav = object(input.nav, 'shell.nav');
  const seen = new Set();
  const pages = list(nav.pages, 'shell.nav.pages', { min: 1, max: 12 }).map((pg, i) => {
    const p = `shell.nav.pages[${i}]`;
    object(pg, p);
    const id = ident(pg.id, `${p}.id`);
    if (seen.has(id)) throw new KitInputError(`${p}.id`, 'unique among the pages', id);
    seen.add(id);
    let href = null;
    if (!isMissing(pg.href)) {
      href = safeLinkUrl(pg.href);
      if (!href) throw new KitInputError(`${p}.href`, 'an https:, http:, mailto:, relative, "#fragment" or "?query" URL', pg.href);
    }
    // Rows are 26 px apart; the stylesheet holds the author's positions for the first five icons.
    const top = i < 5 ? undefined : r2(G.nav.y + 29 + G.navRow * i + G.navRow / 2 - 10 - G.navIcons.y);
    return { id, label: text(pg.label, `${p}.label`), href, ...navIcon(pg.icon, `${p}.icon`), top };
  });
  const active = isMissing(input.page) ? null : ident(input.page, 'shell.page');
  const navBox = pages.length <= 5 ? G.nav : { ...G.nav, h: r2(G.nav.h + G.navRow * (pages.length - 5)) };

  // ---- sidebar section + action
  let supportLabel = null;
  let actionHtml = '';
  // The section keeps the author's place; on a lower canvas it keeps its distance to the bottom edge, below the navigation.
  const navEnd = navBox.y + navBox.h;
  const actionY = r2(Math.min(G.action.y, Math.max(G.action.y + height - G.canvas.height, navEnd + 24)));
  if (!isMissing(input.support)) {
    if (actionY + G.action.h > height) throw new KitInputError('shell.canvas.height', `at least ${Math.ceil(actionY + G.action.h)} for ${pages.length} pages and a sidebar section`, height);
    const s = object(input.support, 'shell.support');
    supportLabel = isMissing(s.label) ? null : escapeHtml(text(s.label, 'shell.support.label', { max: 24 }));
    if (!isMissing(s.action)) {
      const a = object(s.action, 'shell.support.action');
      actionHtml = visual('tutorial', { ...G.action, y: actionY }, renderActionButton({ action: ident(a.id, 'shell.support.action.id'), label: text(a.label, 'shell.support.action.label', { max: 24 }), icon: sidebarActionIcon(a.icon, 'shell.support.action.icon') }));
    }
  }

  // ---- emblem
  let emblem = '';
  if (!isMissing(input.brand)) {
    const b = object(input.brand, 'shell.brand');
    emblem = emblemSvg({
      lines: list(b.lines, 'shell.brand.lines', { max: 3, fallback: [] }).map((l, i) => escapeHtml(text(l, `shell.brand.lines[${i}]`, { max: 14 }))),
      monogram: escapeHtml(text(b.monogram, 'shell.brand.monogram', { max: 3, fallback: '' })),
    });
  }

  // ---- frames (background shapes)
  const parts = list(input.frames, 'shell.frames', { max: 40, fallback: [] }).map((f, i) => {
    const p = `shell.frames[${i}]`;
    object(f, p);
    const g = geometry(f, p, height);
    return oneOf(f.kind, ['card', 'outline'], `${p}.kind`, 'card') === 'card'
      ? FRAME_SHAPES.card(g.x, g.y, g.w, g.h)
      : `<rect x='${g.x}' y='${g.y}' width='${g.w}' height='${g.h}' rx='15' stroke='#F5F5F5' stroke-width='2'/>`;
  }).join('');

  // ---- header actions, right-aligned in the header pill
  const actions = list(input.actions, 'shell.actions', { max: 3, fallback: [] });
  const actionsHtml = actions.map((a, j) => {
    const p = `shell.actions[${j}]`;
    object(a, p);
    const slot = G.actionSlots[actions.length - 1 - j];
    const id = ident(a.id, `${p}.id`);
    return visual(`action-${j}`, { ...slot, z: 3000 + 500 * j }, `<button type='button' class='cty-ico' data-action='${escapeHtml(id)}'${a.popup ? " aria-haspopup='dialog'" : ''}${typeof a.expanded === 'boolean' ? ` aria-expanded='${a.expanded}'` : ''} aria-label='${escapeHtml(text(a.label, `${p}.label`))}'>${actionIcon(a, p)}</button>`,
      ` data-kd-action='${j === actions.length - 1 ? 'last' : j === 0 ? 'first' : 'mid'}'`);
  }).join('');
  const actionsRow = actionsHtml ? `<div class='kd-actions'>${actionsHtml}</div>` : '';

  const ctx = { ids: new Set(), height, opts };
  const body = renderVisuals(input.visuals, 'shell.visuals', ctx);
  const rootStyle = height === G.canvas.height ? '' : ` style='--kd-ch:${height}'`;
  return `<div class='cty kd kd-shell' data-page='${escapeHtml(active ?? '')}'${contrastAttr(opts)}${rootStyle}>` +
    "<div class='cty__stage'><div class='cty__canvas'>" +
    shellFrameSvg({ support: supportLabel, supportY: r2(actionY - 10.71), parts, emblem, height }) +
    visual('navIcons', G.navIcons, renderNavIconSet(pages, active)) +
    visual('nav', navBox, renderNavigator(pages, active, { title: text(nav.title, 'shell.nav.title', { fallback: 'Choose a Page' }), ariaLabel: text(nav.ariaLabel, 'shell.nav.ariaLabel', { fallback: 'Report pages' }) })) +
    actionHtml +
    visual('header', G.header, pageHeaderBody(input.header, opts), " role='banner'") +
    actionsRow + body +
    overlayHtml(input.overlay) +
    '</div></div></div>';
}

/**
 * Scale the canvas to its container (Power BI "Fit to page"); below 1000 px the stylesheet stacks the page.
 * Chromium keeps SVG text laid out for the ancestor scale of its last layout and then paints it at the old
 * position and size (observed 2026-12 in Chromium 151: the sidebar label and emblem wording stay unscaled
 * after the first fit). Whenever the scale changes, the text is laid out again by an imperceptible
 * word-spacing change.
 */
export function fitShell(target, { maxScale = 1.5 } = {}) {
  const root = target.querySelector('.cty');
  if (!root) return;
  const w = root.clientWidth;
  root.dataset.layout = w >= 1000 ? 'canvas' : 'stack';
  const k = String(Math.min(w / SHELL_GEOMETRY.canvas.width, maxScale));
  if (root.style.getPropertyValue('--cty-k') === k) return;
  root.style.setProperty('--cty-k', k);
  root.toggleAttribute('data-scaled', Number(k) !== 1); // see city-dashboard.css: SVG text in a scaled canvas
  const nudge = root.dataset.kdNudge === '1' ? '2' : '1';
  root.dataset.kdNudge = nudge;
  for (const el of root.querySelectorAll('svg text')) el.style.wordSpacing = `0.000${nudge}px`;
}

/**
 * Mount the shell. Options: onNavigate(pageId), onAction(actionId), onSelect({ control, id, visual }),
 * onFilter({ values }) and onFilterChange({ values, group, reason }) for a filter panel in `overlay`, maxScale,
 * contrast ('aa' for the whole page: header, visuals and pane).
 * A pane in `overlay` is closed by the caller: its close button, the dimmed page and Esc call
 * onAction('close'). Focus moves into a pane when it appears and back to the button that opened it. The shell is controlled: callbacks report intent, `update(nextInput)` re-renders (focus is kept
 * on the same control). Toggles and tile groups move their own selection; cards open on tap, Esc closes.
 * Returns { update, destroy }.
 */
export function mountReportShell(target, input, opts = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const doc = target.ownerDocument;
  const win = doc.defaultView;
  let current = input;
  const ro = typeof win?.ResizeObserver === 'function' ? new win.ResizeObserver(() => fitShell(target, opts)) : null;
  const selectorFor = (el) => {
    for (const attr of ['data-view', 'data-order', 'data-page', 'data-action']) {
      if (el.hasAttribute?.(attr)) {
        const v = el.closest('[data-kd-id]');
        // With the tag name: the shell root carries data-page too and would match first.
        return `${v ? `[data-kd-id='${v.dataset.kdId}'] ` : ''}${el.tagName.toLowerCase()}[${attr}='${el.getAttribute(attr)}']`;
      }
    }
    const v = el.closest?.('[data-kd-id]');
    return v ? `[data-kd-id='${v.dataset.kdId}'] [tabindex='0']` : null;
  };
  let opener = null;
  function paint() {
    const activeEl = doc.activeElement;
    const inside = activeEl && target.contains(activeEl);
    const hadPane = !!target.querySelector('.kd-panel');
    const paneKey = inside && activeEl.closest('.kd-panel') ? activeEl.getAttribute('data-kd-focus') : null;
    const keep = inside && !activeEl.closest('.kd-panel') ? selectorFor(activeEl) : null;
    const tpl = doc.createElement('template');
    tpl.innerHTML = renderReportShell(current, opts); // caller values escaped; html slots are trusted by contract
    target.replaceChildren(tpl.content);
    fitShell(target, opts);
    const pane = target.querySelector('.kd-panel');
    if (pane && !hadPane) {
      opener = keep;
      pane.querySelector('select, input, button')?.focus();
    } else if (pane && paneKey !== null) {
      [...pane.querySelectorAll('[data-kd-focus]')].find((el) => el.getAttribute('data-kd-focus') === paneKey)?.focus();
    } else if (!pane && hadPane && opener) {
      target.querySelector(opener)?.focus();
      opener = null;
    } else if (keep) target.querySelector(keep)?.focus();
  }
  const onClick = (event) => {
    const el = event.target.closest?.('[data-page], [data-action]');
    if (!el || !target.contains(el)) return;
    if (el.dataset.page !== undefined && el.classList.contains('cty-nav__item')) {
      if (el.tagName === 'A' && !el.getAttribute('href')?.startsWith('#')) return; // a real link navigates
      event.preventDefault();
      opts.onNavigate?.(el.dataset.page);
    } else if (el.dataset.action) {
      // Safari gives a button no focus from the mouse; without it a closed pane would not know where to give the focus back.
      if (!el.closest('.kd-panel')) el.focus({ preventScroll: true });
      opts.onAction?.(el.dataset.action);
    }
  };
  target.addEventListener('click', onClick);
  const unwire = [
    wireDisclosures(target, '.cty-card, .cty-disclose'),
    wireControls(target, { onSelect: (sel) => opts.onSelect?.({ control: sel.control, id: sel.id, visual: sel.element.closest('[data-kd-id]')?.dataset.kdId ?? null }) }),
    wireFilterPanel(target, { onChange: (d) => opts.onFilterChange?.(d), onApply: (d) => opts.onFilter?.(d), onClose: () => opts.onAction?.('close') }),
  ];
  paint();
  ro?.observe(target);
  return {
    update(next) { current = next; paint(); },
    destroy() { ro?.disconnect(); unwire.forEach((u) => u()); target.removeEventListener('click', onClick); target.replaceChildren(); },
  };
}
