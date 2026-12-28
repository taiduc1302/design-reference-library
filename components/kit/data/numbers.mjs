/**
 * Data kit, numbers: is 1.234 in a file 1.234 or 1234? One rule answers it for the whole file.
 *
 *  1. A cell shows a comma (12,5  1.234,56), a point (12.5  1,234.56) or nothing, or it is open: 1.234 is a number with either.
 *  2. A column that can only be numbers is strong evidence for the sign it shows. Whatever else shows a sign is weak evidence.
 *  3. Open cells are read with the sign that has the better evidence, at equal evidence with the comma.
 *  4. Nothing is asked if the caller gave the sign, or if a strong column stands and nothing speaks for the other sign.
 *  5. In every other case each column with open cells is asked about, with both readings.
 *
 * More closely:
 *  2. Strong are two cells that show the sign, most of the others numbers or empty, that can be neither lists (1,2) nor names:
 *     chapters, versions, days, times, what counts up (1.1  0.10  13.01  7.45  1200.10). One cell is enough beside open ones if
 *     it tells what their sign does, as 1.234,50 and 0.567 do. Weak are 12,50 EUR and 50.7374, which programs write with a point
 *     in every country, as they do 50.73 under Latitude, and 101.200.500, which may be an account. A single cell among words, or
 *     a comma there that may part a list, is only a doubt; so is, between commas, any comma with words or units, where a program
 *     may have written the numbers and people the titles.
 *  3. A point may come from a program or a chapter, but nobody writes 12,5 who does not count so. Between commas "12,50" may be
 *     a list: alone it yields to a sure point. Possible lists and accounts alone make whole thousands, nothing at all makes a decimal point.
 *     A column that shows a sign itself keeps it, whatever the others say; only a single cell among open ones is a slip if a
 *     strong column or the caller says otherwise.
 *  4. Not even a doubt may speak for the other sign. Only where a cell of the column tells what the sign of the open ones does,
 *     as 1.024.621 does, weak evidence elsewhere is no matter. Without a doubt nothing is asked either if the column shows its
 *     sign in two cells, or if the point is taken in a file with commas between its cells, where one expects it.
 *  5. So is a column that shows the other sign than the caller gave for the file. What he says of a single column is final.
 *
 * Apart from that, whatever speaks for the other sign, be it a single odd cell, raises the question. README.md lists what nobody can see.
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

const COUNTED = / ?\(?\d{1,4}\)?$/; // Account 2, and Account (2) where two columns are called Account
/** In a column of this name 1.1 is a name and shows nothing; in one of the next it may be one. A water level is measured. */
const CHAPTER = new RegExp('^pos\\.?$|(?:nr|nummer|number|(?<!s)konto|account|kostenstelle|cost cent(?:er|re))\\.?$'
  + '|(?:^|[^\\p{L}])(?:no|kapitel|chapter|(?<!cross[ _-])section|abschnitt|version|firmware|code|id|article|artikel|sku|room|raum'
  + '|nace|wz|oz|ordnungszahl)\\.?$', 'iu');
const POSITION = /(?:^|[^\p{L}])(?:pos|position|item|ziffer|punkt|release|revision)\.?$/iu;
/**
 * Places on the earth, which programs write with a point in every country: 50.7374, but 50.73 as well. Any name that holds the word:
 * Latitude (deg), LATITUDE_N, GeoBreite. Breite, Länge, Longitud and Long mean a width or a length too, see placesOf.
 */
