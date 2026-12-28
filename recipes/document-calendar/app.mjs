import { readCsv, writeCsv } from '../../components/kit/data/index.mjs';
import { renderIcon } from '../../components/kit/icons/index.mjs';
import { openDialog } from '../../components/kit/overlays/index.mjs';
import { STATES, addDays, addMonths, checkSender, isDay, isMonth, itemsOf, keyOf, lastDay, missingOf, monthsFrom, oddLine, stepsOf, todayOf } from './due.mjs';

// Who sends what and when, and every word of the page, is in data.json; what has come is in data.csv; the rules of the states are in due.mjs. This file joins them.
const near = (file) => fetch(new URL(file, import.meta.url)).then((r) => (r.ok ? r : Promise.reject(new Error(`${file}: ${r.status}`))));
const SIGN = { late: 'triangle-alert', due: 'bell', arrived: 'mail', expected: 'clock', processed: 'check', none: 'minus' }; const STEP = { ask: 'late', now: 'due', process: 'arrived', grace: 'due', due: 'expected' };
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
  states: STATE, rules: STATE, late: 'n', due: 'n', onlyDue: 'n', allHere: '', scope: 'day from to', fixed: 'day clock', outside: 'day', ago: 'n day', dueToday: '', grace: 'day', more: 'n', saveMissing: '', legend: '', whichDay: '', beyond: 'month', nothingApproved: '',
  sender: '', allSenders: '', state: '', allStates: '', showAll: '', shown: 'n all', with: 'state', unknown: 'what', nobody: '', empty: '', table: '', keys: '', moreSenders: 'n', month: '', earlier: '', later: '', dueDay: '', quietMonth: '', quietFilter: '', steps: '', until: 'day', noSteps: 'day', noStepsFilter: 'day', today: '',
  step: { ask: '', now: '', process: '', grace: '', due: '', end: '' }, facts: { document: '', rule: '', due: '', grace: '', arrived: '', processed: '', agreement: '' }, rhythm: { monthDay: 'day', monthLast: '', quarterDay: 'months day', quarterLast: 'months', yearDay: 'date', yearLast: 'months', once: 'date' }, agreement: { from: 'from', until: 'until', both: 'from until' },
  unknownDay: '', note: '', noteAbout: '', wrongDay: 'day', keep: '', close: '', yours: '', kept: 'sender month', unkept: 'sender month', notKept: '', notes: 'n', saveNotes: '', stray: 'n', forget: '', elsewhere: 'n title', check: 'file', strange: 'sender', blank: 'n', twice: 'sender month', future: 'sender month day', backwards: 'sender month', clash: 'sender month arrived processed', noDue: 'sender month', noDueBut: 'sender month other', otherMonth: 'sender month day other', tooEarly: 'sender month day', furtherDoubts: 'n', csv: { sender: '', kind: '', document: '', month: '', due: '', state: '', days: '' },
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
const names = page.columns; const csv = await (await near(page.file)).text(); let read; let cells; // cells: the same lines with the texts of the file
try { read = readCsv(csv, page.read); cells = readCsv(csv, { separator: read.separator, types: Object.fromEntries(read.columns.map((c) => [c.name, 'text'])) }).rows; } catch (error) { error.message = `${page.file}: ${error.message}`; throw error; }
const whyOf = (k) => read.warnings.find((w) => w.startsWith(`column "${names[k]}"`)); const twoWays = (k) => /two ways/.test(whyOf(k)); const DAYS = ['arrived', 'processed'];
for (const k of ['sender', 'month', ...DAYS]) {
  const column = read.columns.find((c) => c.name === names[k]); if (!column) bad(`${page.file}: there is no column "${names[k]}", which data.json names as columns.${k}; there are ${read.columns.map((c) => c.name).join(', ')}`);
  if (k !== 'sender' && column.type !== 'date' && column.missing < read.rows.length && (k !== 'month' || twoWays(k))) bad(`${page.file}: ${whyOf(k) ?? `column "${names[k]}" holds no dates`}.${twoWays(k) ? ' An answer such as { "dates": "dmy" } goes into "read" in data.json.' : ''}`);
}
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** The month of a cell that the kit leaves as text. Excel takes 2027-02 for a day and saves it as Feb-27: in a column of months this can only be February 2027. */
function monthOf(text, sender) {
  const m = /^([a-z]{3,9})\.?[ -]'?(\d\d|[12]\d{3})$/i.exec(text); const n = m ? MONTHS.findIndex((name) => name.startsWith(m[1].toLowerCase())) + 1 : 0; const month = n ? `${m[2].length === 2 ? '20' : ''}${m[2]}-${String(n).padStart(2, '0')}` : /^\d{4}-\d\d(-\d\d)?$/.test(text) ? text.slice(0, 7) : '';
  return isMonth(month) ? month : bad(`${page.file}: ${whyOf('month') ?? `column "${names.month}" of "${sender}": ${show(text)} is no month`}. Write a month as 2027-02, or as the whole day 2027-02-01 where a spreadsheet program rewrites it.`);
}
// What the kit asks about other columns is no question here: they are only carried along. Nor is a month that it leaves as text: monthOf reads it or refuses it.
const doubts = read.warnings.filter((w) => !w.startsWith('column "') || (!/^column ".*" is empty$/.test(w) && read.columns.some((c) => c.type === 'date' && [names.month, names.arrived, names.processed].includes(c.name) && w.startsWith(`column "${c.name}"`)))); const file = new Map(); const rowAt = new Map(); const lines = []; {
  const strange = new Set(); let blank = 0; const dated = read.columns.find((c) => c.name === names.month).type === 'date'; read.rows.forEach((row, i) => {
    const sender = cells[i][names.sender]?.replace(/^'(?=[=+@-])/, ''); const text = row[names.month] && cells[i][names.month]; if (!sender || !text) { blank += 1; return; } // a ' before a sign, which writeCsv of the data kit puts there for Excel, is no part of the name
    const month = dated ? row[names.month].slice(0, 7) : monthOf(text, sender); const [arrived, processed] = DAYS.map((k) => row[names[k]]?.slice(0, 10) ?? null); // a time of day is left out
    for (const [k, v] of [['arrived', arrived], ['processed', processed]]) if (v !== null && !isDay(v)) bad(`${page.file}: column "${names[k]}" of "${sender}", ${month}: ${show(v)} is a month, not a day.`);
    if (!byName.has(sender)) { strange.add(sender); return; } const key = keyOf(sender, month); const tell = (word) => doubts.push(say(word, { sender, month: monthLong(month) })); if (file.has(key)) tell(words.twice); if (arrived && processed && processed < arrived) tell(words.backwards); file.set(key, { arrived, processed }); rowAt.set(key, i); lines.push({ sender, month, arrived, processed });
  });
  for (const sender of strange) doubts.push(say(words.strange, { sender })); if (blank) doubts.push(say(words.blank, { n: blank }));
}
/** The notes belong to the address of the page and to its title: another calendar that is looked at under the same address has its own. */
const HERE = `document-calendar ${location.pathname.replace(/index\.html$/, '')} `; const PLACE = HERE + page.title; const good = (v) => (isDay(v) ? v : null); const senderOf = (key) => key.split('\n')[0]; const monthIn = (key) => key.split('\n')[1];
/** They are read anew each time: the page may be open twice. */
function notesOf(place = PLACE) { try { const kept = JSON.parse(localStorage.getItem(place) ?? '{}'); return new Map(plain(kept) ? Object.entries(kept).filter(([k, v]) => plain(v) && isMonth(monthIn(k))).map(([k, v]) => [k, { arrived: good(v.arrived), processed: good(v.processed) }]) : []); } catch { return new Map(); } }
function keepNotes(notes) { try { localStorage.setItem(PLACE, JSON.stringify(Object.fromEntries(notes))); return true; } catch { return false; } }
function keepNote(key, note) { const notes = notesOf(); if (note.arrived || note.processed) notes.set(key, note); else notes.delete(key); return keepNotes(notes); }
/** The days of the file that count: one after today is a slip or still to come, and a note may fill its place. */
const known = (key) => Object.fromEntries(DAYS.map((k) => { const day = file.get(key)?.[k]; return [k, day && day <= today ? day : null]; }));
/** The file and the notes together. mine: the days that come from a note. */
function recordsOf() {
  const records = new Map(file); for (const [key, note] of notesOf()) { const own = known(key); const mine = DAYS.filter((k) => note[k] && note[k] <= today && !own[k]); if (mine.length && byName.has(senderOf(key))) records.set(key, { arrived: null, processed: null, ...file.get(key), ...Object.fromEntries(mine.map((k) => [k, note[k]])), mine }); }
  return records;
}

// ------------------------------------------------------------------ what is chosen; it stands in the address behind #, which no server gets to see
const state = { sender: null, state: null, month: null, all: false, cell: null }; let unknown = ''; let months; let span; let today; let told = ''; const opened = new Set(); // months: the columns of the table. span: these and those up to today, which count as well
function fromAddress() {
  const asked = new URLSearchParams(location.hash.slice(1)); const take = (k, fits) => { const v = asked.get(k); if (v === null || fits(v)) return v; unknown = v; return null; }; unknown = '';
  state.sender = take('sender', (v) => byName.has(v)); state.state = take('state', (v) => STATES.includes(v)); state.month = take('month', (v) => span.includes(v));
}
function toAddress() { const q = new URLSearchParams(); for (const k of ['sender', 'state', 'month']) if (state[k] !== null) q.set(k, state[k]); history.replaceState(null, '', q.size ? `#${q}` : location.pathname + location.search); }
const choose = (change) => { Object.assign(state, change); unknown = ''; told = ''; toAddress(); draw(); };

// ------------------------------------------------------------------ the parts of the page
const make = (tag, props = {}, ...inside) => { const { data = {}, aria = {}, ...own } = props; const e = Object.assign(document.createElement(tag), own); Object.assign(e.dataset, data); for (const [k, v] of Object.entries(aria)) e.setAttribute(k === 'role' ? k : `aria-${k}`, v); e.append(...inside.filter((x) => x !== null && x !== '')); return e; };
const drawn = {}; const icon = (name) => { if (!drawn[name]) { const t = document.createElement('template'); t.innerHTML = renderIcon(name, { size: '1em' }); drawn[name] = t.content.firstChild; } return drawn[name].cloneNode(true); }; const bdi = (text) => make('bdi', { textContent: text }); const papers = (sender, month) => (sender.document || month ? make('span', { className: 'small' }, sender.document ? bdi(sender.document) : null, sender.document && month ? ', ' : null, month ? monthLong(month) : null) : null);
const sign = (what, word = words.states[what], quiet = false) => make('span', { className: `sign ${what}` }, icon(SIGN[what] ?? 'flag'), make('span', { className: quiet ? 'unseen' : '', textContent: word }));
const save = (name, text) => { const a = make('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
/** The name of a sender that opens its month. */
const opener = (item) => make('button', { type: 'button', className: 'name', data: { item: keyOf(item.sender.name, item.month) }, onclick: (e) => open(item, e.currentTarget) }, bdi(item.sender.name));
/** The first of a list, and the rest behind one press. What is open stays open when the page is drawn anew. */
const cut = (id, list, most, draws) => (list.length <= most + 1 ? [draws(list)] : [draws(list.slice(0, most)), make('details', { open: opened.has(id), data: { list: id } }, make('summary', { textContent: say(words.more, { n: list.length - most }) }), draws(list.slice(most)))]);
const heading = (text, id = '') => make('h2', { id, tabIndex: -1, textContent: text }); // it takes the focus when its list is empty
const select = (label, all, options, key) => make('label', {}, make('span', { textContent: label }), make('select', { data: { key }, onchange: (e) => choose({ [key]: e.target.value || null, all: false }) }, make('option', { value: '', textContent: all }), ...options));
const option = (value, text) => make('option', { value, textContent: text });
const kinds = [...new Set(senders.map((s) => s.kind))]; const choices = kinds.flatMap((kind) => { const own = senders.filter((s) => s.kind === kind).map((s) => option(s.name, s.name)); return kind === undefined ? own : [make('optgroup', { label: kind }, ...own)]; });

const head = make('header', {}, make('h1', { textContent: page.title }), page.text ? make('p', { textContent: page.text }) : null, make('p', { className: 'fixed' }));
const place = (name, props) => make('section', { className: name, data: { place: name }, ...props }); const now = place('now'); const legend = place('legend'); const table = place('table'); const days = place('days'); const steps = place('steps'); const notes = make('div', { className: 'notes' });
const said = make('p', { className: 'said', aria: { role: 'status' } }); const reset = make('button', { type: 'button', textContent: words.showAll, onclick: () => { choose({ sender: null, state: null, all: false }); filters.querySelector('select').focus(); } });
const filters = make('div', { className: 'filters' }, select(words.sender, words.allSenders, choices, 'sender'), select(words.state, words.allStates, STATES.map((s) => option(s, words.states[s])), 'state'), reset, said); const doubtful = make('div', { className: 'doubts', hidden: true, aria: { role: 'note' } });

/** Right now: whatever the filters say, what is late and what is due stands here. */
function drawNow(items) {
  const missing = missingOf(items); const late = missing.filter((i) => i.state === 'late').length; const due = missing.length - late; const title = heading(!missing.length ? words.allHere : !late ? say(words.onlyDue, { n: due }) : [say(words.late, { n: late }), due ? say(words.due, { n: due }) : ''].filter(Boolean).join(' '));
  const when = (i) => [i.days ? say(words.ago, { n: i.days, day: long(i.due) }) : words.dueToday, i.state === 'due' && i.last > i.due ? say(words.grace, { day: long(i.last) }) : ''].filter(Boolean).join(', ');
  const list = (some) => make('ul', {}, ...some.map((i) => make('li', {}, sign(i.state), opener(i), papers(i.sender) ?? make('span'), make('span', { className: 'when', textContent: when(i) })))); now.classList.toggle('late', late > 0);
  const button = make('button', { type: 'button', textContent: words.saveMissing, onclick: () => save('missing.csv', writeCsv(missing.map((i) => ({ sender: i.sender.name, kind: i.sender.kind ?? '', document: i.sender.document ?? '', month: i.month, due: i.due, state: words.states[i.state], days: i.days })).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [words.csv[k], v]))))) });
  now.replaceChildren(title, make('p', { className: 'small', textContent: say(words.scope, { day: long(today), from: monthLong(span[0]), to: monthLong(span.at(-1)) }) }), ...(missing.length ? [...cut('now', missing, FEW.missing, list), button] : []));
}
/** beyond: whether the next steps go on behind the last month that is counted. */
function drawLegend(items, beyond) {
  const often = (s) => items.filter((i) => i.state === s).length;
  legend.replaceChildren(heading(words.legend), make('dl', {}, ...STATES.map((s) => make('div', {}, make('dt', {}, sign(s)), make('dd', {}, s === 'none' ? null : make('strong', { textContent: number.format(often(s)) }), make('span', { textContent: words.rules[s] }))))), make('p', { className: 'small', textContent: [words.whichDay, beyond ? say(words.beyond, { month: monthLong(span.at(-1)) }) : '', words.nothingApproved].filter(Boolean).join(' ') }));
}

