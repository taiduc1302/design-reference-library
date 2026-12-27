import { readCsv, writeCsv } from '../../components/kit/data/index.mjs';
import { renderIcon } from '../../components/kit/icons/index.mjs';
import { openDialog } from '../../components/kit/overlays/index.mjs';
import { STATES, addDays, addMonths, checkSender, isDay, isMonth, itemsOf, keyOf, lastDay, missingOf, monthsFrom, stepsOf, todayOf } from './due.mjs';

// Who sends what and when, and every word of the page, is in data.json; what has come is in data.csv; the rules of the states are in due.mjs. This file joins them.
const near = (file) => fetch(new URL(file, import.meta.url)).then((r) => (r.ok ? r : Promise.reject(new Error(`${file}: ${r.status}`))));
const SIGN = { late: 'triangle-alert', due: 'bell', arrived: 'mail', expected: 'clock', processed: 'check', none: 'minus' }; const STEP = { ask: 'late', process: 'arrived', grace: 'due', due: 'expected' };
const ROWS = 50; const FEW = { missing: 6, dates: 6, steps: 4, day: 3 }; // what stands open at first; the rest is one press away

// ------------------------------------------------------------------ data.json: a misspelt name is told, not passed over
const page = JSON.parse(await (await near('./data.json')).text());
const bad = (message) => { throw new Error(message); }; const plain = (o) => typeof o === 'object' && o !== null && !Array.isArray(o); const show = (v) => JSON.stringify(v) ?? 'nothing'; const isText = (v) => typeof v === 'string' && v.trim() !== '';
const only = (o, where, names) => { if (!plain(o)) bad(`${where || 'data.json'} must stand in braces { }`); for (const k of Object.keys(o)) if (!names.includes(k)) bad(`${where ? `${where}.` : ''}${k} is not a field here; there are ${names.join(', ')}.`); };
const oneOf = (k, list) => { if (page[k] !== undefined && !list.includes(page[k])) bad(`${k} must be ${list.map(show).join(' or ')}, not ${show(page[k])}.`); };
only(page, '', ['title', 'text', 'lang', 'dir', 'theme', 'today', 'months', 'weekStart', 'ahead', 'file', 'read', 'columns', 'senders', 'words']); for (const k of ['title', 'file']) if (!isText(page[k])) bad(`${k} must be a text, not ${show(page[k])}.`);
oneOf('dir', ['ltr', 'rtl']); oneOf('theme', ['light', 'dark', 'auto']); oneOf('weekStart', ['monday', 'sunday', 'saturday']); if (page.read !== undefined && !plain(page.read)) bad('read must stand in braces { }');
only(page.columns, 'columns', ['sender', 'month', 'arrived', 'processed']); for (const k of ['sender', 'month', 'arrived', 'processed']) if (!isText(page.columns[k])) bad(`columns.${k} must name a column of ${page.file}.`);
only(page.months, 'months', ['first', 'back', 'count']); const { first, back, count } = page.months; if ((first === undefined) === (back === undefined)) bad('months needs either "first", such as "2026-07", or "back", the number of months before the present one.');
if (first !== undefined && !isMonth(first)) bad(`months.first must be a month such as "2026-07", not ${show(first)}.`); if (back !== undefined && !(Number.isInteger(back) && back >= 0 && back <= 36)) bad(`months.back must be a whole number from 0 to 36, not ${show(back)}.`); if (!(Number.isInteger(count) && count >= 1 && count <= 36)) bad(`months.count must be a whole number from 1 to 36, not ${show(count)}.`);
const ahead = page.ahead ?? 30; if (!(Number.isInteger(ahead) && ahead >= 0 && ahead <= 366)) bad(`ahead must be a whole number of days from 0 to 366, not ${show(ahead)}.`); todayOf(page.today);
if (!Array.isArray(page.senders)) bad('senders must be a list in brackets [ ]'); const { senders } = page; const byName = new Map();
senders.forEach((s, i) => { const at = `senders[${i}]`; only(s, at, ['name', 'kind', 'document', 'rhythm', 'grace', 'from', 'until']); if (!isText(s.name)) bad(`${at}.name must be a text, not ${show(s.name)}.`); s.name = s.name.trim(); if (byName.has(s.name)) bad(`${at}.name: "${s.name}" is there twice. Two documents of one sender need two names.`); for (const k of ['kind', 'document']) if (s[k] !== undefined && !isText(s[k])) bad(`${at}.${k} must be a text, not ${show(s[k])}.`); byName.set(s.name, checkSender(s, at)); });

