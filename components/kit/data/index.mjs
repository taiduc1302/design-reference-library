/**
 * Data kit: from a CSV file to the numbers a page shows. No drawing, no DOM; works in a browser and in Node.
 *   readCsv(text, options) → { columns, rows, warnings }: separator, quotes, numbers, dates and units are read from the file; what can
 *     be read in two ways is left as text and said in `warnings`, never guessed
 *   summarise(rows, { by, value, how, per, split }) → { categories, series }: the data of every chart of the chart kit
 *   latest(rows, { by, value, how, per }) → the last period and the one before it: the numbers of a KPI card
 *   periodName('2027-02') → 'Feb 2027'
 *   filterRows(rows, where), distinct(rows, column), measure(rows, { value, how, per }), writeCsv(rows, columns)
 * Original code.
 */
export const LIMITS = Object.freeze({ rows: 200000, columns: 200, categories: 2000 });
export const MEASURES = Object.freeze(['sum', 'mean', 'median', 'min', 'max', 'count', 'distinct']);
export const STEPS = Object.freeze(['day', 'week', 'month', 'quarter', 'year']);
export class DataError extends TypeError { constructor(message) { super(message); this.name = 'DataError'; } }
const fail = (message) => { throw new DataError(message); };
const show = (v) => { const s = typeof v === 'string' ? `"${v}"` : String(v); return s.length > 60 ? `${s.slice(0, 57)}…` : s; };
const plain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const optionsOf = (o, known, name) => { if (o === undefined || o === null) return {}; if (!plain(o)) fail(`${name} must be an object`); for (const k of Object.keys(o)) if (!known.includes(k)) fail(`${name}.${k} is not an option; there are ${known.join(', ')}`); return o; };
const oneOf = (v, list, name, fallback) => { if (v === undefined || v === null) return fallback; if (!list.includes(v)) fail(`${name} must be one of ${list.join(', ')}, got ${show(v)}`); return v; };
const pad = (n) => String(n).padStart(2, '0');

// ------------------------------------------------------------------ reading
const SEPARATORS = [',', ';', '\t', '|'];
const MISSING = new Set(['', '-', '–', '—', '.', '..', 'n/a', 'na', '#n/a', 'null', 'nan']);
const UNIT = /[$€£¥₽₴₹₩]|%/u; const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** The cells of the text: [{ line, cells, quoted }]. A line break inside quotes belongs to the cell. `line` is the number of its first line. */
function split(text, sep, line = 1) {
  const out = []; let cells = []; let quoted = []; let start = line; let i = 0;
  const end = () => { if (cells.length > 1 || cells[0] !== '' || quoted[0]) out.push({ line: start, cells, quoted }); cells = []; quoted = []; };
  while (i <= text.length) {
    let cell = '';
    if (text[i] === '"') {
      const open = line; i += 1;
      for (;;) { const q = text.indexOf('"', i); if (q < 0) fail(`line ${open}: a quote is opened and never closed`); cell += text.slice(i, q); i = q + 1; if (text[i] !== '"') break; cell += '"'; i += 1; }
      for (const c of cell) if (c === '\n') line += 1;
      while (text[i] === ' ') i += 1;
      if (i < text.length && text[i] !== sep && text[i] !== '\n' && !(text[i] === '\r' && text[i + 1] === '\n')) fail(`line ${line}: there is text after a closing quote (${show(text.slice(i, i + 12).split('\n')[0])}); a quote inside a cell is written twice`);
      quoted.push(true);
    } else { let j = i; while (j < text.length && text[j] !== sep && text[j] !== '\n') j += 1; cell = text.slice(i, j).replace(/\r$/, ''); i = j; quoted.push(false); }
    cells.push(cell); if (text[i] === '\r') i += 1;
    if (i >= text.length) { end(); break; }
    if (text[i] === '\n') { end(); line += 1; start = line; }
    i += 1;
    if (i === text.length && text[i - 1] === '\n') break;
  }
  return out;
}

/**
 * The separator: the sign that stands equally often in every line, not only in the head. "Ort;Preis, EUR" has one of each, and so has "Rom;1,50":
 * then the comma is the one that belongs to a name or a number. → { sep, doubt: the other sign, or null }
 */
function separatorOf(text) {
  const lines = []; let now = {}; let inside = false; let before = '\n';
  for (const c of `${text}\n`) {
    if (c === '"' && (inside || before === '\n' || SEPARATORS.includes(before))) inside = !inside; else if (!inside && c === '\n') { if (before !== '\n') lines.push(now); now = {}; if (lines.length === 50) break; } else if (!inside && SEPARATORS.includes(c)) now[c] = (now[c] ?? 0) + 1;
    if (c !== '\r') before = c;
  }
  const found = ['\t', ';', '|', ','].map((sep) => {
    const often = new Map(); for (const l of lines) if (l[sep]) often.set(l[sep], (often.get(l[sep]) ?? 0) + 1); const [count, times] = [...often].sort((a, b) => b[1] - a[1])[0] ?? [0, 0]; const share = times / (lines.length || 1);
    return { sep, count, share, head: count > 0 && lines[0][sep] === count };
  }).filter((f) => f.count && (f.head || f.share > 0.5)).sort((a, b) => b.head - a.head || b.share - a.share);
  return { sep: found[0]?.sep ?? ',', doubt: found[1]?.head && found[1].share === found[0].share ? found[1].sep : null };
}

