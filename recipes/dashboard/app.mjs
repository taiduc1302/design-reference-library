import { readCsv, summarise, measure, filterRows, distinct, periodName, writeCsv } from '../../components/kit/data/index.mjs';
import { mountLineChart, mountBarChart, mountStackedBarChart, renderSparkline, renderDeltaPill } from '../../components/kit/charts/index.mjs';
import { mountDataTable } from '../../components/kit/dashboard/index.mjs';
import { roundHalfAway } from '../../components/fidelity/peaches-kpi-row/rounding.mjs';

// Your numbers are in data.csv, everything the page says about them in data.json: columns, figures, charts. This file joins the two.
const near = (file) => fetch(new URL(file, import.meta.url)).then((r) => (r.ok ? r : Promise.reject(new Error(`${file}: ${r.status}`))));
const MOUNT = { line: mountLineChart, bar: mountBarChart, stacked: mountStackedBarChart }; const MOST = { line: 4, bar: 3, stacked: 6 }; // series in one chart

// ------------------------------------------------------------------ data.json: a misspelt name is told, not passed over
const page = JSON.parse(await (await near('./data.json')).text());
const only = (o, where, names) => { if (typeof o !== 'object' || o === null || Array.isArray(o)) throw new Error(`${where} must stand in braces { }`); for (const k of Object.keys(o)) if (!names.includes(k)) throw new Error(`${where ? `${where}.` : ''}${k} is not a field here; there are ${names.join(', ')}.`); };
const NUMBER = ['value', 'how', 'per', 'percent', 'decimals', 'unit'];
only(page, '', ['title', 'text', 'theme', 'file', 'read', 'date', 'filter', 'period', 'figures', 'charts', 'table']); for (const [k, names] of [['filter', ['column', 'label', 'all']], ['period', ['label', 'all']], ['table', ['title', 'newestFirst']]]) if (page[k] !== undefined) only(page[k], k, names);
for (const k of ['figures', 'charts']) if (page[k] !== undefined && !Array.isArray(page[k])) throw new Error(`${k} must be a list in brackets [ ]`);
(page.figures ??= []).forEach((f, i) => only(f, `figures[${i}]`, ['label', 'lowerIsBetter', ...NUMBER]));
(page.charts ??= []).forEach((c, i) => { only(c, `charts[${i}]`, ['type', 'title', 'split', 'by', 'step', 'order', 'limit', 'height', 'wide', ...NUMBER]); if (!Object.hasOwn(MOUNT, c.type)) throw new Error(`charts[${i}].type must be ${Object.keys(MOUNT).join(', ')}, not ${JSON.stringify(c.type)}.`); });

// ------------------------------------------------------------------ data.csv
const csv = await (await near(page.file)).text(); let read; try { read = readCsv(csv, page.read); } catch (error) { error.message = `${page.file}: ${error.message}`; throw error; }
const { rows, columns, warnings } = read; const columnOf = (name) => columns.find((c) => c.name === name);
if (columnOf(page.date)?.type !== 'date') { const why = columnOf(page.date) ? warnings.find((w) => w.startsWith(`column "${page.date}"`)) ?? `column "${page.date}" holds no dates; a day is written as 2026-10-01, and for 20261001 "read" in data.json says { "types": { ${JSON.stringify(page.date)}: "date" } }` : `there is no column "${page.date}", which data.json names as "date"; there are ${columns.map((c) => c.name).join(', ')}`; throw new Error(`${page.file}: ${why}.${/two ways/.test(why) ? ' An answer such as { "dates": "dmy" } goes into "read" in data.json.' : ''}`); }
/** The groups of a column by name, Bay 2 before Bay 10: in the file they come as it happens. */
const inOrder = (name) => { const all = distinct(rows, name); return columnOf(name)?.type === 'text' ? all.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : all; };
const pick = page.filter?.column; const groups = pick === undefined ? [] : inOrder(pick);
// Every month from the first to the last. A year such as 9999 would make thousands of them: then those that have rows.
let months; try { months = summarise(rows, { by: page.date, step: 'month' }).categories; } catch { months = [...new Set(distinct(rows, page.date).map((d) => d.slice(0, 7)))]; }
const monthly = distinct(rows, page.date).some((d) => d.length === 7); // months without days: a chosen month stays one step
const state = { group: null, month: null };