/** One row for a sender, one column for a month. One stop for Tab; the arrow keys go on from there. */
function drawTable(items, records) {
  const rows = []; for (let i = 0; i < items.length; i += months.length) rows.push(items.slice(i, i + months.length)); const shown = state.all ? rows : rows.slice(0, ROWS); const present = today.slice(0, 7); const keys = new Set(shown.flat().map((i) => keyOf(i.sender.name, i.month)));
  if (!rows.length) { table.replaceChildren(heading(words.table), make('p', { textContent: words.nobody })); return; } const column = months.includes(present) ? present : present < months[0] ? months[0] : months.at(-1); if (!keys.has(state.cell)) state.cell = keyOf(rows[0][0].sender.name, column);
  const cell = (i) => {
    const key = keyOf(i.sender.name, i.month); const day = { processed: i.processed, arrived: i.arrived }[i.state] ?? i.due; // the day of the state
    return make('td', { aria: { role: 'gridcell' } }, make('button', { type: 'button', className: `cell ${i.state}`, tabIndex: key === state.cell ? 0 : -1, data: { item: key }, onclick: (e) => open(i, e.currentTarget) }, sign(i.state, words.states[i.state], i.state === 'none'), day ? make('span', { className: 'small' }, short(day), records.get(key)?.mine ? make('span', { className: 'own' }, icon('pencil'), make('span', { className: 'unseen', textContent: words.yours })) : null) : null));
  };
  const grid = make('table', { className: months.length > 12 ? 'many' : '', aria: { role: 'grid', describedby: 'keys', labelledby: 'table-title' }, onkeydown: walk },
    make('thead', {}, make('tr', { aria: { role: 'row' } }, make('th', { scope: 'col', textContent: words.sender, aria: { role: 'columnheader' } }), ...months.map((m) => make('th', { scope: 'col', className: m === present ? 'present' : '', aria: { role: 'columnheader', ...(m === present ? { current: 'date' } : {}) } }, make('span', { textContent: monthName(m) }), ' ', make('small', { textContent: yearName(m) }))))),
    make('tbody', {}, ...shown.map((row) => make('tr', { aria: { role: 'row' } }, make('th', { scope: 'row', aria: { role: 'rowheader' } }, bdi(row[0].sender.name), [row[0].sender.kind, row[0].sender.document].some(Boolean) ? make('span', { className: 'small', textContent: [row[0].sender.kind, row[0].sender.document].filter(Boolean).join(', ') }) : null), ...row.map(cell)))));
  grid.addEventListener('focusin', (e) => { const to = e.target.closest('[data-item]'); if (!to || to.tabIndex === 0) return; grid.querySelector('[data-item][tabindex="0"]').tabIndex = -1; to.tabIndex = 0; state.cell = to.dataset.item; }); // Tab comes back to the month that was left; there is no property "onfocusin"
  const was = table.querySelector('.wide'); const box = make('div', { className: shown.length > 14 ? 'wide long' : 'wide', onscroll: () => edges() }, grid); const frame = make('div', { className: 'frame' }, box); const rest = rows.length - shown.length;
  table.replaceChildren(heading(words.table, 'table-title'), make('p', { id: 'keys', className: 'small', textContent: words.keys }), frame, ...(rest ? [make('p', { className: 'rest', textContent: say(words.more, { n: rest }) }), make('button', { type: 'button', textContent: say(words.moreSenders, { n: rest }), onclick: () => { state.all = true; const next = keyOf(rows[ROWS][0].sender.name, months[0]); draw(); goTo(cellOf(next)); } })] : []));
  const hidden = () => Math.abs(box.scrollLeft); const most = () => box.scrollWidth - box.clientWidth; edges = () => { frame.classList.toggle('before', hidden() > 4); frame.classList.toggle('after', hidden() < most() - 4); }; // where the table goes on; the gap beside a cell is nothing to see
  // Narrow: the present month is in sight, with the edge of the one before it. When the letters come late or a phone is turned, it gets this place again, until the reader moves the table.
  fit = () => {
    if (Math.abs(hidden() - Math.min(placed, most())) > 2) { edges(); return; }
    const [a, b, c] = [grid.tHead.rows[0].cells[months.indexOf(column) + 1], box, grid.querySelector('th')].map((e) => e.getBoundingClientRect()); const [before, after] = rtl ? [c.left - a.right, a.left - b.left] : [a.left - c.right, b.right - a.right]; // the room beside the month
    const to = after - hidden() < -1 ? before + hidden() - Math.max(0, Math.min(PEEK, before + after)) : 0; box.scrollLeft = rtl ? -to : to; placed = hidden(); edges(); // 0: it is in sight from the first month on
  };
  if (was) box.scrollTo(was.scrollLeft, was.scrollTop); else placed = 0; fit(); for (const e of [box, grid]) sizes.observe(e);
}
let edges = () => {}; let fit = () => {}; let placed = 0; const PEEK = 20; const sizes = new ResizeObserver(() => { fit(); reach(); }); const cellOf = (key) => [...table.querySelectorAll('[data-item]')].find((e) => e.dataset.item === key); const goTo = (e) => { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
function walk(event) {
  const cell = event.target.closest('[data-item]'); if (!cell || event.altKey || event.metaKey) return; const row = cell.closest('tr'); const across = [...row.querySelectorAll('[data-item]')]; const down = [...row.parentElement.rows]; let [x, y] = [across.indexOf(cell), down.indexOf(row)]; const far = event.ctrlKey; const forth = rtl ? 'ArrowLeft' : 'ArrowRight';
  if (event.key === 'ArrowUp') y = far ? 0 : y - 1; else if (event.key === 'ArrowDown') y = far ? down.length - 1 : y + 1; else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { const on = event.key === forth; x = far ? (on ? across.length - 1 : 0) : x + (on ? 1 : -1); } else if (event.key === 'Home') { x = 0; if (far) y = 0; } else if (event.key === 'End') { x = across.length - 1; if (far) y = down.length - 1; } else return;
  event.preventDefault(); goTo(down[Math.max(0, Math.min(down.length - 1, y))].querySelectorAll('[data-item]')[Math.max(0, Math.min(across.length - 1, x))]);
}

/** One month as a calendar; on a narrow window only the days on which something happens, one below the other. */
function drawDays(items, filtered) {
  const month = state.month ?? today.slice(0, 7); const at = span.indexOf(month); const on = new Map(); const add = (day, what, item) => { if (day?.startsWith(month)) on.set(day, [...(on.get(day) ?? []), { what, item }]); };
  for (const i of items) { const here = i.arrived ?? i.processed; if (here) add(here, i.arrived ? 'arrived' : 'processed', i); if (i.due !== here) add(i.due, here ? 'day' : i.state, i); } const order = [...STATES, 'day']; const start = { monday: 1, sunday: 0, saturday: 6 }[page.weekStart ?? 'monday']; const week = (day) => (new Date(`${day}T00:00:00Z`).getUTCDay() - start + 7) % 7;
  const go = (word, to, name) => make('button', { type: 'button', disabled: !span[to], data: { go: name }, onclick: () => { choose({ month: span[to] }); const same = days.querySelector(`[data-go=${name}]`); (same.disabled ? days.querySelector('[data-go]:not(:disabled)') : same)?.focus(); } }, icon((name === 'earlier') === rtl ? 'chevron-right' : 'chevron-left'), make('span', { textContent: word }));
  const entry = ({ what, item }) => make('li', {}, what === 'day' ? make('span', { className: 'sign day-due' }, icon('calendar'), make('span', { textContent: words.dueDay })) : sign(what), ' ', make('span', {}, bdi(item.sender.name))); // the span has the direction of the page, so that a name of the other direction stays beside its sign
  const list = (some) => make('ul', {}, ...some.map(entry)); const all = monthDays(month);
  const day = (d, i) => { const what = (on.get(d) ?? []).sort((a, b) => order.indexOf(a.what) - order.indexOf(b.what)); const e = make('li', { className: what.length ? 'day' : 'day free', aria: { ...(d === today ? { current: 'date' } : {}), ...(what.length ? {} : { hidden: 'true' }) } }, make('p', {}, make('span', { className: 'weekday', textContent: weekday(d) }), ' ', make('strong', { textContent: number.format(Number(d.slice(8))) }), d === today ? make('bdi', { className: 'today', textContent: words.today }) : null), ...(what.length ? cut(`days ${d}`, what, FEW.day, list) : [])); if (!i) e.style.gridColumnStart = week(d) + 1; return e; };
  days.replaceChildren(make('div', { className: 'bar' }, make('h2', { id: 'month-title' }, `${words.month}: `, make('span', { textContent: monthLong(month) })), make('div', {}, go(words.earlier, at - 1, 'earlier'), go(words.later, at + 1, 'later'))), ...(on.size ? [] : [make('p', { className: 'small', textContent: filtered ? words.quietFilter : words.quietMonth })]),
    make('div', { className: 'month', aria: { role: 'group', labelledby: 'month-title' } }, make('div', { className: 'weekdays', aria: { hidden: 'true' } }, ...Array.from({ length: 7 }, (_, i) => make('span', { textContent: weekday(addDays('2027-02-28', start + i)) }))), make('ol', {}, ...all.map(day)))); reach(); sizes.observe(days.querySelector('.month'));
}
/** Where the words are too long for seven days side by side, the month moves in its own box, and Tab gets there. */
const reach = () => { const box = days.querySelector('.month'); if (box) { if (box.scrollWidth > box.clientWidth) box.tabIndex = 0; else box.removeAttribute('tabindex'); } };
const monthDays = (month) => Array.from({ length: lastDay(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);

function drawSteps(items, those, end, filtered) {
  const list = stepsOf(items, those, today, end); const step = (s) => make('li', {}, sign(STEP[s.what] ?? s.what, words.step[s.what]), s.item ? opener(s.item) : make('strong', {}, bdi(s.sender.name)), papers(s.sender, s.item?.month));
  const some = (part) => make('ul', {}, ...part.map(step)); const dates = new Map(); for (const s of list) dates.set(s.day, [...(dates.get(s.day) ?? []), s]);
  const groups = (part) => make('ol', {}, ...part.map(([d, all]) => make('li', {}, make('h3', { textContent: d === today ? words.today : long(d) }), make('div', {}, ...cut(`steps ${d}`, all, FEW.steps, some)))));
  steps.replaceChildren(heading(words.steps), make('p', { className: 'small', textContent: say(list.length ? words.until : filtered ? words.noStepsFilter : words.noSteps, { day: long(end) }) }), ...(list.length ? cut('steps', [...dates], FEW.dates, groups) : []));
}
/** The file with the notes in it. It keeps the separator of the file and the text of every cell that no note fills, so that it can take the place of the file. */
function fileWith(own) {
  const keys = new Map([...rowAt].map(([key, i]) => [i, key])); const wholeDays = read.rows.some((r) => r[names.month]?.length > 7); const mine = (r) => Object.fromEntries((r?.mine ?? []).map((k) => [names[k], r[k]])); const quoted = (name) => (/^[=+@-]/.test(name) ? `'${name}` : name);
  const rows = [...cells.map((row, i) => ({ ...row, ...mine(own.get(keys.get(i))) })), ...[...own].filter(([key]) => !rowAt.has(key)).map(([key, r]) => ({ [names.sender]: quoted(senderOf(key)), [names.month]: `${monthIn(key)}${wholeDays ? '-01' : ''}`, ...mine(r) }))];
  const cell = (v) => (!v ? '' : v.includes(read.separator) || /["\r\n]|^\s|\s$/.test(v) ? `"${v.replaceAll('"', '""')}"` : v); const heads = read.columns.map((c) => c.name); return `\uFEFF${/^\uFEFF?(sep=.\r?\n)/i.exec(csv)?.[1] ?? ''}${[heads, ...rows.map((r) => heads.map((h) => r[h]))].map((l) => l.map(cell).join(read.separator)).join('\r\n')}\r\n`;
}
/** Which months rest on a note. A note that fits no sender, or was made under another title, counts for nothing, and that is said. */
function drawNotes(records) {
  const own = new Map([...records].filter(([, r]) => r.mine)); const all = notesOf(); const stray = [...all].filter(([key]) => !byName.has(senderOf(key))); let others = []; try { others = Object.keys(localStorage).filter((k) => k.startsWith(HERE) && k !== PLACE).map((k) => [k.slice(HERE.length), [...notesOf(k).keys()].filter((key) => byName.has(senderOf(key))).length]).filter(([, n]) => n); } catch { /* nothing is kept in this browser */ }
  const button = (text, onclick) => make('button', { type: 'button', textContent: text, onclick }); const line = ([key, note]) => make('li', { textContent: `${senderOf(key)}, ${monthLong(monthIn(key))}: ${DAYS.filter((k) => note[k]).map((k) => `${words.states[k]} ${long(note[k])}`).join(', ')}` });
  notes.replaceChildren(...(own.size ? [make('p', { textContent: say(words.notes, { n: own.size }) }), button(words.saveNotes, () => save(page.file.split('/').at(-1), fileWith(own)))] : []),
    ...(stray.length ? [make('div', {}, make('p', { textContent: say(words.stray, { n: stray.length }) }), make('ul', {}, ...stray.map(line))), button(words.forget, () => { for (const [key] of stray) all.delete(key); keepNotes(all); draw(); goTo(notes.querySelector('button') ?? now.querySelector('h2')); })] : []), ...others.map(([title, n]) => make('p', { textContent: say(words.elsewhere, { n, title }) }))); notes.hidden = !notes.childElementCount;
}
/** What the file says strangely on the day `today`. A line that touches no month that is counted changes nothing, and is not asked about. */
function askFile() {
  const list = [...doubts]; for (const { sender, month, arrived, processed } of lines) {
    const tell = (word, more) => list.push(say(word, { sender, month: monthLong(month), ...more })); for (const day of [arrived, processed]) if (day > today) tell(words.future, { day: long(day) }); const came = arrived ?? processed; if (came > today) continue;
    const odd = oddLine(byName.get(sender), month, { arrived, processed }, (m) => file.has(keyOf(sender, m))); if (!odd || !(span.includes(month) || span.includes(odd.other))) continue; const more = { day: long(came), other: odd.other && monthLong(odd.other) };
    if (odd.why !== 'nothing') tell(odd.other ? words.otherMonth : words.tooEarly, more); else if (odd.other) tell(words.noDueBut, more); else tell(words.noDue);
  }
  return list;
}
let asked = []; let warned = ''; // the questions about the file, and what the console was told last
/** What data.json, the file and the notes say strangely is asked here, until it is put right. The file may have learnt more since a note was made, and then the two may contradict each other: asked while the table has the month, where the note can be put right. */
function drawDoubts(records) {
  const clashes = [...records].filter(([key, r]) => r.mine && months.includes(monthIn(key)) && r.arrived && r.arrived <= today && r.processed && r.processed < r.arrived).map(([key, r]) => say(words.clash, { sender: senderOf(key), month: monthLong(monthIn(key)), ...Object.fromEntries(DAYS.map((k) => [k, `${long(r[k])}${r.mine.includes(k) ? ` (${words.yours})` : ''}`])) }));
  const groups = [['data.json', senders.length && !months.includes(today.slice(0, 7)) ? [say(words.outside, { day: long(today) })] : []], [page.file.replace(/^\.\//, ''), asked], [words.yours, clashes]].filter(([, all]) => all.length); doubtful.hidden = !groups.length;
  doubtful.replaceChildren(...groups.flatMap(([name, all]) => [make('p', { textContent: say(words.check, { file: name }) }), make('ul', {}, ...all.slice(0, 5).map((w) => make('li', { textContent: w })), all.length > 5 ? make('li', { textContent: say(words.furtherDoubts, { n: all.length - 5 }) }) : null)]));
  const whole = [asked, clashes].filter((all) => all.length > 5).flat(); if (whole.join('\n') !== warned) for (const w of whole) console.warn(w); warned = whole.join('\n');
}

// ------------------------------------------------------------------ one month of one sender, with the note of the reader
async function open(item, from) {
  const key = keyOf(item.sender.name, item.month); const spot = spotOf(from); const own = known(key); const note = notesOf().get(key) ?? {}; const { sender } = item; const fact = (name, value) => (value ? [make('dt', { textContent: words.facts[name] }), make('dd', {}, value)] : []);
  const agreed = [sender.from && 'from', sender.until && 'until'].filter(Boolean); const day = (v, k) => (v ? `${long(v)}${own[k] ? '' : ` (${words.yours})`}` : words.unknownDay);
  const facts = make('dl', { className: 'facts' }, ...fact('document', sender.document && bdi(sender.document)), ...fact('rule', rhythmOf(sender)), ...(item.due ? [...fact('due', long(item.due)), ...fact('grace', long(item.last))] : []), ...(item.state === 'none' ? [] : [...fact('arrived', day(item.arrived, 'arrived')), ...fact('processed', day(item.processed, 'processed'))]), ...(agreed.length ? fact('agreement', say(words.agreement[agreed.length > 1 ? 'both' : agreed[0]], { from: sender.from && long(sender.from), until: sender.until && long(sender.until) })) : []));
  const field = (k) => make('label', {}, make('span', { textContent: words.facts[k] }), make('input', { type: 'date', name: k, value: note[k] ?? '' })); const free = item.due || note.arrived || note.processed ? DAYS.filter((k) => !own[k]) : []; const fields = free.map(field);
  const about = make('p', { id: 'note-about', className: 'small', textContent: words.noteAbout }); const content = make('div', { className: 'one', dir: page.dir ?? 'ltr' }, make('p', {}, sign(item.state), ' ', make('span', { textContent: words.rules[item.state] })), facts, fields.length ? make('fieldset', { aria: { describedby: 'note-about' } }, make('legend', { textContent: words.note }), ...fields, about) : null);
  const inputs = [...content.querySelectorAll('input')]; const value = (k) => inputs.find((e) => e.name === k)?.value || own[k] || '';
  /** The browser refuses a day after today, or an arrival after the processing, in its own words. Where it takes a date as plain text, the page refuses it. */
  const check = () => { for (const e of inputs) { e.max = (e.name === 'arrived' && own.processed) || today; if (e.name === 'processed') e.min = value('arrived'); e.setCustomValidity(''); if (e.value && e.validity.valid && (!isDay(e.value) || e.value > e.max || e.value < e.min)) e.setCustomValidity(say(words.wrongDay, { day: today })); } }; content.addEventListener('input', check); check();
  const { action, data } = await openDialog({ title: `${sender.name}, ${monthLong(item.month)}`, content, theme, closeLabel: words.close, actions: fields.length ? [{ id: 'close', label: words.close }, { id: 'keep', label: words.keep, kind: 'primary' }] : [{ id: 'close', label: words.close, kind: 'primary' }] }).result;
  if (action === 'keep') { const next = { arrived: good(data.arrived), processed: good(data.processed) }; const some = Boolean(next.arrived || next.processed); told = !some && !free.some((k) => note[k]) ? '' : keepNote(key, next) ? say(some ? words.kept : words.unkept, { sender: sender.name, month: monthLong(item.month) }) : words.notKept; draw(); } goBack(spot);
}
/** Where an entry stands: its part of the page, its document, and its number among the entries that are to be seen there (a list may be folded). */
const entries = (part) => [...part.querySelectorAll('[data-item]')].filter((e) => e.checkVisibility()); const spotOf = (e) => { const part = e?.closest('[data-place]'); return part && e.dataset.item ? { e, part, item: e.dataset.item, nth: part === table ? 0 : entries(part).indexOf(e) } : null; };
/** The focus goes back to the document in its part of the page. When it has gone from there, because it is no longer missing, the next one takes it, so that a list can be worked through. */
function goBack({ e, part, item, nth }) {
  if (e.isConnected) { goTo(e); return; } const there = part === table ? [] : entries(part); const own = there.filter((x) => x.dataset.item === item); goTo((part === table ? cellOf(item) ?? table.querySelector('[data-item][tabindex="0"]') : own.find((x) => x === there[nth]) ?? own[0] ?? there[Math.min(nth, there.length - 1)]) ?? part.querySelector('h2'));
}
/** Drawn anew without a wish of the reader, who keeps the place: a document, or any other button at its number. */
function again() {
  const at = document.activeElement; const spot = spotOf(at); const part = at?.closest('section, .notes'); const stops = () => (part ? [...part.querySelectorAll('button, summary, h2, .month')] : []); const nth = stops().indexOf(at);
  draw(); if (spot) goBack(spot); else if (nth >= 0 && !at.isConnected) stops()[nth]?.focus({ preventScroll: true });
}

// ------------------------------------------------------------------ all of it
function draw() {
  sizes.disconnect(); for (const d of document.querySelectorAll('[data-list]')) opened[d.open ? 'add' : 'delete'](d.dataset.list); // looked up, because the event "toggle" may come too late
  const records = recordsOf(); const end = addDays(today, ahead); const beyond = monthsFrom(span.at(-1), 1 + Math.max(0, monthsBetween(span.at(-1), end.slice(0, 7)))).slice(1); // the next steps may lie behind the last column
  const everything = itemsOf(senders, span, records, today); const later = itemsOf(senders, beyond, records, today); drawNow(everything); drawLegend(everything, stepsOf(later, [], today, end).length > 0); drawDoubts(records); for (const box of filters.querySelectorAll('select')) box.value = state[box.dataset.key] ?? ''; reset.hidden = state.sender === null && state.state === null;
  const has = state.state === null ? null : new Set(everything.filter((i) => i.state === state.state).map((i) => i.sender.name)); const some = senders.filter((s) => (state.sender === null || s.name === state.sender) && (!has || has.has(s.name))); const those = new Set(some); const own = (list) => list.filter((i) => those.has(i.sender)); const fits = (list) => own(list).filter((i) => !has || i.state === state.state); const filtered = !reset.hidden; const columns = new Set(months);
  drawTable(own(everything).filter((i) => columns.has(i.month)), records); drawDays(fits(everything), filtered); drawSteps(fits([...everything, ...later]), has ? [] : some, end, filtered); drawNotes(records);
  said.textContent = [told, unknown ? say(words.unknown, { what: `"${unknown}"` }) : '', `${say(words.shown, { n: some.length, all: senders.length })}${has ? ` ${say(words.with, { state: words.states[state.state] })}` : ''}`].filter(Boolean).join(' ');
}
const monthsBetween = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
let clock; let night; const untilMidnight = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1) - t + 1000; };
/** The day may change while the page is open. */
function begin() {
  const day = todayOf(page.today); const onClock = todayOf(); clearTimeout(night); night = setTimeout(begin, untilMidnight()); if (day === today && onClock === clock) return; clock = onClock; const fixed = head.querySelector('.fixed'); fixed.hidden = !page.today || page.today === clock; fixed.textContent = say(words.fixed, { day: long(day), clock: long(clock) }); if (day === today) return;
  today = day; months = monthsFrom(first ?? addMonths(today.slice(0, 7), -back), count); const present = today.slice(0, 7); const from = months[0] < present ? months[0] : present; const to = months.at(-1) > present ? months.at(-1) : present; span = monthsFrom(from, monthsBetween(from, to) + 1);
  asked = askFile(); fromAddress(); if (senders.length) again(); else drawDoubts(new Map());
}
document.title = page.title; document.body.append(make('main', {}, head, doubtful, ...(senders.length ? [now, legend, filters, table, notes, days, steps] : [make('p', { className: 'empty', textContent: words.empty })])));
begin(); // in its place already: the table looks how wide it is
addEventListener('hashchange', () => { fromAddress(); told = ''; if (senders.length) draw(); }); document.addEventListener('visibilitychange', begin); addEventListener('storage', (e) => { if (senders.length && (e.key === null || e.key.startsWith(HERE))) again(); }); // a note made in another window
document.documentElement.dataset.ready = '1';
