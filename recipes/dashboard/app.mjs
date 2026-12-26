import { readCsv, summarise, measure, filterRows, distinct, periodName, writeCsv } from '../../components/kit/data/index.mjs';
import { mountLineChart, mountBarChart, mountStackedBarChart, renderSparkline, renderDeltaPill } from '../../components/kit/charts/index.mjs';
import { mountDataTable } from '../../components/kit/dashboard/index.mjs';

// Your numbers are in data.csv, everything the page says about them in data.json: columns, figures, charts. This file joins the two.
const near = (file) => fetch(new URL(file, import.meta.url)).then((r) => (r.ok ? r : Promise.reject(new Error(`${file}: ${r.status}`))));
const page = JSON.parse(await (await near('./data.json')).text()); const { rows, columns, warnings } = readCsv(await (await near(page.file)).text(), page.read);
for (const w of warnings) console.warn(`${page.file}: ${w}`);

const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const months = summarise(rows, { by: page.date, step: 'month' }).categories; const groups = distinct(rows, page.filter.column); const days = distinct(rows, page.date);
const state = { group: '', month: '' };

// ------------------------------------------------------------------ what stands on the page
const select = (label, all, values, name, key) => {
  const box = make('select', { onchange: () => { state[key] = box.value; draw(); } }, make('option', { value: '', textContent: all }), ...values.map((v) => make('option', { value: v, textContent: name(v) }))); return make('label', {}, make('span', { textContent: label }), box);
};
const figures = make('dl', { className: 'figures' }); const said = make('p', { className: 'said', role: 'status' }); const table = make('div', { className: 'table' });
const charts = page.charts.map((c) => { const place = make('div'); return { ...c, place, view: null, box: make('section', { className: c.wide ? 'chart wide' : 'chart' }, make('h2', { textContent: c.title }), place) }; });
const save = make('button', { type: 'button', textContent: 'Save these rows as CSV', onclick: () => { const a = make('a', { href: URL.createObjectURL(new Blob([writeCsv(shown(), columns.map((c) => c.name))], { type: 'text/csv' })), download: 'rows.csv' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } });
const theme = page.theme ?? 'light'; document.documentElement.dataset.theme = theme;
document.title = page.title; document.body.append(make('main', {},
  make('header', {}, make('h1', { textContent: page.title }), make('p', { textContent: page.text })),
  make('div', { className: 'filters' }, select(page.filter.column, page.filter.all, groups, String, 'group'), select(page.period.label, page.period.all, months, (m) => periodName(m), 'month'), said),
  figures, make('div', { className: 'charts' }, ...charts.map((c) => c.box)), make('section', { className: 'rows' }, table, save)));

// ------------------------------------------------------------------ the numbers
const inGroup = () => (state.group ? filterRows(rows, { [page.filter.column]: state.group }) : rows);
const shown = () => (state.month ? filterRows(inGroup(), { [page.date]: { from: state.month, to: state.month } }) : inGroup());
const ask = (f) => ({ value: f.value, how: f.how, per: f.per }); const scale = (f, v) => (v === null ? null : f.percent ? v * 100 : v);
const format = (f) => ({ decimals: f.decimals ?? 0, grouping: true, suffix: f.percent ? ' %' : f.unit ? ` ${f.unit}` : '' }); const write = (f, v) => (v === null ? '–' : `${v.toLocaleString('en', { minimumFractionDigits: f.decimals ?? 0, maximumFractionDigits: f.decimals ?? 0 })}${format(f).suffix}`);

/** One figure. A month is compared with the month before; the whole time shows its months as a small line. */
function figure(f) {
  const now = scale(f, measure(shown(), ask(f))); const line = summarise(inGroup(), { by: page.date, step: 'month', ...ask(f) }); const before = months[months.indexOf(state.month) - 1]; let beside = '';
  if (!state.month) beside = renderSparkline({ categories: line.categories.map((c) => periodName(c)), series: line.series.map((s) => ({ ...s, name: f.label, values: s.values.map((v) => scale(f, v)) })) }, { style: 'plain', theme, format: format(f), width: 96, height: 28 });
  else if (before) { const old = scale(f, line.series[0]?.values[line.categories.indexOf(before)] ?? null); const points = f.percent; const change = now === null || old === null || (!points && old === 0) ? null : points ? now - old : ((now - old) / Math.abs(old)) * 100;
    if (change !== null) beside = `${renderDeltaPill({ delta: change }, { style: 'plain', theme, title: f.label, lowerIsBetter: f.lowerIsBetter, format: { decimals: 1, suffix: points ? ' points' : ' %' } })}<small>on ${periodName(before)}</small>`; }
  const value = make('dd', {}, make('strong', { textContent: write(f, now) })); value.insertAdjacentHTML('beforeend', beside); return make('div', {}, make('dt', { textContent: f.label }), value);
}

const MOUNT = { line: mountLineChart, bar: mountBarChart, stacked: mountStackedBarChart };
function chart(c) {
  const by = c.by ?? page.date; const time = by === page.date; const s = summarise(shown(), { by, split: c.split, ...ask(c), ...(time ? { step: c.step ?? (state.month ? 'day' : 'month') } : { order: c.order ?? 'desc', limit: c.limit ?? 12 }) });
  // The days of one month stand upright, with 1 to 31 under them. Many bars of another kind lie down and choose their own height.
  const bars = c.type !== 'line'; const days = time && state.month && (c.step ?? 'day') === 'day'; const daily = days && bars; const many = bars && !daily && s.categories.length > 14; const heading = state.month ? `${c.title}, ${periodName(state.month)}` : c.title;
  const data = { categories: !time ? s.categories : daily ? s.categories.map((k) => String(Number(k.slice(8)))) : s.categories.map((k) => periodName(k)), series: s.series.map((x) => ({ name: x.name, values: x.values.map((v) => scale(c, v)) })) }; const options = { style: 'plain', theme, title: heading, format: format(c), ...(many ? {} : { height: c.height ?? 260 }), ...(daily ? { orientation: 'vertical' } : {}), ...(c.type === 'line' ? { labels: 'last' } : { labels: data.categories.length <= 14 }) };
  // A group keeps its colour when it is the only one left.
  const at = c.split === page.filter.column && state.group ? groups.indexOf(state.group) : 0; for (const night of ['', 'dark-']) { if (at > 0) c.place.style.setProperty(`--look-${night}accent`, `var(--look-${night}series-${at + 1})`); else c.place.style.removeProperty(`--look-${night}accent`); }
  if (c.view) c.view.update(data, options); else c.view = MOUNT[c.type](c.place, data, options);
}
/** A chart that refuses its numbers says so in its place; the rest of the page goes on, and no old chart stays under a new filter. */
function drawChart(c) { try { if (!c.view) c.place.replaceChildren(); chart(c); } catch (error) { c.view?.destroy(); c.view = null; c.place.replaceChildren(make('p', { className: 'refused', textContent: `This chart cannot be drawn. ${error.message}` })); console.error(error); } }

const title = (c) => ({ key: c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `c${columns.indexOf(c)}`, label: c.name, ...(c.type === 'number' ? { format: { decimals: c.decimals, suffix: c.unit === '%' ? ' %' : '' } } : {}) }); const heads = columns.map(title);
let list = null;
function draw() {
  const now = shown(); figures.replaceChildren(...page.figures.map(figure)); charts.forEach(drawChart); const known = distinct(now, page.date); const span = known.length ? `${periodName(known[0], { year: true })} to ${periodName(known.at(-1), { year: true })}` : 'nothing here';
  const gaps = columns.filter((c) => c.type === 'number').map((c) => [c.name, now.filter((r) => r[c.name] === null).length]).filter(([, n]) => n); said.textContent = `${span}, ${now.length.toLocaleString('en')} rows${gaps.length ? `; not known: ${gaps.map(([n, k]) => `${n} in ${k}`).join(', ')}` : ''}`;
  const input = { caption: page.table.title, columns: heads, rows: (page.table.newestFirst ? [...now].reverse() : now).slice(0, 5000).map((r) => Object.fromEntries(columns.map((c, i) => [heads[i].key, c.type === 'number' || r[c.name] === null ? r[c.name] : String(r[c.name])]))), state: { pageSize: 10 } };
  if (list) list.update(input); else list = mountDataTable(table, input, { contrast: 'aa', theme });
}
draw(); if (!days.length) said.textContent = `${page.file} holds no dates in "${page.date}"`;
document.documentElement.dataset.ready = '1';