/** A month at either end of the file that lacks more days than the file usually leaves out (a weekend, a week): it is not compared with a whole month. */
const part = {}; {
  const days = [...new Set(distinct(rows, page.date).filter((d) => d.length > 7).map((d) => d.slice(0, 10)))]; const at = (d) => Date.parse(`${d}T00:00:00Z`) / 864e5; const gaps = days.slice(1).map((d, i) => at(d) - at(days[i])).sort((a, b) => a - b); const usual = gaps[Math.floor(gaps.length * 0.9)] ?? 31;
  const [first, last] = [days[0], days.at(-1)]; const length = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate(); if (first && +first.slice(8) - 1 > usual) part[first.slice(0, 7)] = `begins on ${periodName(first)}`; if (last && length(last) - +last.slice(8) > usual) part[last.slice(0, 7)] = `ends on ${periodName(last)}`;
}
/** The series of a split chart keep their places, and so their colours, whatever the filter leaves. Of more groups than the chart takes the largest stand for themselves, the rest is "Other", also a group that is called so in the file. */
function seriesOf(c) {
  const all = inOrder(c.split); const most = MOST[c.type]; if (all.length <= most) return { names: all.map(String), nameOf: (v) => v };
  const best = summarise(rows, { by: c.split, ...ask(c), order: 'desc', limit: most }).categories.slice(0, most - 1); return { names: [...all.filter((v) => best.includes(v)).map(String), 'Other'], nameOf: (v) => (v === null || best.includes(v) ? v : 'Other') };
}

