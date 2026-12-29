import test from 'node:test';
import assert from 'node:assert/strict';
import { readCsv, summarise, latest, filterRows, distinct, measure, periodName, writeCsv, DataError } from '../kit/data/index.mjs';

const refuses = (fn, pattern) => assert.throws(fn, (e) => e instanceof DataError && pattern.test(e.message));
const types = (r) => r.columns.map((c) => c.type).join(' ');

test('csv: separators, quotes, line ends and empty lines', () => {
  assert.deepEqual(readCsv('a,b\n"x, y","say ""hi"""\n').rows, [{ a: 'x, y', b: 'say "hi"' }]);
  for (const [sep, name] of [[';', 'semicolon'], ['\t', 'tab'], ['|', 'bar']]) assert.deepEqual(readCsv(`a${sep}b\r\n1${sep}2\r\n\r\n3${sep}4`).rows, [{ a: 1, b: 2 }, { a: 3, b: 4 }], name);
  assert.equal(readCsv('\uFEFFsep=;\r\na;b\r\n1;2').separator, ';'); assert.deepEqual(readCsv('a,b\n"one\ntwo",2').rows, [{ a: 'one\ntwo', b: 2 }]);
  refuses(() => readCsv('a,b\n"one\ntwo",2,3'), /line 2 has 3 cells/); refuses(() => readCsv('a\n1\n"x'), /line 3: a quote is opened/); refuses(() => readCsv('a\n"x"y'), /after a closing quote/); refuses(() => readCsv(''), /empty/); refuses(() => readCsv(5), /must be a string/); refuses(() => readCsv('<!DOCTYPE html><p>'), /web page/);
});

test('csv: numbers in both ways of writing, units, losses; names that look like numbers stay names', () => {
  const en = readCsv('n,m,p,l,id\n"1,234.50",$12,5%,(300),007\n2,$1.5,7.5%,\u221220,012'); assert.deepEqual(en.rows[0], { n: 1234.5, m: 12, p: 5, l: -300, id: '007' }); assert.equal(en.rows[1].l, -20); assert.deepEqual(en.columns.map((c) => c.unit), ['', '$', '%', '', undefined]);
  const de = readCsv('n;m\n1.234,50;12,5 €\n2;8 €'); assert.deepEqual(de.rows, [{ n: 1234.5, m: 12.5 }, { n: 2, m: 8 }]); assert.equal(de.decimal, ',');
  assert.equal(readCsv('n\n12345678901234567890').rows[0].n, '12345678901234567890'); assert.deepEqual(readCsv('n,x\n1.234,1\n2.5,1').rows.map((r) => r.n), [1.234, 2.5]);
  const mixed = readCsv('n\n$5\n€6'); assert.equal(types(mixed), 'text'); assert.match(mixed.warnings[0], /mixes \$ and €/); const one = readCsv(`n\n${[1, 2, 3, 4, 5, 'about 6'].join('\n')}`); assert.equal(types(one), 'text'); assert.match(one.warnings[0], /1 of 6 cells, the first in line 7: "about 6"/);
  refuses(() => readCsv('n\n1\nx', { types: { n: 'number' } }), /line 3: "x" is not a number/);
});

test('csv: a number that can be read in two ways is named', () => {
  const r = readCsv('n;m\n1.234;a\n5.678;b'); assert.equal(r.rows[0].n, 1.234); assert.match(r.warnings.join(), /"1\.234" is read with "\." as the decimal sign.*decimal: ","/); assert.equal(readCsv('n;m\n1.234;a', { decimal: ',' }).rows[0].n, 1234);
  assert.deepEqual(readCsv('n;m\n1.234;a', { decimal: ',' }).warnings, []);
});

test('csv: a column of amounts with a currency code or a dash stays text, and that is said', () => {
  const said = (cells, options) => { const r = readCsv(`Day;V\n${cells.map((c) => `2027-03-14;${c}`).join('\n')}`, options); assert.equal(r.columns[1].type, 'text', cells[0]); return r.warnings; };
  for (const cells of [["CHF 1'234.50", 'CHF 12\u2019000.00'], ["Fr. 1'234.50"], ["1'234.50 CHF"], ["1'234.-", "2'000.\u2013"], ["1'234.- CHF"], ['USD 1,234.50', 'EUR -20'], ['1,234.50 USD'], ['$1,234.50 CAD'], ['12,50 EUR', '9,99 EUR', '-'], ['CHF 5', '7.50 CHF', '9']]) {
    const w = said(cells); assert.equal(w.length, 1, `${cells}: ${w}`); assert.ok(w[0].startsWith(`column "V" stays text: line 2: "${cells[0]}" is an amount with letters or a dash beside it`), w[0]);
  }
  for (const cells of [['Bay 2', 'Bay 10'], ['KLM 123'], ['12.5 kg'], ['Fr'], ['CHF'], ['EUR 1.2.3'], ['CHF 5', 'free', 'on request']]) assert.deepEqual(said(cells), [], cells[0]);
  assert.deepEqual(said(["CHF 1'234.50"], { types: { V: 'text' } }), []); for (const c of ['\u00a31,234.50', '\u00a5500', '\u20ac5']) assert.equal(readCsv(`V\n"${c}"`).columns[0].type, 'number', c);
});