/** A number as people write it, or null. `mark` is the decimal sign. (1,234) and $(1,234) are a loss of 1,234, "$ -" is Excel's zero; 007 and whole numbers of more than 15 digits are names. */
function numberOf(cell, mark) {
  let s = cell.trim().replace(/\u2212/g, '-'); let unit = ''; let sign = 1;
  s = s.replace(new RegExp(UNIT, 'gu'), (u) => { unit += u; return ''; }).trim(); if (unit.length > 1) return null; if (unit && unit !== '%' && /^[-–—]$/.test(s)) return { value: 0, unit, decimals: 0 };
  if (/^\(.*\)$/.test(s)) { s = s.slice(1, -1).trim(); sign = -1; if (/^[-+]/.test(s)) return null; }
  const m = /^([-+]?)\s*(.+)$/.exec(s); if (!m) return null; if (m[1] === '-') sign = -1;
  const group = mark === ',' ? '[. \u00A0\u2009\u202F\'’]' : '[, \u00A0\u2009\u202F\'’]'; const at = mark === ',' ? ',' : '\\.';
  const n = new RegExp(`^(\\d{1,3}(?:(${group})\\d{3}(?:\\2\\d{3})*)|\\d+)?(?:${at}(\\d+))?(?:[eE]([-+]?\\d{1,3}))?$`).exec(m[2]); if (!n || (n[1] === undefined && n[3] === undefined)) return null;
  const whole = (n[1] ?? '0').replace(/\D/g, ''); if (/^0\d/.test(whole) || whole.length > 15) return null;
  const value = sign * Number(`${whole}.${n[3] ?? '0'}e${n[4] ?? 0}`); return Number.isFinite(value) ? { value: value === 0 ? 0 : value, unit, decimals: Math.max(0, (n[3] ?? '').length - (n[4] ?? 0)), grouped: n[2] !== undefined } : null;
}
const ADDRESS = /^(?:(?:1?\d?\d|2[0-4]\d|25[0-5])(?:\.(?!$)|$)){4}$/;
/**
 * How far a column whose cells show the sign `mark` speaks for the other columns: 3 all its cells are numbers, 2 more than half (a price list with one "on
 * request"), 1 fewer (one 0,5 among notes), 0 it holds lists or names such as 1,2,3 or 01,02 or 1.1.2.
 */
function voiceOf(cells, mark) {
  const known = cells.filter((c) => !MISSING.has(c.trim().toLowerCase())); const bad = known.filter((c) => numberOf(c, mark) === null);
  return !bad.length ? 3 : bad.some((c) => /^\d+([.,])\s*\d+(?:\1\s*\d+)*$/.test(c.trim())) ? 0 : bad.length * 2 < known.length ? 2 : 1;
}
/**
 * What the cells of one column show about the decimal sign: 1.234,5 or 0,25 against 1,234.5 or 0.25. `either`: a cell like 1.234, when no other cell of the
 * column decides. `list`: the first cell like 1,2, when none shows that it is a number (a unit, a minus sign, thousands, an exponent, 0,5, 4,05 or 4805,10): it
 * may be a list of two, as 2019,2020 and 12,05 are. `price`: every such cell has two decimals. An address such as 192.168.100.200 shows nothing.
 */
function decimalOf(cells) {
  let comma = 0; let point = 0; let either = null; let list = null; let sure = false; let price = true;
  for (const c of cells) {
    const s = c.replace(new RegExp(`${UNIT.source}|[\\s()+\u2212-]`, 'gu'), ''); const power = /^\d+([.,])\d+e\d{1,3}$/i.exec(s); if (power) { if (power[1] === ',') { comma += 1; sure = true; } else point += 1; continue; } if (!/^\d[\d.,]*$/.test(s) || ADDRESS.test(s)) continue;
    if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) either ??= c.trim(); else if (/^(\d{1,3}(\.\d{3})+|\d+),\d+$/.test(s) || /^\d{1,3}(\.\d{3}){2,}$/.test(s)) { comma += 1; list ??= c.trim(); price &&= /^\d+,\d\d$/.test(s); sure ||= s !== c.replace(/\s/g, '') || /^0,|\.|\d\s\d{3},|^\d{4,},\d{1,3}$/.test(c.trim()) || (/,0/.test(s) && s.indexOf(',') * 2 + 1 !== s.length); } else if (/^(\d{1,3}(,\d{3})+|\d+)\.\d+$/.test(s) || /^\d{1,3}(,\d{3}){2,}$/.test(s)) point += 1;
  }
  return { mark: comma > point ? ',' : point ? '.' : null, either: comma || point ? null : either, list: comma > point && !sure ? list : null, price };
}

const real = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && (d <= 28 || d <= new Date(Date.UTC(y, m, 0)).getUTCDate());
// 2027-03 is a month, 4010-01 is an account: only years that a file of today can mean.
const MONTH = /^(?:1[89]|2[01])\d{2}-(?:0[1-9]|1[0-2])$/; const SLASH = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?: ?([ap]m))?)?$/i;
const WORD = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
/**
 * A year of two digits: 03/18/26, 01.02.27, Jan-27, 8-Mar-27, also with a time; "Mar 15" may be a day. CODE is written like 1.2.27 or 01-02-27, which may as
 * well be a chapter, a cost code or a version: it counts only in a column that is called Date, Day or the like and holds nothing but such days.
 */
const D2 = '(?:0?[1-9]|[12]\\d|3[01])'; const TWO = new RegExp(`^(?:${D2}/${D2}/|(?:0[1-9]|[12]\\d|3[01])\\.(?:0[1-9]|1[0-2])\\.|${D2}\\.?[ -]${WORD}[ -]'?|${WORD}(?:-'?| '))\\d{2}(?:[ ,]+\\d{1,2}:\\d{2}.*)?$`, 'i'); const CODE = new RegExp(`^(?:${D2}\\.(?:0?[1-9]|1[0-2])\\.|${D2}-${D2}-)\\d{2}$`); const DAYS = /(?<!up)(?:date|datum|day|tag|fecha|дата)$/iu;
/** Written like a day, but perhaps no real one, or with a year of two digits. */
const dayLike = (s) => SLASH.test(s) || /^\d{4}([-/.])\d{1,2}\1\d{1,2}(\D|$)/.test(s) || TWO.test(s) || dateOf(s, null) !== null;
// 7:40, 07:40:05Z, 9:05:33 AM EST. The name of a zone is left out: a time counts for the day that is written.
const TIME = '(?:[T ](\\d{1,2}):(\\d{2})(?::(\\d{2})(?:\\.\\d+)?)?(?: ?([AaPp][Mm]))?(Z|[-+]\\d{2}:?\\d{2})?(?: (?:[A-Z]{2,4}T|UTC|MEZ|MESZ)(?:[-+]\\d{1,2}(?::?\\d{2})?)?)?)?';
/** The hour of a clock with or without am and pm, as two digits, or null. */
const hourOf = (h, min, half) => { const pm = half?.toLowerCase() === 'pm'; return +min > 59 || (half ? +h < 1 || +h > 12 : +h > 23) ? null : pad(half ? (+h % 12) + (pm ? 12 : 0) : +h); };
/** 20261001 as banks write a day, or null. Only for a column that is called Date or the like, or that `types` calls one. */
const eightOf = (s) => { const m = /^((?:1[89]|2[01])\d\d|9999)(\d\d)(\d\d)$/.exec(s); return m && real(+m[1], +m[2], +m[3]) ? `${m[1]}-${m[2]}-${m[3]}` : null; };
/** An ISO date (2027-03-08, 2027-03, 2027-03-08T07:40), or null. order says how 03/04/2027 is meant. */
function dateOf(cell, order) {
  const s = cell.trim(); let m = new RegExp(`^(\\d{4})([-/.])(\\d{1,2})\\2(\\d{1,2})${TIME}$`).exec(s);
  if (m) { const hour = m[5] && hourOf(m[5], m[6], m[8]); return real(+m[1], +m[3], +m[4]) && hour !== null ? `${m[1]}-${pad(m[3])}-${pad(m[4])}${m[5] ? `T${hour}:${m[6]}${m[7] ? `:${m[7]}` : ''}${m[9] ?? ''}` : ''}` : null; }
  if (MONTH.test(s)) return s;
  const month = (w) => MONTHS.indexOf(w.toLowerCase().slice(0, 3)) + 1;
  m = new RegExp(`^(\\d{1,2})[ -]${WORD}[ ,-]+(\\d{4})$`, 'i').exec(s); if (m) return real(+m[3], month(m[2]), +m[1]) ? `${m[3]}-${pad(month(m[2]))}-${pad(m[1])}` : null;
  m = new RegExp(`^${WORD} (\\d{1,2}),? (\\d{4})$`, 'i').exec(s); if (m) return real(+m[3], month(m[1]), +m[2]) ? `${m[3]}-${pad(month(m[1]))}-${pad(m[2])}` : null;
  m = new RegExp(`^${WORD}[ -](\\d{4})$`, 'i').exec(s); if (m) return `${m[2]}-${pad(month(m[1]))}`;
  m = SLASH.exec(s); if (m && order) {
    const [d, mo] = order === 'dmy' ? [m[1], m[3]] : [m[3], m[1]]; const hour = m[5] && hourOf(m[5], m[6], m[8]); if (!real(+m[4], +mo, +d) || hour === null) return null;
    return `${m[4]}-${pad(mo)}-${pad(d)}${m[5] ? `T${hour}:${m[6]}${m[7] ? `:${m[7]}` : ''}` : ''}`;
  }
  return null;
}