// ------------------------------------------------------------------ how a number is written
const unitOf = (f) => (f.percent ? '%' : f.unit ?? (f.per || !f.value || ['count', 'distinct'].includes(f.how) ? '' : columnOf(f.value)?.unit ?? '')); const sign = (unit) => (/^[$£€¥₹₩]$/.test(unit) ? { prefix: unit } : unit ? { suffix: ` ${unit}` } : {});
/** Decimals that data.json leaves open: as many as the column has for a sum, one more for a mean or a rate, at most two. Where all numbers are below 0.1 the largest shows two digits, or it would read 0; six decimals are the most. */
function digits(f, values) {
  if ((f.decimals ?? null) !== null) return f.decimals; if (!f.value || ['count', 'distinct'].includes(f.how)) return 0;
  const most = values.reduce((a, v) => Math.max(a, Math.abs(v ?? 0)), 0); const small = most > 0 && most < 0.1 ? Math.min(6, 1 - Math.floor(Math.log10(most))) : 0; const own = f.percent && f.per ? 0 : Math.max(0, (columnOf(f.value)?.decimals ?? 0) - (f.percent ? 2 : 0));
  return f.per || ['mean', 'median'].includes(f.how) ? small || Math.min(2, own + 1) : Math.min(own, small || 2);
}
/** Whole numbers that are names: years, and columns called ID, Order No. or Account. They have no sign between the thousands: 2027, not 2,027. What has a unit or such a sign in the file, or is added up on the page, is an amount. */
const NAME = /^(?:.*[^\p{L}])?(?:id|nr|(?:post|bar)?code|zip|plz|sku|ref|account)\.?$|(?:^no\.|\p{L}[ _-]no\.?)$|^(?:\p{L}+[ _-])?(?<!per[ _-])year$|nummer$|(?:order|invoice|account|customer|client|case|ticket|serial|part|item|phone|project|contract|house|reference)[ _-]?number$/iu; const CAMEL = /\p{Ll}(?:I[dD]|N[or]|Code)$/u;
const used = (hows) => new Set([...page.figures, ...page.charts].filter((f) => hows.includes(f.per ? 'sum' : f.how ?? 'sum')).flatMap((f) => [f.value, f.per])); const [added, picked] = [used(['sum', 'mean', 'median']), used(['min', 'max'])]; const year = (v) => v === null || (v >= 1900 && v <= 2100);
const names = new Set(columns.filter((c) => c.type === 'number' && !c.unit && !c.decimals && !c.grouped && !added.has(c.name) && (NAME.test(c.name) || CAMEL.test(c.name) || (!picked.has(c.name) && rows.every((r) => year(r[c.name]))))).map((c) => c.name)); const grouping = (f) => !(names.has(f.value) && ['min', 'max'].includes(f.how));
const format = (f, values) => ({ decimals: digits(f, values), grouping: grouping(f), ...sign(unitOf(f)) }); const plain = (v, places = 0, thousands = true) => roundHalfAway(v, places).toLocaleString('en', { minimumFractionDigits: places, maximumFractionDigits: places, useGrouping: thousands });
const write = (f, v) => { if (v === null) return '–'; const { prefix = '', suffix = '' } = sign(unitOf(f)); const size = plain(Math.abs(v), digits(f, [v]), grouping(f)); return `${v < 0 && /[1-9]/.test(size) ? '−' : ''}${prefix}${size}${suffix}`; }; // what is printed as 0 has no sign
/** What a figure or a chart asks of the rows. A column that stayed text has no sum: that one says so in its place, and the rest of the page is drawn. */
const ask = (f) => { const text = ['count', 'distinct'].includes(f.how) ? undefined : [f.value, f.per].find((n) => n !== undefined && columnOf(n) && columnOf(n).type !== 'number'); if (text !== undefined) throw new Error(`the column "${text}" holds ${columnOf(text).type === 'date' ? 'dates' : 'texts'}, not only numbers`); return { value: f.value, how: f.how, per: f.per }; }; const scale = (f, v) => (v === null ? null : f.percent ? v * 100 : v);