test('csv: dates; day and month are never guessed', () => {
  assert.deepEqual(readCsv('d\n2027-03-08\n8 March 2027\n"Mar 8, 2027"\n2027/3/8').rows.map((r) => r.d), Array(4).fill('2027-03-08')); assert.equal(readCsv('d\n2027-03\nApril 2027').rows[1].d, '2027-04');
  assert.equal(readCsv('d\n03/04/2027\n25/04/2027').rows[0].d, '2027-04-03'); assert.equal(readCsv('d\n03/04/2027\n04/25/2027').rows[0].d, '2027-03-04');
  const two = readCsv('d\n03/04/2027'); assert.equal(types(two), 'text'); assert.match(two.warnings[0], /two ways.*"dmy".*"mdy"/); assert.equal(readCsv('d\n03/04/2027', { dates: 'mdy' }).rows[0].d, '2027-03-04');
  assert.equal(types(readCsv('d\n2027-02-30')), 'text'); refuses(() => readCsv('d\n03/04/2027', { types: { d: 'date' } }), /say with dates/);
});

test('csv: missing values, short lines, double and empty names are said', () => {
  const r = readCsv('a,a,,b\n1,n/a,x,-\n2,3'); assert.deepEqual(r.columns.map((c) => c.name), ['a', 'a (2)', 'Column 3', 'b']); assert.deepEqual(r.rows[0], { a: 1, 'a (2)': null, 'Column 3': 'x', b: null }); assert.match(r.warnings.join('\n'), /two columns are called "a"[\s\S]*no name|no name[\s\S]*two columns/); assert.match(r.warnings.join('\n'), /line 3 has fewer cells/);
  assert.deepEqual(readCsv('a,b,\n1,2,').columns.length, 2);
});

const trips = readCsv('Date,Route,Passengers\n2027-01-30,Loop,10\n2027-02-01,Loop,20\n2027-02-03,Island,5\n2027-04-02,Loop,\n2027-04-09,Island,7').rows;

test('summarise: months stand in a row, a month without rows is a gap', () => {
  const s = summarise(trips, { by: 'Date', value: 'Passengers' }); assert.deepEqual(s, { categories: ['2027-01', '2027-02', '2027-03', '2027-04'], series: [{ name: 'Passengers', values: [10, 25, null, 7] }], step: 'month', missing: 1, missingIn: [0, 0, 0, 1] });
  assert.deepEqual(summarise(trips, { by: 'Date' }).series[0].values, [1, 2, 0, 2]); const split = summarise(trips, { by: 'Date', value: 'Passengers', split: 'Route' }); assert.deepEqual(split.series, [{ name: 'Loop', values: [10, 20, null, null] }, { name: 'Island', values: [null, 5, null, 7] }]);
  assert.deepEqual(summarise(trips, { by: 'Date', step: 'quarter' }).categories, ['2027-Q1', '2027-Q2']); assert.deepEqual(summarise(filterRows(trips, { Date: { to: '2027-02' } }), { by: 'Date', step: 'week' }).categories, ['2027-01-25', '2027-02-01']); assert.deepEqual(summarise(trips, { by: 'Date', step: 'year' }).categories, ['2027']);
});

test('summarise: a series without rows is nothing in a stack, a row without its value is not known', () => {
  const rows = readCsv('Date,Type,Hours\n2027-01-04,Brakes,2\n2027-01-05,Tyres,3\n2027-01-06,Tyres,\n2027-02-01,Tyres,4\n2027-04-01,Brakes,\n2027-04-02,Tyres,1\n2027-04-03,,5').rows; const ask = { by: 'Date', value: 'Hours', split: 'Type' }; const of = (s) => Object.fromEntries(s.series.map((x) => [x.name, x.values]));
  assert.deepEqual(of(summarise(rows, ask)), { Brakes: [2, null, null, null], Tyres: [3, 4, null, 1] });
  const s = summarise(rows, { ...ask, absent: 0 }); assert.deepEqual(of(s), { Brakes: [2, 0, null, null], Tyres: [3, 4, null, 1] }); assert.equal(s.missing, 3); assert.deepEqual(s.missingIn, [1, 0, 0, 2]);
  assert.equal('missingIn' in summarise(rows, { by: 'Date' }), false); for (const wrong of [{ how: 'mean' }, { per: 'Hours' }]) refuses(() => summarise(rows, { ...ask, ...wrong, absent: 0 }), /options\.absent is for sums/); refuses(() => summarise(rows, { ...ask, absent: 1 }), /options\.absent must be 0/);
});

test('summarise: in a sum a series or a category that has rows and no value is not known, not left out', () => {
  const rows = readCsv('Date,Vehicle,Type,Hours\n2027-01-04,V01,Brakes,2\n2027-02-01,V01,Tyres,4\n2027-02-02,V02,Glass,\n2027-03-01,V03,,1\n2027-03-02,V03,Tyres,1').rows; const of = (o) => { const s = summarise(rows, { value: 'Hours', split: 'Type', absent: 0, ...o }); return [s.categories.join(' '), Object.fromEntries(s.series.map((x) => [x.name, x.values])), s.missingIn]; };
  assert.deepEqual(of({ by: 'Date' }), ['2027-01 2027-02 2027-03', { Brakes: [2, 0, 0], Tyres: [0, 4, 1], Glass: [0, null, 0] }, [0, 1, 1]]); assert.deepEqual(of({ by: 'Date', most: 2 })[1], { Tyres: [0, 4, 1], Other: [2, null, 0] }, 'in the rest it is not known either; a row without a type is no part of the rest');
  assert.deepEqual(of({ by: 'Vehicle', order: 'desc' }), ['V01 V03 V02', { Brakes: [2, 0, null], Tyres: [4, 1, null], Glass: [0, 0, null] }, [0, 1, 1]]); assert.deepEqual(of({ by: 'Vehicle', order: 'desc', limit: 2 }), ['V01 Other', { Brakes: [2, 0], Tyres: [4, 1], Glass: [0, null] }, [0, 2]]);
  assert.deepEqual(of({ by: 'Date', how: 'count' }).slice(1), [{ Brakes: [1, 0, 0], Tyres: [0, 1, 1], Glass: [0, 0, 0] }, [0, 0, 1]], 'a count of values lacks a value without a series, not a row without a value');
  const plain = summarise(rows, { by: 'Vehicle', value: 'Hours' }); assert.deepEqual([plain.categories, plain.missing], [['V01', 'V03'], 1], 'without absent the row is only counted as missing');
});