/** Every word of the page and what may stand in braces in it. Beside {n} a word may have a form for each number: { "one": …, "other": … }. */
const STATE = Object.fromEntries(STATES.map((s) => [s, ''])); const WORDS = {
  states: STATE, rules: STATE, late: 'n', due: 'n', onlyDue: 'n', allHere: '', scope: 'day from to', fixed: 'day clock', outside: 'day', ago: 'n day', dueToday: '', grace: 'day', more: 'n', saveMissing: '', legend: '', nothingApproved: '',
  sender: '', allSenders: '', state: '', allStates: '', showAll: '', shown: 'n all', with: 'state', unknown: 'what', nobody: '', empty: '', table: '', keys: '', moreSenders: 'n', month: '', earlier: '', later: '', wasDue: '', quietMonth: '', steps: '', until: 'day', noSteps: 'day', today: '',
  step: { ask: '', process: '', grace: '', due: '', end: '' }, facts: { document: '', rule: '', due: '', grace: '', arrived: '', processed: '', agreement: '' }, rhythm: { monthDay: 'day', monthLast: '', quarterDay: 'months day', quarterLast: 'months', yearDay: 'date', yearLast: 'months', once: 'date' }, agreement: { from: 'from', until: 'until', both: 'from until' },
  unknownDay: '', note: '', noteAbout: '', wrongDay: 'day', keep: '', close: '', yours: '', kept: 'sender month', notKept: '', notes: 'n', saveNotes: '', check: 'file', strange: 'sender', blank: 'n', twice: 'sender month', future: 'sender month day', backwards: 'sender month', furtherDoubts: 'n', csv: { sender: '', kind: '', document: '', month: '', due: '', state: '', days: '' },
};
const FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'];
(function check(given, wanted, where) {
  only(given, where, Object.keys(wanted)); for (const [k, holes] of Object.entries(wanted)) {
    const at = `${where}.${k}`; const word = given[k]; if (typeof holes !== 'string') { check(word, holes, at); continue; } const known = holes.split(' ').filter(Boolean); const forms = known.includes('n') && plain(word); if (forms) { only(word, at, FORMS); if (word.other === undefined) bad(`${at} needs the form "other".`); }
    for (const [form, text] of forms ? Object.entries(word) : [['', word]]) { const here = form ? `${at}.${form}` : at; if (!isText(text)) bad(`${here} must be a text, not ${show(text)}.`); for (const [, hole] of text.matchAll(/\{(.*?)\}/g)) if (!known.includes(hole)) bad(`${here}: {${hole}} means nothing here; ${known.length ? `there are ${known.map((h) => `{${h}}`).join(', ')}` : 'this text takes no braces'}.`); }
  }
}(page.words, WORDS, 'words')); const { words } = page;

