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
  const s = summarise(trips, { by: 'Date', value: 'Passengers' }); assert.deepEqual(s, { categories: ['2027-01', '2027-02', '2027-03', '2027-04'], series: [{ name: 'Passengers', values: [10, 25, null, 7] }], step: 'month', missing: 1 });
  assert.deepEqual(summarise(trips, { by: 'Date' }).series[0].values, [1, 2, 0, 2]); const split = summarise(trips, { by: 'Date', value: 'Passengers', split: 'Route' }); assert.deepEqual(split.series, [{ name: 'Loop', values: [10, 20, null, null] }, { name: 'Island', values: [null, 5, null, 7] }]);
  assert.deepEqual(summarise(trips, { by: 'Date', step: 'quarter' }).categories, ['2027-Q1', '2027-Q2']); assert.deepEqual(summarise(filterRows(trips, { Date: { to: '2027-02' } }), { by: 'Date', step: 'week' }).categories, ['2027-01-25', '2027-02-01']); assert.deepEqual(summarise(trips, { by: 'Date', step: 'year' }).categories, ['2027']);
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

test('filterRows: the ends of a time are parts of a date; writeCsv keeps the units', () => {
  const rows = readCsv('D,V\n2026-12-30,1\n2027-01-02,2\n2027-04-02,3').rows; const n = (w) => filterRows(rows, { D: w }).length; assert.deepEqual([n({ from: '2027' }), n({ to: '2026' }), n({ from: '2027-Q1', to: '2027-Q1' }), n({ from: '2027-01-02' })], [2, 1, 1, 2]);
  for (const from of ['01/01/2027', '2027-1', 2027]) refuses(() => n({ from }), /must be a year, a quarter, a month or a day/); refuses(() => filterRows(rows, { V: { from: '2' } }), /must be a number/);
  const money = readCsv('a,b\n$5,5%\n-$7.5,7%'); assert.equal(writeCsv(money.rows, money.columns), '\uFEFFa,b\r\n$5,5%\r\n-$7.5,7%\r\n'); assert.deepEqual(readCsv(writeCsv(money.rows, money.columns)).columns, money.columns);
});
