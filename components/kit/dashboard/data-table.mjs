/**
 * Dashboard kit — data table: columns from a definition, sorting, a text filter, pages, a sticky first
 * column, row selection with a count, an empty state, and a card per row in a narrow container.
 *
 * Original code of this repository; nothing is taken from a port and no third-party code was copied or
 * read for it. Ideas only, as catalog/high-star-opportunity-matrix.json records them: the state model (the
 * table is a pure function of rows and one plain state object, every interaction a transition of that
 * object) follows the description of TanStack/table; the fixed first column and the selection count follow
 * the feature lists of palantir/blueprint and ant-design/ant-design; the card view for narrow screens
 * follows the description of wenzhixin/bootstrap-table. Styles: kit-table.css (colours of the City look).
 *
 * Input (plain JSON):
 *   {
 *     caption,                     the table's name (shown above it and read as its accessible name)
 *     columns: 1–24 of {
 *       key, label,
 *       align?:    'start' | 'end' | 'center' (default: 'end' for a numeric column, else 'start'),
 *       format?:   { decimals?: 0–6, prefix?, suffix?, signed?: boolean, group?: ',' (default) | ' ' | '.' |
 *                    "'" | false, decimal?: '.' (default) | ',' } — makes the column numeric: values are
 *                    numbers, drawn right-aligned with tabular figures. With decimals the two signs must
 *                    differ: for 1.234,5 give both, group '.' and decimal ',',
 *       sortable?: boolean (default true),
 *       tone?:     { goodWhen: 'up' | 'down' } — colours a numeric cell by its sign (use with `signed`)
 *     },                           the first column names the row: it is the row header and stays in view
 *     rows:    0–5000 of { id?, [key]: text | number | null } — a column sorts its numbers by value, before any
 *                text; text sorts by its characters, digits in it as whole numbers. So send numbers as numbers:
 *                '-3' and '1.5' in quotes are text, like a version '1.10',
 *     state?:  { sort?: { key, dir: 'asc' | 'desc' } | null, filter?: text, page?: 1…, pageSize?: 1–500
 *                (default 10), selected?: [row ids] },
 *     features?: { filter?: boolean (default true), pagination?: boolean (default true),
 *                  selection?: boolean (default false), stickyFirst?: boolean (default true) },
 *     empty?:  { title?, text? }   wording when there are no rows at all,
 *     labels?: wording of the controls (see TABLE_LABELS)
 *   }
 * A row's id is `row.id`. A row without one gets its position in `rows` ('0', '1', …), with a '#' before it when
 * another row has that very id. Give your own ids when you keep a selection: a position moves with the rows.
 * Options: { bare, width, height, contrast, theme: 'light' (default) | 'dark' | 'auto', idPrefix, placeholder (missing cell, default '–') }.
 *
 * mountDataTable(target, input, { onChange(state, { reason }) }) keeps the state itself (sort, filter, page,
 * selection) and reports every change; `update(nextInput)` takes new rows, and a new state when
 * `nextInput.state` is given. The same change leaves the table as a bubbling event `kd-table-change`.
 * Without a browser: `tableView(input)` gives the rows of the current page and the counts,
 * `nextTableState(view, action)` the state after an interaction.
 */
import { fixedDigits } from '../../fidelity/peaches-kpi-row/rounding.mjs';
import { escapeHtml, object, text, number, oneOf, list, ident, host, KitInputError, isMissing, idPrefixOf } from './kit-core.mjs';

/** Provenance: original work of this repository (see the note at the top for where the ideas came from). */
export const DERIVED_FROM = Object.freeze({
  original: true,
  ideasFrom: Object.freeze(['TanStack/table (state model)', 'palantir/blueprint', 'ant-design/ant-design', 'wenzhixin/bootstrap-table (card view)']),
  record: 'catalog/high-star-opportunity-matrix.json',
  copied: Object.freeze([]),
});