const wordOf = (words) => new RegExp(`(?<!\\p{L})(?:geo)?(?:${words})(?!\\p{L})`, 'iu');
const [LATITUDE, LONGITUDE] = [wordOf('lat|latitud\\p{L}*|breitengrade?'), wordOf('lon|lng|longitud\\p{L}+|l(?:ä|ae)ngengrade?')];
const [WIDTH, LENGTH] = [wordOf('breite'), wordOf('l(?:ä|ae)nge|longitud|long')];
/** In a column of this name 7.30 is half past seven. */
const HOURS = new RegExp('^(?:from|to|von|bis|kommen|gehen)$|(?:^|[^\\p{L}])(?:start|begin|end|finish|time|departure|arrival|ende)$'
  + '|(?:beginn|anfang|zeit|uhr|(?:dienst|arbeits|schicht)ende|feierabend|abfahrt|ankunft|abflug)$', 'iu');
/** A month, a week or a number that runs through its year: 10.2027, 2027.27, 2027.001. A column of nothing else shows nothing. */
const WEEK = '(?:0?[1-9]|[1-4]\\d|5[0-3])'; const YEAR = '(?:19|20)\\d\\d';
const PERIOD = new RegExp(`^(?:${WEEK}\\.${YEAR}|${YEAR}\\.(?:${WEEK}|\\d{3,}))$`);
const QUARTER = /^(?:1?\d|2[0-4])\.(?:00|15|30|45)$/; // of an hour: 7.45, 16.15
const PROGRAM = /^[-+\u2212]?\d+\.\d{4,}$/; // 50.7374, 1.0854
const PAIR = /^(\d+)[.,](\d+)$/;
const GROUPS = /^\d{1,3}([.,])\d{3}(?:\1\d{3})+$/; // 1.024.621, but 101.200.500 may be an account and 101,102,103 a list
const PARTS = { ',': /^\d+(?:,\s*\d+)+$/, '.': /^\d+(?:\.\d+)+$/ }; // 1,2,3 and 1.1.2, where they are no numbers
const PLACE = /^\(\d{1,3},\d{1,3}\)$/; // (3,4) is a loss, or a place in a grid
const HUNDREDS = /^[^\d.,]*[1-9]\d\d[^\d.,]*$/; // 950
const CODES = '(?:AUD|BGN|BRL|CAD|CHF|CNY|CZK|DKK|EUR|GBP|HKD|HUF|ILS|INR|JPY|KRW|MXN|NOK|NZD|PLN|RON|RUB|SEK|SGD|THB|TRY|UAH|USD|ZAR)';
const COIN = `(?:\\p{Sc}|(?:${CODES}|[Ee]uros?|[Dd]ollars?)(?!\\p{L}))`;
const ORDINAL = '(?:st|nd|rd|th)(?!\\p{L})'; // 4,2nd floor
// A number with short units and at most one word behind it: CHF 12.50  12.5 kg  $12.50/ea  <0.05  12,50-  2,5 Zimmer.
const BEFORE = `(?:${CODES}|[A-Z]{0,2}\\p{Sc}|(?:ca|[Ss]?Fr|R[ps]|kr)\\.?|[<>≤≥~≈±]) ?`;
const DIGITS = '\\d(?:[\\d.,\'’ \u00A0\u2009\u202F]*\\d)?';
const BEHIND = '(?: ?(?:[\\p{Sc}%‰°*"″]|\\p{L}{1,3}(?!\\p{L})[²³23]?\\.?)){0,2}( ?\\p{L}{4,}(?!\\p{L})\\.?)?'
  + '(?: ?/ ?\\p{L}+[²³23]?\\.?)?-?';
const MEASURED = new RegExp(`^(?:${BEFORE})?[-+–\u2212]?(${DIGITS})(?!${ORDINAL})${BEHIND}$`, 'u');
// The numbers among words, each with a currency before or behind it (from $12.50, 12.50 EUR each), with a long word that hangs on it
// (2,5-stündig, but 5,5-dimethyl too), or with an ordinal.
const AMONG = new RegExp(`(${COIN} ?)?(\\d[\\d.,]*\\d)(?:( ?(?:${COIN}|%))|(-\\p{Ll}{5,})|(${ORDINAL}))?`, 'gu');
const COINS = new RegExp(COIN, 'gu');
const INTO_YEAR = /,(?:19|20)\d\d$/; // Jan 12,2027
const MODEL = /^\d\.\d ?[A-Z]{3}$/; // 2.0 TDI
const CLOCK = /^(?:[01]?\d|2[0-4])\.[0-5]\d(?: ?(?:uhr|h|[ap]\.?m)\.?)?$/i; // 7.30, 7.30 Uhr

