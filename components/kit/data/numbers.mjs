/**
 * Data kit, numbers: is 1.234 in a file 1.234 or 1234? One rule answers it for the whole file.
 *
 *  1. A cell shows a comma if only a decimal comma makes a number of it (12,5  1.234,56  1.234.567), a point if only a
 *     decimal point does (12.5  1,234.56). It is open if both do (1.234  1,234). Everything else shows nothing.
 *  2. A column is strong evidence for a sign if two of its cells show it, most of the others are numbers or empty, and it can
 *     be neither lists (1,2) nor chapters, versions or days (1.1  0.10  13.01). One cell is enough beside open ones if it tells
 *     what their sign does, as 1.234,50 and 0.567 do. Whatever else shows a sign is weak evidence, 12,50 EUR too; a single cell
 *     among words is only a doubt.
 *  3. Open cells are read with the sign of more strong columns, else of more weak ones, else as whole thousands; with the
 *     point where nothing shows a sign. A column that shows a sign itself keeps it, whatever the others say; only a single
 *     cell among open ones is a slip if a strong column or the caller says otherwise.
 *  4. Nothing is asked if the caller gave `decimal`, or if nothing, not even a doubt, speaks for the other sign and either
 *     a strong column stands or the point is taken in a file with commas between its cells, where one expects it.
 *  5. In every other case each column with open cells is asked about, with both readings; also one that shows the other sign
 *     than the caller gave.
 *
 * So whatever speaks for the other sign, be it a single odd cell, raises the question. README.md lists what nobody can see.
 * Original code.
 */
const MISSING = new Set(['', '-', '–', '—', '.', '..', 'n/a', 'na', '#n/a', 'null', 'nan']);
export const isMissing = (text) => MISSING.has(text.trim().toLowerCase());
const ADDRESS = /^(?:(?:1?\d?\d|2[0-4]\d|25[0-5])(?:\.(?!$)|$)){4}$/; // 192.168.100.200
export const isAddress = (text) => ADDRESS.test(text.trim());

const UNIT = /[$€£¥₽₴₹₩]|%/gu;
const writtenWith = (mark) => {
  const group = `[${mark === ',' ? '.' : ','} \u00A0\u2009\u202F'’]`;
  return new RegExp(`^(\\d{1,3}(?:(${group})\\d{3}(?:\\2\\d{3})*)|\\d+)?(?:[${mark}](\\d+))?(?:[eE]([-+]?\\d{1,3}))?$`);
};
const WRITTEN = { ',': writtenWith(','), '.': writtenWith('.') };

/**
 * A number as people write it, or null. `mark` is the decimal sign. (1,234) and $(1,234) are a loss of 1,234, "$ -" is Excel's
 * zero; 007 and whole numbers of more than 15 digits are names.
 */
export function numberOf(cell, mark) {
  let unit = ''; let sign = 1;
  let s = cell.trim().replace(/\u2212/g, '-').replace(UNIT, (u) => { unit += u; return ''; }).trim();
  if (unit.length > 1) return null;
  if (unit && unit !== '%' && /^[-–—]$/.test(s)) return { value: 0, unit, decimals: 0 };
  if (/^\(.*\)$/.test(s)) { s = s.slice(1, -1).trim(); sign = -1; if (/^[-+]/.test(s)) return null; }
  const m = /^([-+]?)\s*(.+)$/.exec(s); if (!m) return null;
  if (m[1] === '-') sign = -1;
  const n = WRITTEN[mark].exec(m[2]); if (!n || (n[1] === undefined && n[3] === undefined)) return null;
  const [, front = '0', group, rest = '', power] = n; const whole = front.replace(/\D/g, ''); const grouped = group !== undefined;
  if (/^0\d/.test(whole) || whole.length > 15 || (group && power)) return null;
  const value = sign * Number(`${whole}.${rest || 0}e${power ?? 0}`); if (!Number.isFinite(value)) return null;
  return { value: value === 0 ? 0 : value, unit, decimals: Math.max(0, rest.length - (power ?? 0)), grouped };
}

// ------------------------------------------------------------------ 1. a cell
/** ',' or '.' where only this decimal sign makes a number of the cell, 'open' where both do, '' where it shows nothing. */
function shownBy(text) {
  if (!/[.,]/.test(text) || !/\d/.test(text) || ADDRESS.test(text)) return '';
  const comma = numberOf(text, ',');
  const point = numberOf(text, '.');
  if (comma && point) return 'open';
  return comma ? ',' : point ? '.' : '';
}

// ------------------------------------------------------------------ 2. a column
/**
 * How strongly a column speaks for a sign. LIST is weak: 1,2 is rather a list. STRONG is "12,50" between commas: a price, but it
 * may be a list as well, so the question stays. SURE can be nothing but numbers.
 */