// ------------------------------------------------------------------ what stands on the page
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside.filter((x) => x !== null)); return e; };
const select = (label, all, values, name, key) => {
  const box = make('select', { onchange: () => { state[key] = values.find((v) => box.value !== '' && String(v) === box.value) ?? null; draw(); } }, make('option', { value: '', textContent: all }), ...values.map((v) => make('option', { value: String(v), textContent: name(v) }))); return make('label', {}, make('span', { textContent: label }), box);
};
const figures = make('dl', { className: 'figures' }); const said = make('p', { className: 'said', role: 'status' }); const table = make('div', { className: 'table' });
const charts = page.charts.map((c) => { const place = make('div'); return { ...c, place, view: null, box: make('section', { className: c.wide ? 'chart wide' : 'chart' }, make('h2', { textContent: c.title }), place) }; });
const save = make('button', { type: 'button', textContent: 'Save these rows as CSV', onclick: () => { const a = make('a', { href: URL.createObjectURL(new Blob([writeCsv(shown(), columns)], { type: 'text/csv' })), download: 'rows.csv' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } });
// What the file leaves open is asked here, where the numbers are read, until "read" in data.json answers it or the file is put right.
const listed = (some) => make('ul', {}, ...some.map((w) => make('li', { textContent: w }))); const doubts = warnings.length ? make('div', { className: 'doubts', role: 'note' }, make('p', { textContent: `Please check how ${page.file.replace(/^\.\//, '')} was read:` }), listed(warnings.slice(0, 5)), warnings.length > 5 ? make('details', {}, make('summary', { textContent: `${warnings.length - 5} more` }), listed(warnings.slice(5))) : null, warnings.some((w) => /\b(?:decimal|types|dates|separator): /.test(w)) ? make('p', { textContent: 'Answers go into "read" in data.json, for example "read": { "decimal": "," }.' }) : null) : null; for (const w of warnings) console.warn(`${page.file}: ${w}`);
const theme = page.theme ?? 'light'; document.documentElement.dataset.theme = theme;
document.title = page.title; document.body.append(make('main', {},
  make('header', {}, make('h1', { textContent: page.title }), page.text ? make('p', { textContent: page.text }) : null), doubts,
  make('div', { className: 'filters' }, pick === undefined ? null : select(page.filter.label ?? pick, page.filter.all ?? 'All', groups, String, 'group'), select(page.period?.label ?? 'Time', page.period?.all ?? 'Whole time', months, (m) => periodName(m), 'month'), said),
  figures, make('div', { className: 'charts' }, ...charts.map((c) => c.box)), page.table ? make('section', { className: 'rows' }, table, save) : null));

// ------------------------------------------------------------------ the numbers
const inGroup = () => (state.group === null ? rows : filterRows(rows, { [pick]: state.group }));
const shown = () => (state.month ? filterRows(inGroup(), { [page.date]: { from: state.month, to: state.month } }) : inGroup());

/** What stands beside a number is left out when it cannot be drawn, such as a small line over more than 500 months. The number stays. */
const ornament = (draw) => { try { return draw(); } catch (error) { console.warn(error.message); return ''; } };
/** One figure. A month is compared with the month before, and what is not known in either is said; the whole time shows its months as a small line. */
function figure(f) {
  const own = shown(); const now = scale(f, measure(own, ask(f))); const before = months[months.indexOf(state.month) - 1]; const short = [state.month, before].find((m) => part[m]); let beside = '';
  if (!state.month) beside = ornament(() => { const line = summarise(inGroup(), { by: page.date, step: 'month', ...ask(f) }); const values = line.series[0].values.map((v) => scale(f, v)); return line.categories.length < 2 ? '' : renderSparkline({ categories: line.categories.map((c) => periodName(c)), series: [{ name: f.label, values }] }, { style: 'plain', theme, format: format(f, values), width: 96, height: 28 }); });
  else if (before && short) beside = `<small>not compared: ${periodName(short)} ${part[short]}</small>`;
  else if (before) { const then = filterRows(inGroup(), { [page.date]: { from: before, to: before } }); const old = scale(f, measure(then, ask(f))); const points = unitOf(f) === '%'; const change = now === null || old === null || (!points && old === 0) ? null : points ? now - old : ((now - old) / Math.abs(old)) * 100;
    const gaps = ['count', 'distinct'].includes(f.how) ? [] : [[before, then], [state.month, own]].map(([m, list]) => [m, list.filter((r) => r[f.value] === null || r[f.per] === null).length, list.length]).filter(([, k]) => k).map(([m, k, all]) => `; ${plain(k)} of ${plain(all)} values not known in ${periodName(m)}`);
    if (change !== null) beside = ornament(() => `${renderDeltaPill({ delta: change }, { style: 'plain', theme, title: f.label, lowerIsBetter: f.lowerIsBetter, format: { decimals: 1, suffix: points ? ' points' : ' %' } })}<small>on ${periodName(before)}${gaps.join('')}</small>`); }
  // A rate leaves out a row that has only one of its two numbers: the sums beside it may count that row.
  const both = f.per === undefined ? own.length : own.filter((r) => r[f.value] !== null && r[f.per] !== null).length; if (now !== null && !/ not known in /.test(beside) && own.some((r) => f.per !== undefined && (r[f.value] === null) !== (r[f.per] === null))) beside += `<small>from ${plain(both)} of ${plain(own.length)} rows</small>`;
  const value = make('dd', {}, make('strong', { textContent: write(f, now) })); value.insertAdjacentHTML('beforeend', beside); return make('div', {}, make('dt', { textContent: f.label }), value);
}

function chart(c) {
  if (c.split !== undefined && !c.names) Object.assign(c, seriesOf(c));
  const by = c.by ?? page.date; const time = by === page.date; const dated = !time && columnOf(by)?.type === 'date' && c.step !== 'none'; const alone = c.split !== undefined && c.split === pick && state.group !== null;
  // A chosen month is drawn in days, or as itself where the file has none: as a quarter or a year it would carry the name of a longer time.
  const inside = !monthly && (state.month !== null || months.length === 1); const wanted = state.month !== null && ['quarter', 'year'].includes(c.step) ? undefined : c.step; const step = wanted ?? (inside ? 'day' : state.month === null && months.length > (c.type === 'line' ? 240 : 40) ? 'year' : 'month');
  const list = c.split === undefined || alone ? shown() : shown().map((r) => (c.nameOf(r[c.split]) === r[c.split] ? r : { ...r, [c.split]: 'Other' })); // In a stack a group without rows is nothing, not a value that nobody knows: the total is whole. A row without its number is one, and its bar is marked.
  const parts = c.type === 'stacked' && c.per === undefined && ['sum', 'count', undefined].includes(c.how);
  const s = summarise(list, { by, split: c.split, ...ask(c), ...(parts ? { absent: 0 } : {}), ...(time ? { step } : dated ? { step: c.step } : { step: c.step === 'none' ? 'none' : undefined, order: c.order ?? 'desc', limit: c.limit ?? 12 }) });
  const series = c.split === undefined || alone ? s.series : c.names.map((name) => s.series.find((x) => x.name === name) ?? { name, values: s.categories.map((_, i) => (parts && s.series.some((x) => x.values[i] !== null) ? 0 : null)) }); // a group that is not in the result has no rows here
  const bar = (i) => series.some((x) => x.values[i] !== null); const lost = (i) => bar(i) && Boolean(s.missingIn?.[i]); const torn = s.categories.some((_, i) => bar(i) && !lost(i) && series.some((x) => x.values[i] === null)); // two reasons for an asterisk: the file lacks a value, or a mean has no rows of a group
  // The days of one month stand upright, with 1 to 31 under them. Many bars of another kind lie down and choose their own height, also bars side by side for several groups.
  const bars = c.type !== 'line'; const days = time && inside && step === 'day'; const daily = days && bars; const many = bars && !daily && (s.categories.length > 14 || (c.type === 'bar' && s.categories.length * series.length > 17)); const heading = state.month ? `${c.title}, ${periodName(state.month)}` : c.title;
  const data = { categories: !time && !dated ? s.categories : daily ? s.categories.map((k) => String(Number(k.slice(8)))) : s.categories.map((k) => periodName(k)), series: series.map((x) => ({ name: x.name, values: x.values.map((v) => scale(c, v)) })) }; const options = { style: 'plain', theme, title: heading, format: format(c, data.series.flatMap((x) => x.values)), ...(many ? {} : { height: c.height ?? 260 }), ...(daily ? { orientation: 'vertical' } : {}), ...(c.type === 'line' ? { labels: 'last' } : { labels: data.categories.length <= 14 }), ...(c.type === 'stacked' && s.categories.some((_, i) => lost(i)) ? { incomplete: data.categories.filter((_, i) => lost(i)), words: { incomplete: `* ${torn ? 'a part is missing or ' : ''}a value is not known` } } : {}) };
  // A group keeps its colour when it is the only one left.
  const at = alone ? c.names.indexOf(String(c.nameOf(state.group))) : 0; for (const night of ['', 'dark-']) for (const [own, other] of [['accent', 'series'], ['on-accent', 'on-series']]) { if (at > 0) c.place.style.setProperty(`--look-${night}${own}`, `var(--look-${night}${other}-${at + 1})`); else c.place.style.removeProperty(`--look-${night}${own}`); }
  if (c.view) c.view.update(data, options); else c.view = MOUNT[c.type](c.place, data, options);
}
/** A chart that refuses its numbers says so in its place; the rest of the page goes on, and no old chart stays under a new filter. */
function drawChart(c) { try { if (!c.view) c.place.replaceChildren(); chart(c); } catch (error) { c.view?.destroy(); c.view = null; c.place.replaceChildren(make('p', { className: 'refused', textContent: `This chart cannot be drawn. ${error.message}` })); console.error(error); } }

/** The same for a figure. */
function drawFigure(f) { try { return figure(f); } catch (error) { console.error(error); return make('div', {}, make('dt', { textContent: f.label }), make('dd', {}, make('strong', { textContent: '–' }), make('small', { textContent: `cannot be worked out: ${error.message}` }))); } }

/** Under the filters: the group, the time and the rows that are shown, and what is in no number or in no chart. On paper this line is all that is left of the filters. */
function status(now) {
  const known = distinct(now, page.date); const ends = [known[0], known.at(-1)].map((k) => k && periodName(k, { year: true })); const days = !known.length ? 'nothing here' : ends[0] === ends[1] ? ends[0] : ends.join(' to '); const without = (name) => now.filter((r) => r[name] === null).length;
  const numbers = [...new Set([...page.figures, ...page.charts].flatMap((f) => [f.value, f.per]).filter((n) => columnOf(n)?.type === 'number'))].map((n) => [n, without(n)]).filter(([, k]) => k); const places = [...new Set([page.date, pick, ...page.charts.flatMap((c) => [c.by, c.split])].filter((n) => n !== undefined))].map((n) => [n, without(n)]).filter(([, k]) => k);
  const short = Object.keys(part).filter((m) => state.month === null || state.month === m).map((m) => `${periodName(m)} ${part[m]}`);
  return [...(state.group === null ? [] : [`${page.filter.label ?? pick}: ${state.group}`]), `${days}, ${plain(now.length)} rows`, ...(short.length ? [short.join(', ')] : []), ...(numbers.length ? [`not known: ${numbers.map(([n, k]) => `${n} in ${plain(k)}`).join(', ')}`] : []), ...(places.length ? [`${places.map(([n, k]) => `${plain(k)} without ${n}`).join(', ')}: in the figures, not in every chart`] : [])].join('; ');
}

// ------------------------------------------------------------------ the rows; the table takes 5,000 of them and 24 columns, the CSV file takes all
const tiny = (c) => !c.unit && c.decimals > 6 && rows.every((r) => Math.abs(r[c.name]) < 0.001); // 1.5e-8 is written so: six decimals would show 0
const heads = columns.slice(0, 24).map((c, i) => ({ key: `c${i}`, label: c.name, ...(c.type !== 'number' ? {} : tiny(c) ? { align: 'end' } : { format: { decimals: Math.min(6, c.decimals), ...(names.has(c.name) ? { group: false } : {}), ...sign(c.unit) } }) })); let list = null;
function rowsOf(now) {
  const newest = (a, b) => { const [x, y] = [a[page.date] ?? '', b[page.date] ?? '']; return x === y ? 0 : x < y ? 1 : -1; }; const few = [now.length > 5000 ? `the first 5,000 of ${plain(now.length)} rows` : '', columns.length > 24 ? `the first 24 of ${columns.length} columns` : ''].filter(Boolean).join(', ');
  return { caption: `${page.table.title}${few ? ` (${few}; the CSV file has all)` : ''}`, columns: heads, rows: (page.table.newestFirst ? [...now].sort(newest) : now).slice(0, 5000).map((r) => Object.fromEntries(heads.map((h, i) => { const v = r[h.label]; return [h.key, columns[i].type === 'number' || v === null ? v : String(v)]; }))), state: { pageSize: 10 } };
}
function draw() {
  const now = shown(); figures.replaceChildren(...page.figures.map(drawFigure)); charts.forEach(drawChart); said.textContent = status(now);
  if (page.table) { const input = rowsOf(now); if (list) list.update(input); else list = mountDataTable(table, input, { contrast: 'aa', theme }); }
}
draw(); document.documentElement.dataset.ready = '1';
