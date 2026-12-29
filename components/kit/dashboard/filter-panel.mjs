/**
 * Dashboard kit — filter panel: groups of single-choice and multiple-choice filters with a summary of what
 * is active, Clear and (optionally) Apply.
 *
 * Drawn from the filter pane of "City Sustainability Scorecard" by Gus Bavia (MIT License, Copyright (c)
 * 2026 Gus Bavia): the measure "Filter Panel - Complete" as ported in
 * components/fidelity/city-dashboard/city-report-html.mjs (`renderFilterPanel`) and the pane assembly in
 * city-report.mjs (`renderPanel`, `PANEL_LAYOUT.filter`: dimmed page, backdrop, slicers, close button).
 * The port's function holds the author's wording, so this module writes the same markup from plain JSON;
 * components/tests/kit-dashboard.test.mjs and scripts/qa_kit_dashboard.py hold the two identical for the
 * report's own content. The multiple-choice list, Clear and Apply are additions of the kit.
 * Styles: city-report.css (slicer, panel) + kit-panels.css.
 *
 * Input (plain JSON):
 *   {
 *     title,
 *     subtitle?: text | up to 3 lines,
 *     groups: 1–8 of {
 *       id, label, hint?,
 *       type?:    'single' (a select, default) | 'multiple' (a list of checkboxes),
 *       options:  1–200 of { id: text, label },
 *       value?:   single: an option id or null; multiple: an array of option ids,
 *       none?:    { option?: wording of the "no filter" choice of a select (default 'All'; false = a choice
 *                   is required), summary?: wording in the summary when nothing is chosen (default 'All') },
 *       color?:   colour of the group's dot and summary tick,
 *       at?:      { x, y, w, h } canvas px — in the overlay form, lays the control over the pane where a
 *                 hand-placed slicer sits (the City preset); leave it out and the control sits under its label
 *     },
 *     summary?:  { label?: 'Active Filters', many?: '{count} selected' } | false,
 *     footnote?: { label, value }  (the author's "Last refreshed" corner),
 *     actions?:  { clear?: label | false (default 'Clear all'), apply?: label (omit: every change applies
 *                  at once), close?: label (a close button; the overlay form sets 'Close filters') }
 *   }
 * Options: { bare, width, height, contrast, idPrefix }.
 *
 * Values: `{ [groupId]: optionId | null }` for single, `{ [groupId]: [optionId, …] }` for multiple.
 * mountFilterPanel(target, input, { onChange, onApply, onClose }):
 *   onChange({ values, group, reason: 'change' | 'clear' })  every change of the controls
 *   onApply({ values })   the values to filter by: after each change, or on Apply when `actions.apply` is set
 *   onClose()             close button, dimmed page or Esc
 * The same three are dispatched from the panel as bubbling events `kd-filter-change`, `kd-filter-apply` and
 * `kd-filter-close` with the object as `event.detail`.
 */
import { PANEL_LAYOUT } from '../../fidelity/city-dashboard/city-report.mjs';
import { renderCloseButton } from '../../fidelity/city-dashboard/city-report-native.mjs';
import { derivedFrom, escapeHtml, object, text, number, oneOf, list, ident, color, host, mountItem, KitInputError, isMissing, idPrefixOf } from './kit-core.mjs';

export const DERIVED_FROM = derivedFrom('city', {
  fidelityId: 'city-dashboard',
  module: 'components/fidelity/city-dashboard/city-report-html.mjs',
  reuses: ['markup of renderFilterPanel', 'PANEL_LAYOUT.filter (city-report.mjs)', 'renderCloseButton (city-report-native.mjs)', '.cty-slicer, .cty-panel (city-report.css)'],
  paths: [
    'dax/04-html-panels/Filter-Panel---Complete.dax',
    'src/Report/sections/001_Executive Summary/visualContainers',
  ],
});

/** Reference box of the port: the pane beside the navigation (canvas px). */
export const FILTER_PANEL_SIZE = Object.freeze({ width: 234, height: 720 });
/** The author's two dot colours (City, Year), then the alert red of his notification cards. */
export const FILTER_GROUP_COLORS = Object.freeze(['#66B2FF', '#FFB74D', '#FF6B6B']);