const [DOUBT, LIST, WEAK, STRONG, SURE] = [1, 2, 3, 4, 5];
const other = (sign) => (sign === ',' ? '.' : ',');

/** In a column of this name 1.1 is a name and shows nothing; in one of the next it may be one. A water level is measured. */
const CHAPTER = new RegExp('^pos\\.?$|(?:nr|nummer|number|(?<!s)konto|account)\\.?$'
  + '|(?:^|[^\\p{L}])(?:no|kapitel|chapter|(?<!cross[ _-])section|abschnitt|version|code|id)\\.?$', 'iu');
const POSITION = /(?:^|[^\p{L}])(?:pos|position|item|ziffer|punkt|release|revision)\.?$/iu;
/** In a column of this name 7.30 is half past seven. */
const HOURS = /^(?:von|bis|from|to)$|(?:^|[^\p{L}])(?:start|ende?|time|departure|arrival)$|(?:beginn|zeit|uhr|abfahrt|ankunft)$/iu;
/** A month or a week with its year: 10.2027, 2027.27. A column of nothing else shows nothing; 1.1954 may be a rate too. */
const WEEK = '(?:0?[1-9]|[1-4]\\d|5[0-3])'; const YEAR = '(?:19|20)\\d\\d';
const PERIOD = new RegExp(`^(?:${WEEK}\\.${YEAR}|${YEAR}\\.${WEEK})$`);
const PARTS = { ',': /^\d+(?:,\s*\d+)+$/, '.': /^\d+(?:\.\d+)+$/ }; // 1,2,3 and 1.1.2, where they are no numbers
const PLACE = /^\(\d{1,3},\d{1,3}\)$/; // (3,4) is a loss, or a place in a grid
const HUNDREDS = /^[^\d.,]*[1-9]\d\d[^\d.,]*$/; // 950
// A number with a short unit: CHF 12.50  12.5 kg  $12.50/ea  <0.05  12,50-. Not 1.1 Earthworks or 3.5. (a day).
const BEFORE = '(?:[A-Z]{3}|[A-Z]{0,2}\\p{Sc}|(?:ca|[Ss]?Fr|R[ps]|kr)\\.?|[<>≤≥~≈±]) ?';
const DIGITS = '\\d(?:[\\d.,\'’ \u00A0\u2009\u202F]*\\d)?';
const BEHIND = ' ?(?:[\\p{Sc}%‰°*"″]|\\p{L}{1,3}(?!\\p{L})[²³23]?\\.?)';
const MEASURED = new RegExp(`^(?:${BEFORE})?[-+–\u2212]?(${DIGITS})(?:${BEHIND}){0,2}(?: ?/ ?\\p{L}+[²³23]?\\.?)?-?$`, 'u');
// The numbers among words, each with a currency before or behind it (from $12.50, 12.50 EUR each) or a name (5,5-dimethyl).
const COIN = '(?:\\p{Sc}|EUR|USD|CHF|GBP)';
const AMONG = new RegExp(`(${COIN} ?)?(\\d[\\d.,]*\\d)(?:( ?${COIN})|(-\\p{L}))?`, 'gu');
const MODEL = /^[A-Z]{3} ?\d\.\d$|^\d\.\d ?[A-Z]{3}$/; // USB 3.0, 2.0 TDI
const CLOCK = /^(?:[01]?\d|2[0-4])\.[0-5]\d(?: ?(?:uhr|h|[ap]\.?m)\.?)?$/i; // 7.30, 7.30 Uhr

/** Whether a cell can only be a number, no two of a list and no chapter: -2,5  12,5 €  12,00  0,25  4,05  4805,10  1,1254  9.75. */
function onlyNumber(text, sign, sep) {
  const pair = /^(\d+)[.,](\d+)$/.exec(text);
  if (!pair) return !PLACE.test(text);
  const [, a, b] = pair;
  if (b === '00') return true;
  // No chapter, version or day has 75 parts, and none is called 125.5 or 0.05. 0.10 may be a version.
  if (sign === '.') return a.length > 2 || +b > 31 || (a === '0' && /^0\d/.test(b));
  if (a === '0' && b.length > 1) return true;
  // People who part cells with ; write decimal commas, and a list goes up: 12,5 is none.
  if (sep === ';' && +a >= +b) return true;
  // The two of a list are about as long, those of 4805,10 and 1,1254 are not.
  if (b.length > 3 ? b.length > a.length + 1 : a.length > 3) return true;
  return /^0\d/.test(b) && a.length !== b.length;
}

/**
 * The sign that a cell of words shows: a comma in 12,50 EUR, 12,5 Stunden, 12,50- and 12,-, a point in 12.5 kg and from $12.50.
 * 'perhaps' a comma: "Rooms 1,2" may be a list. A point in 1.1 Earthworks shows nothing.
 */