export const TABLE_LABELS = Object.freeze({
  filter: 'Filter rows', sortBy: 'Sort by', unsorted: 'Original order', ascending: 'ascending', descending: 'descending',
  selectPage: 'Select all rows on this page', selectRow: 'Select {name}', selected: '{count} selected',
  rows: '{from}–{to} of {total} rows', matched: '{from}–{to} of {matched} matching rows ({total} in all)', none: '0 rows',
  page: 'Page {page} of {pages}', previous: 'Previous', next: 'Next', pages: 'Pages',
  noMatchTitle: 'No rows match the filter', noMatchText: 'Change the wording or clear the filter.', clearFilter: 'Clear filter',
  emptyTitle: 'No data', emptyText: 'There are no rows to show.',
});

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(values, k) ? String(values[k]) : m));

// ---------------------------------------------------------------- definition
/** A number format as columns and the bar list take it, with its defaults; null when there is none. */
export function numberFormat(value, path) {
  if (isMissing(value)) return null;
  const f = object(value, path);
  const decimals = number(f.decimals, `${path}.decimals`, { min: 0, max: 6, fallback: 0 });
  if (!Number.isInteger(decimals)) throw new KitInputError(`${path}.decimals`, 'a whole number from 0 to 6', decimals);
  return twoSigns({
    decimals, signed: f.signed === true,
    prefix: text(f.prefix, `${path}.prefix`, { fallback: '', max: 12 }), suffix: text(f.suffix, `${path}.suffix`, { fallback: '', max: 12 }),
    group: f.group === false ? '' : oneOf(f.group, [',', ' ', '.', "'"], `${path}.group`, ','),
    decimal: oneOf(f.decimal, ['.', ','], `${path}.decimal`, '.'),
  }, path);
}
/** A format as it is, unless one sign would stand for both the thousands and the decimals (1.234.5). */
function twoSigns(f, path) {
  if (f.decimals > 0 && f.group && f.group === f.decimal) throw new KitInputError(`${path}.decimal`, "another sign than `group`, such as { group: '.', decimal: ',' } or { group: ',', decimal: '.' }", f.decimal);
  return f;
}
function columnsOf(input) {
  const seen = new Set();
  return list(input.columns, 'table.columns', { min: 1, max: 24 }).map((c, i) => {
    const p = `table.columns[${i}]`;
    object(c, p);
    const key = ident(c.key, `${p}.key`);
    if (seen.has(key)) throw new KitInputError(`${p}.key`, 'unique among the columns', key);
    seen.add(key);
    const format = numberFormat(c.format, `${p}.format`);
    let tone = null;
    if (!isMissing(c.tone)) {
      if (!format) throw new KitInputError(`${p}.tone`, 'used on a numeric column (one with `format`)', c.tone);
      tone = oneOf(object(c.tone, `${p}.tone`).goodWhen, ['up', 'down'], `${p}.tone.goodWhen`, 'up');
    }
    return { key, label: text(c.label, `${p}.label`), format, tone, align: oneOf(c.align, ['start', 'end', 'center'], `${p}.align`, format ? 'end' : 'start'), sortable: c.sortable !== false };
  });
}

/** A number as text: grouped thousands, fixed decimals, a real minus sign. */
export function formatNumber(value, format = {}) {
  const f = twoSigns({ decimals: 0, signed: false, prefix: '', suffix: '', group: ',', decimal: '.', ...format }, 'format');
  const abs = fixedDigits(value, f.decimals);
  const [int, frac] = abs.split('.');
  const sign = Number(abs) === 0 ? '' : value < 0 ? '−' : f.signed ? '+' : '';
  return `${sign}${f.prefix}${f.group ? int.replace(/\B(?=(\d{3})+(?!\d))/g, f.group) : int}${frac ? f.decimal + frac : ''}${f.suffix}`;
}