test('summarise: order, a rest that is worked out from its own rows, wrong questions', () => {
  const rows = [['a', 1], ['b', 5], ['c', 3], ['d', 4], ['c', 9]].map(([k, v]) => ({ k, v })); assert.deepEqual(summarise(rows, { by: 'k', value: 'v', order: 'desc' }).categories, ['c', 'b', 'd', 'a']);
  const top = summarise(rows, { by: 'k', value: 'v', how: 'mean', order: 'desc', limit: 3 }); assert.deepEqual(top.categories, ['c', 'b', 'Other']); assert.deepEqual(top.series[0].values, [6, 5, 2.5]);
  refuses(() => summarise(rows, { by: 'x' }), /names "x", which no row has; there are k, v/); refuses(() => summarise(rows, { by: 'k', value: 'v', colour: 1 }), /colour is not an option/); refuses(() => summarise(rows, { by: 'v', value: 'k' }), /"sum" needs numbers/); refuses(() => summarise(rows, { by: 'k', step: 'month' }), /needs a date column/); refuses(() => summarise(trips, { by: 'Date', order: 'desc' }), /not for dates/);
  assert.deepEqual(summarise([], { by: 'k' }), { categories: [], series: [{ name: 'Rows', values: [] }], missing: 0 });
});

test('measure and latest: sums do not drift, nothing is not zero', () => {
  assert.equal(measure(Array.from({ length: 10 }, () => ({ v: 0.1 })), { value: 'v' }), 1); assert.equal(measure([{ v: 1e16 }, { v: 1 }, { v: -1e16 }], { value: 'v' }), 1); assert.equal(measure([{ v: null }], { value: 'v' }), null); assert.equal(measure([{ v: null }], { value: 'v', how: 'count' }), 0);
  assert.deepEqual(latest(trips, { by: 'Date', value: 'Passengers' }), { period: '2027-04', value: 7, previousPeriod: '2027-03', previous: null, change: null, ratio: null }); assert.deepEqual(latest(trips, { by: 'Date', value: 'Passengers', back: 2 }), { period: '2027-04', value: 7, previousPeriod: '2027-02', previous: 25, change: -18, ratio: -0.72 });
  assert.equal(latest([], { by: 'Date' }).value, null); refuses(() => latest(trips, { by: 'Route' }), /dates or numbers/);
});

test('a rate is a sum over a sum, not a mean of rates', () => {
  const days = [{ d: '2027-01-04', ok: 1, all: 1 }, { d: '2027-01-05', ok: 20, all: 40 }, { d: '2027-02-01', ok: 5, all: null }, { d: '2027-02-02', ok: 0, all: 0 }]; assert.equal(measure(days.slice(0, 2), { value: 'ok', per: 'all' }), Number((21 / 41).toPrecision(15)));
  const s = summarise(days, { by: 'd', step: 'month', value: 'ok', per: 'all' }); assert.deepEqual(s.series[0].values, [Number((21 / 41).toPrecision(15)), null]); assert.equal(s.missing, 1); refuses(() => measure(days, { value: 'ok', per: 'all', how: 'mean' }), /leave options\.how out/); refuses(() => measure(days, { value: 'ok', per: 'no' }), /names "no"/);
});

test('periods in words', () => {
  assert.deepEqual(['2027-02', '2027-02-08', '2027-Q1', '2027'].map((k) => periodName(k)), ['Feb 2027', '8 Feb', 'Q1 2027', '2027']); assert.equal(periodName('2027-02-08', { year: true }), '8 Feb 2027'); assert.equal(periodName('2027-02', { lang: 'de-DE' }), 'Feb. 2027'); refuses(() => periodName('Loop'), /not a day/); refuses(() => periodName('2027-02', { lang: 'x_y' }), /language tag/);
});