// ------------------------------------------------------------------ how a word, a number and a day are written
const lang = page.lang ?? 'en'; try { Intl.getCanonicalLocales(lang); } catch { bad(`lang must be a language such as "en" or "pt-BR", not ${show(lang)}.`); } const root = document.documentElement; Object.assign(root, { lang, dir: page.dir ?? 'ltr' }); const rtl = page.dir === 'rtl'; const theme = page.theme ?? 'light'; root.dataset.theme = theme;
const plural = new Intl.PluralRules(lang); const number = new Intl.NumberFormat(lang); const wrap = (v) => (rtl ? `\u2068${v}\u2069` : v); // a name in letters of the other direction keeps its place in the sentence
const say = (word, values = {}) => (typeof word === 'string' ? word : word[plural.select(values.n)] ?? word.other).replace(/\{(\w+)\}/g, (_, k) => (typeof values[k] === 'number' ? number.format(values[k]) : wrap(values[k])));
const written = (options) => { const f = new Intl.DateTimeFormat(lang, { calendar: 'gregory', timeZone: 'UTC', ...options }); return (day) => f.format(new Date(`${day.length === 7 ? `${day}-01` : day}T00:00:00Z`)); };
const long = written({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); const short = written({ day: 'numeric', month: 'short' }); const monthLong = written({ month: 'long', year: 'numeric' }); const monthName = written({ month: 'short' }); const yearName = written({ year: 'numeric' }); const weekday = written({ weekday: 'short' });
function rhythmOf({ rhythm: { every, day, month, date } }) {
  if (every === 'once') return say(words.rhythm.once, { date: long(date) }); const last = day === 'last'; const at = (m) => `2028-${String(m).padStart(2, '0')}`; if (every === 'month') return say(words.rhythm[last ? 'monthLast' : 'monthDay'], { day });
  if (every === 'quarter') return say(words.rhythm[last ? 'quarterLast' : 'quarterDay'], { day, months: [0, 3, 6, 9].map((m) => monthName(at(month + m))).join(', ') });
  return last ? say(words.rhythm.yearLast, { months: written({ month: 'long' })(at(month)) }) : say(words.rhythm.yearDay, { date: short(`${at(month)}-${String(Math.min(day, lastDay(at(month)))).padStart(2, '0')}`) });
}

// ------------------------------------------------------------------ data.csv, and the notes of the reader, which fill only what it leaves open
const names = page.columns; const csv = await (await near(page.file)).text(); let read; try { read = readCsv(csv, { ...page.read, types: { [names.sender]: 'text', ...page.read?.types } }); } catch (error) { error.message = `${page.file}: ${error.message}`; throw error; }
for (const k of ['sender', 'month', 'arrived', 'processed']) {
  const column = read.columns.find((c) => c.name === names[k]); if (!column) bad(`${page.file}: there is no column "${names[k]}", which data.json names as columns.${k}; there are ${read.columns.map((c) => c.name).join(', ')}`); if (k === 'sender' || column.type === 'date') continue;
  const why = read.warnings.find((w) => w.startsWith(`column "${names[k]}"`)); if (column.missing < read.rows.length) bad(`${page.file}: ${why ?? `column "${names[k]}" holds no dates`}.${/two ways/.test(why) ? ' An answer such as { "dates": "dmy" } goes into "read" in data.json.' : ''}`);
}
const doubts = read.warnings.filter((w) => !/^column ".*" is empty$/.test(w)); const file = new Map(); const rowAt = new Map(); {
  const strange = new Set(); let blank = 0; for (const row of read.rows) {
    const [sender, month, arrived, processed] = [['sender'], ['month', 7], ['arrived', 10], ['processed', 10]].map(([k, length]) => row[names[k]]?.slice(0, length) ?? null); // a time of day is left out
    if (sender === null || month === null) { blank += 1; continue; }
    for (const [k, v] of [['arrived', arrived], ['processed', processed]]) if (v !== null && !isDay(v)) bad(`${page.file}: column "${names[k]}" of "${sender}", ${month}: ${show(v)} is a month, not a day.`);
    if (!byName.has(sender)) { strange.add(sender); continue; } const at = keyOf(sender, month); const said = { sender, month: monthLong(month) }; if (file.has(at)) doubts.push(say(words.twice, said)); if (arrived && processed && processed < arrived) doubts.push(say(words.backwards, said)); file.set(at, { arrived, processed }); rowAt.set(at, row);
  }
  for (const sender of strange) doubts.push(say(words.strange, { sender })); if (blank) doubts.push(say(words.blank, { n: blank }));
}
const PLACE = `document-calendar ${location.pathname}`; const good = (v) => (isDay(v) ? v : null);
/** The notes are read anew each time: the page may be open twice. */
function notesOf() { try { const kept = JSON.parse(localStorage.getItem(PLACE) ?? '{}'); return new Map(plain(kept) ? Object.entries(kept).filter(([, v]) => plain(v)).map(([k, v]) => [k, { arrived: good(v.arrived), processed: good(v.processed) }]) : []); } catch { return new Map(); } }
function keepNote(key, note) { const notes = notesOf(); if (note.arrived || note.processed) notes.set(key, note); else notes.delete(key); try { localStorage.setItem(PLACE, JSON.stringify(Object.fromEntries(notes))); return true; } catch { return false; } }
function recordsOf() {
  const records = new Map(file); for (const [key, note] of notesOf()) { const own = file.get(key) ?? { arrived: null, processed: null }; const both = { arrived: own.arrived ?? note.arrived, processed: own.processed ?? note.processed }; if (byName.has(key.split('\n')[0]) && (both.arrived !== own.arrived || both.processed !== own.processed)) records.set(key, { ...both, own: true }); }
  return records;
}

// ------------------------------------------------------------------ what is chosen; it stands in the address behind #, which no server gets to see
const state = { sender: null, state: null, month: null, all: false, cell: null }; let unknown = ''; let months; let today; let told = '';
function fromAddress() {
  const asked = new URLSearchParams(location.hash.slice(1)); const take = (k, fits) => { const v = asked.get(k); if (v === null || fits(v)) return v; unknown = v; return null; }; unknown = '';
  state.sender = take('sender', (v) => byName.has(v)); state.state = take('state', (v) => STATES.includes(v)); state.month = take('month', (v) => months.includes(v));
}
function toAddress() { const q = new URLSearchParams(); for (const k of ['sender', 'state', 'month']) if (state[k] !== null) q.set(k, state[k]); history.replaceState(null, '', q.size ? `#${q}` : location.pathname + location.search); }
const choose = (change) => { Object.assign(state, change); unknown = ''; told = ''; toAddress(); draw(); };

// ------------------------------------------------------------------ the parts of the page
const make = (tag, props = {}, ...inside) => { const { data = {}, aria = {}, ...own } = props; const e = Object.assign(document.createElement(tag), own); Object.assign(e.dataset, data); for (const [k, v] of Object.entries(aria)) e.setAttribute(k === 'role' ? k : `aria-${k}`, v); e.append(...inside.filter((x) => x !== null && x !== '')); return e; };
const drawn = {}; const icon = (name) => { if (!drawn[name]) { const t = document.createElement('template'); t.innerHTML = renderIcon(name, { size: '1em' }); drawn[name] = t.content.firstChild; } return drawn[name].cloneNode(true); }; const bdi = (text) => make('bdi', { textContent: text }); const papers = (sender, month) => (sender.document || month ? make('span', { className: 'small' }, sender.document ? bdi(sender.document) : null, sender.document && month ? ', ' : null, month ? monthLong(month) : null) : null);
const sign = (what, word = words.states[what]) => make('span', { className: `sign ${what}` }, icon(SIGN[what] ?? 'flag'), make('span', { textContent: word }));
const save = (name, rows, columns) => { const a = make('a', { href: URL.createObjectURL(new Blob([writeCsv(rows, columns)], { type: 'text/csv' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
/** The name of a sender that opens its month. */
const opener = (item) => make('button', { type: 'button', className: 'name', data: { item: keyOf(item.sender.name, item.month) }, onclick: (e) => open(item, e.currentTarget) }, bdi(item.sender.name));
/** The first of a list, and the rest behind one press. */
const cut = (list, most, draws) => (list.length <= most + 1 ? [draws(list)] : [draws(list.slice(0, most)), make('details', {}, make('summary', { textContent: say(words.more, { n: list.length - most }) }), draws(list.slice(most)))]);
const select = (label, all, options, key) => make('label', {}, make('span', { textContent: label }), make('select', { data: { key }, onchange: (e) => choose({ [key]: e.target.value || null, all: false }) }, make('option', { value: '', textContent: all }), ...options));
const option = (value, text) => make('option', { value, textContent: text });
const kinds = [...new Set(senders.map((s) => s.kind))]; const choices = kinds.flatMap((kind) => { const own = senders.filter((s) => s.kind === kind).map((s) => option(s.name, s.name)); return kind === undefined ? own : [make('optgroup', { label: kind }, ...own)]; });

const head = make('header', {}, make('h1', { textContent: page.title }), page.text ? make('p', { textContent: page.text }) : null, make('p', { className: 'fixed' }));
const place = (name, props) => make('section', { className: name, data: { place: name }, ...props }); const now = place('now'); const legend = place('legend'); const table = place('table'); const days = place('days'); const steps = place('steps'); const notes = make('div', { className: 'notes' });
const said = make('p', { className: 'said', aria: { role: 'status' } }); const reset = make('button', { type: 'button', textContent: words.showAll, onclick: () => { choose({ sender: null, state: null, all: false }); filters.querySelector('select').focus(); } });
const filters = make('div', { className: 'filters' }, select(words.sender, words.allSenders, choices, 'sender'), select(words.state, words.allStates, STATES.map((s) => option(s, words.states[s])), 'state'), reset, said); const doubtful = make('div', { className: 'doubts', hidden: true, aria: { role: 'note' } });

/** Right now: whatever the filters say, what is late and what is due stands here. */
function drawNow(items) {
  const missing = missingOf(items); const late = missing.filter((i) => i.state === 'late').length; const due = missing.length - late; const title = make('h2', { tabIndex: -1, textContent: !missing.length ? words.allHere : !late ? say(words.onlyDue, { n: due }) : [say(words.late, { n: late }), due ? say(words.due, { n: due }) : ''].filter(Boolean).join(' ') });
  const when = (i) => [i.days ? say(words.ago, { n: i.days, day: long(i.due) }) : words.dueToday, i.state === 'due' && i.last > i.due ? say(words.grace, { day: long(i.last) }) : ''].filter(Boolean).join(', ');
  const list = (some) => make('ul', {}, ...some.map((i) => make('li', {}, sign(i.state), opener(i), papers(i.sender) ?? make('span'), make('span', { className: 'when', textContent: when(i) })))); now.classList.toggle('late', late > 0);
  const button = make('button', { type: 'button', textContent: words.saveMissing, onclick: () => save('missing.csv', missing.map((i) => ({ sender: i.sender.name, kind: i.sender.kind ?? '', document: i.sender.document ?? '', month: i.month, due: i.due, state: words.states[i.state], days: i.days })).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [words.csv[k], v])))) });
  now.replaceChildren(title, make('p', { className: 'small', textContent: say(words.scope, { day: long(today), from: monthLong(months[0]), to: monthLong(months.at(-1)) }) }), ...(missing.length ? [...cut(missing, FEW.missing, list), button] : []));
}
function drawLegend(items) {
  const often = (s) => items.filter((i) => i.state === s).length;
  legend.replaceChildren(make('h2', { textContent: words.legend }), make('dl', {}, ...STATES.map((s) => make('div', {}, make('dt', {}, sign(s)), make('dd', {}, s === 'none' ? null : make('strong', { textContent: number.format(often(s)) }), make('span', { textContent: words.rules[s] }))))), make('p', { className: 'small', textContent: words.nothingApproved }));
}

/** One row for a sender, one column for a month. One stop for Tab; the arrow keys go on from there. */
function drawTable(items, records) {
  const rows = []; for (let i = 0; i < items.length; i += months.length) rows.push(items.slice(i, i + months.length)); const shown = state.all ? rows : rows.slice(0, ROWS); const present = today.slice(0, 7); const keys = new Set(shown.flat().map((i) => keyOf(i.sender.name, i.month)));
  if (!rows.length) { table.replaceChildren(make('h2', { textContent: words.table }), make('p', { textContent: words.nobody })); return; } if (!keys.has(state.cell)) state.cell = keyOf(rows[0][0].sender.name, months.includes(present) ? present : months[0]);
  const cell = (i) => {
    const key = keyOf(i.sender.name, i.month); const day = i.state === 'processed' || i.state === 'arrived' ? i.arrived ?? i.processed : i.due;
    return make('td', { aria: { role: 'gridcell' } }, make('button', { type: 'button', className: `cell ${i.state}`, tabIndex: key === state.cell ? 0 : -1, data: { item: key }, onclick: (e) => open(i, e.currentTarget) }, sign(i.state), day ? make('span', { className: 'small' }, short(day), records.get(key)?.own ? make('span', { className: 'own' }, icon('pencil'), make('span', { className: 'unseen', textContent: words.yours })) : null) : null));
  };
  const grid = make('table', { aria: { role: 'grid', describedby: 'keys', labelledby: 'table-title' }, onkeydown: walk, onfocusin: (e) => { const to = e.target.closest('[data-item]'); if (!to || to.tabIndex === 0) return; grid.querySelector('[data-item][tabindex="0"]').tabIndex = -1; to.tabIndex = 0; state.cell = to.dataset.item; } },
    make('thead', {}, make('tr', { aria: { role: 'row' } }, make('th', { scope: 'col', textContent: words.sender, aria: { role: 'columnheader' } }), ...months.map((m) => make('th', { scope: 'col', className: m === present ? 'present' : '', aria: { role: 'columnheader', ...(m === present ? { current: 'date' } : {}) } }, make('span', { textContent: monthName(m) }), ' ', make('small', { textContent: yearName(m) }))))),
    make('tbody', {}, ...shown.map((row) => make('tr', { aria: { role: 'row' } }, make('th', { scope: 'row', aria: { role: 'rowheader' } }, bdi(row[0].sender.name), [row[0].sender.kind, row[0].sender.document].some(Boolean) ? make('span', { className: 'small', textContent: [row[0].sender.kind, row[0].sender.document].filter(Boolean).join(', ') }) : null), ...row.map(cell)))));
  const was = table.querySelector('.wide')?.scrollLeft; const box = make('div', { className: shown.length > 14 ? 'wide long' : 'wide' }, grid); const rest = rows.length - shown.length;
  table.replaceChildren(make('h2', { id: 'table-title', textContent: words.table }), make('p', { id: 'keys', className: 'small', textContent: words.keys }), box, ...(rest ? [make('button', { type: 'button', textContent: say(words.moreSenders, { n: rest }), onclick: () => { state.all = true; const next = keyOf(rows[ROWS][0].sender.name, months[0]); draw(); focusOn('table', next); } })] : []));
  if (was !== undefined) box.scrollLeft = was; else { const here = grid.querySelector('.present'); if (here) { const [a, b, c] = [here, box, grid.querySelector('th')].map((e) => e.getBoundingClientRect()); if (rtl ? a.left < b.left : a.right > b.right) box.scrollLeft += rtl ? a.right - c.left : a.left - c.right; } } // narrow: the present month is in sight
}
function walk(event) {
  const cell = event.target.closest('[data-item]'); if (!cell || event.altKey || event.metaKey) return; const row = cell.closest('tr'); const across = [...row.querySelectorAll('[data-item]')]; const down = [...row.parentElement.rows]; let [x, y] = [across.indexOf(cell), down.indexOf(row)]; const far = event.ctrlKey; const forth = rtl ? 'ArrowLeft' : 'ArrowRight';
  if (event.key === 'ArrowUp') y = far ? 0 : y - 1; else if (event.key === 'ArrowDown') y = far ? down.length - 1 : y + 1; else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { const on = event.key === forth; x = far ? (on ? across.length - 1 : 0) : x + (on ? 1 : -1); } else if (event.key === 'Home') { x = 0; if (far) y = 0; } else if (event.key === 'End') { x = across.length - 1; if (far) y = down.length - 1; } else return;
  event.preventDefault(); down[Math.max(0, Math.min(down.length - 1, y))].querySelectorAll('[data-item]')[Math.max(0, Math.min(across.length - 1, x))].focus();
}

/** One month as a calendar; on a narrow window only the days on which something happens, one below the other. */
function drawDays(items) {
  const present = today.slice(0, 7); const month = state.month ?? (months.includes(present) ? present : present < months[0] ? months[0] : months.at(-1)); const at = months.indexOf(month); const on = new Map(); const add = (day, what, item) => { if (day?.startsWith(month)) on.set(day, [...(on.get(day) ?? []), { what, item }]); };
  for (const i of items) { const here = i.arrived ?? i.processed; if (here) add(here, 'arrived', i); if (i.due !== here) add(i.due, here ? 'was' : i.state, i); } const order = [...STATES, 'was']; const start = { monday: 1, sunday: 0, saturday: 6 }[page.weekStart ?? 'monday']; const week = (day) => (new Date(`${day}T00:00:00Z`).getUTCDay() - start + 7) % 7;
  const go = (word, to, name) => make('button', { type: 'button', disabled: !months[to], data: { go: name }, onclick: () => { choose({ month: months[to] }); const same = days.querySelector(`[data-go=${name}]`); (same.disabled ? days.querySelector('[data-go]:not(:disabled)') : same)?.focus(); } }, icon((name === 'earlier') === rtl ? 'chevron-right' : 'chevron-left'), make('span', { textContent: word }));
  const entry = ({ what, item }) => make('li', {}, what === 'was' ? make('span', { className: 'sign was' }, icon('calendar'), make('span', { textContent: words.wasDue })) : sign(what), bdi(item.sender.name)); const list = (some) => make('ul', {}, ...some.map(entry)); const all = monthDays(month);
  const day = (d, i) => { const what = (on.get(d) ?? []).sort((a, b) => order.indexOf(a.what) - order.indexOf(b.what)); const e = make('li', { className: what.length ? 'day' : 'day free', aria: { ...(d === today ? { current: 'date' } : {}), ...(what.length ? {} : { hidden: 'true' }) } }, make('p', {}, make('span', { className: 'weekday', textContent: weekday(d) }), ' ', make('strong', { textContent: number.format(Number(d.slice(8))) }), d === today ? make('bdi', { className: 'today', textContent: words.today }) : null), ...(what.length ? cut(what, FEW.day, list) : [])); if (!i) e.style.gridColumnStart = week(d) + 1; return e; };
  days.replaceChildren(make('div', { className: 'bar' }, make('h2', {}, `${words.month}: `, make('span', { textContent: monthLong(month) })), make('div', {}, go(words.earlier, at - 1, 'earlier'), go(words.later, at + 1, 'later'))), ...(on.size ? [] : [make('p', { className: 'small', textContent: words.quietMonth })]),
    make('div', { className: 'weekdays', aria: { hidden: 'true' } }, ...Array.from({ length: 7 }, (_, i) => make('span', { textContent: weekday(addDays('2027-02-28', start + i)) }))), make('ol', {}, ...all.map(day)));
}
const monthDays = (month) => Array.from({ length: lastDay(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);

function drawSteps(items, those, end) {
  const list = stepsOf(items, those, today, end); const step = (s) => make('li', {}, sign(STEP[s.what] ?? s.what, words.step[s.what]), s.item ? opener(s.item) : make('strong', {}, bdi(s.sender.name)), papers(s.sender, s.item?.month));
  const some = (part) => make('ul', {}, ...part.map(step)); const dates = new Map(); for (const s of list) dates.set(s.day, [...(dates.get(s.day) ?? []), s]);
  const groups = (part) => make('ol', {}, ...part.map(([d, all]) => make('li', {}, make('h3', { textContent: d === today ? words.today : long(d) }), ...cut(all, FEW.steps, some))));
  steps.replaceChildren(make('h2', { textContent: words.steps }), make('p', { className: 'small', textContent: say(list.length ? words.until : words.noSteps, { day: long(end) }) }), ...(list.length ? cut([...dates], FEW.dates, groups) : []));
}
function drawNotes(records) {
  const own = [...records].filter(([, r]) => r.own); const all = () => { const rows = read.rows.map((r) => { const key = [...rowAt].find(([, row]) => row === r)?.[0]; const rec = key && records.get(key); return rec?.own ? { ...r, [names.arrived]: rec.arrived, [names.processed]: rec.processed } : r; }); for (const [key, rec] of own) if (!rowAt.has(key)) { const [sender, month] = key.split('\n'); rows.push({ ...Object.fromEntries(read.columns.map((c) => [c.name, null])), [names.sender]: sender, [names.month]: month, [names.arrived]: rec.arrived, [names.processed]: rec.processed }); } return rows; };
  notes.replaceChildren(...(own.length ? [make('p', { textContent: say(words.notes, { n: own.length }) }), make('button', { type: 'button', textContent: words.saveNotes, onclick: () => save(page.file.split('/').at(-1), all(), read.columns) })] : [])); notes.hidden = !own.length;
}
/** What the file leaves open or says strangely is asked here, until the file is put right. */
function drawDoubts() {
  const list = [...doubts]; if (senders.length && !months.includes(today.slice(0, 7))) list.unshift(say(words.outside, { day: long(today) })); for (const [key, r] of file) for (const day of [r.arrived, r.processed]) if (day > today) { const [sender, month] = key.split('\n'); list.push(say(words.future, { sender, month: monthLong(month), day: long(day) })); }
  doubtful.hidden = !list.length; doubtful.replaceChildren(make('p', { textContent: say(words.check, { file: page.file.replace(/^\.\//, '') }) }), make('ul', {}, ...list.slice(0, 5).map((w) => make('li', { textContent: w })), list.length > 5 ? make('li', { textContent: say(words.furtherDoubts, { n: list.length - 5 }) }) : null)); return list;
}

// ------------------------------------------------------------------ one month of one sender, with the note of the reader
async function open(item, from) {
  const key = keyOf(item.sender.name, item.month); const where = from.closest('[data-place]').dataset.place; const own = file.get(key) ?? { arrived: null, processed: null }; const note = notesOf().get(key) ?? {}; const { sender } = item; const fact = (name, value) => (value ? [make('dt', { textContent: words.facts[name] }), make('dd', {}, value)] : []);
  const agreed = [sender.from && 'from', sender.until && 'until'].filter(Boolean); const day = (v, k) => (v ? `${long(v)}${own[k] ? '' : ` (${words.yours})`}` : words.unknownDay);
  const facts = make('dl', { className: 'facts' }, ...fact('document', sender.document && bdi(sender.document)), ...fact('rule', rhythmOf(sender)), ...(item.due ? [...fact('due', long(item.due)), ...fact('grace', long(item.last))] : []), ...(item.state === 'none' ? [] : [...fact('arrived', day(item.arrived, 'arrived')), ...fact('processed', day(item.processed, 'processed'))]), ...(agreed.length ? fact('agreement', say(words.agreement[agreed.length > 1 ? 'both' : agreed[0]], { from: sender.from && long(sender.from), until: sender.until && long(sender.until) })) : []));
  const field = (k) => make('label', {}, make('span', { textContent: words.facts[k] }), make('input', { type: 'date', name: k, max: today, value: note[k] ?? '' })); const fields = item.due ? ['arrived', 'processed'].filter((k) => !own[k]).map(field) : [];
  const about = make('p', { id: 'note-about', className: 'small', textContent: words.noteAbout }); const content = make('div', { className: 'one', dir: page.dir ?? 'ltr' }, make('p', {}, sign(item.state), ' ', make('span', { textContent: words.rules[item.state] })), facts, fields.length ? make('fieldset', { aria: { describedby: 'note-about' } }, make('legend', { textContent: words.note }), ...fields, about) : null);
  const inputs = [...content.querySelectorAll('input')]; const value = (k) => inputs.find((e) => e.name === k)?.value || own[k] || '';
  /** The browser refuses a day after today or before the arrival in its own words. Where it takes a date as plain text, the page refuses it. */
  const check = () => { for (const e of inputs) { if (e.name === 'processed') e.min = value('arrived'); e.setCustomValidity(''); if (e.value && e.validity.valid && (!isDay(e.value) || e.value > today || e.value < e.min)) e.setCustomValidity(say(words.wrongDay, { day: today })); } }; content.addEventListener('input', check); check();
  const { action, data } = await openDialog({ title: `${sender.name}, ${monthLong(item.month)}`, content, theme, closeLabel: words.close, actions: fields.length ? [{ id: 'close', label: words.close }, { id: 'keep', label: words.keep, kind: 'primary' }] : [{ id: 'close', label: words.close, kind: 'primary' }] }).result;
  if (action === 'keep') { const kept = keepNote(key, { arrived: good(data.arrived), processed: good(data.processed) }); told = kept ? say(words.kept, { sender: sender.name, month: monthLong(item.month) }) : words.notKept; draw(); } focusOn(where, key);
}
/** The focus goes back to where it was; when that has gone, because the document is no longer missing, to its month in the table. */
function focusOn(where, key) { const find = (box) => [...box.querySelectorAll('[data-item]')].find((e) => e.dataset.item === key && e.getClientRects().length); (find(document.querySelector(`[data-place=${where}]`)) ?? find(table) ?? now.querySelector('h2') ?? document.body).focus({ preventScroll: where !== 'table' }); }

// ------------------------------------------------------------------ all of it
function draw() {
  const records = recordsOf(); const end = addDays(today, ahead); const beyond = monthsFrom(months.at(-1), 1 + Math.max(0, monthsBetween(months.at(-1), end.slice(0, 7)))).slice(1); // the next steps may lie behind the last column
  const everything = itemsOf(senders, months, records, today); const later = itemsOf(senders, beyond, records, today); drawNow(everything); drawLegend(everything); for (const box of filters.querySelectorAll('select')) box.value = state[box.dataset.key] ?? ''; reset.hidden = state.sender === null && state.state === null;
  const has = state.state === null ? null : new Set(everything.filter((i) => i.state === state.state).map((i) => i.sender.name)); const some = senders.filter((s) => (state.sender === null || s.name === state.sender) && (!has || has.has(s.name))); const those = new Set(some); const own = (list) => list.filter((i) => those.has(i.sender)); const fits = (list) => own(list).filter((i) => !has || i.state === state.state);
  drawTable(own(everything), records); drawDays(fits(everything)); drawSteps(fits([...everything, ...later]), has ? [] : some, end); drawNotes(records);
  said.textContent = [told, unknown ? say(words.unknown, { what: `"${unknown}"` }) : '', `${say(words.shown, { n: some.length, all: senders.length })}${has ? ` ${say(words.with, { state: words.states[state.state] })}` : ''}`].filter(Boolean).join(' ');
}
const monthsBetween = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
/** The day may change while the page is open. */
function begin() {
  const day = todayOf(page.today); if (day === today) return; today = day; months = monthsFrom(first ?? addMonths(today.slice(0, 7), -back), count); const clock = todayOf(); const fixed = head.querySelector('.fixed'); fixed.hidden = !page.today || page.today === clock; fixed.textContent = say(words.fixed, { day: long(today), clock: long(clock) });
  const list = drawDoubts(); if (list.length > 5) for (const w of list) console.warn(w); fromAddress(); if (senders.length) draw();
}
document.title = page.title; document.body.append(make('main', {}, head, doubtful, ...(senders.length ? [now, legend, filters, table, notes, make('div', { className: 'below' }, days, steps)] : [make('p', { className: 'empty', textContent: words.empty })])));
begin(); // in its place already: the table looks how wide it is
addEventListener('hashchange', () => { fromAddress(); told = ''; if (senders.length) draw(); }); document.addEventListener('visibilitychange', begin);
document.documentElement.dataset.ready = '1';