const TICK = (stroke) => `<svg width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='${stroke}' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' style='margin-right:6px;flex-shrink:0' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg>`;
const ROOT_STYLE = 'font-family:system-ui,sans-serif;padding:0;background:transparent;display:flex;flex-direction:column;margin:0';
/** The author's fixed 220 × 700 box, as a minimum: a longer panel grows and its frame scrolls. */
const SHEET_STYLE = 'font-family:system-ui,sans-serif;padding:0;background:transparent;min-height:700px;width:220px;display:flex;flex-direction:column;margin:0';

// ---------------------------------------------------------------- model
function groupsOf(input) {
  const seen = new Set();
  return list(input.groups, 'filter.groups', { min: 1, max: 8 }).map((g, i) => {
    const p = `filter.groups[${i}]`;
    object(g, p);
    const id = ident(g.id, `${p}.id`);
    if (seen.has(id)) throw new KitInputError(`${p}.id`, 'unique within the groups', id);
    seen.add(id);
    const type = oneOf(g.type, ['single', 'multiple'], `${p}.type`, 'single');
    const ids = new Set();
    const options = list(g.options, `${p}.options`, { min: 1, max: 200 }).map((o, j) => {
      object(o, `${p}.options[${j}]`);
      const oid = text(o.id, `${p}.options[${j}].id`, { max: 200 });
      if (ids.has(oid)) throw new KitInputError(`${p}.options[${j}].id`, 'unique within the group', oid);
      ids.add(oid);
      return { id: oid, label: text(o.label, `${p}.options[${j}].label`, { fallback: oid }) };
    });
    const none = g.none === undefined || g.none === null ? {} : object(g.none, `${p}.none`);
    const noneOption = none.option === false ? null : text(none.option, `${p}.none.option`, { fallback: 'All' });
    const known = (v, path) => {
      const s = text(v, path, { max: 200 });
      if (!ids.has(s)) throw new KitInputError(path, `one of the option ids of group "${id}"`, v);
      return s;
    };
    let value;
    if (type === 'multiple') {
      value = [...new Set(list(g.value, `${p}.value`, { max: 200, fallback: [] }).map((v, j) => known(v, `${p}.value[${j}]`)))];
    } else if (Array.isArray(g.value)) {
      throw new KitInputError(`${p}.value`, 'one option id or null (the group is single choice)', g.value);
    } else {
      value = isMissing(g.value) ? (noneOption === null ? options[0].id : null) : known(g.value, `${p}.value`);
    }
    let at = null;
    if (!isMissing(g.at)) {
      object(g.at, `${p}.at`);
      at = { x: number(g.at.x, `${p}.at.x`, { min: 0, max: 1280 }), y: number(g.at.y, `${p}.at.y`, { min: 0, max: 4000 }), w: number(g.at.w, `${p}.at.w`, { min: 20, max: 1280 }), h: number(g.at.h, `${p}.at.h`, { min: 20, max: 4000 }) };
    }
    return {
      id, type, options, value, at, noneOption,
      label: text(g.label, `${p}.label`),
      hint: text(g.hint, `${p}.hint`, { fallback: '' }),
      noneSummary: text(none.summary, `${p}.none.summary`, { fallback: 'All' }),
      color: isMissing(g.color) ? FILTER_GROUP_COLORS[i % FILTER_GROUP_COLORS.length] : color(g.color, `${p}.color`),
    };
  });
}

/** The chosen values of a filter-panel input: `{ [groupId]: id | null | [ids] }`. Pure. */
export function filterValues(input) {
  object(input, 'filter');
  return Object.fromEntries(groupsOf(input).map((g) => [g.id, g.type === 'multiple' ? [...g.value] : g.value]));
}

/** Summary wording of one group: the chosen label, two labels, "3 selected", or the group's wording for none. */
export function summaryText(labels, noneSummary, many = '{count} selected') {
  if (!labels.length) return noneSummary;
  return labels.length <= 2 ? labels.join(', ') : many.replace('{count}', String(labels.length));
}