/**
 * One wrong year (1926 among 2026, Excel's 1900-01-01, 9999-12-31) stretches every axis of time over the years between. Where up to a quarter of the days
 * lie more than 20 years from all others, the first of them is named.
 */
function farOff(name, known, days) {
  const count = new Map(); for (const d of days) count.set(+d.slice(0, 4), (count.get(+d.slice(0, 4)) ?? 0) + 1); const years = [...count.keys()].sort((a, b) => a - b); let before = 0; let low; let high;
  for (let i = 1; i < years.length; i += 1) {
    before += count.get(years[i - 1]); const few = Math.min(before, days.length - before); if (years[i] - years[i - 1] <= 20 || few * 4 > days.length) continue; const early = few === before;
    const at = days.findIndex((d) => (early ? +d.slice(0, 4) <= years[i - 1] : +d.slice(0, 4) >= years[i])); const cell = `line ${known[at].line}: ${show(known[at].text.trim())}${few > 1 ? ` (and ${few - 1} more)` : ''}`; if (early) low = cell; else high ??= cell;
  }
  return low || high ? `column "${name}", ${[low, high].filter(Boolean).join(' and ')}: more than 20 years from all other dates. Is the year right? If so, set types: { ${show(name)}: "date" }` : undefined;
}

/** Two ways of writing one number, as 1.1 and 1.10: names of chapters or versions, which as numbers would fall into one group. */
function twice(cells) {
  const seen = new Map(); for (const c of cells) { const s = c.text.trim(); if (!/^\d+[.,]\d+$/.test(s)) continue; const key = s.replace(/0+$/, ''); const first = seen.get(key); if (first === undefined) seen.set(key, s); else if (first !== s) return [first, s]; }
  return null;
}
/** Names of columns whose 1.1 is a chapter or a version, so that it shows nothing about the decimal sign of the file. Level, position and item are not among them: a water level is measured. */
const CHAPTER = /^pos\.?$|(?:^|[^\p{L}])(?:nr|no|kapitel|chapter|(?<!cross[ _-])section|abschnitt|version|code|id)\.?$/iu;

/** The type of a column from its cells, or a word about why it stays text. */
function typeOf(name, cells, mark, dates, wanted) {
  const known = cells.filter((c) => !MISSING.has(c.text.trim().toLowerCase())); const some = new Set(known); const at = (c) => `line ${c.line}: ${show(c.text.trim())}`;
  const empty = cells.length - known.length; const asText = (warning) => ({ type: 'text', values: cells.map((c) => (c.text.trim() === '' ? null : c.text.trim())), warning });
  const numbers = () => {
    const got = known.map((c) => numberOf(c.text, mark)); const bad = known.filter((_, i) => got[i] === null); const units = [...new Set(got.filter(Boolean).map((g) => g.unit))];
    const done = () => { let k = 0; return { type: 'number', values: cells.map((c) => (some.has(c) ? got[k++].value : null)), unit: units[0] ?? '', decimals: got.reduce((a, g) => Math.max(a, g.decimals), 0), grouped: got.some((g) => g.grouped) }; };
    return { bad, units, done, share: known.length ? 1 - bad.length / known.length : 0 };
  };
  if (wanted === 'text' || (!wanted && known.length && known.every((c) => ADDRESS.test(c.text.trim())))) return asText();
  if (wanted === 'number') { const n = numbers(); if (n.bad.length) fail(`column "${name}", ${at(n.bad[0])} is not a number`); if (n.units.length > 1) fail(`column "${name}" holds numbers in ${n.units.map((u) => u || 'no unit').join(' and ')}`); return n.done(); }
  const slash = known.filter((c) => SLASH.test(c.text.trim())); let order = dates; let twoWays = false; let both = null;
  if (slash.length && !order) { const parts = slash.map((c) => SLASH.exec(c.text.trim())); const first = parts.findIndex((p) => +p[1] > 12); const second = parts.findIndex((p) => +p[3] > 12); if (first < 0 !== second < 0) order = first < 0 ? 'mdy' : 'dmy'; else if (first < 0) twoWays = true; else both = [slash[first], slash[second]]; }
  const eight = wanted === 'date' || DAYS.test(name); const days = known.map((c) => dateOf(c.text, order) ?? (eight ? eightOf(c.text.trim()) : null));
  if (known.length && days.every(Boolean)) { let k = 0; return { type: 'date', values: cells.map((c) => (some.has(c) ? days[k++] : null)), warning: wanted ? undefined : farOff(name, known, days) }; }
  if (wanted === 'date') fail(`column "${name}", ${at(known.find((_, i) => days[i] === null) ?? { line: 1, text: '' })} is not a date${twoWays ? '; say with dates: "dmy" or "mdy" what comes first' : ''}`);
  if (both) return asText(`column "${name}" stays text: ${at(both[0])} begins with the day, ${at(both[1])} with the month`);
  if (twoWays && known.every((c, i) => days[i] || SLASH.test(c.text.trim()))) return asText(`column "${name}", ${at(slash[0])} can be read in two ways, so it stays text; say with dates: "dmy" (day first) or "mdy" (month first)`);
  if (!known.length) return { type: 'text', values: cells.map(() => null), warning: empty ? `column "${name}" is empty` : undefined };
  const n = numbers(); if (!n.bad.length && n.units.length === 1 && !(eight && days.filter(Boolean).length * 2 >= known.length)) return n.done();
  if (n.units.length > 1 && !n.bad.length) return asText(`column "${name}" mixes ${n.units.map((u) => u || 'numbers without a unit').join(' and ')}, so it stays text`);
  const like = known.filter((c, i) => days[i] || dayLike(c.text.trim())); const codes = DAYS.test(name) && known.every((c) => dayLike(c.text.trim()) || CODE.test(c.text.trim())); if (codes || like.length * 2 >= known.length) {
    const odd = known.filter((c, i) => !days[i] && !(twoWays && SLASH.test(c.text.trim()))); const first = odd[0].text.trim(); const short = TWO.test(first) || (codes && CODE.test(first));
    return asText(short ? `column "${name}", ${at(odd[0])} has a year of two digits, so it stays text; write the year with four` : `column "${name}" stays text because ${odd.length} of ${known.length} cells ${odd.length === 1 ? 'is no date' : 'are no dates'}, the first in ${at(odd[0])}`);
  }
  return asText(n.share >= 0.5 ? `column "${name}" stays text because of ${n.bad.length} of ${known.length} cells, the first in ${at(n.bad[0])}` : undefined);
}