function shownIn(cell) {
  if (!/\d[.,][\d–—-]/.test(cell)) return '';
  const text = cell.replace(/,[–—-]+/g, ',00').replace(/[()]/g, '');
  const measured = MODEL.test(text) || CLOCK.test(text) ? '' : shownBy(MEASURED.exec(text)?.[1] ?? '');
  if (measured === ',' || measured === '.') return measured;
  let hint = '';
  for (const [, before, number, behind, name] of text.matchAll(AMONG)) {
    const sign = name ? '' : shownBy(number);
    if (sign !== ',' && sign !== '.') continue;
    if (before || behind || (sign === ',' ? onlyNumber(number, ',', ';') : number.includes(','))) return sign;
    if (sign === ',') hint = 'perhaps';
  }
  return hint;
}

/** 0,10 beside 7,9: one hand writes 7,90 or 0,1. These are places in a grid. */
function uneven(cells) {
  const ends = cells.map((c) => /^\d{1,3},(\d\d?)$/.exec(c)?.[1]).filter(Boolean);
  return ends.some((e) => e.length === 1) && ends.some((e) => /\d0/.test(e));
}

/** What a column says for one sign: { voice, list: its first cell if it may be a list, price: a comma and two decimals in all }. */
function evidence({ name, type, cells, signs, words, rows, open }, sign, sep) {
  const shown = cells.filter((_, i) => signs[i] === sign);
  const n = shown.length;
  const all = (form) => shown.every((c) => form.test(c));
  const named = CHAPTER.test(name) || (HOURS.test(name) && all(CLOCK)) || all(PERIOD);
  if (!n || (sign === '.' && named)) return { voice: 0, list: null, price: false };
  const between = sign === ',' && sep === ',';
  const price = sign === ',' && all(/,\d\d\D*$/); // 12.10 may be a chapter, a version or a day
  // Two cells, or half of them, that can only be numbers settle it. So do prices, except between commas, and 1.234 beside 12,5.
  const grid = sign === ',' && (all(PLACE) || (sep !== ';' && uneven(shown)));
  const certain = shown.filter((c) => onlyNumber(c, sign, sep)).length;
  const numbers = certain > 1 || certain * 2 >= n || (price && !between) || open?.includes(other(sign));
  const settled = type === 'number' || (!grid && numbers);
  const list = sign === ',' && !settled ? shown[0] : null;
  const odd = words.length + signs.filter((s) => s === other(sign)).length;
  const parts = words.filter((w) => PARTS[sign].test(w)).length;
  if ((n === 1 && odd * 2 >= cells.length) || parts * 4 > cells.length) return { voice: DOUBT, list, price };
  // One cell may be a slip, unless it is the only line or tells what the sign in 1.234 does: 1.234,50 and 0.567 do.
  const same = open && new RegExp(`[${/[.,]/.exec(open)}]\\d{3}(?!\\d)`);
  const enough = n > 1 || rows === 1 || (same && shown.some((c) => same.test(c)));
  const doubtful = (sign === '.' && POSITION.test(name)) || (between && odd * 4 > cells.length);
  const strong = enough && odd * 2 < cells.length && !doubtful && (settled || price);
  if (strong) return { voice: settled ? SURE : STRONG, list, price };
  // 1,2 goes up as a list does. 7,3 does not, and 12,50 looks like a price.
  const up = list && !price && !shown.some((c) => onlyNumber(c.replace(/[()]/g, ''), ',', ';'));
  return { voice: up ? LIST : WEAK, list, price };
}

/** The cells that may show a sign: none where the caller has called the column a text or a date. */
const cellsOf = ({ type, cells }) => (type === 'text' || type === 'date' ? [] : cells);

/**
 * One column: what it says for both signs, whether its words hint at a comma (Rooms 1,2), its first open cell unless the others
 * outnumber those, the sign it shows itself, the first cell that shows it, and whether that is a slip: the only one among open cells.
 */
function look(whole, sep) {
  const { name, type, rows } = whole;
  const cells = cellsOf(whole);
  const signs = cells.map(shownBy);
  const [comma, point, open] = [',', '.', 'open'].map((s) => signs.filter((x) => x === s).length);
  const certain = Math.max(comma, point);
  const words = comma || point ? cells.filter((c, i) => !signs[i] && !numberOf(c, '.')) : [];
  const first = open ? cells[signs.indexOf('open')] : null;
  const column = { name, type, cells, signs, words, rows, open: first };
  const says = { ',': evidence(column, ',', sep), '.': evidence(column, '.', sep) };
  // 12,50 EUR and 12.5 kg are no numbers here, but they show a sign all the same.
  const measured = cells.filter((_, i) => !signs[i]).map(shownIn);
  for (const [sign, numbers] of [[',', comma], ['.', point]]) {
    const n = measured.filter((s) => s === sign).length;
    if (n) says[sign].voice = Math.max(says[sign].voice, n + numbers > 1 || rows === 1 ? WEAK : DOUBT);
  }
  // Beside 1,2,3 a 12,50 may be a list as well.
  if (comma && words.some((w) => PARTS[','].test(w))) says['.'].voice ||= DOUBT;
  // 950 above 1.234: here the point parts thousands. Not where many cells show a sign: 950, 12.5, 1.234 only leave out zeros.
  if (open && open >= certain && cells.some((c) => HUNDREDS.test(c))) {
    const parted = says[first.includes('.') ? ',' : '.'];
    parted.voice = Math.max(parted.voice, WEAK);
  }
  const own = comma === point ? null : comma > point ? ',' : '.';
  const hint = measured.includes('perhaps');
  const slip = certain === 1 && open > 2;
  return { says, hint, open: certain > open ? null : first, own, proof: cells[signs.indexOf(own)], slip };
}