// ---------------------------------------------------------------- markup
function control(g, gi, stem) {
  const hintId = g.hint ? ` aria-describedby='${stem}-hint-${gi}'` : '';
  if (g.type === 'single') {
    const opt = (v, label, sel) => `<option value='${escapeHtml(v)}'${sel ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    return `<label class='cty-slicer'><span class='cty-sr'>${escapeHtml(g.label)}</span><select data-filter='${escapeHtml(g.id)}' data-kd-focus='g${gi}'${hintId}>` +
      (g.noneOption === null ? '' : opt('', g.noneOption, g.value === null)) + g.options.map((o) => opt(o.id, o.label, o.id === g.value)).join('') + '</select></label>';
  }
  return `<div class='kd-filter__list' role='group' aria-labelledby='${stem}-label-${gi}'${hintId} style='--kd-dot:${g.color}'>` +
    g.options.map((o, oi) => `<label class='kd-check'><input type='checkbox' data-filter='${escapeHtml(g.id)}' data-kd-focus='g${gi}-${oi}' value='${escapeHtml(o.id)}'${g.value.includes(o.id) ? ' checked' : ''}><span class='kd-check__box' aria-hidden='true'></span><span class='kd-check__text'>${escapeHtml(o.label)}</span></label>`).join('') +
    '</div>';
}

function build(input, opts) {
  object(input, 'filter');
  const layout = oneOf(opts.layout, ['block', 'sheet'], 'opts.layout', 'block');
  const stem = idPrefixOf(opts, 'kd-filter');
  const groups = groupsOf(input);
  const title = escapeHtml(text(input.title, 'filter.title'));
  const lines = Array.isArray(input.subtitle) ? list(input.subtitle, 'filter.subtitle', { max: 3 }).map((l, i) => escapeHtml(text(l, `filter.subtitle[${i}]`))) : (isMissing(input.subtitle) ? [] : [escapeHtml(text(input.subtitle, 'filter.subtitle'))]);
  const actions = input.actions === undefined || input.actions === null ? {} : object(input.actions, 'filter.actions');
  const clear = actions.clear === false ? null : text(actions.clear, 'filter.actions.clear', { fallback: 'Clear all' });
  const apply = isMissing(actions.apply) || actions.apply === false ? null : text(actions.apply, 'filter.actions.apply');
  const close = isMissing(actions.close) || actions.close === false ? null : text(actions.close, 'filter.actions.close');
  const summary = input.summary === false ? null : (input.summary === undefined || input.summary === null ? {} : object(input.summary, 'filter.summary'));
  const many = summary ? text(summary.many, 'filter.summary.many', { fallback: '{count} selected' }) : '';
  const anyChosen = groups.some((g) => (g.type === 'multiple' ? g.value.length > 0 : g.value !== null && g.noneOption !== null));

  const head = "<div style='padding:20px 18px 14px;border-bottom:1px solid rgba(255,255,255,0.1)'>" +
    `<div style='font-size:19px;font-weight:700;color:#FFFFFF;margin-bottom:5px;letter-spacing:-0.03em' id='${stem}-title' role='heading' aria-level='2'>${title}</div>` +
    (lines.length ? `<div style='font-size:11px;color:rgba(255,255,255,0.65);font-weight:400;line-height:1.4'>${lines.join('<br/>')}</div>` : '') +
    '</div>';

  const body = groups.map((g, gi) => {
    const chosen = g.type === 'multiple' && g.value.length ? ` <span class='kd-filter__n' data-filter-count='${escapeHtml(g.id)}'>(${g.value.length})</span>` : (g.type === 'multiple' ? ` <span class='kd-filter__n' data-filter-count='${escapeHtml(g.id)}'></span>` : '');
    const slot = g.type === 'multiple' ? control(g, gi, stem)
      : `<div style='height:40px;background:transparent;margin-bottom:3px'>${g.at && layout === 'sheet' ? '' : control(g, gi, stem)}</div>`;
    return `<div style='padding:18px 18px 0' data-filter-group='${escapeHtml(g.id)}' data-filter-type='${g.type}'>` +
      `<div style='font-size:11px;font-weight:600;color:rgba(255,255,255,0.9);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:9px;display:flex;align-items:center' id='${stem}-label-${gi}'>` +
        `<span style='display:inline-block;width:6px;height:6px;background:${g.color};border-radius:50%;margin-right:8px;flex-shrink:0'></span>${escapeHtml(g.label)}${chosen}</div>` +
      slot +
      (g.hint ? `<div style='font-size:10px;color:rgba(255,255,255,0.5);font-weight:400;font-style:italic' id='${stem}-hint-${gi}'>${escapeHtml(g.hint)}</div>` : '') +
    '</div>';
  }).join('');

  const buttons = clear === null && apply === null ? '' : "<div class='kd-filter__actions'>" +
    (clear === null ? '' : `<button type='button' class='kd-filter__btn' data-filter-action='clear' data-kd-focus='clear' aria-disabled='${anyChosen ? 'false' : 'true'}'>${escapeHtml(clear)}</button>`) +
    (apply === null ? '' : `<button type='button' class='kd-filter__btn kd-filter__btn--primary' data-filter-action='apply' data-kd-focus='apply' aria-disabled='true'>${escapeHtml(apply)}</button>`) +
    '</div>';

  const labelOf = (g) => (g.type === 'multiple' ? g.options.filter((o) => g.value.includes(o.id)) : g.options.filter((o) => o.id === g.value)).map((o) => o.label);
  const summaryHtml = summary === null ? '' : "<div style='flex:1' role='status' aria-live='polite'>" +
    `<div style='font-size:9px;font-weight:600;color:rgba(255,255,255,0.5);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px'>${escapeHtml(text(summary.label, 'filter.summary.label', { fallback: 'Active Filters' }))}</div>` +
    groups.map((g, gi) => `<div style='font-size:11px;color:rgba(255,255,255,0.85);${gi === groups.length - 1 ? '' : 'margin-bottom:5px;'}font-weight:500;display:flex;align-items:center'>${TICK(g.color)}` +
      `<span style='overflow:hidden;text-overflow:ellipsis;white-space:nowrap' data-filter-summary='${escapeHtml(g.id)}' data-none='${escapeHtml(g.noneSummary)}' data-many='${escapeHtml(many)}'>${escapeHtml(summaryText(labelOf(g), g.noneSummary, many))}</span></div>`).join('') +
    '</div>';
  let note = '';
  if (!isMissing(input.footnote)) {
    object(input.footnote, 'filter.footnote');
    note = "<div style='flex-shrink:0'><div style='font-size:8px;color:rgba(255,255,255,0.4);font-weight:400;line-height:1.4;text-align:right'>" +
      `${escapeHtml(text(input.footnote.label, 'filter.footnote.label'))}<br/><span style='color:rgba(255,255,255,0.6);font-weight:500'>${escapeHtml(text(input.footnote.value, 'filter.footnote.value', { fallback: opts.placeholder ?? '–' }))}</span></div></div>`;
  }
  const foot = summaryHtml || note ? `<div style='padding:13px 18px;display:flex;justify-content:space-between;align-items:flex-end;gap:16px'>${summaryHtml}${note}</div>` : '';
  const placed = layout === 'sheet' ? groups.map((g, gi) => (g.at ? { key: `slicer-${gi}`, at: g.at, html: control(g, gi, stem) } : null)).filter(Boolean) : [];
  const closeBtn = close !== null && layout === 'block' ? `<div class='kd-filter__close'>${renderCloseButton(close)}</div>` : '';

  const html = `<div style='${layout === 'sheet' ? SHEET_STYLE : ROOT_STYLE}' class='kd-filter' role='group' aria-labelledby='${stem}-title' data-kd-stem='${stem}' data-kd-layout='${layout}' data-filter-mode='${apply === null ? 'instant' : 'apply'}'>` +
    head + body + buttons + `<div style='flex:1;min-height:${layout === 'block' && !foot ? '18px' : '0'}'></div>` + foot + closeBtn + '</div>';
  return { html, placed, stem };
}

/** The panel's markup without its host box (what the port's measure returns, with the controls in place). */
export function filterPanelBody(input, opts = {}) {
  return build(input, opts).html;
}

/** The panel as a block for a page column: fluid width, as tall as its content, on the pane's navy. */
export function renderFilterPanel(input, opts = {}) {
  return host(filterPanelBody(input, { ...opts, layout: 'block' }), { item: 'filter-panel', boxClass: 'kd-box--filter' }, opts);
}

const box = (b) => `style='--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h};--z:0'`;
const visual = (key, b, html) => `<div class='cty-v' data-visual='${key}' ${box(b)}${b.pad ? ` data-pad='${b.pad}'` : ''}>${html}</div>`;

/**
 * The panel as the report's pane: a dialog laid over a report shell (`overlay` of the shell input) with the
 * dimmed page, the backdrop beside the navigation and a close button, at the author's canvas positions.
 * Below 1000 px it is a sheet at the left edge that stays in view while the page scrolls.
 */
export function renderFilterOverlay(input, opts = {}) {
  object(input, 'filter');
  const P = PANEL_LAYOUT.filter;
  const { html, placed, stem } = build(input, { ...opts, layout: 'sheet' });
  const close = text(input.actions?.close, 'filter.actions.close', { fallback: 'Close filters' });
  return `<div class='cty-panel kd-panel' data-panel='filter' role='dialog' aria-modal='true' aria-labelledby='${stem}-title'>` +
    // The author's dim box ends 0.62 px beyond the 1280 px canvas; here it ends with the canvas.
    visual('dim', { ...P.dim, w: Math.min(P.dim.w, Math.round((1280 - P.dim.x) * 100) / 100) }, "<div class='cty-panel__dim' data-action='close'></div>") +
    "<div class='kd-sheet'>" +
    visual('backdrop', P.backdrop, "<div class='cty-panel__backdrop'></div>") +
    visual('panel', P.panel, html) +
    placed.map((c) => visual(c.key, c.at, c.html)).join('') +
    visual('close', P.close, renderCloseButton(close)) +
    '</div></div>';
}

// ---------------------------------------------------------------- behaviour
/** Read the chosen values from the controls of a rendered panel. */
export function readFilterValues(root) {
  const values = {};
  for (const group of root.querySelectorAll('[data-filter-group]')) {
    const id = group.dataset.filterGroup;
    const controls = [...root.querySelectorAll('[data-filter]')].filter((c) => c.dataset.filter === id);
    values[id] = group.dataset.filterType === 'multiple'
      ? controls.filter((c) => c.checked).map((c) => c.value)
      : (controls[0] && controls[0].value !== '' ? controls[0].value : null);
  }
  return values;
}

function labelsOf(root, id) {
  const out = [];
  for (const c of root.querySelectorAll('[data-filter]')) {
    if (c.dataset.filter !== id) continue;
    if (c.tagName === 'SELECT') { if (c.value !== '') out.push(c.options[c.selectedIndex]?.textContent ?? ''); } else if (c.checked) out.push(c.closest('label')?.querySelector('.kd-check__text')?.textContent ?? c.value);
  }
  return out;
}

function refresh(root, { summary }) {
  let any = false;
  for (const group of root.querySelectorAll('[data-filter-group]')) {
    const id = group.dataset.filterGroup;
    const labels = labelsOf(root, id);
    const first = [...root.querySelectorAll('select[data-filter]')].find((c) => c.dataset.filter === id);
    if (group.dataset.filterType === 'multiple' ? labels.length > 0 : first?.value !== '' && first?.options[0]?.value === '') any = true;
    const n = group.querySelector('[data-filter-count]');
    if (n) n.textContent = labels.length ? `(${labels.length})` : '';
    if (!summary) continue;
    for (const out of root.querySelectorAll('[data-filter-summary]')) {
      if (out.dataset.filterSummary === id) out.textContent = summaryText(labels, out.dataset.none ?? '', out.dataset.many || '{count} selected');
    }
  }
  root.querySelector("[data-filter-action='clear']")?.setAttribute('aria-disabled', String(!any));
}

/**
 * Wire every filter panel inside `target` (delegated, so it survives a re-render of the panel).
 * Handlers: onChange, onApply, onClose (see the top of this file). Returns an unwire function.
 */
export function wireFilterPanel(target, { onChange, onApply, onClose } = {}) {
  const win = target.ownerDocument.defaultView;
  const emit = (root, name, detail, handler) => {
    if (typeof win?.CustomEvent === 'function') root.dispatchEvent(new win.CustomEvent(name, { bubbles: true, detail }));
    handler?.(detail);
  };
  const changed = (root, group, reason) => {
    const instant = root.dataset.filterMode !== 'apply';
    refresh(root, { summary: instant });
    const values = readFilterValues(root);
    emit(root, 'kd-filter-change', { values, group, reason }, onChange);
    if (instant) emit(root, 'kd-filter-apply', { values }, onApply);
    else root.querySelector("[data-filter-action='apply']")?.setAttribute('aria-disabled', 'false');
  };
  const onChangeEvent = (event) => {
    const el = event.target.closest?.('[data-filter]');
    const root = el?.closest('.kd-filter');
    if (root && target.contains(root)) changed(root, el.dataset.filter, 'change');
  };
  const onClick = (event) => {
    const btn = event.target.closest?.('[data-filter-action]');
    const root = btn?.closest('.kd-filter');
    if (root && target.contains(root)) {
      if (btn.getAttribute('aria-disabled') === 'true') return;
      if (btn.dataset.filterAction === 'clear') {
        for (const c of root.querySelectorAll('[data-filter]')) {
          if (c.tagName === 'SELECT') { if (c.options[0]?.value === '') c.value = ''; } else c.checked = false;
        }
        changed(root, null, 'clear');
      } else {
        refresh(root, { summary: true });
        btn.setAttribute('aria-disabled', 'true');
        emit(root, 'kd-filter-apply', { values: readFilterValues(root) }, onApply);
      }
      return;
    }
    // The close button of a block panel. In a report shell the shell reports close and the dimmed page itself.
    const close = event.target.closest?.(".kd-filter__close [data-action='close']");
    if (close && target.contains(close)) emit(close.closest('.kd-filter'), 'kd-filter-close', {}, onClose);
  };
  const onKey = (event) => {
    const pane = event.target.closest?.('.kd-panel');
    const root = pane ?? event.target.closest?.('.kd-filter');
    if (!root || !target.contains(root)) return;
    if (event.key === 'Escape' && (pane || root.querySelector('.kd-filter__close'))) {
      event.preventDefault();
      emit(root, 'kd-filter-close', {}, onClose);
    } else if (event.key === 'Tab' && pane) {
      // Modal pane: focus stays inside it.
      const items = [...pane.querySelectorAll('select, input, button')].filter((el) => !el.disabled);
      const i = items.indexOf(target.ownerDocument.activeElement);
      if (event.shiftKey && i <= 0) { event.preventDefault(); items.at(-1)?.focus(); } else if (!event.shiftKey && i === items.length - 1) { event.preventDefault(); items[0]?.focus(); }
    }
  };
  target.addEventListener('change', onChangeEvent);
  target.addEventListener('click', onClick);
  target.addEventListener('keydown', onKey);
  return () => { target.removeEventListener('change', onChangeEvent); target.removeEventListener('click', onClick); target.removeEventListener('keydown', onKey); };
}

/** Mount the block form. `update(nextInput)` keeps the keyboard focus on the same control. */
export function mountFilterPanel(target, input, opts = {}) {
  return mountItem(target, renderFilterPanel, input, opts, (el) => wireFilterPanel(el, opts), { keepFocus: true });
}

// ---------------------------------------------------------------- example (fictional ferry network)
export const EXAMPLE_FILTER_PANEL = Object.freeze({
  title: 'Filters',
  subtitle: ['Choose routes and a season', 'to narrow every figure on the page'],
  groups: [
    { id: 'season', label: 'Season', hint: 'Timetable periods since 2024', value: 'summer-2026', none: { option: 'All seasons', summary: 'All seasons' },
      options: [{ id: 'summer-2026', label: 'Summer 2026' }, { id: 'winter-2025', label: 'Winter 2025–26' }, { id: 'summer-2025', label: 'Summer 2025' }] },
    { id: 'route', label: 'Routes', type: 'multiple', hint: 'Leave empty for the whole network', value: ['kestrel', 'tidewater'], none: { summary: 'All routes' },
      options: [{ id: 'kestrel', label: 'Kestrel Sound' }, { id: 'marrow', label: 'Marrow Point – Old Quay' }, { id: 'tidewater', label: 'Tidewater Loop' }, { id: 'skerries', label: 'North Skerries' }, { id: 'lantern', label: 'Lantern Bay Express' }] },
  ],
  footnote: { label: 'Last refreshed', value: '30/06/2026' },
});