const TOTAL = /^(?:(?:grand|sub)[ -]?)?totals?(?![\p{L}\d])|^(?:gesamt|zwischen)?summe(?!\p{L})|^gesamt$|^sum$|^(?:итого|всего)(?!\p{L})/iu;
/** A last row of totals, which would double every sum: it alone has no date, and it is called Total, or one of its numbers is the sum of those above. → { date, why } or null */
function totalsLine(columns, values) {
  const end = (values[0]?.length ?? 0) - 1; const date = columns.findIndex((c, i) => c.type === 'date' && c.missing === 1 && values[i][end] === null); if (end < 2 || date < 0) return null;
  const numbers = columns.map((_, i) => i).filter((i) => columns[i].type === 'number' && values[i][end]); if (!numbers.length) return null;
  const word = columns.findIndex((c, i) => c.type === 'text' && TOTAL.test(values[i][end] ?? '')); if (word >= 0) return { date: columns[date].name, why: `"${columns[word].name}" is ${show(values[word][end])}` };
  const sum = numbers.find((i) => { const above = values[i].slice(0, end).filter(Boolean); const all = above.reduce((a, v) => a + v, 0); return above.length > 1 && Math.abs(all - values[i][end]) <= 10 ** -columns[i].decimals / 2 + Math.abs(all) * 1e-12; });
  return sum === undefined ? null : { date: columns[date].name, why: `its "${columns[sum].name}" is the sum of the lines above` };
}

/**
 * A CSV text to typed rows. options: separator (',' ';' tab or '|'), decimal ('.' or ','), dates ('dmy' or 'mdy'), types ({ column: 'text' | 'number' | 'date' }).
 * → { columns: [{ name, type, missing, unit?, decimals?, grouped? (true: written with a sign between the thousands) }], rows: [{ column: text | number | ISO date | null }], warnings: [sentence], separator, decimal }
 */