function rowsOf(input, columns, placeholder) {
  const given = new Set();
  const rows = list(input.rows, 'table.rows', { max: 5000 });
  rows.forEach((r, i) => {
    const p = `table.rows[${i}]`;
    object(r, p);
    if (isMissing(r.id)) return;
    const id = text(r.id, `${p}.id`, { max: 200 });
    if (given.has(id)) throw new KitInputError(`${p}.id`, 'unique among the rows', id);
    given.add(id);
  });
  return rows.map((r, i) => {
    const p = `table.rows[${i}]`;
    let id = String(isMissing(r.id) ? i : r.id);
    if (isMissing(r.id)) while (given.has(id)) id = `#${id}`; // never the id of a row that has one
    const values = columns.map((c) => {
      const v = Object.hasOwn(r, c.key) ? r[c.key] : null;
      if (isMissing(v)) return null;
      if (c.format) return number(v, `${p}.${c.key}`);
      return typeof v === 'number' ? v : text(v, `${p}.${c.key}`, { max: 2000 });
    });
    const cells = values.map((v, j) => (v === null ? placeholder : columns[j].format ? formatNumber(v, columns[j].format) : String(v)));
    return { id, index: i, values, cells };
  });
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
/** Numbers by value, then text: one order for a column that holds both. */
function compare(a, b) {
  const [x, y] = [typeof a === 'number', typeof b === 'number'];
  if (x && y) return a - b;
  return x || y ? (x ? -1 : 1) : collator.compare(a, b);
}

/**
 * What the row filter searches: every cell as it is drawn, and a formatted number also as it is typed on a
 * keyboard: without its thousands separator and prefix, with a hyphen for the minus sign (−€ 1,234.5 → -1234.5).
 */
function searchText(row, columns) {
  let all = row.cells.join('\n');
  columns.forEach(({ format }, j) => {
    if (!format || row.values[j] === null) return;
    const typed = row.cells[j].replace('−', '-').replace(format.prefix, '').replaceAll(format.group || '\n', '');
    if (typed !== row.cells[j]) all += `\n${typed}`;
  });
  return all.toLowerCase();
}

/**
 * Everything a drawing of the table needs, computed from the input: the normalised state, the rows of the
 * current page and the counts. Pure. Order of work: filter, sort, page.
 */
export function tableView(input, opts = {}) {
  object(input, 'table');
  const columns = columnsOf(input);
  const rows = rowsOf(input, columns, opts.placeholder ?? '–');
  const features = input.features === undefined || input.features === null ? {} : object(input.features, 'table.features');
  const has = { filter: features.filter !== false, pagination: features.pagination !== false, selection: features.selection === true, stickyFirst: features.stickyFirst !== false };
  const st = input.state === undefined || input.state === null ? {} : object(input.state, 'table.state');
  let sort = null;
  if (!isMissing(st.sort)) {
    object(st.sort, 'table.state.sort');
    const col = columns.find((c) => c.key === st.sort.key);
    if (!col || !col.sortable) throw new KitInputError('table.state.sort.key', `one of the sortable column keys ${columns.filter((c) => c.sortable).map((c) => c.key).join(', ')}`, st.sort.key);
    sort = { key: col.key, dir: oneOf(st.sort.dir, ['asc', 'desc'], 'table.state.sort.dir', 'asc') };
  }
  const filter = has.filter ? text(st.filter, 'table.state.filter', { fallback: '', max: 200 }) : '';
  const pageSize = number(st.pageSize, 'table.state.pageSize', { min: 1, max: 500, fallback: 10 });
  if (!Number.isInteger(pageSize)) throw new KitInputError('table.state.pageSize', 'a whole number from 1 to 500', pageSize);
  const known = new Set(rows.map((r) => r.id));
  const selected = has.selection ? [...new Set(list(st.selected, 'table.state.selected', { fallback: [] }).map((v, i) => text(v, `table.state.selected[${i}]`, { max: 200 })))].filter((id) => known.has(id)) : [];

  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  let shown = words.length ? rows.filter((r) => { const hay = searchText(r, columns); return words.every((w) => hay.includes(w)); }) : rows;
  if (sort) {
    const j = columns.findIndex((c) => c.key === sort.key);
    const dir = sort.dir === 'desc' ? -1 : 1;
    // Missing values last in both directions; equal values keep the order of `rows`.
    shown = [...shown].sort((a, b) => {
      const x = a.values[j]; const y = b.values[j];
      if (x === null || y === null) return x === y ? a.index - b.index : x === null ? 1 : -1;
      return dir * compare(x, y) || a.index - b.index;
    });
  }
  const matched = shown.length;
  const pages = has.pagination ? Math.max(1, Math.ceil(matched / pageSize)) : 1;
  const wanted = number(st.page, 'table.state.page', { min: 1, max: 1e6, fallback: 1 });
  const page = Math.min(pages, Math.max(1, Math.floor(wanted)));
  const from = has.pagination ? (page - 1) * pageSize : 0;
  const pageRows = has.pagination ? shown.slice(from, from + pageSize) : shown;
  const chosen = new Set(selected);
  const onPage = pageRows.filter((r) => chosen.has(r.id)).length;
  return {
    columns, features: has, caption: text(input.caption, 'table.caption'),
    state: { sort, filter, page, pageSize, selected },
    rows: pageRows, total: rows.length, matched, pages, from: matched ? from + 1 : 0, to: from + pageRows.length,
    selectedCount: selected.length, pageSelection: !pageRows.length || onPage === 0 ? 'none' : onPage === pageRows.length ? 'all' : 'some',
    labels: { ...TABLE_LABELS, ...Object.fromEntries(Object.entries(input.labels === undefined || input.labels === null ? {} : object(input.labels, 'table.labels')).map(([k, v]) => { if (!Object.hasOwn(TABLE_LABELS, k)) throw new KitInputError(`table.labels.${k}`, `one of ${Object.keys(TABLE_LABELS).join(', ')}`, k); return [k, text(v, `table.labels.${k}`, { max: 200 })]; })) },
    empty: input.empty === undefined || input.empty === null ? {} : object(input.empty, 'table.empty'),
  };
}

/**
 * The state after an interaction. `view` is tableView(input); actions:
 *   { type: 'sort', key }            none → ascending → descending → none
 *   { type: 'sort', key, dir }       set it ('asc' | 'desc' | null)
 *   { type: 'filter', value }        back to page 1
 *   { type: 'page', page }           a number, 'next' or 'prev'
 *   { type: 'select', id, checked }
 *   { type: 'select-page', checked } every row of the current page
 */
export function nextTableState(view, action) {
  const s = view.state;
  switch (action?.type) {
    case 'sort': {
      const col = view.columns.find((c) => c.key === action.key);
      if (!col || !col.sortable) return s;
      const dir = action.dir !== undefined ? action.dir : (s.sort?.key !== col.key ? 'asc' : s.sort.dir === 'asc' ? 'desc' : null);
      return { ...s, sort: dir === 'asc' || dir === 'desc' ? { key: col.key, dir } : null, page: 1 };
    }
    case 'filter': return { ...s, filter: String(action.value ?? '').slice(0, 200), page: 1 };
    case 'page': {
      const page = action.page === 'next' ? s.page + 1 : action.page === 'prev' ? s.page - 1 : Number(action.page);
      return { ...s, page: Math.min(view.pages, Math.max(1, Number.isFinite(page) ? Math.floor(page) : s.page)) };
    }
    case 'select': {
      const rest = s.selected.filter((id) => id !== String(action.id));
      return { ...s, selected: action.checked ? [...rest, String(action.id)] : rest };
    }
    case 'select-page': {
      const ids = view.rows.map((r) => r.id);
      const rest = s.selected.filter((id) => !ids.includes(id));
      return { ...s, selected: action.checked ? [...rest, ...ids] : rest };
    }
    default: return s;
  }
}

// ---------------------------------------------------------------- markup
const ARROWS = "<svg class='kd-table__arrow' viewBox='0 0 12 16' width='9' height='12' aria-hidden='true'><path data-dir='asc' d='M6 1l4 5H2z'/><path data-dir='desc' d='M6 15l4-5H2z'/></svg>";

function statusText(v) {
  const L = v.labels;
  const range = v.matched === 0 ? L.none : fill(v.matched === v.total ? L.rows : L.matched, { from: v.from, to: v.to, total: v.total, matched: v.matched });
  return v.features.selection ? `${fill(L.selected, { count: v.selectedCount })} · ${range}` : range;
}

function liveHtml(v, stem) {
  const e = escapeHtml;
  const L = v.labels;
  if (v.total === 0) {
    return `<div class='kd-table__empty'><strong>${e(text(v.empty.title, 'table.empty.title', { fallback: L.emptyTitle }))}</strong><span>${e(text(v.empty.text, 'table.empty.text', { fallback: L.emptyText }))}</span></div>`;
  }
  const sel = v.features.selection;
  // Its words show in the card view only, where this cell is what is left of the header row.
  const head = (sel ? `<th role='columnheader' class='kd-table__sel'><label class='kd-table__all'><span>${e(L.selectPage)}</span><input type='checkbox' data-table-select-page data-kd-focus='sel-page' aria-label='${e(L.selectPage)}'${v.pageSelection === 'all' ? ' checked' : ''}${v.pageSelection === 'some' ? " aria-checked='mixed' data-mixed" : ''}></label></th>` : '') +
    v.columns.map((c, j) => {
      const dir = v.state.sort?.key === c.key ? v.state.sort.dir : null;
      const inner = c.sortable
        ? `<button type='button' class='kd-table__sort' data-table-sort='${e(c.key)}' data-kd-focus='sort-${e(c.key)}'><span>${e(c.label)}</span>${ARROWS}</button>`
        : `<span>${e(c.label)}</span>`;
      return `<th role='columnheader' scope='col' data-align='${c.align}'${j === 0 ? " class='kd-table__first'" : ''}${c.sortable ? ` aria-sort='${dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}'` : ''}>${inner}</th>`;
    }).join('');
  const chosen = new Set(v.state.selected);
  const body = v.rows.map((r) => `<tr role='row' data-row='${e(r.id)}'${chosen.has(r.id) ? ' data-selected' : ''}>` +
    (sel ? `<td role='cell' class='kd-table__sel'><input type='checkbox' data-table-select='${e(r.id)}' data-kd-focus='sel-${e(r.id)}' aria-label='${e(fill(L.selectRow, { name: r.cells[0] }))}'${chosen.has(r.id) ? ' checked' : ''}></td>` : '') +
    v.columns.map((c, j) => {
      const value = r.values[j];
      const tone = c.tone && value !== null && value !== 0 ? ` data-tone='${(c.tone === 'down' ? value < 0 : value > 0) ? 'good' : 'bad'}'` : '';
      const attrs = ` data-label='${e(c.label)}' data-align='${c.align}'${c.format ? " data-num=''" : ''}${tone}`;
      return j === 0 ? `<th role='rowheader' scope='row' class='kd-table__first'${attrs}>${e(r.cells[j])}</th>` : `<td role='cell'${attrs}>${e(r.cells[j])}</td>`;
    }).join('') + '</tr>').join('');
  const table = `<div class='kd-table__scroll' role='region' aria-labelledby='${stem}-cap'>` +
    `<table role='table' id='${stem}-grid' aria-labelledby='${stem}-cap' aria-describedby='${stem}-status'><thead role='rowgroup'><tr role='row'>${head}</tr></thead><tbody role='rowgroup'>${body}</tbody></table></div>`;
  const none = v.matched === 0 ? `<div class='kd-table__empty'><strong>${e(L.noMatchTitle)}</strong><span>${e(L.noMatchText)}</span><button type='button' class='kd-table__btn' data-table-clear data-kd-focus='clear'>${e(L.clearFilter)}</button></div>` : '';
  const pager = v.features.pagination && v.pages > 1 ? `<nav class='kd-table__pager' aria-label='${e(`${L.pages}: ${v.caption}`)}'>` +
    `<button type='button' class='kd-table__btn' data-table-page='prev' data-kd-focus='prev' aria-disabled='${v.state.page <= 1}'>${e(L.previous)}</button>` +
    `<span class='kd-table__page'>${e(fill(L.page, { page: v.state.page, pages: v.pages }))}</span>` +
    `<button type='button' class='kd-table__btn' data-table-page='next' data-kd-focus='next' aria-disabled='${v.state.page >= v.pages}'>${e(L.next)}</button></nav>` : '';
  return table + none + pager;
}

function sortOptions(v) {
  const e = escapeHtml;
  const L = v.labels;
  const current = v.state.sort ? `${v.state.sort.key}:${v.state.sort.dir}` : '';
  return `<option value=''${current === '' ? ' selected' : ''}>${e(L.unsorted)}</option>` + v.columns.filter((c) => c.sortable).map((c) =>
    ['asc', 'desc'].map((d) => `<option value='${e(`${c.key}:${d}`)}'${current === `${c.key}:${d}` ? ' selected' : ''}>${e(`${c.label}, ${d === 'asc' ? L.ascending : L.descending}`)}</option>`).join('')).join('');
}

function tableHtml(v, stem, opts) {
  const e = escapeHtml;
  const theme = oneOf(opts.theme, ['light', 'dark', 'auto'], 'opts.theme', 'light');
  const L = v.labels;
  const tools = v.total === 0 ? '' :
    (v.features.filter ? `<label class='kd-table__search'><span class='cty-sr'>${e(L.filter)}</span><input type='search' data-table-filter data-kd-focus='filter' value='${e(v.state.filter)}' placeholder='${e(L.filter)}' aria-controls='${stem}-grid' autocomplete='off'></label>` : '') +
    (v.columns.some((c) => c.sortable) ? `<label class='kd-table__sortby'><span>${e(L.sortBy)}</span><select data-table-sortby data-kd-focus='sortby'>${sortOptions(v)}</select></label>` : '');
  return `<div class='kd-table' data-kd-stem='${stem}'${theme === 'light' ? '' : ` data-theme='${theme}'`}${v.features.stickyFirst ? " data-sticky-first=''" : ''}${v.features.selection ? " data-selection=''" : ''}>` +
    `<div class='kd-table__bar'><div class='kd-table__caption' id='${stem}-cap'>${e(v.caption)}</div>${tools}</div>` +
    `<div class='kd-table__status' id='${stem}-status' data-filter='${e(v.state.filter.trim())}' role='status' aria-live='polite'>${e(statusText(v))}</div>` +
    `<div class='kd-table__live'>${liveHtml(v, stem)}</div></div>`;
}

/** The table as HTML for the state in `input.state` (first page, unsorted, unfiltered when there is none). */
export function renderDataTable(input, opts = {}) {
  const v = tableView(input, opts);
  return host(tableHtml(v, idPrefixOf(opts, 'kd-table'), opts), { item: 'data-table', boxClass: 'kd-box--table' }, opts);
}

// ---------------------------------------------------------------- behaviour
/**
 * Mount the table. Options: onChange(state, { reason: 'sort' | 'filter' | 'page' | 'select' }), and the
 * render options. Returns { update(nextInput), state(), destroy() }.
 */
export function mountDataTable(target, input, opts = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const doc = target.ownerDocument;
  const win = doc.defaultView;
  let current = input;
  let view = tableView(current, opts);
  const stem = idPrefixOf(opts, 'kd-table');
  const withState = (state) => ({ ...current, state });
  const root = () => target.querySelector('.kd-table');
  // The region scrolls sideways only when the columns need more room: then it is a Tab stop, and what gets the focus under the columns that stay is scrolled out beside them.
  const region = () => target.querySelector('.kd-table__scroll');
  const fit = (left) => {
    const scroller = region();
    if (!scroller) return;
    if (scroller.scrollWidth > scroller.clientWidth + 1) scroller.setAttribute('tabindex', '0'); else scroller.removeAttribute('tabindex');
    const stay = root().hasAttribute('data-sticky-first') ? [...scroller.querySelectorAll('thead :is(.kd-table__sel, .kd-table__first)')] : [];
    scroller.style.scrollPaddingLeft = stay.length ? `${stay.reduce((sum, th) => sum + th.offsetWidth, 0)}px` : '';
    if (left > 0) scroller.scrollLeft = left; // drawn anew: the reader stays at the columns he was reading
  };
  // The browser scrolls to a button that is wholly hidden, and leaves one that is half under the columns that stay. For the keyboard only: from under a mouse the button would go away before the click.
  const onFocus = ({ target: el }) => {
    const scroller = region(); if (!scroller?.contains(el) || el === scroller || !el.matches(':focus-visible') || root().hasAttribute('data-sticky-first') && el.closest('.kd-table__sel, .kd-table__first')) return;
    const box = scroller.getBoundingClientRect(); const size = box.width / scroller.offsetWidth || 1; const r = el.getBoundingClientRect(); // the report shell draws its page smaller
    const left = box.left + (parseFloat(scroller.style.scrollPaddingLeft) || 0) * size; const right = box.left + scroller.clientWidth * size;
    const by = r.left < left || r.width > right - left ? r.left - left : Math.max(0, r.right - right);
    if (by) scroller.scrollLeft += by / size;
  };
  const mixed = () => { const box = target.querySelector('[data-table-select-page]'); if (box) box.indeterminate = box.hasAttribute('data-mixed'); };
  function paintAll() {
    const left = region()?.scrollLeft;
    const tpl = doc.createElement('template');
    tpl.innerHTML = host(tableHtml(view, stem, opts), { item: 'data-table', boxClass: 'kd-box--table' }, opts); // every caller value is escaped
    target.replaceChildren(tpl.content);
    mixed();
    fit(left);
  }
  /** After an interaction only the rows, the pager and the status change: the filter field keeps its caret. */
  function paintLive() {
    const live = target.querySelector('.kd-table__live');
    if (!live) { paintAll(); return; }
    const active = doc.activeElement;
    const key = active && live.contains(active) ? active.getAttribute('data-kd-focus') : null;
    const left = region()?.scrollLeft;
    const tpl = doc.createElement('template');
    tpl.innerHTML = liveHtml(view, stem);
    live.replaceChildren(tpl.content);
    const status = target.querySelector('.kd-table__status');
    status.textContent = statusText(view);
    status.dataset.filter = view.state.filter.trim(); // for paper, where the field is gone
    const sortby = target.querySelector('[data-table-sortby]');
    if (sortby) sortby.value = view.state.sort ? `${view.state.sort.key}:${view.state.sort.dir}` : '';
    mixed();
    fit(left);
    if (key !== null) {
      const again = [...live.querySelectorAll('[data-kd-focus]')].find((el) => el.getAttribute('data-kd-focus') === key);
      (again ?? (key === 'clear' ? target.querySelector('[data-table-filter]') : live.querySelector('[data-kd-focus]')))?.focus();
    }
  }
  function apply(action, reason) {
    const state = nextTableState(view, action);
    if (state === view.state) return;
    current = withState(state);
    view = tableView(current, opts);
    paintLive();
    const detail = { state: view.state, reason };
    if (typeof win?.CustomEvent === 'function') root()?.dispatchEvent(new win.CustomEvent('kd-table-change', { bubbles: true, detail }));
    opts.onChange?.(view.state, { reason });
  }
  const onClick = (event) => {
    const el = event.target.closest?.('[data-table-sort], [data-table-page], [data-table-clear]');
    if (!el || !target.contains(el)) return;
    if (el.hasAttribute('data-table-sort')) apply({ type: 'sort', key: el.getAttribute('data-table-sort') }, 'sort');
    else if (el.hasAttribute('data-table-clear')) { const field = target.querySelector('[data-table-filter]'); if (field) field.value = ''; apply({ type: 'filter', value: '' }, 'filter'); } else if (el.getAttribute('aria-disabled') !== 'true') apply({ type: 'page', page: el.getAttribute('data-table-page') }, 'page');
  };
  const onInput = (event) => {
    if (event.target.matches?.('[data-table-filter]')) apply({ type: 'filter', value: event.target.value }, 'filter');
  };
  const onChangeEvent = (event) => {
    const el = event.target;
    if (el.matches?.('[data-table-select]')) apply({ type: 'select', id: el.getAttribute('data-table-select'), checked: el.checked }, 'select');
    else if (el.matches?.('[data-table-select-page]')) apply({ type: 'select-page', checked: el.checked }, 'select');
    else if (el.matches?.('[data-table-sortby]')) { const [key, dir] = el.value ? el.value.split(/:(?=[^:]*$)/) : [view.state.sort?.key, null]; if (key) apply({ type: 'sort', key, dir: dir ?? null }, 'sort'); }
  };
  target.addEventListener('click', onClick);
  target.addEventListener('input', onInput);
  target.addEventListener('change', onChangeEvent);
  target.addEventListener('focusin', onFocus);
  const ro = typeof win?.ResizeObserver === 'function' ? new win.ResizeObserver(() => fit()) : null;
  paintAll();
  ro?.observe(target);
  return {
    update(next) {
      // New rows keep the reader's sort, filter and selection unless the caller sends a state; a sort by a column
      // that is no longer there goes with the column.
      let input = next;
      if (next?.state === undefined || next?.state === null) {
        const { sort } = view.state;
        const there = sort && Array.isArray(next?.columns) && next.columns.some((c) => String(c?.key) === sort.key && c.sortable !== false);
        input = { ...next, state: { ...view.state, sort: there ? sort : null } };
      }
      view = tableView(input, opts); // wrong input throws here, before anything has changed
      current = input;
      const active = doc.activeElement;
      const key = active && target.contains(active) ? active.getAttribute('data-kd-focus') : null;
      paintAll();
      if (key !== null) [...target.querySelectorAll('[data-kd-focus]')].find((el) => el.getAttribute('data-kd-focus') === key)?.focus();
    },
    state: () => view.state,
    destroy() { ro?.disconnect(); target.removeEventListener('click', onClick); target.removeEventListener('input', onInput); target.removeEventListener('change', onChangeEvent); target.removeEventListener('focusin', onFocus); target.replaceChildren(); },
  };
}

// ---------------------------------------------------------------- example (fictional ferry network)
export const EXAMPLE_DATA_TABLE = Object.freeze({
  caption: 'Routes, summer 2026',
  columns: [
    { key: 'route', label: 'Route' },
    { key: 'punctuality', label: 'On time', format: { decimals: 1, suffix: ' %' } },
    { key: 'change', label: 'Change', format: { decimals: 1, signed: true, suffix: ' pts' }, tone: { goodWhen: 'up' } },
    { key: 'riders', label: 'Passengers', format: { decimals: 0 } },
    { key: 'vessel', label: 'Vessel class', sortable: false },
  ],
  rows: [
    { id: 'kestrel', route: 'Kestrel Sound', punctuality: 92.4, change: 3.3, riders: 184200, vessel: 'Double-ended' },
    { id: 'marrow', route: 'Marrow Point – Old Quay', punctuality: 94.8, change: 0.9, riders: 96700, vessel: 'Catamaran' },
    { id: 'tidewater', route: 'Tidewater Loop', punctuality: 88.2, change: -2.4, riders: 141900, vessel: 'Double-ended' },
    { id: 'skerries', route: 'North Skerries', punctuality: 81.5, change: -4.8, riders: 38400, vessel: 'Catamaran' },
    { id: 'gullrock', route: 'Gull Rock', punctuality: null, change: null, riders: 27500, vessel: null },
  ],
  state: { sort: { key: 'punctuality', dir: 'desc' } },
  features: { selection: true },
});