test('filter, distinct and the way back to a file', () => {
  assert.equal(filterRows(trips, { Date: { from: '2027-02', to: '2027-02' } }).length, 2); assert.equal(filterRows(trips, { Route: ['Loop'], Passengers: (v) => v > 10 }).length, 1); assert.equal(filterRows(trips, { Passengers: null }).length, 1); assert.deepEqual(distinct(trips, 'Route'), ['Loop', 'Island']); assert.deepEqual(distinct(trips, 'Passengers'), [5, 7, 10, 20]);
  const rows = [{ a: 'x, "y"', b: 1.5 }, { a: null, b: -2 }]; assert.deepEqual(readCsv(writeCsv(rows)).rows, rows); assert.match(writeCsv([{ a: '=1+1' }]), /'=1\+1/); assert.equal(writeCsv([{ b: -2 }]), '\uFEFFb\r\n-2\r\n');
});

test('a long file is read and summarised, more than the limit is refused', () => {
  const text = `Date,Route,Passengers\n${Array.from({ length: 200000 }, (_, i) => `2027-0${1 + (i % 9)}-11,R${i % 7},${i % 1000}`).join('\n')}`; const { rows } = readCsv(text); assert.equal(rows.length, 200000);
  const s = summarise(rows, { by: 'Date', value: 'Passengers', split: 'Route' }); assert.equal(s.series.length, 7); assert.equal(s.series.flatMap((x) => x.values).reduce((a, b) => a + b, 0), 200 * 499500); refuses(() => readCsv(`${text}\n2027-01-01,x,1`), /200001 rows; the limit is 200000/);
});

test('csv: a comma in a name or a number does not beat the real separator', () => {
  for (const [text, want] of [['Ort;Preis, EUR\nRom;1,50', { Ort: 'Rom', 'Preis, EUR': 1.5 }], ['Ort\tPreis, EUR\nRom\t1,50', { Ort: 'Rom', 'Preis, EUR': 1.5 }], ['Preis, EUR;Menge, kg\n1,5;2,5', { 'Preis, EUR': 1.5, 'Menge, kg': 2.5 }]]) { const r = readCsv(text); assert.deepEqual(r.rows, [want]); assert.deepEqual(r.warnings, []); }
  assert.match(readCsv('Name;x,y\na;b,c').warnings.join(), /";" and "," stand equally often.*set separator: ","/); assert.deepEqual(readCsv('Note\nhello; world').rows, [{ Note: 'hello; world' }]); refuses(() => readCsv('Report\nDate;Value\n2026-10-01;5'), /line 2 has 2 cells/);
  assert.deepEqual(readCsv('size,n\n2" pipe,5\n3" pipe,6').rows, [{ size: '2" pipe', n: 5 }, { size: '3" pipe', n: 6 }]); assert.equal(readCsv('a;b;c\n1;2;3\n;;\n;;\n').rows.length, 1);
});

test('csv: each column shows its own decimal sign; what decides nothing is said', () => {
  const chapters = readCsv('Nr;Umsatz\n1.1;1.234\n1.2;2.500'); assert.match(chapters.warnings.join(), /column "Umsatz": "1\.234" is read with "\."/); const three = readCsv('Nr;Preis;Umsatz\n1.1;12,5;1.234\n1.2;2,5;2.500'); assert.deepEqual(three.rows[0], { Nr: 1.1, Preis: 12.5, Umsatz: 1234 }); assert.deepEqual(three.warnings, []);
  assert.deepEqual(readCsv('w;x\n0.567;1\n1.234;2').warnings, []); assert.deepEqual(readCsv('n;x\n1\u2009234,5;1\n2\u2009000;2').rows.map((r) => r.n), [1234.5, 2000]); assert.match(readCsv('n\n1\n2\n3\nabout 6').warnings.join(), /1 of 4 cells/);
});

test('csv: codes are not months, and a cell that spoils a column of dates is named', () => {
  const codes = readCsv('Account,V\n4010-01,5\n4010-02,6\n4020-01,7'); assert.equal(types(codes), 'text number'); assert.deepEqual(summarise(codes.rows, { by: 'Account', value: 'V' }).categories, ['4010-01', '4010-02', '4020-01']);
  const old = readCsv('A,V\n2010-01,5\n2010-05,6').rows; assert.equal(summarise(old, { by: 'A' }).categories.length, 5); assert.deepEqual(summarise(old, { by: 'A', step: 'none' }).categories, ['2010-01', '2010-05']);
  for (const [cells, said] of [['2027-01-01\n2027-01-02\nTotal', /1 of 3 cells is no date, the first in line 4: "Total"/], ['28.02.2023\n29.02.2023', /line 3: "29\.02\.2023"/], ['03/18/26\n03/19/26', /year of two digits/], ['13/04/2027\n04/13/2027', /begins with the day.*with the month/]]) { const r = readCsv(`d\n${cells}`); assert.equal(types(r), 'text'); assert.match(r.warnings.join(), said); }
  assert.deepEqual(readCsv('d\n18/03/2026 07:40\n3/4/2026 7:05').rows.map((r) => r.d), ['2026-03-18T07:40', '2026-04-03T07:05']); assert.deepEqual(readCsv('d\n3/18/2026 7:40 PM\n3/4/2026 12:05 AM').rows.map((r) => r.d), ['2026-03-18T19:40', '2026-03-04T00:05']);
});

test('csv: days as Excel, forms and banks write them', () => {
  const days = (cells, o, name = 'Date') => readCsv(`${name}\n${cells.join('\n')}`, o).rows.map((r) => r[name]); assert.deepEqual(days(['2026-10-01 7:40', '2026-10-01 17:40', '2026-10-01T07:40:05Z']), ['2026-10-01T07:40', '2026-10-01T17:40', '2026-10-01T07:40:05Z']);
  assert.deepEqual(days(['2026/10/01 9:05:33 AM EST', '2026/10/01 9:05:33 PM EDT', '2026/10/01 12:05:00 AM GMT+2', '2026/10/01 12:05 pm']), ['2026-10-01T09:05:33', '2026-10-01T21:05:33', '2026-10-01T00:05:00', '2026-10-01T12:05']); for (const bad of ['2026-10-01 24:10', '2026-10-01 13:05 PM', '2026-10-01 7:60', '2026-10-01 7:40 sharp']) assert.equal(types(readCsv(`Date\n${bad}`)), 'text', bad);
  assert.deepEqual(days(['20261001', '20261130'], undefined, 'Booking date'), ['2026-10-01', '2026-11-30']); assert.deepEqual(days(['20261001'], { types: { Booked: 'date' } }, 'Booked'), ['2026-10-01']); assert.deepEqual(days(['20261001'], undefined, 'Parts'), [20261001]); assert.deepEqual(days(['1', '20261001', '3'], undefined, 'Day'), [1, 20261001, 3]);
  const odd = readCsv('Date\n20261001\n20261002\n20261301'); assert.equal(types(odd), 'text'); assert.match(odd.warnings.join(), /1 of 3 cells is no date, the first in line 4: "20261301"/);
});

test('csv: a last line of totals is named, because it doubles every sum', () => {
  const read = (last, more = '') => readCsv(`Date,Route,V\n2026-10-01,A,5.5\n2026-10-02,B,6\n${more}${last}`).warnings; for (const word of ['Total', 'Grand total', 'TOTAL:', 'Summe', 'Gesamtsumme', 'Итого']) assert.match(read(`,${word},11.50`).join(), /^line 4 has no "Date", which all others have, and "Route" is ".*looks like a line of totals/, word); assert.match(read(',,11.5').join(), /^line 4 .* its "V" is the sum of the lines above/);
  for (const [last, more] of [[',A,7'], ['2026-10-03,Total,11.5'], [',Total,'], [',,11.5', ',C,0\n'], [',Totally new,3'], [',,0']]) assert.deepEqual(read(last, more), [], last); assert.deepEqual(readCsv('Date,V\n2026-10-01,5\n,5').warnings, []);
});

test('filterRows: the ends of a time are parts of a date; writeCsv keeps the units', () => {
  const rows = readCsv('D,V\n2026-12-30,1\n2027-01-02,2\n2027-04-02,3').rows; const n = (w) => filterRows(rows, { D: w }).length; assert.deepEqual([n({ from: '2027' }), n({ to: '2026' }), n({ from: '2027-Q1', to: '2027-Q1' }), n({ from: '2027-01-02' })], [2, 1, 1, 2]);
  for (const from of ['01/01/2027', '2027-1', 2027]) refuses(() => n({ from }), /must be a year, a quarter, a month or a day/); refuses(() => filterRows(rows, { V: { from: '2' } }), /must be a number/);
  const months = readCsv('D,V\n2027-01,1\n2027-02,2\n2027-03,4\n2027-04,8').rows; const sum = (w, list = months) => measure(filterRows(list, { D: w }), { value: 'V' }); assert.deepEqual([sum({ from: '2027-02-01', to: '2027-03-31' }), sum({ from: '2027-02', to: '2027-03' }), sum({ from: '2027-02-01T00:00:00.000Z', to: '2027-02-28T23:59' })], [6, 6, 2]); refuses(() => sum({ from: '2027-02-15' }), /"2027-02-15" lies inside a month, and the column holds months; take "2027-02"/); refuses(() => sum({ to: '2027-03-30' }), /lies inside a month/);
  assert.equal(sum({ from: '2027-01-02T00:00' }, rows), 5); refuses(() => sum({ from: '2027-01-02T08:00' }, rows), /lies inside a day, and the column holds days/); assert.equal(filterRows([{ T: '2027-03-08T07:40' }, { T: '2027-03-08T07:39' }], { T: { from: '2027-03-08T07:40:00', to: '2027-03-08T07:40:00' } }).length, 1); assert.equal(sum({ from: '2027-01-02T08:00' }, readCsv('D,V\n2027-01-02T07:40,1\n2027-01-02T09:00,2').rows), 2);
  const money = readCsv('a,b\n$5,5%\n-$7.5,7%'); assert.equal(writeCsv(money.rows, money.columns), '\uFEFFa,b\r\n$5,5%\r\n-$7.5,7%\r\n'); assert.deepEqual(readCsv(writeCsv(money.rows, money.columns)).columns, money.columns);
});

test('csv: a list between commas is asked about and does not change the decimal sign of other columns', () => {
  const r = readCsv('Id,Floors,Cost\n1,"1,2","1,200"\n2,"1,3","1,350"'); assert.equal(measure(r.rows, { value: 'Cost' }), 2550); assert.equal(r.warnings.length, 2); assert.match(r.warnings[0], /column "Floors": "1,2" is read as a number.*types: \{ "Floors": "text" \}/); assert.match(r.warnings[1], /column "Cost": "1,200" is read with "," between thousands.*decimal: ","/);
  const told = readCsv('Floors,Cost\n"1,2","1,200"', { types: { Floors: 'text' } }); assert.deepEqual([told.rows, told.warnings], [[{ Floors: '1,2', Cost: 1200 }], []]); assert.deepEqual(readCsv('Floors,Cost\n"1,2","1,200"', { decimal: ',' }).rows, [{ Floors: 1.2, Cost: 1.2 }]); assert.equal(readCsv('Floors,Cost\n"1,2,3","1,200"\n"1,2","1,300"').rows[0].Cost, 1200);
  // What only a number can be decides for the file, and nothing is asked.
  for (const text of ['Preis,Umsatz\n"12,50 €",1.234', 'Preis,Umsatz\n"0,25",1.234', 'Preis,Umsatz\n"1.250,5",1.234', 'Preis,Umsatz\n"-2,5",1.234']) { const de = readCsv(text); assert.equal(de.rows[0].Umsatz, 1234, text); assert.deepEqual(de.warnings, [], text); }
  const open = readCsv('Preis,Umsatz\n"12,5",1.234'); assert.equal(open.rows[0].Umsatz, 1234); assert.equal(open.warnings.length, 2); const chapter = readCsv('Nr,Preis,Umsatz\n1.1,"0,25",1.234'); assert.deepEqual([chapter.rows[0], chapter.warnings], [{ Nr: 1.1, Preis: 0.25, Umsatz: 1234 }, []]);
});

test('csv: no number is off by a thousand without a question', () => {
  const said = (r, name) => r.warnings.filter((w) => w.startsWith(`column "${name}"`)).join();
  // One column with a point beside German prices; the same columns with other separators.
  const mixed = readCsv('Ort,Breite,Preis,Rabatt,Gewicht\nBerlin,52.52,"12,50","3,5","4,560"\nBonn,50.73,"9,99","4,5","3,120"'); assert.deepEqual(mixed.rows.map((r) => r.Gewicht), [4.56, 3.12]); assert.match(said(mixed, 'Gewicht'), /"4,560" is read with "," as the decimal sign/);
  const back = readCsv('Datum,Kapitel,Preis,Rabatt,Umsatz\n13.01.2027,1.1,"12,50","3,5",1.234\n14.01.2027,1.2,"9,99","4,5",2.500'); assert.equal(back.rows[0].Umsatz, 1234); assert.equal(said(back, 'Preis'), '');
  for (const sep of [';', '\t']) { const r = readCsv(['Preis;Kurs;Breite', '12,50;1.085;52.52', '9,99;1.092;48.13'].join('\n').replaceAll(';', sep)); assert.match(said(r, 'Kurs'), /"1\.085" is read with "\."/); assert.equal(said(r, 'Preis'), ''); }
  assert.match(said(readCsv('Floors\tWeight\tPrice\n1,2\t1.234\t10.50\n3,4\t2.345\t9.95'), 'Weight'), /"1\.234" is read/);
  // Money with three decimals, or days as 13.01.2027, in a file with commas between the cells.
  for (const text of ['Datum,Umsatz\n2027-01-13,1.234 €\n2027-01-14,2.500 €', 'Datum,Umsatz\n13.01.2027,1.234', 'Datum,Umsatz\n13.01.2027,"1,234"']) assert.match(said(readCsv(text), 'Umsatz'), /is read with/, text);
  // What is plain stays without a question.
  for (const text of ['Date,Cost\n2027-01-13,"1,234"', 'Date,Weight\n2027-01-13,1.234', 'Date,Cost\n13.01.2027,"1,234 €"', 'Datum,Menge,Preis\n2027-01-05,"0,5","12,50"\n2027-01-06,"1.234,5","9,99"', 'Datum,Preis\n2027-01-05,"4805,10"\n2027-01-06,"2623,45"']) assert.deepEqual(readCsv(text).warnings, [], text);
  assert.deepEqual(readCsv('Datum;Umsatz\n13.01.2027;1,23E+05\n14.01.2027;2,5E+05').rows.map((r) => r.Umsatz), [123000, 250000]);
});

test('csv: lists of years, rooms and codes are no proof of a decimal comma', () => {
  const said = (r, name) => r.warnings.filter((w) => w.startsWith(`column "${name}"`)).join();
  for (const [a, b] of [['2019,2020', '2021,2022'], ['4012,4015', '4013,4016'], ['12345,12350', '12346,12351'], ['12,05', '14,08']]) { const r = readCsv(`Date,List,Hours\n2027-01-13,"${a}",1.250\n2027-01-14,"${b}",2.500`); assert.match(said(r, 'List'), /is read as a number.*"text"/, a); assert.match(said(r, 'Hours'), /"1\.250" is read with/, a); assert.equal(readCsv(`Date,List,Hours\n2027-01-13,"${a}",1.250`, { types: { List: 'text' } }).rows[0].Hours, 1.25); }
  // Two-digit codes stay text, and lists of two and three as well: they say nothing about the hours.
  for (const lists of [['01,02', '03,04'], ['12,14', '12,14,16', '13,15']]) assert.deepEqual(readCsv(['Trades,Hours', ...lists.map((l) => `"${l}",1.250`)].join('\n')).rows.map((r) => r.Hours), lists.map(() => 1.25));
  for (const text of ['Datum,Preis,Menge\n2027-01-05,"4805,10",1.234\n2027-01-06,"2623,45",2.345', 'Datum,Preis,Menge\n2027-01-05,"1234,567",1.234', 'Datum,Preis,Menge\n2027-01-05,"4,05",1.234']) { const r = readCsv(text); assert.equal(r.rows[0].Menge, 1234); assert.deepEqual(r.warnings, [], text); }
  // As many columns that write 10.50 as columns that may be lists: "1,234" stays 1234, and it is asked about.
  const seats = readCsv('Date,Seats,Cost,Rate\n2027-01-13,"12,14","1,234",10.50\n2027-01-14,"16,18","2,345",9.95'); assert.deepEqual(seats.rows.map((r) => r.Cost), [1234, 2345]); assert.match(said(seats, 'Cost'), /"1,234" is read with "," between thousands/);
});

test('csv: a column of notes, addresses or levels does not change the numbers beside it without a question', () => {
  const said = (r, name) => r.warnings.filter((w) => w.startsWith(`column "${name}"`)).join();
  const note = readCsv('Date,Note,Seconds\n2027-01-13,ok,1.234\n2027-01-14,"0,5",2.345'); assert.deepEqual(note.rows.map((r) => r.Seconds), [1.234, 2.345]); assert.match(said(note, 'Seconds'), /"1\.234" is read with "\."/);
  for (const [a, b] of [['10.0.0.1', '192.168.100.200'], ['192.168.100.201', '192.168.100.200']]) for (const sep of [',', ';']) { const r = readCsv([['Client', 'Seconds'], [a, '1.234'], [b, '2.345']].map((l) => l.join(sep)).join('\n')); assert.deepEqual(r.rows, [{ Client: a, Seconds: 1.234 }, { Client: b, Seconds: 2.345 }]); }
  assert.deepEqual(readCsv('Umsatz;Preis\n1.234.567.890;0,5\n192.168.100.200;1,5').rows.map((r) => r.Umsatz), [1234567890, 192168100200]);
  // A price list with one "on request" goes on speaking for its file: between commas with a question, between ; without one.
  const price = (sep) => readCsv([['Preis', 'Umsatz'], ['"0,50"', '1.234'], ['"1,25"', '2.500'], ['auf Anfrage', '3.500']].map((l) => l.join(sep)).join('\n')); assert.deepEqual([price(',').rows[0].Umsatz, price(';').rows[0].Umsatz], [1234, 1234]); assert.match(said(price(','), 'Umsatz'), /between thousands/); assert.equal(said(price(';'), 'Umsatz'), '');
  for (const [name, fee] of [['Level', '0,25'], ['Water level', '0,25'], ['Weight per item', '$2,50'], ['Position', '0,25'], ['Cross section', '0,25']]) assert.match(said(readCsv(`Date,${name},Fee,Volume\n2027-01-13,1.23,"${fee}",1.234\n2027-01-14,1.35,"${fee}",2.345`), 'Volume'), /"1\.234" is read with/, name);
});

test('csv: both answers that a warning proposes leave the other columns numbers', () => {
  const de = 'Preis;Kurs;Breite\n12,50;1.085;52.52\n9,99;1.092;48.13'; assert.match(readCsv(de).warnings.join(), /"Kurs".*decimal: ",".*decimal: "\."/); assert.deepEqual([readCsv(de, { decimal: '.' }).rows[0], readCsv(de, { decimal: '.' }).warnings], [{ Preis: 12.5, Kurs: 1.085, Breite: 52.52 }, []]); assert.equal(readCsv(de, { decimal: ',' }).rows[0].Kurs, 1085);
  const comma = 'V,Kurs\n"12,50",1.085\n"9,99",1.092'; const r = readCsv(comma, { decimal: '.' }); assert.deepEqual(r.rows[0], { V: 12.5, Kurs: 1.085 }); assert.match(r.warnings.join(), /^column "V": "12,50" is read as a number.*types: \{ "V": "number" \}.*"text"/); assert.deepEqual(readCsv(comma, { decimal: '.', types: { V: 'number' } }), { ...r, warnings: [] });
  const list = 'Floors,W\n"1,2",3'; assert.match(readCsv(list, { decimal: '.' }).warnings.join(), /^column "Floors" stays text: "1,2" has a ",".*"text".*"number"/); assert.deepEqual(readCsv(list, { decimal: '.', types: { Floors: 'text' } }).warnings, []); assert.equal(readCsv(list, { decimal: '.', types: { Floors: 'number' } }).rows[0].Floors, 1.2);
});

test('csv: "decimal" answers for the columns that decide nothing; 1.1 and 1.10 are asked about', () => {
  const text = 'Date,Route,V,Kurs,Cost\n2026-10-01,A,"12,50",1.08,"1,200"\n2026-10-02,B,"9,99",1.09,"1,300"'; const r = readCsv(text, { decimal: ',' }); assert.deepEqual([r.rows[0], r.warnings], [{ Date: '2026-10-01', Route: 'A', V: 12.5, Kurs: 1.08, Cost: 1.2 }, []]);
  assert.equal(readCsv(text, { types: { V: 'number' } }).rows[0].V, 12.5); assert.equal(types(readCsv('Floors,W\n"1,2",3', { decimal: '.' })), 'text number'); // the file has a point, so "1,2" is a list
  const chapters = 'Chapter,Cost\n1.1,10\n1.2,20\n1.10,30'; assert.match(readCsv(chapters).warnings.join(), /column "Chapter": "1\.1" and "1\.10" are read as the same number.*types: \{ "Chapter": "text" \}/); assert.deepEqual(summarise(readCsv(chapters, { types: { Chapter: 'text' } }).rows, { by: 'Chapter', value: 'Cost' }).categories.length, 3); assert.deepEqual(readCsv(chapters, { types: { Chapter: 'number' } }).warnings, []); assert.deepEqual(readCsv('V\n1.10\n1.10\n2.50\n3.05').warnings, []);
});

test('csv: fractions as programs write them, accounts as Excel writes them, small numbers', () => {
  const list = [{ r: 1 / 3 }, { r: 2 / 3 }, { r: 1.5e-7 }]; assert.deepEqual(readCsv(writeCsv(list)).rows, list); assert.equal(readCsv('n\n1234567.123456789012').rows[0].n, 1234567.123456789); assert.equal(types(readCsv('n\n1234567890123456')), 'text');
  const cost = readCsv('Cost\n$ 1.00\n$(300.00)\n$ (20.00)\n($4.00)\n-$5\n $ -   \n-'); assert.deepEqual(cost.rows.map((r) => r.Cost), [1, -300, -20, -4, -5, 0, null]); assert.equal(cost.columns[0].unit, '$'); assert.equal(types(readCsv('S\n(-5)')), 'text'); assert.deepEqual(readCsv('S\n(5)%').rows, [{ S: -5 }]);
  assert.equal(readCsv('V\n1.5E-05\n2.5E-05').columns[0].decimals, 6); assert.equal(readCsv('V\n1.23E+15').columns[0].decimals, 0); assert.deepEqual(readCsv('a,b\n"1,200",1200').columns.map((c) => c.grouped), [true, undefined]);
});

test('csv: a year of two digits is named in every way of writing; numbers of chapters and parts are not', () => {
  for (const cells of ['Jan-27\nFeb-27', '8-Mar-27\n9-Mar-27', '1.2.27\n3.2.27', '01-02-27\n03-02-27', "Jan '27", '3/18/26 7:40 PM', '2026-01-01\n8-Mar-27']) { const r = readCsv(`Date\n${cells}`); assert.equal(types(r), 'text'); assert.match(r.warnings.join(), /line \d: ".*27|26.*" has a year of two digits/, cells); assert.match(r.warnings.join(), /year of two digits/, cells); }
  for (const cells of ['1.2.9\n1.2.10\n1.2.11', '1.2.10\n1.2.11\n1.3.12', '03-30-00\n33-41-00', '03-30-00\n05-12-00\n09-29-00', '20-10-30\n20-11-45', 'Mar 15\nMar 16', 'May\nMarch']) assert.deepEqual(readCsv(`d\n${cells}`).warnings, [], cells);
  // Both ways of a day, and one that is in no calendar: this stopped with an error of its own.
  assert.match(readCsv('d\n03/04/2027\n2027-02-30').warnings.join(), /line 3: "2027-02-30"/); assert.match(readCsv('d\n03/04/2027\n03/18/26').warnings.join(), /line 3: "03\/18\/26" has a year of two digits/);
});

test('csv: a year far from all others is named with its line', () => {
  const days = Array.from({ length: 28 }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`); const read = (more, o) => readCsv(['Date', ...days, ...more].join('\n'), o);
  const r = read(['1926-11-05']); assert.equal(types(r), 'date'); assert.match(r.warnings.join(), /column "Date", line 30: "1926-11-05": more than 20 years from all other dates.*types: \{ "Date": "date" \}/); assert.match(read(['1900-01-01', '9999-12-31', '9999-12-31']).warnings.join(), /line 30: "1900-01-01" and line 31: "9999-12-31" \(and 1 more\)/);
  assert.deepEqual(read(['1926-11-05'], { types: { Date: 'date' } }).warnings, []); assert.deepEqual(read(['2010-01-01']).warnings, []); assert.deepEqual(readCsv('Built\n1890-01-01\n1965-01-01\n2010-01-01').warnings, []);
  const far = readCsv('D,V\n2026-10-01,1\n9999-12-31,5').rows; assert.deepEqual(filterRows(far, { D: { from: '9999-12', to: '9999-12' } }).length, 1); assert.equal(periodName('9999-12'), 'Dec 9999'); assert.deepEqual(summarise(far.slice(1), { by: 'D', value: 'V' }).categories, ['9999-12-31']);
});

test('csv: lines are counted from the first line of the file, also after sep=', () => {
  refuses(() => readCsv('sep=;\na;b\n1;x\n2;y;z'), /line 4 has 3 cells/); refuses(() => readCsv('a;b\n1;x\n2;y;z'), /line 3 has 3 cells/);
});

test('summarise: a group called Other, a day that is in no calendar, numbers with a rest', () => {
  const rows = [...'aaaabbccd'].map((k) => ({ k: k === 'a' ? 'Other' : k })); assert.deepEqual(summarise(rows, { by: 'k', limit: 3 }), { categories: ['b', 'c', 'Other'], series: [{ name: 'Rows', values: [2, 2, 5] }], missing: 0 }); assert.deepEqual(summarise(rows, { by: 'k', limit: 3, other: 'Rest' }).categories, ['Other', 'b', 'Rest']); assert.deepEqual(summarise(rows, { by: 'k', limit: 4, order: 'desc' }).series[0].values, [2, 2, 1, 4]);
  assert.deepEqual(summarise(rows.map((r) => ({ ...r, x: 1 })), { by: 'x', split: 'k', most: 2 }).series.map((s) => s.name), ['b', 'Other']); refuses(() => summarise(rows, { by: 'k', limit: 1 }), /options\.limit must be at least 2/);
  const { rows: odd } = readCsv('Date,V\n2027-02-27,1\n2027-02-28,2\n2027-02-30,3'); assert.deepEqual(summarise(odd, { by: 'Date', value: 'V' }), { categories: ['2027-02-27', '2027-02-28', '2027-02-30'], series: [{ name: 'V', values: [1, 2, 3] }], missing: 0 }); refuses(() => summarise(odd, { by: 'Date', step: 'month' }), /needs a date column, and "Date" holds "2027-02-30"/); refuses(() => latest(odd, { by: 'Date', value: 'V' }), /dates or numbers/);
  assert.deepEqual(summarise([5, 3, 9, 1, 7, 7, 9, 9].map((k) => ({ k })), { by: 'k', limit: 3 }).categories, [7, 9, 'Other']);
});