export function readCsv(text, options) {
  const o = optionsOf(options, ['separator', 'decimal', 'dates', 'types'], 'options'); if (typeof text !== 'string') fail('text must be a string: the content of the file, for example await (await fetch("./data.csv")).text()');
  if (text.startsWith('PK\u0003\u0004')) fail('this is a workbook (.xlsx), not a CSV file: save the sheet as "CSV UTF-8" first'); if (/^\s*<(!doctype|html)/i.test(text)) fail('this is a web page, not a CSV file: the address probably leads to a sign-in or an error page'); if (text.includes('\u0000')) fail('the text holds zero bytes: the file is not UTF-8 (perhaps UTF-16); save it as "CSV UTF-8"');
  let s = text.replace(/^\uFEFF/, '').replace(/\r(?!\n)/g, '\n'); const warnings = []; const said = /^sep=(.)\r?\n/i.exec(s); if (said) s = s.slice(said[0].length); if (s.includes('\uFFFD')) warnings.push('some letters could not be read: the file is not UTF-8; save it as "CSV UTF-8"');
  if (o.separator !== undefined && o.separator !== null && (typeof o.separator !== 'string' || o.separator.length !== 1 || /["\r\n]/.test(o.separator))) fail(`options.separator must be one character, got ${show(o.separator)}`); const guess = o.separator || said ? null : separatorOf(s); const sep = o.separator ?? said?.[1] ?? guess.sep;
  const lines = split(s, sep, said ? 2 : 1).filter((l) => l.quoted.some(Boolean) || l.cells.some((c) => c.trim() !== '')); if (!lines.length) fail('the file is empty'); /* Excel leaves lines of nothing but separators under a table */ const head = lines.shift().cells.map((c) => c.trim()); if (lines.length > LIMITS.rows) fail(`the file has ${lines.length} rows; the limit is ${LIMITS.rows}. Summarise it first`);
  while (head.length > 1 && head.at(-1) === '' && lines.every((l) => (l.cells[head.length - 1] ?? '').trim() === '')) head.pop(); if (head.length > LIMITS.columns) fail(`the file has ${head.length} columns; the limit is ${LIMITS.columns}`);
  const names = []; head.forEach((h, i) => { let name = h || `Column ${i + 1}`; if (!h) warnings.push(`column ${i + 1} has no name; it is called "${name}"`); for (let k = 2; names.includes(name); k += 1) { name = `${h || `Column ${i + 1}`} (${k})`; if (!names.includes(name)) warnings.push(`two columns are called "${h}"; the later one is now "${name}"`); } names.push(name); });
  const short = []; for (const l of lines) { if (l.cells.length < names.length) { short.push(l.line); while (l.cells.length < names.length) l.cells.push(''); } else if (l.cells.slice(names.length).some((c) => c.trim() !== '')) fail(`line ${l.line} has ${l.cells.length} cells, the head has ${names.length}: a cell that holds ${sep === '\t' ? 'a tab' : show(sep)} must stand in quotes`); }
  if (short.length) warnings.push(`${short.length === 1 ? `line ${short[0]} has` : `${short.length} lines have`} fewer cells than the head${short.length > 1 ? ` (the first is line ${short[0]})` : ''}; what is not there is missing`);
  const types = o.types ?? {}; if (!plain(types)) fail('options.types must be an object'); for (const [k, v] of Object.entries(types)) { if (!names.includes(k)) fail(`options.types names "${k}", which is not a column; there are ${names.join(', ')}`); oneOf(v, ['text', 'number', 'date'], `options.types["${k}"]`); }
  const cellsOf = names.map((_, i) => lines.map((l) => ({ text: l.cells[i], line: l.line }))); oneOf(o.decimal, ['.', ','], 'options.decimal');
  // Each column shows its own sign, whatever "decimal" says: that answers for the columns that decide nothing. Chapters 1.1 say nothing about a turnover of 1.234.
  const shown = names.map((n, i) => (types[n] === 'text' || types[n] === 'date' ? { mark: null, either: null, list: null } : decimalOf(cellsOf[i].map((c) => c.text)))); for (const [i, n] of names.entries()) { if (types[n] === 'number') shown[i].list = null; shown[i].voice = shown[i].mark ? voiceOf(cellsOf[i].map((c) => c.text), shown[i].mark) : 0; }
  const points = shown.filter((d, i) => d.mark === '.' && d.voice > 1 && !CHAPTER.test(names[i])).length; const dotted = cellsOf.some((cells) => cells.slice(0, 200).some((c) => /^\s*\d{1,2}\.\d{1,2}\.\d{4}(?!\d)/.test(c.text)));
  // "12,50" may be a number or a list, above all between commas. Where another column (or a day like 13.01.2027) shows that the file writes 0,5, a price is a price; the rest is asked about.
  const proof = dotted || shown.some((d) => d.mark === ',' && d.voice > (sep === ',' ? 2 : 1) && (!d.list || (sep !== ',' && (d.price || !points)))); const lists = shown.map((d) => (o.decimal !== ',' && d.voice > 1 && d.list && !(d.price && proof) && (sep === ',' || (points > 0 && !proof)) ? d.list : null));
  // A column that decides nothing follows the file: 1.234 is 1234 where others write 12,50. Lists that look like no price count only where nothing else does, and not over a cell like 1,200.
  // What may be lists throughout ("12,14") does not outvote as many columns that write 10.50.
  const comma = shown.filter((d) => d.mark === ',' && d.voice > 1); const listed = lists.filter(Boolean).length; const commas = listed === comma.length && listed <= points ? 0 : shown.filter((d, i) => comma.includes(d) && (!lists[i] || d.price)).length; const unsure = !commas && !points && lists.some(Boolean);
  const mark = o.decimal ?? (commas || (unsure && !shown.some((d) => d.either?.includes(','))) ? ',' : '.'); // With decimal ".", a "1,2" between commas is a list; "12,50", and what stands between ; or tabs, stays a number.
  const listOf = (i) => o.decimal === '.' && lists[i] && sep === ',' && !shown[i].price && !proof; const markOf = (i) => (listOf(i) ? '.' : shown[i].mark ?? mark); const hint = shown.some((d) => d.mark === ',' && d.voice === 1 && !d.list);
  /** Whether a cell like 1.234 can be meant the other way: it is asked about unless the whole file writes numbers in one way. */
  const open = (e) => hint || (e.includes(',') ? sep !== ',' || commas > 0 || lists.some(Boolean) || (dotted && !/\d\s*[$£€¥₹₩]$/.test(e)) : commas ? points > 0 || !proof : sep !== ',' || lists.some(Boolean) || dotted || /\d\s*[$£€¥₹₩]$/.test(e));
  const inNumber = (c) => /^[^\d,]*\d[\d.\s]*,\d+[^\d,]*$/.test(c) || !c.includes(','); if (guess?.doubt && !(guess.doubt === ',' && lines.every((l) => l.cells.every(inNumber)))) warnings.push(`${sep === '\t' ? 'a tab' : show(sep)} and ${show(guess.doubt)} stand equally often in every line; ${sep === '\t' ? 'the tab' : show(sep)} is taken as the separator. If that is wrong, set separator: ${show(guess.doubt)}`);
  const dates = oneOf(o.dates, ['dmy', 'mdy'], 'options.dates', null);
  const columns = []; const values = names.map((name, i) => {
    const t = typeOf(name, cellsOf[i], markOf(i), dates, types[name]); if (t.warning) warnings.push(t.warning); const e = shown[i].either; const sign = e && /[.,]/.exec(e)[0];
    if (lists[i] && t.type === 'number') warnings.push(`column "${name}": ${show(lists[i])} is read as a number with "," as the decimal sign; if that is right, set ${o.decimal ? `types: { ${show(name)}: "number" }` : 'decimal: ","'}; if it is a list, set types: { ${show(name)}: "text" }`);
    if (listOf(i) && t.type === 'text') warnings.push(`column "${name}" stays text: ${show(lists[i])} has a ",", and decimal is "."; if it is a list, set types: { ${show(name)}: "text" }, if it is a number, "number"`);
    if (e && t.type === 'number' && !o.decimal && open(e)) warnings.push(`column "${name}": ${show(e)} is read with "${sign}" ${sign === mark ? 'as the decimal sign' : 'between thousands'}; if that is right, set decimal: "${mark}", if not, set decimal: "${mark === '.' ? ',' : '.'}"`);
    const same = t.type === 'number' && !types[name] && !t.unit && t.decimals > 1 ? twice(cellsOf[i]) : null; if (same) warnings.push(`column "${name}": ${show(same[0])} and ${show(same[1])} are read as the same number; if they are names, set types: { ${show(name)}: "text" }, if they are numbers, "number"`);
    columns.push({ name, type: t.type, missing: t.values.filter((v) => v === null).length, ...(t.type === 'number' ? { unit: t.unit, decimals: t.decimals, ...(t.grouped ? { grouped: true } : {}) } : {}) }); return t.values;
  });
  const totals = totalsLine(columns, values); if (totals) warnings.push(`line ${lines.at(-1).line} has no "${totals.date}", which all others have, and ${totals.why}: it looks like a line of totals, and it is counted with the others. If it is one, take it out of the file; if not, write its date`);
  return { columns, rows: lines.map((_, r) => Object.fromEntries(names.map((n, i) => [n, values[i][r]]))), warnings, separator: sep, decimal: mark };
}

// ------------------------------------------------------------------ rows
const has = (v) => v !== null && v !== undefined;
const rowsOf = (rows) => (Array.isArray(rows) ? rows : fail('rows must be a list of objects, for example readCsv(text).rows'));
function columnOf(rows, name, path) {
  if (typeof name !== 'string' || !name) fail(`${path} must be the name of a column`); if (rows.length && !rows.some((r) => plain(r) && Object.hasOwn(r, name))) fail(`${path} names "${name}", which no row has; there are ${Object.keys(rows[0] ?? {}).join(', ')}`); return name;
}
/** The different values of a column in their order: numbers and dates rising, texts as they come first. Missing ones are left out. */
export function distinct(rows, column) {
  columnOf(rowsOf(rows), column, 'column'); const all = [...new Set(rows.map((r) => r[column]).filter(has))]; if (all.every((v) => typeof v === 'number')) return all.sort((a, b) => a - b); return all.length && all.every((v) => ISO.test(v)) ? all.sort() : all;
}
/** The ends of a time as parts of an ISO date: '2027', '2027-02', '2027-02-08', '2027-Q1'. Anything else would be compared letter by letter and give wrong rows without a word. */
function bounds(rows, name, w) {
  const one = rows.find((r) => has(r[name]))?.[name]; const time = typeof one === 'string' && ISO.test(one); if (!time && typeof one !== 'number') return w; const out = {};
  const least = time ? rows.reduce((n, r) => (has(r[name]) ? Math.min(n, r[name].length) : n), Infinity) : 0; // 7: months without days, 10: days, more: with a time
  for (const end of ['from', 'to']) {
    const v = w[end]; if (v === undefined) continue; if (!time) { if (typeof v !== 'number' || Number.isNaN(v)) fail(`where["${name}"].${end} must be a number, got ${show(v)}`); out[end] = v; continue; }
    const q = /^(\d{4})-Q([1-4])$/.exec(v); if (!q && !(typeof v === 'string' && (/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(v) || ISO.test(v)))) fail(`where["${name}"].${end} must be a year, a quarter, a month or a day such as "2027", "2027-Q1", "2027-02" or "2027-02-08", got ${show(v)}`); out[end] = q ? `${q[1]}-${pad(q[2] * 3 - (end === 'from' ? 2 : 0))}` : v;
    // A column of months knows February, not its first days: a day that begins or ends a month stands for the month, another one is no question to this column.
    if (least <= 10 && out[end].length > least) { const rest = v.slice(least); const edge = end === 'from' ? /^(-01)?(T00:00(:00(\.0+)?)?Z?)?$/.test(rest) : /^(-\d\d)?(T23:59(:59(\.\d+)?)?Z?)?$/.test(rest) && (least > 7 || +v.slice(8, 10) >= new Date(Date.UTC(+v.slice(0, 4), +v.slice(5, 7), 0)).getUTCDate()); if (!edge) fail(`where["${name}"].${end} ${show(v)} lies inside a ${least === 7 ? 'month' : 'day'}, and the column holds ${least === 7 ? 'months' : 'days'}; take ${show(v.slice(0, least))} or another ${least === 7 ? 'month' : 'day'}`); out[end] = v.slice(0, least); }
  }
  return out;
}
/** The rows that fit: { column: value }, { column: [values] }, { column: { from, to } } (both ends belong to it, a day also to its month) or { column: (value, row) => true }. */
export function filterRows(rows, where) {
  rowsOf(rows); if (!plain(where)) fail('where must be an object like { Route: "Harbour Loop" }');
  const tests = Object.entries(where).filter(([, w]) => w !== undefined).map(([name, w]) => {
    columnOf(rows, name, 'where'); if (typeof w === 'function') return (r) => w(r[name], r); if (Array.isArray(w)) { const set = new Set(w); return (r) => set.has(r[name]); }
    if (!plain(w)) return (r) => (r[name] ?? null) === w; const { from, to } = bounds(rows, name, optionsOf(w, ['from', 'to'], `where["${name}"]`)); const full = (t) => t.replace(/^(.{13}:\d\d)(?!:)/, '$1:00'); const near = (v, end) => (typeof v === 'string' && typeof end === 'string' && ISO.test(v) ? (end.length > 16 ? full(v) : v).slice(0, end.length) : v); // 07:40 is 07:40:00
    return (r) => { const v = r[name] ?? null; return v !== null && (from === undefined || near(v, from) >= from) && (to === undefined || near(v, to) <= to); };
  });
  return rows.filter((r) => tests.every((t) => t(r)));
}

/** A sum that does not drift: 0.1 ten times is 1. */
function sumOf(list) { let sum = 0; let rest = 0; for (const v of list) { const t = sum + v; rest += Math.abs(sum) >= Math.abs(v) ? sum - t + v : v - t + sum; sum = t; } const all = sum + rest; return Number.isFinite(all) ? Number(all.toPrecision(15)) : fail('the sum is too large for a number'); }
const HOW = {
  sum: sumOf, mean: (l) => Number((sumOf(l) / l.length).toPrecision(15)), median: (l) => { const s = [...l].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : Number(((s[m - 1] + s[m]) / 2).toPrecision(15)); },
  min: (l) => l.reduce((a, b) => Math.min(a, b)), max: (l) => l.reduce((a, b) => Math.max(a, b)),
};
/**
 * One number for many rows. No known value gives null, never 0; `count` counts rows (or known values of a column), `distinct` its different values.
 * per: a second column; the result is the sum of `value` over the sum of `per` (on time per departure, cost per hour). A mean of daily rates would
 * count a day with one departure as much as a day with forty.
 */
export function measure(rows, options) {
  const o = optionsOf(options, ['value', 'how', 'per'], 'options'); if (o.per !== undefined) {
    if (o.value === undefined || !(o.how === undefined || o.how === 'sum')) fail('options.per divides one sum by another: name the column with options.value and leave options.how out'); columnOf(rowsOf(rows), o.per, 'options.per'); columnOf(rows, o.value, 'options.value');
    const both = rows.filter((r) => has(r[o.value]) && has(r[o.per])); const below = measure(both, { value: o.per }); return below ? Number((measure(both, { value: o.value }) / below).toPrecision(15)) : null;
  }
  const how = oneOf(o.how, MEASURES, 'options.how', o.value === undefined ? 'count' : 'sum'); rowsOf(rows); if (o.value === undefined) { if (how !== 'count') fail(`options.value must name the column for "${how}"`); return rows.length; }
  columnOf(rows, o.value, 'options.value'); const known = rows.map((r) => r[o.value]).filter(has); if (how === 'count') return known.length; if (how === 'distinct') return new Set(known).size;
  const odd = known.filter((v) => typeof v !== 'number' || !Number.isFinite(v)); const bad = odd.find((v) => !Number.isFinite(Number(v))) ?? odd[0]; if (odd.length) fail(`column "${o.value}" holds ${show(bad)}: "${how}" needs numbers`); return known.length ? HOW[how](known) : null;
}

// ------------------------------------------------------------------ groups
const ISO = /^(?:(?:1[89]|2[01])\d{2}-(?:0[1-9]|1[0-2])|\d{4}-\d{2}-\d{2}(?:T[\d:.+Z-]*)?)$/; const DAY = 86400000; const utc = (iso) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`); const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
/** An ISO date that is in the calendar. With one 2027-02-30 among them the values are texts, as in readCsv: on an axis of time its row would be in no number. */
const isDate = (v) => typeof v === 'string' && ISO.test(v) && (v.length === 7 || real(+v.slice(0, 4), +v.slice(5, 7), +v.slice(8, 10)));
const PERIOD = {
  day: (d) => d.slice(0, 10), week: (d) => { const t = utc(d); return iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY); }, month: (d) => d.slice(0, 7), quarter: (d) => `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}`, year: (d) => d.slice(0, 4),
};
const NEXT = {
  day: (k) => iso(utc(k) + DAY), week: (k) => iso(utc(k) + 7 * DAY), month: (k) => (k.slice(5) === '12' ? `${+k.slice(0, 4) + 1}-01` : `${k.slice(0, 5)}${pad(+k.slice(5) + 1)}`), quarter: (k) => (k.endsWith('4') ? `${+k.slice(0, 4) + 1}-Q1` : `${k.slice(0, 6)}${+k.slice(6) + 1}`), year: (k) => String(+k + 1),
};
/** A day, month, quarter or year of `summarise` in words: '2027-02' → 'Feb 2027', '2027-02-08' → '8 Feb', '2027-Q1' → 'Q1 2027'. options: lang ('en-GB'), year (true: also for a day). */
export function periodName(key, options) {
  const o = optionsOf(options, ['lang', 'year'], 'options'); const s = String(key); const q = /^(\d{4})-Q([1-4])$/.exec(s); if (q) return `Q${q[2]} ${q[1]}`; if (/^\d{4}$/.test(s)) return s; if (!isDate(s) && !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(s)) fail(`${show(key)} is not a day, month, quarter or year of summarise`);
  const day = s.length > 7; let format; try { format = new Intl.DateTimeFormat(o.lang ?? 'en-GB', { timeZone: 'UTC', month: 'short', ...(day ? { day: 'numeric' } : {}), ...(!day || o.year ? { year: 'numeric' } : {}) }); } catch { fail(`options.lang ${show(o.lang)} is not a language tag such as "en-GB"`); } return format.format(new Date(day ? utc(s) : utc(`${s}-01`)));
}
/** Days up to five weeks, months up to four years, then years. Weeks and quarters only when they are asked for. */
function stepOf(values, wanted) {
  const monthly = values.some((v) => v.length === 7); if (wanted) { if (monthly && (wanted === 'day' || wanted === 'week')) fail(`options.step "${wanted}" needs days, but the column holds months`); return wanted; }
  const days = values.map((v) => utc(v.length === 7 ? `${v}-01` : v)); const span = (days.reduce((a, b) => Math.max(a, b)) - days.reduce((a, b) => Math.min(a, b))) / DAY; return span > 1461 ? 'year' : span > 35 || monthly ? 'month' : 'day';
}

/**
 * Rows to { categories, series, step?, missing }, as every chart of the chart kit takes them.
 *   by      the column of the categories. A date column is put into periods (step: day, week, month, quarter, year; else by the length of the
 *           time shown), and a period without rows stays in the row as null (count: 0), so that a gap is seen; step 'none' leaves the texts as they are
 *           (codes such as 2010-01). Numbers rise, texts come as in the file.
 *   value, how   the column and what to do with it: sum (default), mean, median, min, max, count, distinct. Without value: the number of rows.
 *   per     a second column: the sum of `value` over the sum of `per`, for every rate
 *   split   a second column: one series for each of its values
 *   order   'desc' or 'asc' by the total, or 'name'; not for dates
 *   limit, most   so many categories and so many series; the rest is taken together as `other` ("Other") and worked out from its own rows;
 *           a value that is called so in the file belongs to the rest
 * `missing` counts the rows without a value, a category or a series; they are in no number of the result.
 */
export function summarise(rows, options) {
  const o = optionsOf(options, ['by', 'value', 'how', 'per', 'split', 'step', 'order', 'limit', 'most', 'other', 'name'], 'options'); rowsOf(rows); columnOf(rows, o.by, 'options.by'); if (o.split !== undefined) columnOf(rows, o.split, 'options.split');
  const how = oneOf(o.how, MEASURES, 'options.how', o.value === undefined ? 'count' : 'sum'); if (o.value === undefined && how !== 'count') fail(`options.value must name the column for "${how}"`); if (o.value !== undefined) columnOf(rows, o.value, 'options.value'); if (o.per !== undefined) columnOf(rows, o.per, 'options.per'); const ask = { value: o.value, how: o.how, per: o.per };
  const order = oneOf(o.order, ['asc', 'desc', 'name', 'file'], 'options.order', null); const plainText = o.step === 'none'; const step = plainText ? null : oneOf(o.step, [...STEPS, 'none'], 'options.step', null); const other = o.other ?? 'Other'; if (typeof other !== 'string' || !other) fail('options.other must be a text');
  for (const k of ['limit', 'most']) if (o[k] !== undefined && (!Number.isInteger(o[k]) || o[k] < 1)) fail(`options.${k} must be a whole number from 1`);
  const used = rows.filter((r) => has(r[o.by]) && (o.split === undefined || has(r[o.split])) && (o.value === undefined || has(r[o.value])) && (o.per === undefined || has(r[o.per]))); const missing = rows.length - used.length;
  // Periods are laid over every row that has a date, so that a series without values at the end does not shorten the axis.
  const dated = rows.map((r) => r[o.by]).filter(has); const time = !plainText && dated.length > 0 && dated.every(isDate); if (step && dated.length && !time) fail(`options.step needs a date column, and "${o.by}" holds ${show(dated.find((v) => !isDate(v)))}`); if (time && (order || o.limit)) fail(`options.${order ? 'order' : 'limit'} is not for dates: they stand in their order, use filterRows for a shorter time`);
  const period = time ? stepOf(dated, step) : null; const keyOf = time ? PERIOD[period] : (v) => v;
  const total = (list) => measure(list, ask) ?? -Infinity; const groups = (list, key) => { const m = new Map(); for (const r of list) { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
  /** The largest n values by their own rows; everything else goes by one name. A value that has this name already ("Other" in the file) belongs to it, however large it is. */
  const keep = (list, column, n, word) => { const m = groups(list, (r) => r[column]); if (n === undefined || m.size <= n) return (v) => v; if (n < 2) fail(`options.${word} must be at least 2 when there is a rest to show`); const best = new Set([...m].filter(([k]) => k !== other).sort((a, b) => total(b[1]) - total(a[1])).slice(0, n - 1).map(([k]) => k)); return (v) => (best.has(v) ? v : other); };
  const short = keep(used, o.by, o.limit, 'limit'); const key = (r) => (time ? keyOf(r[o.by]) : short(r[o.by])); const byCategory = groups(used, key); let categories;
  if (time) { const keys = dated.map(keyOf).sort(); categories = []; for (let k = keys[0]; ; k = NEXT[period](k)) { categories.push(k); if (k === keys.at(-1)) break; if (categories.length >= LIMITS.categories) fail(`the time from ${keys[0]} to ${keys.at(-1)} has more than ${LIMITS.categories} steps of a ${period}; take a longer step`); } }
  else {
    categories = [...byCategory.keys()]; if (categories.length > LIMITS.categories) fail(`"${o.by}" has ${categories.length} different values; use options.limit`); const sum = new Map([...byCategory].map(([k, l]) => [k, total(l)]));
    if (order === 'asc' || order === 'desc') categories.sort((a, b) => (order === 'asc' ? sum.get(a) - sum.get(b) : sum.get(b) - sum.get(a)) || 0); else if (order === 'name') categories.sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en', { numeric: true }))); else if (order !== 'file' && categories.every((c) => typeof c === 'number' || (o.limit && c === other))) categories.sort((a, b) => (a === other) - (b === other) || a - b);
    if (categories.includes(other) && o.limit) categories = [...categories.filter((c) => c !== other), other];
  }
  const label = o.split === undefined ? null : keep(used, o.split, o.most, 'most'); let names = label ? [...new Set(distinct(used, o.split).map(label))] : [null]; if (label && names.includes(other)) names = [...names.filter((n) => n !== other), other];
  const cell = groups(used, (r) => JSON.stringify([key(r), label ? label(r[o.split]) : null])); const none = how === 'count' || how === 'distinct' ? 0 : null; const name = o.name ?? (o.value === undefined ? 'Rows' : o.value);
  return { categories: categories.map((c) => (typeof c === 'boolean' ? String(c) : c)), series: names.map((n) => ({ name: n === null ? name : String(n), values: categories.map((c) => { const l = cell.get(JSON.stringify([c, n])); return l ? measure(l, ask) : none; }) })), ...(period ? { step: period } : {}), missing };
}

/**
 * The last period with a value and the one that stands before it (`back` steps: 1, or 12 for the same month of the year before):
 * { period, value, previousPeriod, previous, change, ratio }. ratio is change / |previous|, null when there is nothing to compare or it is 0.
 */
export function latest(rows, options) {
  const o = optionsOf(options, ['by', 'value', 'how', 'per', 'step', 'back'], 'options'); const back = o.back ?? 1; if (!Number.isInteger(back) || back < 1) fail('options.back must be a whole number from 1'); const { back: _, ...rest } = o; const s = summarise(rows, rest); if (s.categories.length && !s.step && !s.categories.every((c) => typeof c === 'number')) fail(`options.by must be a column of dates or numbers, and "${o.by}" is neither`);
  const v = s.series[0]?.values ?? []; let i = v.length - 1; while (i >= 0 && v[i] === null) i -= 1; if (i < 0) return { period: null, value: null, previousPeriod: null, previous: null, change: null, ratio: null };
  const previous = v[i - back] ?? null; const change = previous === null ? null : Number((v[i] - previous).toPrecision(15)); return { period: s.categories[i], value: v[i], previousPeriod: s.categories[i - back] ?? null, previous, change, ratio: change === null || previous === 0 ? null : change / Math.abs(previous) };
}

/**
 * Rows to a CSV text for a download (UTF-8 with a mark that Excel understands). A text that a spreadsheet would run as a formula gets a ' in front.
 * columns: names, or the `columns` of readCsv; with those a number keeps its unit ($5, 12%).
 */
export function writeCsv(rows, columns) {
  rowsOf(rows); const list = columns ?? Object.keys(rows[0] ?? {}); if (!Array.isArray(list) || list.some((c) => typeof (c?.name ?? c) !== 'string')) fail('columns must be a list of column names, or the columns of readCsv'); const names = list.map((c) => c.name ?? c); names.forEach((n) => columnOf(rows, n, 'columns')); const units = list.map((c) => c.unit ?? '');
  const cell = (v, unit = '') => { if (v === null || v === undefined) return ''; if (typeof v === 'number') return unit === '%' ? `${v}%` : `${v < 0 ? '-' : ''}${unit}${Math.abs(v)}`; const s = /^[=+\-@\t\r]/.test(String(v)) ? `'${v}` : String(v); return /[",\r\n;]|^\s|\s$/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  return `\uFEFF${[names.map((n) => cell(n)), ...rows.map((r) => names.map((n, i) => cell(r[n], units[i])))].map((l) => l.join(',')).join('\r\n')}\r\n`;
}