// ------------------------------------------------------------------ 3. to 5. the file
const SPACED = /^\D*\d{1,3}(?:[ \u00A0\u2009\u202F'’]\d{3})+(?!\d)/; // 1 234 and 1'234.50
const DAY = /^\d{1,2}\.\d{1,2}\.\d{4}(?!\d)/; // 13.01.2027
const MONEY = /\d\s*[$£€¥₹₩]$/; // 1.234 €
const YEARS = /^\d{4,},\d{4,}$/; // 2019,2020: hardly ever a number

/**
 * The decimal sign of a file and of its columns.
 * columns: [{ name, type: what the caller says it is, cells: the texts that are not missing, rows: how many lines there are }]
 * → { mark, columns: [{ mark, open, proof, list, stays }] }: the sign a column is read with, its first open cell and its first
 *   possible list where they are asked about (else null), the cell that shows its sign, and whether that list stays text.
 */
export function signsOf(columns, { sep, decimal }) {
  const all = columns.map((c) => look(c, sep));
  const open = all.map((c) => c.open).filter(Boolean);
  const voices = { ',': all.map((c) => c.says[','].voice), '.': all.map((c) => c.says['.'].voice) };
  // A file that writes 1 234 or 1'234 does not part its thousands with the sign in 1.234. 612 345 678 is a telephone.
  const spaced = (t) => {
    const n = SPACED.test(t) ? numberOf(t, ',') ?? numberOf(t, '.') : null;
    return n?.grouped && Math.abs(n.value) < 1e8;
  };
  if (open.length && columns.some((c) => cellsOf(c).some(spaced))) {
    for (const sign of [',', '.']) if (open.some((e) => e.includes(sign))) voices[sign].push(WEAK);
  }
  const count = (sign, from, to = SURE) => voices[sign].filter((v) => v >= from && v <= to).length;

  // 3. Possible lists alone make 1234 of 1.234, but never 1.2 of "1,200".
  const lead = count(',', STRONG) - count('.', STRONG) || count(',', LIST, WEAK) - count('.', LIST, WEAK);
  const shows = count(',', LIST) + count('.', LIST) > 0;
  const thousands = open.some((e) => e.includes(',')) ? '.' : ',';
  const mark = decimal ?? (lead < 0 || !shows ? '.' : lead > 0 && count(',', WEAK) ? ',' : thousands);
  const backed = decimal || count(mark, STRONG) > 0;
  const signOf = (c) => (c.own && !(c.slip && backed) ? c.own : mark);

  // 4. In a file with commas between its cells one expects the point, unless days like 13.01.2027, "1.234 €" or "Rooms 1,2" hint
  // at a decimal comma.
  const dotted = columns.some((c) => c.cells.slice(0, 200).some((t) => DAY.test(t)));
  const hinted = all.some((c) => c.hint);
  const expected = (e, sign) => sign === '.' && sep === ',' && !hinted && !(MONEY.test(e) ? e.includes('.') : dotted);
  const quiet = (e, sign) => !count(other(sign), DOUBT) && (count(sign, SURE) || expected(e, sign));

  // 5. Whether 1,2 is a list is asked too, unless another column is sure of the comma or nothing in the file hangs on it.
  const matters = sep === ',' || decimal || open.length || count('.', DOUBT);
  const unclear = (list) => decimal !== ',' && matters && (!count(',', SURE) || YEARS.test(list));
  return { mark, columns: all.map((c, i) => {
    const { list: first, price } = c.says[','];
    const list = first && unclear(first) && !(price && dotted) ? first : null;
    const stays = Boolean(list) && decimal === '.' && !price;
    const sign = stays ? '.' : signOf(c);
    // The caller's sign settles it, unless the column shows the other one: then only its type does.
    const settled = decimal ? sign === decimal || columns[i].type === 'number' : c.open && quiet(c.open, sign);
    return { mark: sign, open: settled ? null : c.open, proof: c.proof, list, stays };
  }) };
}