/** Whether a cell can only be a number, no two of a list and no chapter: -2,5  12,5 €  12,00  0,25  4,05  4805,10  1,1254  9.75. */
function onlyNumber(text, sign, sep) {
  const pair = PAIR.exec(text);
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
 * The sign that a cell of words shows: a comma in 12,50 EUR, 2,5 Zimmer, 12,50- and 12,-, a point in 12.5 kg and from $12.50.
 * 'perhaps' a comma: Rooms 1,2 may be a list, ab 22,50 is a price. A point in 1.1 Earthworks and a comma in Jan 12,2027 show nothing.
 */
function shownIn(cell) {
  if (!/\d[.,][\d–—-]/.test(cell)) return '';
  const text = cell.replace(/,[–—-]+/g, ',00').replace(/[()]/g, '');
  const [, quantity = '', word] = MEASURED.exec(text) ?? [];
  const measured = shownBy(quantity);
  if (measured === ',' && !(word && INTO_YEAR.test(quantity))) return ',';
  if (measured === '.' && !word && !MODEL.test(text) && !CLOCK.test(text)) return '.';
  let doubt = '';
  for (const [, before, number, behind, name, ordinal] of text.matchAll(AMONG)) {
    const sign = ordinal ? '' : shownBy(number);
    if (sign !== ',' && sign !== '.') continue;
    if (before || behind) return sign;
    if (INTO_YEAR.test(number)) continue;
    if (!name && (sign === ',' ? onlyNumber(number, ',', ';') : number.includes(','))) return sign;
    if (sign === ',') doubt = 'perhaps';
  }
  return doubt;
}

/** 0,10 beside 7,9: one hand writes 7,90 or 0,1. These are places in a grid. */
function uneven(cells) {
  const ends = cells.map((c) => /^\d{1,3},(\d\d?)$/.exec(c)?.[1]).filter(Boolean);
  return ends.some((e) => e.length === 1) && ends.some((e) => /\d0/.test(e));
}

/**
 * Whether four different cells or more only go up, as what counts does: 1200.10, 1200.20, 1200.20, 1300.10, 1310.10. A time that
 * starts at 0.00 goes up too, but it is measured.
 */
function rising(cells) {
  if (/^0\.0/.test(cells[0])) return false;
  const steps = cells.filter((c, i) => c !== cells[i - 1]).map((c) => c.split('.').map(Number));
  const up = (step, i) => { const k = step.findIndex((n, j) => n !== steps[i - 1]?.[j]); return !i || step[k] > steps[i - 1][k]; };
  return steps.length > 3 && steps.every(up);
}

/**
 * Whether 101.200.500 may be an account, a part, a telephone or a subnet, and 101,102,103 a list of rooms: the name of the column
 * says so, or three digits stand in front in every cell, or those with points count up. An amount has 84.210 or 1.024.621 beside it.
 * A single cell of another form, such as 9,99, may be a slip and does not make numbers of them.
 */
function groupedNames(name, cells, shown) {
  const rest = shown.filter((c) => !GROUPS.test(c)).length;
  if (rest > 1 || rest === shown.length) return false;
  return CHAPTER.test(name) || POSITION.test(name) || !cells.some((c) => /^[-(\u2212]?\d{1,2}[.,]\d{3}/.test(c)) || rising(shown);
}

/** Which columns hold places on the earth. A Breite does if its largest value fits, 20 to 90; Länge, Longitud and Long do beside a latitude. */
function placesOf(columns) {
  const names = columns.map((c) => c.name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')); // stopLat
  const fits = ({ cells }) => { const top = cells.reduce((m, c) => Math.max(m, Math.abs(numberOf(c, '.')?.value ?? 0)), 0); return top >= 20 && top <= 90; };
  const latitude = columns.map((c, i) => LATITUDE.test(names[i]) || (WIDTH.test(names[i]) && fits(c)));
  return latitude.map((is, i) => is || LONGITUDE.test(names[i]) || (LENGTH.test(names[i]) && latitude.includes(true)));
}

/** Whether points tell little about the way in which people write in this file: 50.7374 of a program, 7.45, what counts up. */
function doubtfulPoints(cells) {
  if (cells.filter((c) => PROGRAM.test(c)).length * 2 >= cells.length) return true;
  const all = (form) => cells.every((c) => form.test(c));
  return all(PAIR) && ((all(QUARTER) && !all(/\.00$/)) || rising(cells));
}

/** What a column says for one sign: { voice, list: its first cell if it may be a list, price: a comma and two decimals in all }. */
function evidence({ name, type, cells, signs, words, rows, open, dotted, place }, sign, sep) {
  const shown = cells.filter((_, i) => signs[i] === sign);
  const n = shown.length;
  const all = (form) => shown.every((c) => form.test(c));
  const named = CHAPTER.test(name) || (HOURS.test(name) && all(CLOCK)) || all(PERIOD);
  if (!n || (sign === '.' && named)) return { voice: 0, list: null, price: false };
  const between = sign === ',' && sep === ',';
  const price = sign === ',' && all(/,\d\d\D*$/); // 12.10 may be a chapter, a version or a day
  const grid = sign === ',' && (all(PLACE) || (sep !== ';' && uneven(shown)));
  // Two cells that can only be numbers settle it, or the only one that shows the sign, or one of two that the column has. So do
  // prices, except between commas, and 1.234 beside 12,5.
  const loose = shown.filter((c) => !onlyNumber(c, sign, sep));
  const certain = n - loose.length;
  // People who write 13.01.2027 write decimal commas, and 89,00 among prices is no list, which goes up.
  const priced = price && (!between || (dotted && shown.some((c) => onlyNumber(c, ',', ';'))));
  const numbers = certain > 1 || !loose.length || certain * 2 >= cells.length || priced || open?.includes(other(sign));
  const settled = type === 'number' || (!grid && numbers);
  // Where -6.353,05 or 12,50 € stands nobody asks about a list. But it may be a single odd cell: the column speaks no louder for it.
  const amount = shown.some((c) => !PAIR.test(c) && !PLACE.test(c));
  const list = sign === ',' && !settled && !amount ? loose[0] ?? shown[0] : null;
  const odd = words.length + signs.filter((s) => s === other(sign)).length;
  const parts = words.filter((w) => PARTS[sign].test(w)).length;
  if ((n === 1 && odd * 2 >= cells.length) || parts * 4 > cells.length) return { voice: DOUBT, list, price };
  if (groupedNames(name, cells, shown)) return { voice: LIST, list, price };
  // One cell may be a slip, unless it is the only line or tells what the sign in 1.234 does: 1.234,50 and 0.567 do.
  const same = open && new RegExp(`[${/[.,]/.exec(open)}]\\d{3}(?!\\d)`);
  const enough = n > 1 || rows === 1 || (same && shown.some((c) => same.test(c)));
  const doubtful = sign === '.' ? POSITION.test(name) || place || doubtfulPoints(shown) : between && odd * 4 > cells.length;
  const strong = enough && odd * 2 < cells.length && !doubtful && (settled || price);
  if (strong) return { voice: settled ? SURE : STRONG, list, price };
  // 1,2 goes up as a list does. 7,3 does not, and 12,50 looks like a price.
  const up = list && !price && !shown.some((c) => onlyNumber(c.replace(/[()]/g, ''), ',', ';'));
  return { voice: up ? LIST : WEAK, list, price };
}

/** The cells that may show a sign: none where the caller has called the column a text or a date. */
const cellsOf = ({ type, cells }) => (type === 'text' || type === 'date' ? [] : cells);

/**
 * One column: what it says for both signs, its first open cell unless the others outnumber those, the sign it shows itself, the
 * first cell that shows it, whether two do, whether that is a slip: the only one among open cells, and whether one tells what the sign
 * in the open cells does.
 */
function look(whole, sep, dotted, place) {
  const { type, rows } = whole;
  const name = whole.name.replace(COUNTED, '');
  const cells = cellsOf(whole);
  const signs = cells.map(shownBy);
  const [comma, point, open] = [',', '.', 'open'].map((s) => signs.filter((x) => x === s).length);
  const certain = Math.max(comma, point);
  const words = comma || point ? cells.filter((c, i) => !signs[i] && !numberOf(c, '.')) : [];
  const first = open ? cells[signs.indexOf('open')] : null;
  const column = { name, type, cells, signs, words, rows, open: first, dotted, place };
  const says = { ',': evidence(column, ',', sep), '.': evidence(column, '.', sep) };
  // 12,50 EUR and 12.5 kg are no numbers here, but they show a sign all the same.
  const texts = cells.filter((_, i) => !signs[i]);
  const measured = texts.map(shownIn);
  // Between commas a program may have written the numbers and people the words: a comma in Dose 0,33 l is only a doubt there.
  const aside = (c, sign) => sign === ',' && sep === ',' && /\p{L}/u.test(c.replace(COINS, ''));
  for (const [sign, numbers] of [[',', comma], ['.', point]]) {
    if (!measured.includes(sign)) continue;
    const n = texts.filter((c, i) => measured[i] === sign && !aside(c, sign)).length;
    says[sign].voice = Math.max(says[sign].voice, n && (n + numbers > 1 || rows === 1) ? WEAK : DOUBT);
  }
  const hint = measured.includes('perhaps');
  if (hint && sep !== ',') says[','].voice ||= DOUBT;
  // Beside 1,2,3 a 12,50 may be a list as well.
  if (comma && words.some((w) => PARTS[','].test(w))) says['.'].voice ||= DOUBT;
  // 950 above 1.234: here the point parts thousands. Between commas, where one expects a decimal point, that is only a doubt.
  // It is nothing where two cells show the point: 950, 12.5, 7.25 and 1.234 leave out zeros.
  if (open && certain < 2 && cells.some((c) => HUNDREDS.test(c))) {
    const parted = says[first.includes('.') ? ',' : '.'];
    parted.voice = Math.max(parted.voice, sep === ',' ? DOUBT : WEAK);
  }
  const own = comma === point ? null : comma > point ? ',' : '.';
  const slip = certain === 1 && open > 2;
  // 1.024.621 and 1.234,50 tell what the point in 330.579 does: it parts thousands.
  const mark = first && /[.,]/.exec(first)[0];
  const tells = Boolean(first && own === other(mark) && cells.some((c, i) => signs[i] === own && c.includes(mark)));
  return { says, hint, open: certain > open ? null : first, own, proof: cells[signs.indexOf(own)], twice: certain > 1, slip, tells };
}

// ------------------------------------------------------------------ 3. to 5. the file
const SPACED = /^\D*\d{1,3}(?:[ \u00A0\u2009\u202F'’]\d{3})+(?!\d)/; // 1 234 and 1'234.50
const DAY = /^\d{1,2}\.\d{1,2}\.\d{4}(?!\d)/; // 13.01.2027
const MONEY = /\d\s*[$£€¥₹₩]$/; // 1,234 €
const EURO = /\d\.\d+\s*[$£€¥₹₩]$|€\s*-?\d+\./; // 1.234 €, € 1.234; $1.234 is a price of fuel
const YEARS = /^\d{4,},\d{4,}$/; // 2019,2020: hardly ever a number

/**
 * The decimal sign of a file and of its columns.
 * columns: [{ name, type and sign: what the caller says it is, cells: the texts that are not missing, rows: how many lines there are }]
 * → { mark, columns: [{ mark, open, proof, list, stays, others }] }: the sign a column is read with, its first open cell and its first
 *   possible list where they are asked about (else null), the cell that shows its sign if one does, whether that list stays text, and
 *   whether another sign for the whole file would turn open cells of other columns too.
 */
export function signsOf(columns, { sep, decimal }) {
  const dotted = columns.some((c) => c.cells.slice(0, 200).some((t) => DAY.test(t)));
  const places = placesOf(columns);
  const all = columns.map((c, i) => look(c, sep, dotted, places[i]));
  const open = all.map((c) => c.open).filter(Boolean);
  const best = { ',': Math.max(0, ...all.map((c) => c.says[','].voice)), '.': Math.max(0, ...all.map((c) => c.says['.'].voice)) };
  // A file that writes 1 234 or 1'234 does not part its thousands with the sign in 1.234. 612 345 678 is a telephone.
  const spaced = (t) => {
    const n = SPACED.test(t) ? numberOf(t, ',') ?? numberOf(t, '.') : null;
    return n?.grouped && Math.abs(n.value) < 1e8;
  };
  if (open.length && columns.some((c) => cellsOf(c).some(spaced))) {
    for (const sign of [',', '.']) if (open.some((e) => e.includes(sign))) best[sign] = Math.max(best[sign], WEAK);
  }

  // 3. The better evidence wins, at equal evidence the comma. "12,50" between commas may be a list, but hardly beside a second
  // column with a comma. Possible lists alone make 1234 of 1.234, but never 1.2 of "1,200".
  const prices = best[','] === STRONG && all.filter((c) => c.says[','].voice >= LIST).length > 1;
  const lists = best[','] === LIST && open.some((e) => e.includes(','));
  const comma = best[','] >= Math.max(LIST, best['.']) || prices;
  const mark = decimal ?? (comma && !lists ? ',' : '.');
  const backed = decimal || best[mark] >= STRONG;
  const signOf = (c) => (c.own && !(c.slip && backed) ? c.own : mark);
  const turning = all.map((c, i) => Boolean(c.open && !c.own && !columns[i].sign));

  // 4. In a file with commas between its cells one expects the point, unless days like 13.01.2027, 1.234 € or words hint at a comma.
  const hinted = all.some((c) => c.hint) || open.some((e) => EURO.test(e));
  const expected = (e, sign) => sign === '.' && sep === ',' && !hinted && (!dotted || MONEY.test(e));
  const unopposed = (c, sign) => (c.tells ? best[other(sign)] < STRONG : !best[other(sign)]);
  const quiet = (c, sign) => unopposed(c, sign) && (best[sign] === SURE || (c.twice && c.own === sign) || expected(c.open, sign));

  // 5. Whether 1,2 is a list is asked too, unless another column is sure of the comma or nothing in the file hangs on it.
  const matters = sep === ',' || open.length || best['.'];
  const unclear = (list) => (decimal ? decimal === '.' : matters && (best[','] < SURE || YEARS.test(list)));
  return { mark, columns: all.map((c, i) => {
    const { list: first, price } = c.says[','];
    const list = first && unclear(first) && !(price && dotted) ? first : null;
    const stays = Boolean(list) && decimal === '.' && !price;
    const told = columns[i].sign;
    const sign = told ?? (stays ? '.' : signOf(c));
    // The caller's sign for the column settles it, his sign for the file only where the column does not show the other one.
    const settled = told || (decimal ? sign === decimal : c.open && quiet(c, sign));
    return { mark: sign, open: settled ? null : c.open, proof: c.proof, list, stays, others: turning.some((t, k) => t && k !== i) };
  }) };
}
