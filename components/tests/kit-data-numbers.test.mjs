/**
 * Is 1.234 in a file 1.234 or 1234? The rule stands in components/kit/data/numbers.mjs. Here are the files that readers found wrong,
 * the forms that nobody can see, and a generator of files whose truth is known. All data is invented.
 * To search longer:  FILES=100000 SEED=7 node --test components/tests/kit-data-numbers.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readCsv } from '../kit/data/index.mjs';

// ------------------------------------------------------------------ files with a name
/** What came out, in one line: the first value of each column but the dates; "?" where it is asked how the column is read, "!" where a word about its text stands. */
function outcome(csv, options) {
  const { columns, rows, warnings } = readCsv(csv, options);
  return columns.filter((c) => c.type !== 'date').map((c) => {
    const said = warnings.filter((w) => w.startsWith(`column "${c.name}"`)).join();
    return `${c.name} ${rows[0][c.name]}${/; if that is right, set /.test(said) ? ' ?' : said ? ' !' : ''}`;
  }).join(', ');
}
/** A file stands in one line here, with " / " for the end of a line. */
const check = (cases) => { for (const [file, expected, options] of cases) assert.equal(outcome(file.replaceAll(' / ', '\n'), options), expected, file); };
/** Forty lines: (number of the line, its day) → the line. */
const forty = (head, line) => [head, ...Array.from({ length: 40 }, (_, i) => line(i, `2027-01-${String(1 + (i % 28)).padStart(2, '0')}`))].join('\n');

test('1.234 or 1234: files of the first two readings, lists beside costs, thousands beside prices', () => check([
  ['Id,Floors,Cost / 1,"1,2","1,200" / 2,"1,3","1,350"', 'Id 1, Floors 1.2 ?, Cost 1200 ?'],
  ['Id,Floors,Cost / 1,"1,2","1,234" / 2,"2,3","5,678" / 3,4,"12,000" / 4,,900', 'Id 1, Floors 1.2 ?, Cost 1234 ?'],
  ['Id,Floors,Cost / 1,1-2,"1,200" / 2,1-3,"1,350"', 'Id 1, Floors 1-2, Cost 1200'],
  ['Floors,Rent,Area / "1,2","1,200",85.5 / "3,4","1,350",90.0', 'Floors 1.2 ?, Rent 1200 ?, Area 85.5'],
  ['Datum,Kapitel,Preis,Rabatt,Umsatz / 13.01.2027,1.1,"12,50","3,5",1.234 / 14.01.2027,1.2,"9,99","4,5",2.500',
    'Kapitel 1.1, Preis 12.5, Rabatt 3.5 ?, Umsatz 1234 ?'],
  ['Ort,Breite,Preis,Rabatt,Gewicht / Berlin,52.52,"12,50","3,5","4,560" / Bonn,50.73,"9,99","4,5","3,120"',
    'Ort Berlin, Breite 52.52, Preis 12.5 ?, Rabatt 3.5 ?, Gewicht 4.56 ?'],
  ['A,B,C,D / "1,2","3,4",1.1,"4,560"', 'A 1.2 ?, B 3.4 ?, C 1.1, D 4560 ?'],
  ['A,C,D / "12,50",1.1,1.234', 'A 12.5 ?, C 1.1, D 1234 ?'],
  ['A,B,C,D / "0,50","3,4",1.1,"4,560"', 'A 0.5, B 3.4, C 1.1, D 4.56 ?'],
  ['Preis,Gewicht / "12,50","4,560" / "9,99","3,120"', 'Preis 12.5 ?, Gewicht 4.56 ?'],
  ['Preis,Gewicht,X / "12,50","4,560","5,3e-7" / "9,99","3,120","4,1e-7"', 'Preis 12.5, Gewicht 4.56, X 5.3e-7'],
  ['Preis,Kurs,Breite / "12,50",1.085,52.52 / "9,99",1.092,48.13', 'Preis 12.5 ?, Kurs 1.085 ?, Breite 52.52'],
  ['Datum,Preis / 2027-01-05,"12,50" / 2027-01-06,"9,99" / 2027-01-07,"1234,00"', 'Preis 12.5 ?'],
  ['Datum,Menge,Preis / 2027-01-05,"0,5","12,50" / 2027-01-06,"1.234,5","9,99"', 'Menge 0.5, Preis 12.5'],
  ['Floors\tWeight / 1,2\t1.234 / 3,4\t2.345', 'Floors 1.2 ?, Weight 1234 ?'],
  ['Floors\tWeight\tPrice / 1,2\t1.234\t10.50 / 3,4\t2.345\t9.95', 'Floors 1.2 ?, Weight 1.234 ?, Price 10.5'],
  ['Units\tPrice / 1,234\t10.50 / 2,345\t9.95', 'Units 1234 ?, Price 10.5'],
  ['Name;Units;Price / A;1,234;10.50 / B;2,100;9.95', 'Name A, Units 1234 ?, Price 10.5'],
  ['Day,Umsatz / 13.01.2027,1.234 / 14.01.2027,2.500', 'Umsatz 1.234 ?'],
  ['Day,Umsatz / 2027-01-13,1.234 € / 2027-01-14,2.500 €', 'Umsatz 1.234 ?'],
  ['Ort;Umsatz / A;1.234 / B;950 / C;2.100', 'Ort A, Umsatz 1234 ?'],
  ["D;V;Kurs / 2027-01-05;1'234.50;1.085 / 2027-01-06;12.50;1.092", 'V 1234.5, Kurs 1.085 ?'],
  ["D;V;W / 2027-01-05;1'234.50;1,5 / 2027-01-06;2'012.50;2,5", 'V 1234.5, W 1.5 ?'],
  ['D|V / 2027-01-05|1,234 / 2027-01-06|12,000', 'V 1234 ?'],
]));

test('1.234 or 1234: files of the third reading, years, rooms, notes, addresses, levels', () => check([
  ['Date,Seasons,Weight / 2027-01-13,"2019,2020",1.234 / 2027-01-14,"2021,2022",2.345', 'Seasons 2019.202 ?, Weight 1234 ?'],
  ['Date;Seasons;Weight / 2027-01-13;2019,2020;1.234 / 2027-01-14;2021,2022;2.345', 'Seasons 2019.202 ?, Weight 1234 ?'],
  ['Date,Seasons,Cost / 2027-01-13,"2019,2020","1,234" / 2027-01-14,"2021,2022","2,345"', 'Seasons 2019.202 ?, Cost 1234 ?'],
  ['Date,Seasons,Weight / 2027-01-13,"2019,2020",1.234 / 2027-01-14,2021,2.345 / 2027-01-15,"2019,2020,2021",2.345',
    'Seasons 2019,2020 !, Weight 1.234 ?'],
  ['Date,Hours,Years,Weight / 2027-01-13,7.5,"2019,2020",1.234 / 2027-01-14,8.25,"2021,2022",2.345',
    'Hours 7.5, Years 2019.202 ?, Weight 1.234 ?'],
  ['Date,Extensions,Hours / 2027-01-13,"4012,4015",1.250 / 2027-01-14,"4013,4016",2.500', 'Extensions 4012.4015 ?, Hours 1250 ?'],
  ['Date,Rooms,Cost,Rate / 2027-01-13,"1201,1305","1,234",10.50 / 2027-01-14,"1402,1403","2,345",9.95',
    'Rooms 1201.1305 ?, Cost 1234 ?, Rate 10.5'],
  ['Date,Seats,Cost,Rate / 2027-01-13,"12,14","1,234",10.50 / 2027-01-14,"16,18","2,345",9.95', 'Seats 12.14 ?, Cost 1234 ?, Rate 10.5'],
  ['Date,Trades,Hours / 2027-01-13,"01,02",1.250 / 2027-01-14,"03,04",2.500', 'Trades 01,02, Hours 1.25'],
  ['Date,Codes,Weight / 2027-01-13,"A,B",1.234 / 2027-01-14,"3,04",2.345', 'Codes A,B !, Weight 1.234 ?'],
  ['Date,Q3,Seconds / 2027-01-13,"1,3",1.250 / 2027-01-14,"0,2",2.125', 'Q3 1.3 ?, Seconds 1250 ?'],
  ['Date,Note,Seconds / 2027-01-13,ok,1.234 / 2027-01-14,"0,5",2.345', 'Note ok !, Seconds 1.234 ?'],
  ['Date,Client,Seconds / 2027-01-13,10.0.0.1,1.234 / 2027-01-14,192.168.100.200,2.345', 'Client 10.0.0.1, Seconds 1.234'],
  ['Date,Client,Seconds / 2027-01-13,192.168.100.201,1.234 / 2027-01-14,192.168.100.200,2.345', 'Client 192.168.100.201, Seconds 1.234'],
  ['Date;Client;Seconds / 2027-01-13;192.168.100.201;1.234 / 2027-01-14;192.168.100.200;2.345', 'Client 192.168.100.201, Seconds 1.234 ?'],
  ['Date,Level,Price,Volume / 2027-01-13,1.23,"0,25",1.234 / 2027-01-14,1.35,"0,35",2.345', 'Level 1.23, Price 0.25, Volume 1234 ?'],
  ['Date,Weight per item,Fee,Mass / 2027-01-13,1.23,"$2,50",1.234 / 2027-01-14,1.35,"$3,50",2.345',
    'Weight per item 1.23, Fee 2.5, Mass 1234 ?'],
  ['Datum;Water level;Flow / 13.01.2027;1.23;1.234 / 14.01.2027;1.35;2.345', 'Water level 1.23, Flow 1.234 ?'],
  ['Datum,Preis / 2027-01-05,"4805,10" / 2027-01-06,"2623,45"', 'Preis 4805.1'],
  ['Datum,Preis,W / 2027-01-05,"4,05",1.234 / 2027-01-06,"2,15",2.345', 'Preis 4.05, W 1234'],
  ['Preis;Kurs;Breite / 12,50;1.085;52.52 / 9,99;1.092;48.13', 'Preis 12.5, Kurs 1085 ?, Breite 52.52'],
  ['Preis;Kurs;Breite / 12,50;1.085;52.52 / 9,99;1.092;48.13', 'Preis 12.5, Kurs 1.085, Breite 52.52', { decimal: '.' }],
  ['Preis;Kurs;Breite / 12,50;1.085;52.52 / 9,99;1.092;48.13', 'Preis 12.5, Kurs 1085, Breite 52.52', { decimal: ',' }],
  ['Date;V / 2027-01-13;12,50 / 2027-01-14;1,250', 'V 12.5 ?', { decimal: '.' }],
  ['Date;V / 2027-01-13;1.234 / 2027-01-14;12.50 / 2027-01-15;1,500', 'V 1.234 ?'],
  ['Date;V / 2027-01-13;12,50 / 2027-01-14;12,75 / 2027-01-15;1.500 / 2027-01-16;3.25', 'V 12,50 !'],
  ['Date\tV / 2027-01-13\t(1,234) / 2027-01-14\t2,345.5', 'V -1234'],
]));

test('1.234 or 1234: files of the fourth reading, one odd cell, words among prices, positions, brackets', () => {
  for (const odd of ['0.00', '9.99', '"1,2,3"']) {
    const { rows, warnings } = readCsv(forty('Datum,Preis,Umsatz', (i, day) => `${day},${i === 6 ? odd : '"12,50"'},1.234`));
    assert.equal(rows[0].Umsatz, 1234, odd); assert.match(warnings.join(), /"Preis" stays text because of 1 of 40 cells, the first in line 8/);
    assert.match(warnings.join(), /"Umsatz": "1\.234" is read with "\." between thousands; if that is right, set decimal: ",", if not, set decimal: "\."/);
  }
  check([
    ['Date,Preis,Umsatz / 2027-01-13,"0,50",1.234 / 2027-01-14,9.99,2.345 / 2027-01-15,"8,25",3.456 / 2027-01-16,"8,25",3.456',
      'Preis 0,50 !, Umsatz 1234 ?'],
    ['Date;Preis;Umsatz / 2027-01-13;0,50;1.234 / 2027-01-14;9.99;2.345 / 2027-01-15;8,25;3.456 / 2027-01-16;8,25;3.456',
      'Preis 0,50 !, Umsatz 1234 ?'],
    ['Date;Preis;Umsatz / 2027-01-13;auf Anfrage;1.234 / 2027-01-14;12,50;2.345', 'Preis auf Anfrage !, Umsatz 1.234 ?'],
    ['Date;Preis;Umsatz / 2027-01-13;auf Anfrage;1.234 / 2027-01-14;12,50;2.345 / 2027-01-15;auf Anfrage;3.456 / 2027-01-16;9,50;1.500',
      'Preis auf Anfrage !, Umsatz 1234 ?'],
    ['Date,Note,Price,Volume / 2027-01-13,ok,"0,25",1.234 / 2027-01-14,10.5,"0,35",2.345 / 2027-01-15,late,"0,45",3.456',
      'Note ok, Price 0.25, Volume 1234 ?'],
    ['Datum;Position;Satz;Umsatz / 2027-01-13;1.1;12,5;1.234 / 2027-01-14;1.2;9,5;2.345', 'Position 1.1, Satz 12.5, Umsatz 1234 ?'],
    ['Datum;LV-Pos;Satz;Umsatz / 2027-01-13;1.1;12,5;1.234 / 2027-01-14;1.2;9,5;2.345', 'LV-Pos 1.1, Satz 12.5, Umsatz 1234 ?'],
    ['Datum,Position,Preis,Umsatz / 2027-01-13,1.1,"12,50",1.234 / 2027-01-14,1.2,"9,50",2.345',
      'Position 1.1, Preis 12.5 ?, Umsatz 1234 ?'],
    ['Date;Floors;Weight / 2027-01-13;1,2;1.234 / 2027-01-14;3,4;2.345', 'Floors 1.2 ?, Weight 1234 ?'],
    ['Date;Floors;Weight / 2027-01-13;1,2;1.234 / 2027-01-14;3,4;2.345', 'Floors 1,2 !, Weight 1.234', { decimal: '.' }],
    ['Date\tFloors\tWeight / 2027-01-13\t1,2\t1.234 / 2027-01-14\t3\t2.345', 'Floors 1,2 !, Weight 1.234', { decimal: '.' }],
    ['Date,Floors,Weight / 2027-01-13,"1,2",1.234 / 2027-01-14,"1,2,3",2.345', 'Floors 1,2 !, Weight 1.234 ?'],
    ['Date,Cell,Weight / 2027-01-13,"(3,4)",1.234 / 2027-01-14,"(5,6)",2.345', 'Cell -3.4 ?, Weight 1234 ?'],
    ['Datum,Preis,Umsatz / 2027-01-13,"10,00",1.234 / 2027-01-14,"12,00",2.345', 'Preis 10, Umsatz 1234'],
    ['Datum,Note,Umsatz / 2027-01-13,"5,0",1.234 / 2027-01-14,"3,0",2.345', 'Note 5 ?, Umsatz 1234 ?'],
    ['Datum;Note;Umsatz / 2027-01-13;5,0;1.234 / 2027-01-14;3,0;2.345', 'Note 5, Umsatz 1234'],
    // Found while the rule was written: floors that begin at 0, places in a grid.
    [forty('Date,Floors,Weight', (i, day) => `${day},"${i % 5},${(i % 5) + 1}",1.234`), 'Floors 0.1 ?, Weight 1234 ?'],
    [forty('Date,Cell,Weight', (i, day) => `${day},"${(i * 7) % 21},${(i * 5) % 21}",1.234`), 'Cell 0 ?, Weight 1234 ?'],
  ]);
});

test('1.234 or 1234: files of the fifth reading, words with a comma, what counts up, hours, places on the earth, dates in words', () => check([
  // The words speak for the comma, and points that a program writes in every country do not outvote them.
  ['Objekt;Zimmer;Lat;Lon;Kaufpreis / Hafenweg 1;2,5 Zimmer;50.7374;7.0982;349.000 / Hafenweg 2;3,5 Zimmer;50.7012;7.1204;425.000',
    'Objekt Hafenweg 1, Zimmer 2,5 Zimmer, Lat 50.7374, Lon 7.0982, Kaufpreis 349000 ?'],
  ['Ort;Lat;Lon;Fl\u00e4che;Einwohner / Bonn;50.7374;7.0982;141,06;330.579 / Ulm;48.4011;9.9876;118,69;126.405',
    'Ort Bonn, Lat 50.7374, Lon 7.0982, Fl\u00e4che 141.06, Einwohner 330579 ?'],
  ['Ort;Lat;Lon;Einwohner / Bonn;50.7374;7.0982;330.579 / Ulm;48.4011;9.9876;126.405', 'Ort Bonn, Lat 50.7374, Lon 7.0982, Einwohner 330.579 ?'],
  // At equal evidence the comma leads, whatever the number of columns.
  ['Ort;Fl\u00e4che;Tiefe;H\u00f6he;Einwohner / Bonn;141,06;12.75;64.85;330.579 / Ulm;118,69;9.85;48.75;126.405',
    'Ort Bonn, Fl\u00e4che 141.06, Tiefe 12.75, H\u00f6he 64.85, Einwohner 330579 ?'],
  // Numbers that run through a year, a cost centre, a time that starts at zero, round prices: with ; no point of another column answers
  // the question, whatever it is.
  ['Rechnung;Datum;Kunde;Umsatz / 2027.001;13.01.2027;Hafenamt;1.234 / 2027.002;14.01.2027;Werft;2.500 / 2027.003;18.01.2027;Reederei;12.750',
    'Rechnung 2027.001, Kunde Hafenamt, Umsatz 1.234 ?'],
  ['Kostenstelle;Ist / 1200.10;1.234 / 1200.20;2.500 / 1300.10;1.750', 'Kostenstelle 1200.1, Ist 1.234 ?'],
  ['Material;Ist / 1200.10;1.234 / 1200.20;2.500 / 1200.20;4.100 / 1300.10;1.750 / 1310.10;2.250', 'Material 1200.1, Ist 1.234 ?'],
  ['Datum;Material;Menge / 2027-01-13;1200.10;1.234 / 2027-01-14;1201.20;2.345', 'Material 1200.1, Menge 1.234 ?'],
  ['Datum;Schicht;Menge / 2027-01-13;7.40;1.234 / 2027-01-14;15.50;2.345', 'Schicht 7.4, Menge 1.234 ?'],
  ['Material;Ist / 1200.40;1.234 / 1200.20;2.500 / 1300.10;1.750 / 1310.10;2.250', 'Material 1200.4, Ist 1.234 ?'],
  ['t;U / 0.001;1.234 / 0.002;1.250 / 0.003;1.262 / 0.004;1.271', 't 0.001, U 1.234 ?'],
  ['t;U / 0.00;1.234 / 0.25;1.250 / 0.50;1.262 / 0.75;1.271 / 1.00;1.280', 't 0, U 1.234 ?'],
  ['Datum;Anfang;Ende;Umsatz / 13.01.2027;7.45;15.45;1.234 / 14.01.2027;8.45;16.45;2.500', 'Anfang 7.45, Ende 15.45, Umsatz 1.234 ?'],
  ['Datum;Schicht;Menge / 2027-01-13;7.45;1.234 / 2027-01-14;15.30;2.345', 'Schicht 7.45, Menge 1.234 ?'],
  ['Datum;Satz;Menge / 2027-01-13;7.00;1.234 / 2027-01-14;15.00;2.345', 'Satz 7, Menge 1.234 ?'],
  // Years and floors behind a comma are no decimals; three capitals are a currency only if there is one of this name.
  ['Date,Memo,Units / 2027-01-13,"Deposit Jan 12,2027","1,234" / 2027-01-14,"Refund Jan 13,2027","2,345"', 'Memo Deposit Jan 12,2027, Units 1234'],
  ['Date,Memo,Units / 2027-01-13,"LOT 1,2","1,234" / 2027-01-14,"LOT 3,4","2,345"', 'Memo LOT 1,2, Units 1234 ?'],
  // 250 among 12.345 and 99.875 is only a doubt between commas, and none where two cells show the point.
  ['time,distance / 2027-01-13,12.345 / 2027-01-14,101.234 / 2027-01-15,250 / 2027-01-16,99.875', 'distance 12.345 ?'],
  ['time;distance / 2027-01-13;12.345 / 2027-01-14;101.234 / 2027-01-15;250 / 2027-01-16;99.875', 'distance 12345 ?'],
  ['time;distance / 2027-01-13;12.345 / 2027-01-14;101.234 / 2027-01-15;250 / 2027-01-16;99.8 / 2027-01-17;101.25', 'distance 12.345'],
  // Where an amount stands that is in no list, nobody asks about a list. But one amount among possible lists makes no numbers of the others,
  // neither in three lines nor in forty.
  ['Id,Floors,Cost / 1,"1,2","1,200" / 2,"1,3","1,350" / 3,"9,99 \u20ac","1,400"', 'Id 1, Floors 1,2 !, Cost 1.2 ?'],
  ['Id\tFloors\tCost / 1\t1,2\t1,200 / 2\t1,3\t1,350 / 3\t-1,5\t1,400', 'Id 1, Floors 1.2, Cost 1.2 ?'],
  [forty('Date,Floors,Cost', (i, day) => `${day},${i === 3 ? '"1,2"' : i === 7 ? '"9,99 \u20ac"' : 3},"1,234"`), 'Floors 3 !, Cost 1.234 ?'],
  ['Fecha,Importe / 13/01/2027,"-6.353,05" / 14/01/2027,"17,27" / 15/01/2027,"35,73" / 16/01/2027,"55,95"', 'Importe -6353.05'],
  // An amount in euros with a point hints at a comma in the whole file, on either side of the number.
  ['Artikel,Bestand / "Cola 0,5-l-Dose",1.234 / "Riesling 0,75-l-Flasche",2.500', 'Artikel Cola 0,5-l-Dose, Bestand 1.234 ?'],
  ['Artikel,Umsatz,Gewicht / Seil,\u20ac 1.234,"1,234" / Boje,\u20ac 2.500,"2,345"', 'Artikel Seil, Umsatz 1.234 ?, Gewicht 1234 ?'],
  // `decimal: "."` keeps possible lists as text, whatever another column shows.
  ['Date;Floors;Preis;Weight / 2027-01-13;1,2;12,50;1.234 / 2027-01-14;3,4;9,99;2.345', 'Floors 1,2 !, Preis 12.5, Weight 1.234', { decimal: '.' }],
  ['Date,Floors,Rate,Weight / 2027-01-13,"1,2","0,12",1.234 / 2027-01-14,"3,4","4,05",2.345', 'Floors 1,2 !, Rate 0.12, Weight 1.234', { decimal: '.' }],
]));

test('1.234 or 1234: files of the sixth reading, names with a hyphen, places with two decimals, titles, days with points, a cell that tells', () => check([
  // 2,5-kW-Motor and 2,5-stündig show a comma, whatever follows the hyphen.
  // Between commas too, where 5,5-dimethyl and 7,5-stündig raise none: bar has fewer than five letters.
  ['Artikel,Wirkungsgrad,Bestand / "7,5-bar-Ventil",92.75,1.234 / "2,5-bar-Ventil",93.80,2.500', 'Artikel 7,5-bar-Ventil, Wirkungsgrad 92.75, Bestand 1.234 ?'],
  ['Artikel;Wirkungsgrad;Bestand / 2,5-kW-Motor;92.75;1.234 / 4,5-kW-Motor;93.80;2.500', 'Artikel 2,5-kW-Motor, Wirkungsgrad 92.75, Bestand 1.234 ?'],
  ['Artikel,Bestand / "2,5-kW-Motor",1.234 / "4,5-kW-Motor",2.500', 'Artikel 2,5-kW-Motor, Bestand 1.234 ?'],
  ['Schicht;Wirkungsgrad;Bestand / 4,5-stündig;92.75;1.234 / 7,5-stündig;93.80;2.500', 'Schicht 4,5-stündig, Wirkungsgrad 92.75, Bestand 1.234 ?'],
  // Places on the earth answer nothing, whatever their decimals are.
  ['Datum;Breite;Länge;Diesel / 13.01.2027;50.73;7.10;1,497 € / 14.01.2027;48.40;9.99;1,783 € / 15.01.2027;53.55;9.93;1,642 €',
    'Breite 50.73, Länge 7.1, Diesel 1497 ?'],
  ['Ort;Breite;Länge;Einwohner / Westhafen;50.73;7.10;330.579 / Nordkai;48.40;9.99;126.405 / Oststadt;53.55;9.93;84.210',
    'Ort Westhafen, Breite 50.73, Länge 7.1, Einwohner 330.579 ?'],
  // Beside days like 13.01.2027 a price that is no list settles it, "12,14" does not.
  ['Datum,Artikel,Preis,Stück / 13.01.2027,Seil,"12,50",1.234 / 14.01.2027,Boje,"9,90",2.500 / 15.01.2027,Anker,"89,00",120', 'Artikel Seil, Preis 12.5, Stück 1234'],
  ['Datum,Sitze,Gewicht / 13.01.2027,"12,14",1.234 / 14.01.2027,"16,18",2.500 / 15.01.2027,"17,19",3.120', 'Sitze 12.14, Gewicht 1234 ?'],
  ['Datum,Artikel,Preis,Stück / 2027-01-13,Seil,"12,50",1.234 / 2027-01-14,Boje,"9,90",2.500 / 2027-01-15,Anker,"89,00",120', 'Artikel Seil, Preis 12.5 ?, Stück 1234 ?'],
  // 1.024.621 tells what the point in 330.579 does. 0.567 may be a slip where another column shows a comma.
  ['Ort;Einwohner;Breite;Länge / Westhafen;1.024.621;50.73;7.10 / Nordkai;330.579;48.40;9.99 / Oststadt;84.210;53.55;9.93',
    'Ort Westhafen, Einwohner 1024621, Breite 50.73, Länge 7.1'],
  // Points in other columns are passed over so, "12,50" between commas is not.
  ['City,Views,Preis / A,"1,024,621","12,50" / B,"330,579","14,90" / C,"84,210","19,20"', 'City A, Views 1024621 ?, Preis 12.5 ?'],
  ['Ort;Einwohner;Preis / Westhafen;1.024.621;9.75 / Nordkai;330.579;8.85 / Oststadt;84.210;7.75', 'Ort Westhafen, Einwohner 1024621, Preis 9.75'],
  ['Datum;Menge;Preis / 2027-01-13;0.567;12,50 / 2027-01-14;1.234;9,99', 'Menge 0.567 ?, Preis 12.5'],
  ['Datum;Menge;Preis / 2027-01-13;0,567;12.50 / 2027-01-14;1,234;9.99', 'Menge 0.567 ?, Preis 12.5'],
  ['Datum;Menge;Preis / 2027-01-13;0.567;12,50 EUR / 2027-01-14;1.234;9,99 EUR', 'Menge 0.567 ?, Preis 12,50 EUR !'],
  ['OZ;Kurztext;Menge;EP;GP / 1.1;Aushub;1.250;12,50;15.625,00 / 1.2;Verfüllung;312,5;18,00;5.625,00 / 1.3;Planum;2.400;1,20;2.880,00 / 1.4;Schotter;845;22,40;18.928,00',
    'OZ 1.1, Kurztext Aushub, Menge 1250, EP 12.5, GP 15625'],
  // One 1,07 among 1,085: a single 0,5 among thousands looks the same, so it is asked about.
  ['Datum;Kurs / 2027-01-13;1,085 / 2027-01-14;1,091 / 2027-01-15;1,07', 'Kurs 1.085 ?'],
  ['Date;Units / 2027-01-13;1,085 / 2027-01-14;2,091 / 2027-01-15;0,5', 'Units 1.085 ?'],
  // Between commas a comma in a title raises the question, but does not turn the numbers of a program. In a file with ; it does.
  ['SKU,Title,Weight / a,"Folie 0,5 l",1.250 / b,"Dose 0,33 l",1.850 / c,"Dose 0,75 l",2.450', 'SKU a, Title Folie 0,5 l, Weight 1.25 ?'],
  ['SKU,Title,Weight / a,"0,5 l Folie",1.250 / b,"0,33 l Dose",1.850', 'SKU a, Title 0,5 l Folie, Weight 1.25 ?'],
  ['SKU,Size,Weight / a,"1,6 l",11.494 / b,"10,9 l",24.023', 'SKU a, Size 1,6 l, Weight 11.494 ?'],
  // A point beside a unit was not written by hand in a comma country: it still beats a possible list.
  ['Date,Floors,Load,Weight / 2027-01-13,"1,2",12.5 kg,1.234 / 2027-01-14,"3,4",9.5 kg,2.345', 'Floors 1.2 ?, Load 12.5 kg, Weight 1.234 ?'],
  ['SKU;Title;Weight / a;Folie 0,5 l;1.250 / b;Dose 0,33 l;1.850 / c;Dose 0,75 l;2.450', 'SKU a, Title Folie 0,5 l, Weight 1250 ?'],
  // One column says 1,085, another 50.879. The answer for the one leaves the other as it is. 2.540.964 may be an account: it says nothing
  // about the comma in 56,057.
  ['Fecha;Peso;Unidades;Latitud / 10/01/2027;56,057;2.540.964;50.879 / 13/01/2027;63,015;2.326.292;50.678', 'Peso 56.057 ?, Unidades 2540964, Latitud 50.879',
    { types: { Latitud: '1.5' } }],
  // Conditions that no other file hangs on: a slip stands alone, possible lists are no prices, one 7,3 makes numbers of a column.
  ['Datum;Kurs;Umsatz / 2027-01-13;1.08;12,50 / 2027-01-14;1.085;9,90 / 2027-01-15;1.09;14,75 / 2027-01-16;1.092;8,20 / 2027-01-17;1.078;11,60', 'Kurs 1.08 ?, Umsatz 12.5'],
  ['Date;Floors;Rooms;N;Weight / 2027-01-13;1,2;3,4;9.75;1.234 / 2027-01-14;3,4;5,6;10.85;2.345', 'Floors 1.2 ?, Rooms 3.4 ?, N 9.75, Weight 1.234 ?'],
  ['Date\tRate\tUnits / 2027-01-13\t7,3\t1,200 / 2027-01-14\t1,4\t1,300', 'Rate 7.3 ?, Units 1.2 ?'],
]));

test('1.234 or 1234: the rule as the README tells it', () => {
  check([
    // Weak evidence: a unit that stays text, 950 above 1.234, 1 234 and 1 234,50.
    ['Date,Preis,Umsatz / 2027-01-13,"12,50 EUR",1.234 / 2027-01-14,"9,50 EUR",2.345', 'Preis 12,50 EUR !, Umsatz 1234 ?'],
    ['Date;Load;Preis;Umsatz / 2027-01-13;12.5 kg;12,50;1.234 / 2027-01-14;9.5 kg;9,50;2.345', 'Load 12.5 kg, Preis 12.5, Umsatz 1234 ?'],
    ['Date;Titel;Preis;Umsatz / 2027-01-13;1.1 Erdarbeiten;12,50;1.234 / 2027-01-14;1.2 Mauerwerk;9,50;2.345',
      'Titel 1.1 Erdarbeiten, Preis 12.5, Umsatz 1234'],
    ['Date;Umsatz / 2027-01-13;1.234 / 2027-01-14;950', 'Umsatz 1234 ?'],
    ['Date;Umsatz;Rate / 2027-01-13;1 234;1.085 / 2027-01-14;950;1.092', 'Umsatz 1234, Rate 1.085 ?'],
    ['Date;Umsatz;Rate / 2027-01-13;1 234,50;1.085 / 2027-01-14;950,00;1.092', 'Umsatz 1234.5, Rate 1085 ?'],
    // Possible lists alone never make 1.2 of 1,200; 7,3 and 12,50 look like numbers.
    ['Date;Floors;Units / 2027-01-13;1,2;1,200 / 2027-01-14;3,4;1,300', 'Floors 1.2 ?, Units 1200 ?'],
    ['Date;Floors;N;Weight / 2027-01-13;1,2;5.5;1.234 / 2027-01-14;3,4;6.5;2.345', 'Floors 1.2 ?, N 5.5, Weight 1.234 ?'],
    ['Date\tRate\tUnits / 2027-01-13\t7,3\t1,200 / 2027-01-14\t9,4\t1,300', 'Rate 7.3 ?, Units 1.2 ?'],
    ['Date,Preis,Menge / 2027-01-13,"12,50","1,200" / 2027-01-14,,"1,300"', 'Preis 12.5 ?, Menge 1.2 ?'],
    // A number with its minus behind stays text, but shows its sign together with the others.
    ['Konto;Betrag;Saldo / 4400;12,13-;1.234 / 4401;13,50;1.235', 'Konto 4400, Betrag 12,13- !, Saldo 1234 ?'],
    // Equal evidence for both signs: the comma.
    ['Date;Umsatz;Preis;Rate / 2027-01-13;1.234;12,50;1.08 / 2027-01-14;2.345;9,50;1.09', 'Umsatz 1234 ?, Preis 12.5, Rate 1.08'],
    // Nothing shows a sign.
    ['Date,A,B / 2027-01-13,1.234,"1,234" / 2027-01-14,2.345,"2,345"', 'A 1.234, B 1234'],
    ['Date;A;B / 2027-01-13;1.234;1,234 / 2027-01-14;2.345;2,345', 'A 1.234 ?, B 1234 ?'],
    // Lists: asked about unless a column leaves no doubt or nothing hangs on them; years always.
    ['Date,Floors,Rate / 2027-01-13,"1,2","0,25" / 2027-01-14,"3,4","0,35"', 'Floors 1.2, Rate 0.25'],
    ['Date,Seasons,Rate / 2027-01-13,"2019,2020","0,25" / 2027-01-14,"2020,2021","0,35"', 'Seasons 2019.202 ?, Rate 0.25'],
    ['Date;Floors;N / 2027-01-13;1,2;5 / 2027-01-14;3,4;6', 'Floors 1.2, N 5'],
    ['Date;Floors;N / 2027-01-13;1,2;5.5 / 2027-01-14;3,4;6.5', 'Floors 1.2 ?, N 5.5'],
  ]);
  // Two cells are enough for a strong column if the rest is empty or whole; one may be a slip.
  const few = (n, rest) => outcome(forty('Date;Rabatt;Umsatz', (i, day) => `${day};${i < n ? `${5 + i},5` : rest};1.234`));
  for (const rest of ['', '10']) assert.deepEqual([few(2, rest), few(1, rest)], ['Rabatt 5.5, Umsatz 1234', 'Rabatt 5.5, Umsatz 1234 ?']);
  // One is enough where it shows what the sign in 1.234 does.
  for (const [one, value] of [['1.234,50', 1234], ['1.234.567', 1234], ['0.567', 1.234], ['0,5', 1234]]) {
    const { rows, warnings } = readCsv(forty('Date;Menge', (i, day) => `${day};${i === 6 ? one : '1.234'}`));
    assert.deepEqual([rows[0].Menge, warnings.length], [value, one === '0,5' ? 1 : 0], one);
  }
});

test('1.234 or 1234: for each condition of the rule a file that hangs on it', () => check([
  // 10.2027 is a month. 1.10 in a column called Position votes weakly, 12,5 strongly.
  ['Monat;Preis;Umsatz / 10.2027;12,50;1.234 / 11.2027;9,99;2.345', 'Monat 10.2027, Preis 12.5, Umsatz 1234'],
  ['Date;Position;Satz;Gewicht / 2027-01-13;1.10;12,5;1,234 / 2027-01-14;1.20;9,5;2,345', 'Position 1.1, Satz 12.5, Gewicht 1.234 ?'],
  // With ; between the cells no point in another column answers the question: 1013.2, 9.75 and 0.05 are no chapters, but a program may
  // have written them.
  ['Date;Pressure;Volume / 2027-01-13;1013.2;1.234 / 2027-01-14;998.5;2.345', 'Pressure 1013.2, Volume 1.234 ?'],
  ['Date;Rate;Volume / 2027-01-13;9.75;1.234 / 2027-01-14;10.85;2.345 / 2027-01-15;9.5; / 2027-01-16;8.5; / 2027-01-17;8.5;',
    'Rate 9.75, Volume 1.234 ?'],
  ['Date;Rate;Volume / 2027-01-13;9.5;1.234 / 2027-01-14;8.5;2.345', 'Rate 9.5, Volume 1.234 ?'],
  ['Date;Pressure;Volume / 2027-01-13;998.5;1.234 / 2027-01-14;997.5;2.345', 'Pressure 998.5, Volume 1.234 ?'],
  // Two cells that show the sign are enough for their own column, whatever they may be.
  ['Date;V / 2027-01-13;1.5 / 2027-01-14;2.5 / 2027-01-15;1.234 / 2027-01-16;3.456', 'V 1.5'],
  ['Name;Preis;Menge / Boje;2.50;1.234 / Seil;9.99;2.345 / Anker;45.75;1.500', 'Name Boje, Preis 2.5, Menge 1.234 ?'],
  ['Name;Preis;Menge / Boje;2.50;1.234 / Seil;9.99;2.345 / Anker;45.75;1.500 / Mast;95.85;1.750', 'Name Boje, Preis 2.5, Menge 1.234 ?'],
  ['Ort;Lat;Einwohner / Bonn;50.7374;330.579 / Ulm;48.4;126.405 / Kiel;54.3213;246.243', 'Ort Bonn, Lat 50.7374, Einwohner 330.579 ?'],
  // Months, weeks, days without a year, versions and chapters of two digits do not answer the question about 1.234.
  ['Monat;Menge / 10.2027;1.234 / 11.2027;2.345', 'Monat 10.2027, Menge 1.234 ?'],
  ['Monat;Menge / 2027.01;1.234 / 2027.02;2.345', 'Monat 2027.01, Menge 1.234 ?'],
  ['Woche;Menge / 27.2027;1.234 / 28.2027;2.345', 'Woche 27.2027, Menge 1.234 ?'],
  ['Woche;Menge / 2027.27;1.234 / 2027.28;2.345', 'Woche 2027.27, Menge 1.234 ?'],
  ['Tag;Menge / 13.01;1.234 / 14.02;2.345', 'Tag 13.01, Menge 1.234 ?'],
  ['System;Menge / 10.11;12.345 / 10.12;8.120', 'System 10.11, Menge 12.345 ?'],
  ['System;Menge / 0.10;12.345 / 0.11;8.120', 'System 0.1, Menge 12.345 ?'],
  ['Position;Menge / 1.40;1.234 / 1.50;2.345', 'Position 1.4, Menge 1.234 ?'],
  ['Date;Share;Menge / 2027-01-13;0.05;1.234 / 2027-01-14;0.07;2.345', 'Share 0.05, Menge 1.234 ?'],
  ['Item\tPrice\tUnits / A\t12.00\t1,234 / B\t15.00\t2,345 / C\t9.25\t3,456 / D\t7.25\t950', 'Item A, Price 12, Units 1234 ?'],
  // 1.1954 is written like a month, but stays a number beside German prices. Programs write rates so in every country: 1.234 is asked about.
  ['Datum;Preis;Kurs / 2027-01-13;12,50;1.1954 / 2027-01-14;9,99;1.1987', 'Preis 12.5, Kurs 1.1954'],
  ['Date;Rate;Volume / 2027-01-13;1.1854;1.234 / 2027-01-14;1.1954;2.345', 'Rate 1.1854, Volume 1.234 ?'],
  // Rates and places on the earth have four or more decimals and are no lists of two; 2019,2020 and 999,1000 may be.
  ['Datum;Kurs;Umsatz / 2027-01-13;1,1254;1.234 / 2027-01-14;1,1312;2.345', 'Kurs 1.1254, Umsatz 1234'],
  ['Ort,Breite,Einwohner / Bonn,"50,73743",330.579 / Ulm,"48,40108",126.405', 'Ort Bonn, Breite 50.73743, Einwohner 330579'],
  ['Ort;Breite;Einwohner / Bonn;50,7374;330.579 / Ulm;48,4011;126.405', 'Ort Bonn, Breite 50.7374, Einwohner 330579'],
  ['Date;Rooms;Weight / 2027-01-13;999,1000;1.234 / 2027-01-14;998,1001;2.345', 'Rooms 999.1 ?, Weight 1234 ?'],
  ['Date,Cell,Weight / 2027-01-13,"125,5",1.234 / 2027-01-14,"130,7",2.345', 'Cell 125.5 ?, Weight 1234 ?'],
  // One word in five takes nothing away from a strong column between commas, one in three does. Two in five make of one 12,50 no more than
  // weak evidence.
  ['Date,Cell,Weight / 2027-01-13,"0,12",1.234 / 2027-01-14,"4,05",2.345 / 2027-01-15,all,3.456', 'Cell 0,12 !, Weight 1234 ?'],
  ['Date,Rate,Umsatz / 2027-01-13,"0,25",1.234 / 2027-01-14,"0,35",2.345 / 2027-01-15,"0,45", / 2027-01-16,"0,55", / 2027-01-17,ok,',
    'Rate 0,25 !, Umsatz 1234'],
  ['Date;Wert;Umsatz / 2027-01-13;ok;1.234 / 2027-01-14;ok;2.345 / 2027-01-15;12,50; / 2027-01-16;7; / 2027-01-17;8;', 'Wert ok !, Umsatz 1234 ?'],
  // 4 123 speaks against thousands in 1,234, unless the caller has called it a text.
  ['Date,Code,Units / 2027-01-13,4 123,"1,234" / 2027-01-14,4 124,"2,345"', 'Code 4123, Units 1.234 ?'],
  ['Date;Floors;Umsatz;Rate / 2027-01-13;1,2;1 234 567;1.085 / 2027-01-14;3,4;950;1.092', 'Floors 1.2 ?, Umsatz 1234567, Rate 1.085 ?'],
  ['Date,Code,Units / 2027-01-13,4 123,"1,234" / 2027-01-14,4 124,"2,345"', 'Code 4 123, Units 1234', { types: { Code: 'text' } }],
  // (1.234,50) is a loss; (12,14) may be a place in a grid, also in one line only.
  ['Date;Verlust;Umsatz / 2027-01-13;(1.234,50);1.234 / 2027-01-14;(2.345,50);2.345', 'Verlust -1234.5, Umsatz 1234'],
  ['Date;Cell;Weight / 2027-01-13;(12,14);1.234 / 2027-01-14;(10,12);2.345', 'Cell -12.14 ?, Weight 1234 ?'],
  ['Date;Floors;Weight / 2027-01-13;1,2;1.234 / 2027-01-14;(3,4);2.345', 'Floors 1.2 ?, Weight 1234 ?'],
  // With ; between the cells 12,50 and 17,9 may stand in one column. A 1,2,3 makes a list of 12,14 too.
  ['Date;Preis;Umsatz / 2027-01-13;12,50;1.234 / 2027-01-14;17,9;2.345 / 2027-01-15;21,5;3.456', 'Preis 12.5, Umsatz 1234'],
  ['Date;Rooms;Weight / 2027-01-13;12,14;1.234 / 2027-01-14;10,12; / 2027-01-15;11,12; / 2027-01-16;11,12; / 2027-01-17;1,2,3;',
    'Rooms 12,14 !, Weight 1234 ?'],
  // 950 above 1.234 says nothing where more cells show the sign. 0.5 is a slip only if a strong column says so.
  ['Date;W;Preis;V / 2027-01-13;950;12.50;1.234 / 2027-01-14;12.5;9.99;2.345 / 2027-01-15;1.234;8.50; / 2027-01-16;7.25;8.50;',
    'W 950, Preis 12.5, V 1.234 ?'],
  ['Date;W;Preis / 2027-01-13;12.345;12.75 / 2027-01-14;250;9.85 / 2027-01-15;99.8;9.75', 'W 12.345 ?, Preis 12.75'],
  ['Date;Preis;W / 2027-01-13;12,50 EUR;1.234 / 2027-01-14;9,99 EUR;0.5 / 2027-01-15;;2.345 / 2027-01-16;;3.456', 'Preis 12,50 EUR !, W 1.234 ?'],
  // It takes three open cells beside it, and "12,50" between commas is strong enough, as is the caller.
  ['Date;W;Preis / 2027-01-13;1.234;12,50 / 2027-01-14;0.5;9,99 / 2027-01-15;2.345;9,99', 'W 1.234 ?, Preis 12.5'],
  ['Date;W;Preis / 2027-01-13;1.234;12,50 / 2027-01-14;0.5;9,99 / 2027-01-15;2.345;9,99 / 2027-01-16;3.456;9,99', 'W 1.234 !, Preis 12.5'],
  ['Date,W,Preis / 2027-01-13,1.234,"12,50" / 2027-01-14,0.5,"9,99" / 2027-01-15,2.345,"9,99" / 2027-01-16,3.456,"9,99"', 'W 1.234 !, Preis 12.5 ?'],
  ['Date;W / 2027-01-13;1.234 / 2027-01-14;0.5 / 2027-01-15;2.345 / 2027-01-16;3.456', 'W 1.234 ?'],
  ['Date;W / 2027-01-13;1.234 / 2027-01-14;0.5 / 2027-01-15;2.345 / 2027-01-16;3.456', 'W 1.234 !', { decimal: ',' }],
  // One line: its cell counts fully.
  ['Date;Preis;Umsatz / 2027-01-13;12,50 EUR;1.234', 'Preis 12,50 EUR !, Umsatz 1234 ?'],
]));

test('1.234 or 1234: numbers among words show their sign as well', () => {
  /** [the first Umsatz, whether it is asked about] in 40 lines that all hold these words. */
  const asked = (head, line) => {
    const { rows, warnings } = readCsv(forty(head, (_, day) => `${day}${line}`));
    return [rows[0].Umsatz, warnings.some((w) => w.startsWith('column "Umsatz": "1.234"'))];
  };
  for (const words of ['12,50 EUR', '12,50-', '12,-', '1.234,-- €']) assert.deepEqual(asked('Datum,Wert,Umsatz', `,"${words}",1.234`), [1234, true], words);
  // With words or units they may stand in a file whose numbers a program wrote: between commas they ask, but do not turn 1.234.
  const commas = '12,5 kg / 12,50 €/Stück / 12,5 kg/m² / 1,1954 kg / 12,5 Stunden / 12,5 °C / 12,5 Mio. € / ab 12,50 € / 5,5 x 3,2 / Dose 0,33 l';
  for (const words of commas.split(' / ')) assert.deepEqual([asked('Datum,Wert,Umsatz', `,"${words}",1.234`), asked('Datum;Wert;Umsatz', `;${words};1.234`)], [[1.234, true], [1234, true]], words);
  const beside = (words) => asked('Datum;Wert;Preis;Umsatz', `;${words};12,50;1.234`);
  const points = 'CHF 12.50 / (12.5 kg) / $12.50/ea / 12.5 km/h / 12.5 h / 33.45 h / US$ 12.50 / 12.5 m2 / Total 1,234.50 / –12.50 / 12.5"';
  const amounts = 'from $12.50 / 12.50 € each / 3.5 EUR / $1.5 million / SFr. 12.50';
  for (const words of `${points} / ${amounts}`.split(' / ')) assert.deepEqual(beside(words), [1234, true], words);
  // Chapters, versions, names and times show nothing; 12.5 hours looks like 1.1 Earthworks.
  const names = '1.1 Erdarbeiten / Kapitel 1.1 / Version 2.1 / USB 3.0 / 2.0 TDI / 1.1 Zaun, 500 € / 2.1 fehlt / 12.5 hours';
  const others = 'Rechnung 2027.15 / 1.1-1.5 / 1.234 Stück / 10.000 km / 1.234 € netto / 612 345 678';
  const times = '7.30 Uhr / 12.30 h / 13.01.2027 7.30 / 3.5.';
  for (const words of `${names} / ${others} / ${times}`.split(' / ')) assert.deepEqual(beside(words), [1234, false], words);
  // A number with a unit or a word behind it speaks for the comma as much as places on the earth do for the point, and so more.
  const quantities = '2,5 Zimmer / 4,50 Euro / 1,5 Liter / 2,5 Stunden / 4,5 Sterne / 2,5 % Skonto / abzgl. 2,5 % Skonto / 2,5 Mio. Euro / 0,5 l / 1,1954 Dollar';
  const doubts = 'ab 22,50 / 4,5/5 / Cola 0,5-l-Dose / 2,5-cm-Rohr / 2,5-Zimmer-Wohnung / Rooms 10,12 / LOT 1,2 / 2,5 Zimmer, K\u00fcche / 2,5-kW-Motor / 2,5-st\u00fcndig / 5,5-dimethyl';
  const nothing = '1,234 units / Main St 12, Rome / 2019,2020 edition / Jan 12,2027 / Q1,2027 / Bldg 4,2nd floor / 4,21st St';
  const between = (sep, words, other) => asked(['Date', 'Words', 'Other', 'Umsatz'].join(sep), `${sep}"${words}"${sep}${other}${sep}1.234`);
  for (const words of quantities.split(' / ')) assert.deepEqual([between(';', words, '50.7374'), between(';', words, '12.50')], [[1234, true], [1.234, true]], words);
  for (const words of doubts.split(' / ')) assert.deepEqual([between(';', words, '50.7374'), between(';', words, '12.50')], [[1.234, true], [1.234, true]], words);
  for (const words of nothing.split(' / ')) assert.deepEqual(['12.50', '12,50'].map((other) => between(';', words, other)), [[1.234, true], [1234, false]], words);
  // What may be a list among words raises a question between commas only where no column is sure of the point.
  const both = (words) => ['7', '12.50'].map((other) => between(',', words, other));
  for (const words of ['Rooms 10,12', '1,3-5,8', 'about 12,50 each', 'LOT 1,2']) assert.deepEqual(both(words), [[1.234, true], [1.234, false]], words);
  assert.deepEqual([both('7,5-kWh-Speicher'), both('7,5-stündig')], [[[1.234, true], [1.234, true]], [[1.234, true], [1.234, false]]]);
  for (const words of nothing.split(' / ')) assert.deepEqual(both(words), [[1.234, false], [1.234, false]], words);
  // A long cell, such as a list of 30,000 numbers, takes as long as its length says, not as its square: that would be minutes.
  const start = performance.now();
  for (const cell of ['1.234,'.repeat(30000), `1.5 ${'1'.repeat(180000)}-a`, `1,5 ${'a'.repeat(180000)}!`]) readCsv(`A;B;C / 1;${cell};1.234 / 2;ok;2.345`.replaceAll(' / ', '\n'));
  assert.ok(performance.now() - start < 3000, 'three cells of 180,000 characters');
});

test('1.234 or 1234: an account 101.200.500, a telephone, a subnet or a list of rooms is no proof of a sign, an amount is', () => check([
  ['Account,Fund,Budget / 101.200.500,Fuel,"1,250" / 101.200.510,Parts,"3,400" / 101.200.520,Training,"2,100"', 'Account 101200500, Fund Fuel, Budget 1250 ?'],
  ['Account\tActual\tBudget / 1.200.500\t$1,250\t1,300 / 1.200.510\t$3,400\t2,100', 'Account 1200500, Actual 1250 ?, Budget 1300 ?'],
  ['Item;Load / 1.200.500;1.250 / 1.200.510;2.310', 'Item 1200500, Load 1250 ?'],
  ['Phone,Fee / 912.345.678,"1,250" / 913.345.678,"2,310"', 'Phone 912345678, Fee 1250 ?'],
  ['Subnet,Latency / 192.168.100,1.250 / 192.168.110,2.310', 'Subnet 192168100, Latency 1250 ?'],
  // What counts up, whatever its name is.
  ['Teil;Menge / 1.200.500;1.250 / 1.200.510;2.310 / 1.200.520;3.120 / 1.300.100;2.310', 'Teil 1200500, Menge 1250 ?'],
  ['Rooms;Sales / 101,102,103;1.234 / 201,202,203;2.345', 'Rooms 101102103, Sales 1.234 ?'],
  // One odd cell among them proves nothing either, two do, and so does an amount with a comma behind the points.
  ['Konto;Load / 892.830.615;24.394 / 12.991.496;76.974 / 946.113.326;23.191 / 9,99;39.481', 'Konto 892830615, Load 24394 ?'],
  ['Phone;Load / 683.379.253;24.394 / 1.2.3;76.974 / 961.757.716;23.191 / 217.536.838;39.481', 'Phone 683.379.253 !, Load 24394 ?'],
  ['Phone;Load / 683.379.253;24.394 / 961.757.716;23.191 / 9,99;39.481', 'Phone 683379253, Load 24394 ?'],
  ['Account;Load / 683.379.253;24.394 / 961.757.716;23.191 / 9,99;39.481 / 12,75;1.250', 'Account 683379253, Load 24394'],
  ['Umsatz;Menge / 101.200.500;1.250 / 230.100.400;2.310 / 1.234,50;1.900', 'Umsatz 101200500, Menge 1250'],
  // Amounts: one of them is smaller, or they do not count up. A total proves its own column beside accounts.
  ['Land;Umsatz;Menge / A;101.200.500;1.250 / B;84.210.300;2.310', 'Land A, Umsatz 101200500, Menge 1250'],
  ['Land;Umsatz;Menge / A;101.200.500;1.250 / B;-84.210;2.310 / C;230.100.400;1.310', 'Land A, Umsatz 101200500, Menge 1250'],
  ['Stadt;Einwohner;Menge / A;1.024.621;1.250 / B;3.330.579;2.310 / C;1.200.500;1.100 / D;2.100.300;1.900', 'Stadt A, Einwohner 1024621, Menge 1250'],
  ['Day\tVisits\tFee / 1\t1,024,621\t1,250 / 2\t1,200,500\t2,310 / 3\t1,300,100\t1,100 / 4\t2,100,300\t1,900', 'Day 1, Visits 1024621, Fee 1250 ?'],
  ['Account,Fund,Budget / 101.200.500,Fuel,"1,250" / 101.200.510,Parts,"3,400" / Total,,"1,012,100"', 'Account 101.200.500 !, Fund Fuel, Budget 1250'],
]));

test('1.234 or 1234: no column of points answers the question about another one, whatever its name and its numbers are', () => {
  // [the first number of people, whether it is asked about]
  const people = (file) => { const { rows, warnings } = readCsv(file.replaceAll(' / ', '\n')); return [rows[0].Leute, warnings.some((w) => w.startsWith('column "Leute"'))]; };
  const names = 'Lat;Long / Breite;Länge / Latitude (deg);Longitude (deg) / GPSLatitude;GPSLongitude / GPSLat;GPSLon / stop_lat;stop_lon / Nord;Ost / Temperatur;Pegel / Wirkungsgrad;Preis';
  const cells = [['50.73;7.10', '48.40;9.99'], ['1.35;103.82', '-1.29;36.82'], ['50.73;7.10', '999;999'], ['50.73;7.10', '4840;9.99'], ['21.35;92.75', '19.80;93.80'], ['1013.2;0.05', '998.5;0.07'], ['50.7374;7.0982', '48.4011;9.9876']];
  for (const heads of names.split(' / ')) {
    for (const [a, b] of cells) {
      const file = (x, y) => `Ort;${heads};Leute / A;${a};${x} / B;${b};${y}`; const head = `${heads} ${a}`;
      assert.deepEqual(people(file('330.579', '126.405')), [330.579, true], head); assert.deepEqual(people(file('330,579', '126,405')), [330579, true], head);
      assert.deepEqual(people(file('330.579', '126.405').replaceAll(';', '\t')), [330.579, true], head);
      // Between commas one expects the point, but not beside days like 13.01.2027.
      const days = `Datum,${heads},Leute / 13.01.2027,${a},330.579 / 14.01.2027,${b},126.405`.replaceAll(';', ',');
      assert.deepEqual(people(days), [330.579, true], head); assert.deepEqual(people(days.replace('13.01.2027', '2027-01-13').replace('14.01.2027', '2027-01-14')), [330.579, false], head);
    }
  }
  // The column itself does: two cells with the point, or one that tells what the sign of the others does.
  check([
    ['Ort,A / x,"12.5" / x,"950" / x,"1.234"', 'Ort x, A 12.5 ?'], ['Ort,A,B / x,"0,567","1.234" / x,"1,234",""', 'Ort x, A 0.567, B 1234'],
    ['Ort;Tiefe / A;1.234 / B;12.5 / C;7.25', 'Ort A, Tiefe 1.234'], ['Ort;Tiefe / A;1.234 / B;2.345 / C;0.567', 'Ort A, Tiefe 1.234'], ['Ort\tLeute / A\t1,234 / B\t2,345.50', 'Ort A, Leute 1234'],
    ['Ort;Tiefe / A;1.234 / B;12.5 / C;2.345', 'Ort A, Tiefe 1.234 ?'], ['Ort;Tiefe / A;1.234 / B;2.345', 'Ort A, Tiefe 1.234', { decimal: '.' }], ['Ort;Tiefe / A;1.234 / B;2.345', 'Ort A, Tiefe 1.234', { types: { Tiefe: '1.5' } }],
  ]);
});

test('1.234 or 1234: accounts say nothing about a sign that they do not show, whatever their column is called', () => {
  for (const name of ['Account #', 'Acct', 'Part #', 'Account Number (GL)', 'GL', 'Ledger', 'Umsatz']) {
    for (const [a, b] of [['10.200.500', '10.100.510'], ['1.200.500', '1.100.510'], ['1.024.621', '3.330.579'], ['1.024.621.300', '1.012.330.579']]) {
      for (const unit of ['', '$']) assert.match(readCsv(`${name},Text,Budget\n${a},Fuel,"${unit}1,250"\n${b},Parts,"${unit}3,400"`).warnings.join(), /column "Budget": "\$?1,250" is read/, `${name} ${a}`);
      // The point they do show: it parts thousands, unless the name says that they are accounts.
      assert.equal(readCsv(`${name};Text;Budget\n${a};Fuel;1.250\n${b};Parts;3.400`).rows[0].Budget, 1250, `${name} ${a}`);
    }
  }
  check([
    ['Umsatz;Menge / 1.024.621.300;1.250 / 1.012.330.579;2.310', 'Umsatz 1024621300, Menge 1250'],
    // Accounts that count up over four lines, not over three, with one cell of another form among them. One may come twice.
    ['GL;Load / 1.200.500;1.250 / 1.200.510;2.310 / 1.200.510;3.120 / 1.300.100;2.310 / 1.310.100;2.310', 'GL 1200500, Load 1250 ?'],
    ['GL;Load / 1.200.500;1.250 / 1.200.510;2.310 / 1.300.100;2.310', 'GL 1200500, Load 1250'],
    ['GL;Load / 1.200.500;1.250 / 1.200.510;2.310 / 1.200.520;3.120 / 1.300.100;2.310', 'GL 1200500, Load 1250 ?'],
    ['GL;Load / 1.200.500;1.250 / 1.200.510;2.310 / 1.200.520;3.120 / 1.300.100;2.310 / 9,99;1.240', 'GL 1200500, Load 1250 ?'],
    // With ; between the cells the comma of 1,679 stays the decimal sign beside telephones and articles.
    ['Station;Telefon;Diesel;Liter / A;912.345.678;1,679;1.250 / B;913.345.678;1,689;2.310', 'Station A, Telefon 912345678, Diesel 1.679 ?, Liter 1250 ?'],
    ['Station;Telefon;Diesel / A;912.345.678;1,679 / B;913.345.678;1,689', 'Station A, Telefon 912345678, Diesel 1.679 ?'],
    ['Artikelnummer;Gewicht kg;Bestand / 883.200.500;24,081;75.959 / 883.200.510;25,545;23.138', 'Artikelnummer 883200500, Gewicht kg 24.081 ?, Bestand 75959 ?'],
    ['Land;Umsatz;Paket;Filialen / A;101.200.500;12.5 kg;1.250 / B;230.100.400;3.5 kg;1.310', 'Land A, Umsatz 101200500, Paket 12.5 kg, Filialen 1250 ?'],
  ]);
});

test('1.234 or 1234: each name of a column that the README lists says that 2.45 is a chapter, and no other name does', () => {
  const readme = readFileSync(new URL('../kit/data/README.md', import.meta.url), 'utf8');
  const chapters = 'Number / No. / Pos. / Account / Cost centre / Cost center / Chapter / Section / Version / Firmware / Code / ID / Article / SKU / Room / NACE'
    + ' / Nummer / Nr. / Konto / Kostenstelle / Kapitel / Abschnitt / Artikel / Raum / WZ / OZ / Ordnungszahl';
  const positions = 'Position / Item / Release / Revision / Ziffer / Punkt';
  /** Whether 1.234 is asked about where only this column shows a sign, and beside German prices. */
  const asked = (name, [a, b]) => ['', ';Preis'].map((more) => /"V": "1\.234" is read/.test(readCsv(
    `Date;${name};V${more}\n2027-01-13;${a};1.234${more && ';12,50'}\n2027-01-14;${b};2.345${more && ';9,99'}`).warnings.join()));
  const each = (names, cells, expected) => { for (const name of names.split(' / ')) assert.deepEqual(asked(name, cells), expected, name); };
  for (const name of [chapters, positions].join(' / ').split(' / ')) assert.match(readme, new RegExp(`(?<!\\p{L})${name.replace('.', '\\.')}(?!\\p{L})`, 'u'), name);
  // A chapter shows nothing. Every other point speaks against the comma.
  each(chapters, ['2.45', '2.46'], [true, false]); each(positions, ['2.45', '2.46'], [true, true]);
  // Accounts such as 1.200.500 are asked about where nothing else shows a comma.
  each(`${chapters} / ${positions}`, ['1.200.500', '1.200.510'], [true, false]); each('Rate / Umsatz', ['1.200.500', '1.200.510'], [false, false]);
  each('Pos.-Nr. / Positionsnummer / Kontonr / Gegenkonto / Account No. / Cost code / LV-Kapitel / Account 2 / Konto (2) / Code2', ['2.45', '2.46'], [true, false]);
  each('Rate / Rate 2 / Plate / Skonto / Cross section / Grid / Start / Ende / Lat / Breite', ['2.45', '2.76'], [true, true]);
});

test('1.234 or 1234: neither the name of a column nor the form of a month hides numbers that do not go on like chapters or months', () => {
  /** Whether 1.236 is asked about beside German prices and a column of this name with these cells. */
  const asked = (name, cells, sep = ';') => /"V": "1\.236" is read/.test(readCsv([['Ware', name, 'Preis', 'V'], ...cells.map((c, i) => [`W${i}`, c, `${12 - i},50`, `${1 + i}.236`])]
    .map((line) => line.join(sep)).join('\n')).warnings.join());
  const names = 'Weight oz / Mach number / Refractive number / Raum / Account / Account 2 / Konto / Kostenstelle / Code / Pos. / Version';
  const jump = '12.5 7.25 / 412.75 398.5 / 412.75 / 0.85 0.79 / 0.05 / 1.4521 1.3330 / 1.4521 1.4523 / 12.5 14.25 / 7.25 12.5 / 1.12 1.85 / 1.2 1.1 / 4400.10 4400.20';
  for (const name of names.split(' / ')) for (const cells of jump.split(' / ')) for (const sep of [';', '\t']) assert.equal(asked(name, cells.split(' '), sep), true, `${name} ${cells}`);
  // Chapters go on: 1.10 after 1.9, 2.1 after 1.10; they may come twice, and by tens.
  const chapters = '1.1 1.2 1.3 / 1.9 1.10 2.1 / 1.1 1.1 1.2 2.1 2.2 / 1.10 1.20 2.10 / 12.1';
  for (const name of names.split(' / ')) for (const cells of chapters.split(' / ')) assert.equal(asked(name, cells.split(' ')), false, `${name} ${cells}`);
  // Months, weeks and running numbers stay in a year or go to the next one, rates between 1.19 and 1.21 and heights do not.
  const periods = '10.2027 11.2027 / 12.2026 1.2027 / 1.2027 12.2026 / 12.2025 12.2026 12.2027 / 2026.52 2027.01 / 2027.003 2027.001 2027.002 / 2027.2001 2027.2005';
  for (const cells of periods.split(' / ')) assert.equal(asked('EURUSD', cells.split(' ')), false, cells);
  for (const cells of ['1.1985 1.2010 1.1992', '1.1985 1.1992', '1.2010 1.1990', '1950.25 1987.50', '2027.27 2025.27']) assert.equal(asked('EURUSD', cells.split(' ')), true, cells);
  check([
    ['Ware;Weight oz;Preis;Volumen / A;12.5;12,50;1.236 / B;7.25;9,75;2.871', 'Ware A, Weight oz 12.5, Preis 12.5, Volumen 1236 ?'],
    ['Datum;EURUSD;Preis;Gewicht / 2027-02-01;1.1985;12,50;1.236 / 2027-02-02;1.2010;13,75;3.423 / 2027-02-03;1.1992;11,80;2.871', 'EURUSD 1.1985, Preis 12.5, Gewicht 1236 ?'],
    // They ask, but do not turn the proposal: cost centres look so, too.
    ['Ware;Kostenstelle;Preis;Menge / A;1200.10;12,50 EUR;1.236 / B;1200.20;9,75 EUR;2.871', 'Ware A, Kostenstelle 1200.1, Preis 12,50 EUR !, Menge 1236 ?'],
  ]);
});

test('1.234 or 1234: the forms that nobody can see come out as the README says', () => check([
  // The sign that is meant stands in no cell: 1234, 1.234 and 1.085.
  ['Date,Umsatz / 2027-01-13,1.234 / 2027-01-14,2.500', 'Umsatz 1.234'],
  ['Date,Gewicht / 2027-01-13,"1,234" / 2027-01-14,"2,500"', 'Gewicht 1234'],
  ['Datum;Preis;Kurs / 2027-01-13;12,50;1.085 / 2027-01-14;9,99;1.092', 'Preis 12.5, Kurs 1085'],
  ['Date,Version,Umsatz / 2027-01-13,1.1,1.234 / 2027-01-14,1.2,2.500', 'Version 1.1, Umsatz 1.234'],
  ['Date;Units;Fee;Rate / 2027-01-13;7,499;67,00;1.2045', 'Units 7.499, Fee 67, Rate 1.2045'],
  ['Datum,Preis / 13.01.2027,"1,679 €" / 14.01.2027,"1,689 €"', 'Preis 1679'],
  // Two of a list that are written as only a price is.
  ['Date,Floors,Weight / 2027-01-13,"0,12",1.234 / 2027-01-14,"4,05",2.345', 'Floors 0.12, Weight 1234'],
  ['Date;Seats;Weight / 2027-01-13;12,14;1.234 / 2027-01-14;16,18;2.345', 'Seats 12.14, Weight 1234'],
  ['Date;Lots;Weight / 2027-01-13;5,1200;1.234 / 2027-01-14;7,1315;2.345', 'Lots 5.12, Weight 1234'],
  // Accounts and subnets under a name that does not tell it.
  ['Subnet;Latency / 10.200.100;1.250 / 10.200.110;2.310', 'Subnet 10200100, Latency 1250'],
  // Between commas a list among words is common: beside a sure point it raises no question.
  ['Objekt,Miete,Preis,Umsatz / A,"ab 22,50",12.50,1.234 / B,"ab 32,50",9.99,2.345', 'Objekt A, Miete ab 22,50, Preis 12.5, Umsatz 1.234'],
  // Numbers that happen to go on like chapters under a name for them, a rate that hardly moves or stands alone.
  ['Ware;Weight oz;Preis;V / A;12.25;12,50;1.236 / B;12.5;9,75;2.871', 'Ware A, Weight oz 12.25, Preis 12.5, V 1236 ?'],
  ['Ware;Weight oz;Preis;V / A;12.2;12,50;1.236 / B;12.5;9,75;2.871', 'Ware A, Weight oz 12.2, Preis 12.5, V 1236'],
  ['Datum;EURUSD;Preis;V / 2027-02-01;1.1985;12,50;1.236 / 2027-02-02;1.1986;9,75;2.871', 'EURUSD 1.1985, Preis 12.5, V 1236'],
  // More cells with a wrong sign than open ones.
  ['Date;Umsatz;Preis / 2027-01-13;0.5;12,50 / 2027-01-14;0.7;9,99 / 2027-01-15;1.234;8,25', 'Umsatz 0.5, Preis 12.5'],
]));

test('1.234 or 1234: a column keeps the sign that it shows itself, and is asked about; one odd cell among many is named', () => {
  const rates = 'Date;Rate;Preis;Umsatz / 2027-01-13;1.08;12,50;1.234 / 2027-01-14;1.085;9,50;2.345 / 2027-01-15;1.092;9,50;3.456';
  check([
    [rates, 'Rate 1.08 ?, Preis 12.5, Umsatz 1234 ?'],
    [rates, 'Rate 1.08 ?, Preis 12.5, Umsatz 1234', { decimal: ',' }],
    [rates, 'Rate 1.08, Preis 12.5, Umsatz 1234 ?', { types: { Rate: '1.5' } }],
    [rates, 'Rate 1.08, Preis 12.5, Umsatz 1234', { decimal: ',', types: { Rate: '1.5' } }],
    [rates, 'Rate 1.08, Preis 12.5, Umsatz 1234', { types: { Rate: '1.5', Umsatz: '1,5' } }],
    [rates, 'Rate 1.08, Preis 12.5, Umsatz 1.234', { decimal: '.' }],
    // Two columns whose cells are all open, with different signs: nobody can see it, but it can be said.
    ['Date;Kurs;Umsatz / 2027-01-13;1.085;1.234 / 2027-01-14;1.092;2.345', 'Kurs 1.085 ?, Umsatz 1.234 ?'],
    ['Date;Kurs;Umsatz / 2027-01-13;1.085;1.234 / 2027-01-14;1.092;2.345', 'Kurs 1.085, Umsatz 1234', { types: { Kurs: '1.5', Umsatz: '1,5' } }],
    // "number" only asks for numbers: one odd cell among thousands is still asked about, or refused with its line.
    ['Date;Umsatz;Preis / 2027-01-13;1.234;12,50 / 2027-01-14;0.5;9,99 / 2027-01-15;2.345;9,99', 'Umsatz 1.234 ?, Preis 12.5',
      { decimal: ',', types: { Umsatz: 'number' } }],
  ]);
  // What is offered for a wrong reading leaves a column alone that hangs on the same sign.
  assert.match(readCsv('Fecha;Longitud;Peso;Unidades;Latitud\n10/01/2027;7.231282;56,057;2.540.964;50.879\n13/01/2027;7.202454;63,015;2.326.292;50.678').warnings.join('\n'),
    /"Latitud": .*, if not, set types: \{ "Latitud": "1\.5" \}, or decimal: "\." if the whole file is written so$/m);
  // A column that the caller has answered hangs on nothing any more.
  assert.match(readCsv('Date;Kurs;Umsatz\n2027-01-13;1.085;1.234\n2027-01-14;1.092;2.345', { types: { Kurs: '1.5' } }).warnings.join(), /"Umsatz": .*, if not, set decimal: ","$/);
  // What the question about Rate offers must not turn Umsatz into 1.234: it speaks of one column, `decimal` of all that show no sign.
  const own = 'column "Rate": "1.085" is read with "." as the decimal sign, as "1.08" in the same column shows; if that is right, '
    + 'set types: { "Rate": "1.5" }, if not, correct "1.08"';
  const file = 'column "Umsatz": "1.234" is read with "." between thousands; if that is right, set decimal: ",", if not, set decimal: "."';
  for (const [options, said] of [[undefined, [own, file]], [{ decimal: ',' }, [own]]]) {
    assert.deepEqual(readCsv(rates.replaceAll(' / ', '\n'), options).warnings, said);
  }
  // The cell that shows it may stand further down.
  assert.match(readCsv('Date;Rate;Preis\n2027-01-13;1.085;12,50\n2027-01-14;1.08;9,50\n2027-01-15;1.092;9,50').warnings.join(), /"1\.085" is read with.*, as "1\.08" in the/);
  assert.throws(() => readCsv(rates.replaceAll(' / ', '\n'), { types: { Rate: '1,5' } }), /column "Rate", line 2: "1\.08" is not a number/);
  assert.throws(() => readCsv(rates.replaceAll(' / ', '\n'), { types: { Rate: '1;5' } }), /options\.types\["Rate"\]/);
  // The question about a list names a cell that may be one.
  assert.match(readCsv('Floors,W\n"0,25",3\n"1,2",4\n"1,3",5').warnings.join(), /^column "Floors": "1,2" is read as a number/);
  // A possible list in a file that is read with the point: `decimal: ","` would change the others.
  assert.match(readCsv('Seats;Price;Units\n12,14;10.50;1,234\n1,2;9.95;2,345').warnings[0], /if that is right, set types: \{ "Seats": "number" \}; if it is a list/);
  const slip = forty('Date;Umsatz;Preis', (i, day) => `${day};${i === 6 ? '0.5' : '1.234'};12,50`);
  assert.throws(() => readCsv(slip, { decimal: ',', types: { Umsatz: 'number' } }), /column "Umsatz", line 8: "0\.5" is not a number/);
  assert.equal(readCsv(slip, { types: { Umsatz: '1.5' } }).rows[0].Umsatz, 1.234);
  for (const options of [undefined, { decimal: ',' }]) {
    assert.match(readCsv(slip, options).warnings.join(), /"Umsatz" stays text because of 1 of 40 cells, the first in line 8: "0\.5"/);
  }
});

test('the name of a zone behind a time is left out in every way of writing a day', () => {
  const day = (cell, separator = ',') => readCsv(`Date${separator}V\n${cell}${separator}5`).rows[0].Date;
  assert.equal(day('2026-10-13 9:05 AM EST'), '2026-10-13T09:05'); assert.equal(day('10/13/2026 9:05 AM EST'), '2026-10-13T09:05');
  assert.equal(day('10/13/2026 9:05 PM GMT+2'), '2026-10-13T21:05'); assert.equal(day('13.10.2026 9:05 MEZ', ';'), '2026-10-13T09:05');
  assert.equal(day('10/13/2026 9:05 AM late'), '10/13/2026 9:05 AM late');
});

// ------------------------------------------------------------------ files whose truth is known
const random = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const FILES = Number(process.env.FILES ?? 2000); const SEED = Number(process.env.SEED ?? 1);

/** Ways of writing: the decimal sign, the sign between thousands, the day, what stands between the cells. */
const WAYS = [
  { name: 'US', mark: '.', group: ',', days: ['Y-M-D', 'M/D/Y'], seps: [',', ',', '\t', ';'] },
  { name: 'German', mark: ',', group: '.', days: ['Y-M-D', 'D.M.Y'], seps: [';', ';', '\t', ','] },
  { name: 'Swiss', mark: '.', group: "'", days: ['Y-M-D', 'D.M.Y'], seps: [';', ',', '\t'] },
  { name: 'French', mark: ',', group: ' ', days: ['Y-M-D', 'D/M/Y'], seps: [';', '\t', ','] },
  { name: 'French, thin space', mark: ',', group: '\u202F', days: ['Y-M-D', 'D/M/Y'], seps: [';', '\t', ','] },
  { name: 'plain point', mark: '.', group: '', days: ['Y-M-D', 'M/D/Y'], seps: [',', ',', '\t', ';'] },
  { name: 'plain comma', mark: ',', group: '', days: ['Y-M-D', 'D.M.Y'], seps: [';', '\t', ','] },
];

const LISTS = ['Floors', 'Pair', 'Cell', 'Seasons', 'Trades'];

function maker(seed) {
  const rnd = random(seed); const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)); const pick = (list) => list[int(0, list.length - 1)];
  const write = (value, places, { mark, group }) => {
    const [whole, rest] = value.toFixed(places).split('.');
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, group) + (rest ? mark + rest : '');
  };
  const some = (places, from, to) => int(from * 10 ** places, to * 10 ** places) / 10 ** places;
  // Each maker of cells: (way of writing, sign between the cells) → [value, text]. A cell without a value is no number.
  const plain = (places, from, to, tail = '') => (way) => { const v = some(places, from, to); return [v, write(v, places, way) + tail]; };
  /** Without the zeros at the end, as programs write numbers. */
  const short = (places, from, to) => (way) => {
    const v = some(places, from, to); return [v, write(v, (String(v).split('.')[1] ?? '').length, way)];
  };
  const loss = (way) => {
    const [v, t] = plain(2, 1, 9999)(way); return rnd() < 0.3 ? [-v, pick([`(${t})`, `-${t}`])] : [v, t];
  };

  const words = ['1.1 Erdarbeiten', 'Kapitel 2.1', '7.30 Uhr', 'USB 3.0', '3.5.', '1,2,3', 'late', '10.20.30.40', 'A-17', 'Jan 12,2027', 'Q1,2027',
    'Bldg 4,2nd floor', '2019,2020 edition'];
  const ordinary = [
    plain(2, 1, 99), plain(1, 0.1, 40), short(2, 0.1, 99), plain(3, 0.05, 99), short(3, 0.05, 99), plain(4, 0.5, 2), plain(2, 100, 99999), loss, // prices, quantities, rates, sums
    plain(0, 200, 99999), plain(0, 1000, 9999), plain(0, 200000, 9999999), plain(0, 0, 500), // whole numbers
    () => { const y = int(1990, 2030); return [y, String(y)]; },
    () => [null, pick(['ok', 'late', 'checked'])], () => [null, pick(['4010-01', 'A-17', '007'])],
    // These stay text, but show their sign to everybody: a unit or a word behind the number, or one before it. Between commas such a cell may be a list.
    (way) => [null, write(some(2, 0.1, 99), 2, way) + pick([' kg', ' EUR', ' €/Stück', ' m³', '-'])],
    (way) => { const n = pick([1, 2]); return [null, write(some(n, 0.5, 99), n, way) + pick(way.mark === ',' ? [' Stunden', ' Liter', ' Zimmer', ' Euro', ' % Skonto'] : [' t', ' km', ' USD'])]; },
    (way, sep) => { const n = pick([1, 2]); return [null, way.mark === ',' && sep !== ',' ? pick([['ab ', ''], ['Sorte A, ', ''], ['', '-kW-Motor'], ['', '-stündig']]).join(write(some(n, 0.5, 99), n, way)) : 'ok']; },
    () => [null, pick(words), true],
  ];
  // Columns that do not belong to the numbers: (number of the line) → text.
  const two = (n) => String(n).padStart(2, '0');
  const chapter = (r) => `${1 + Math.floor(r / 9)}.${1 + (r % 9)}`; const year = () => int(2010, 2025);
  const odd = {
    Floors: () => pick(['1,2', '3', '2,5', '1,2,3', '4,7']), Pair: () => `${int(1, 5)},${int(6, 9)}`, Cell: () => `(${int(1, 9)},${int(1, 9)})`,
    Seasons: () => { const y = year(); return `${y},${y + 1}`; }, Trades: () => `0${int(1, 4)},0${int(5, 9)}`,
    Position: (r) => `${chapter(r)}0`, 'LV-Pos': chapter, Kapitel: chapter, OZ: chapter, Version: (r) => `1.${r}`, Release: (r) => `1.${r}${r % 2 ? '.1' : ''}`,
    Client: () => `10.${int(0, 255)}.${int(100, 255)}.${int(100, 254)}`,
    Monat: (r) => (r < 3 ? `${10 + r}.2026` : `${1 + (r % 9)}.2027`), Month: (r) => `2027.${two(1 + (r % 12))}`,
    Woche: (r) => `${1 + (r % 52)}.2027`, KW: (r) => `2027.${two(1 + (r % 52))}`,
    Tag: (r) => `${13 + (r % 15)}.${two(1 + (r % 12))}`, Titel: (r) => `${1 + Math.floor(r / 20)}.${10 + (r % 20)}`,
    System: (r) => `10.${10 + (r % 9)}`, Build: (r) => `0.${9 + (r % 20)}`,
    // Numbers that run through a year, cost centres, places on the earth, hours: under their names, by quarters whatever they are called.
    Rechnung: (r) => `2027.${String(r + 1).padStart(3, '0')}`, Kostenstelle: () => `${int(12, 45)}00.${int(1, 9)}0`,
    Breite: () => some(4, 47, 54).toFixed(pick([2, 2, 4])), Länge: () => some(4, 6, 15).toFixed(pick([2, 2, 4])),
    Anfang: () => `${int(6, 9)}.${two(int(0, 59))}`, Feierabend: () => `${int(14, 20)}.${two(int(0, 59))}`, Schicht: () => `${int(6, 20)}.${pick(['15', '30', '45'])}`,
    // Accounts, telephones and lists of rooms in groups of three.
    Konto: () => `${int(1, 999)}.${int(100, 999)}.${int(100, 999)}`, Telefon: () => `${int(200, 999)}.${int(100, 999)}.${int(100, 999)}`,
    Zimmer: () => { const n = int(1, 9) * 100; return `${n + 1},${n + 2},${n + 3}`; },
    // Whatever a program writes with a point.
    GPSLatitude: () => some(2, -30, 70).toFixed(2), Pegel: () => String(some(2, 0.1, 99)),
    'Account #': () => `${pick([1, 10, int(1, 99)])}.${int(100, 999)}.${int(100, 999)}`,
    Lat: () => some(4, 0, 60).toFixed(pick([2, 2, 4])), 'Long (deg)': () => some(4, 6, 15).toFixed(pick([2, 2, 4])),
    // What only goes up, from the fourth line on.
    Material: (r, rows) => (rows > 3 ? `${1200 + Math.floor(r / 3)}.${10 * (1 + (r % 3))}` : 'ok'),
  };
  const day = (r, form) => form.replace('Y', 2027).replace('M', two(1 + (r % 12))).replace('D', 13 + (r % 15));

  /** { way, sep, days, columns: [{ name, cells: [[value or null, text, true where it does not belong there]] }] } */
  function file(withStrong) {
    const way = pick(WAYS); const sep = pick(way.seps); const form = pick(way.days); const rows = pick([1, 2, 3, 4, 6, 12, 40]);
    const gaps = rnd() < 0.5 ? pick([0.2, 0.6, 0.85]) : 0;
    const cells = (make) => Array.from({ length: rows }, () => (rnd() < gaps ? [null, ''] : make(way, sep)));
    const columns = Array.from({ length: int(1, 3) }, () => ({ cells: cells(pick(ordinary)) }));
    if (withStrong) {
      // Amounts that can only be numbers: 12.75 and 12.00, since 12.10 may be a chapter and 12.45 a time; 0,75 between commas, since "12,50"
      // may be a list there; any with a unit. Two such cells are enough, whatever the others are: prices, empty, whole numbers or thousands;
      // the second is less than the first, since what only goes up may be numbers of cost centres.
      const unit = pick(['', ' €']); const most = !unit && way.mark === ',' && sep === ',' ? 0 : 98; const least = !unit && way.mark === '.' ? 46 : 1;
      const price = (from, to, cents) => () => { const v = int(from, to) + (rnd() < 0.2 ? 0 : int(cents, 99) / 100); return [v, write(v, 2, way) + unit]; };
      const sure = pick([price(0, 0, least), price(0, most, least), price(10000, 999999, 0)]);
      const column = cells(pick([sure, price(0, 98, 0), plain(0, 0, 999, unit), plain(0, 1000, 99999, unit)]));
      column[0] = sure(); if (rows > 1) { do column[1] = sure(); while (column[1][0] === column[0][0]); if (column[1][0] > column[0][0]) column.unshift(column.splice(1, 1)[0]); }
      columns.splice(int(0, columns.length), 0, { cells: column });
    }
    columns.forEach((c, i) => { c.name = `N${i + 1}`; });
    return { way, sep, days: Array.from({ length: rows }, (_, r) => day(r, form)), columns };
  }
  /** The same file with one more column of texts that are no numbers. */
  const beside = (f, name, make) => {
    const columns = [...f.columns]; columns.splice(int(0, columns.length), 0, { name, cells: f.days.map((_, r) => [null, make(r, f.days.length), true]) });
    return { ...f, columns };
  };
  /** A number that is written in the other way; not 1.234,50, which tells what the sign in a 1.234 beside it does. */
  const wrong = ({ way }) => { const mark = way.mark === '.' ? ',' : '.'; return pick([`0${mark}00`, `9${mark}99`, `0${mark}5`, `-1${mark}5`, `9${mark}99 €`]); };
  /** The same file with one cell that does not belong there; blank: with nothing in this cell; known: how many cells of its column are not empty. */
  function oddCell(f, at = int(0, f.columns.length - 1)) {
    const line = int(0, f.days.length - 1);
    const put = (cell) => ({ ...f, columns: f.columns.map((c, i) => (i === at ? { ...c, cells: c.cells.map((old, r) => (r === line ? cell : old)) } : c)) });
    const after = put([null, pick([wrong(f), wrong(f), 'auf Anfrage', '1,2,3', '1.2.3', '10.0.0.1']), true]);
    return { ...after, blank: put([null, '']), known: after.columns[at].cells.filter(([, t]) => t !== '').length };
  }
  /** The same file with one cell or one column that does not belong there. */
  function spoil(f) {
    if (rnd() < 0.5 && f.days.length > 1) return oddCell(f);
    const other = { mark: f.way.mark === '.' ? ',' : '.', group: '' }; const line = int(0, f.days.length - 1);
    return beside(f, ...pick(Object.entries({
      ...odd, Note: (r) => (r === line ? wrong(f) : 'ok'), Odd: (r) => (r === line ? wrong(f) : ''),
      Fee: () => write(some(2, 1, 99), 2, other), Load: () => `${write(some(1, 1, 99), 1, other)} kg`,
    })));
  }
  /**
   * The same file with columns of texts: one, or two that stand together, as the places on the earth and the hours do. Account # only where a
   * test names it: nobody can see that 1.250 beside 10.200.500 is not 1250.
   */
  function texts(f, among = Object.keys(odd).filter((name) => name !== 'Account #')) {
    const name = pick(among); const make = odd[name]; const second = { Breite: 'Länge', Länge: 'Breite', Lat: 'Long (deg)', 'Long (deg)': 'Lat', Anfang: 'Feierabend', Feierabend: 'Anfang' }[name];
    return second ? beside(beside(f, name, make), second, odd[second]) : beside(f, name, make);
  }
  return { file, spoil, oddCell, texts, beside };
}

/** The file as a text. */
function text({ sep, days, columns }) {
  const lines = [['Date', ...columns.map((c) => c.name)], ...days.map((d, r) => [d, ...columns.map((c) => c.cells[r][1])])];
  return lines.map((line) => line.map((t) => (t.includes(sep) ? `"${t}"` : t)).join(sep)).join('\n');
}
/** What the kit makes of it. columns: name → { right: every value is the true one, named: a warning names the column }, only those with numbers. */
function read(f, options) {
  const csv = text(f); const { rows, warnings } = readCsv(csv, options);
  const same = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
  const columns = new Map(f.columns.filter((c) => c.cells.some(([v]) => v !== null)).map((c) => [c.name, {
    right: c.cells.every(([v], r) => v === null || same(rows[r][c.name], v)), named: warnings.some((w) => w.startsWith(`column "${c.name}"`)),
  }]));
  return { csv, warnings, columns };
}

/** Written like a month, a week or a number with its year: 10.2027, 2027.27, 2027.001. A rate may be 1.2045. */
const PERIOD = /^(?:(?:0?[1-9]|[1-4]\d|5[0-3])\.(?:19|20)\d\d|(?:19|20)\d\d\.(?:0?[1-9]|[1-4]\d|5[0-3]|\d{3,}))$/;
/** The decimal sign that anybody can see in a cell, or null: 0.5 shows a point, 1.234.567 a comma, 1.234 nothing. */
function signIn(cell) {
  const s = cell.replace(/[^\d.,]/g, ''); if (!/[.,]/.test(s) || !/\d/.test(s) || /^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) return null;
  const last = /[.,](?=\d*$)/.exec(s)[0]; const thousands = s.split(last).length > 2; return thousands === (last === ',') ? '.' : ',';
}
/** Whether the points of a column look like nothing but months with their year: the years of two lines that follow each other are next to each other. */
function likeMonths(texts) {
  const cells = texts.filter((t) => signIn(t) === '.'); const year = (t) => Number(/(?:19|20)\d\d/.exec(t)[0]);
  return cells.every((t) => PERIOD.test(t)) && cells.every((t, i) => !i || Math.abs(year(t) - year(cells[i - 1])) < 2);
}
/**
 * The only files that are left out: the sign with which a column is meant stands in no cell but the odd ones, nor does a 950 above
 * 1.234 tell it, or a 1 234.
 */
function canBeSeen(f, name) {
  const { mark, group } = f.way; const texts = (columns) => columns.flatMap((c) => c.cells.filter(([, , odd]) => !odd).map(([, t]) => t));
  if (f.columns.some((c) => { const all = texts([c]); return all.some((t) => signIn(t) === mark) && !(mark === '.' && likeMonths(all)); })) return true;
  if (group !== '.' && group !== ',') return group !== '' && texts(f.columns).some((t) => new RegExp(`\\d${group}\\d{3}`).test(t));
  const own = texts(f.columns.filter((c) => c.name === name)); return own.some((t) => /^[1-9]\d\d$/.test(t)) && own.some((t) => t.includes(group));
}
/** Fails with the shortest file that shows a fault. */
function none(faults) {
  const [first] = faults.sort((a, b) => a.length - b.length); assert.equal(first, undefined, `${faults.length} files, the shortest:\n${first}`);
}
const about = (why, { csv, warnings }) => `${why}\n${csv}\n${warnings.join('\n') || 'no warning'}`;

test('no number is wrong by a thousand without a question, and odd cells or columns never make it so', () => {
  const { file, spoil, texts } = maker(SEED); const faults = [];
  for (let n = 0; n < FILES; n += 1) {
    const before = file(n % 5 < 2); const after = spoil(before);
    for (const f of [before, after, n % 2 ? texts(before) : spoil(texts(before))]) {
      const r = read(f);
      for (const [name, c] of r.columns) if (!c.right && !c.named && canBeSeen(f, name)) faults.push(about(`${name}, ${f.way.name}`, r));
    }
  }
  none(faults);
});

test('one odd cell among three or more never turns a right number into a wrong one without a question, even where no other cell shows a sign', () => {
  const { file, texts, oddCell } = maker(SEED + 5); const faults = [];
  for (let n = 0; n < FILES; n += 1) {
    // In every third file it stands anywhere, in the others in a column of lists.
    const g = n % 3 ? texts(file(false), LISTS) : texts(file(false));
    const f = n % 3 ? oddCell(g, g.columns.findIndex((c) => LISTS.includes(c.name))) : oddCell(g); if (f.known < 3) continue;
    const was = read(f.blank).columns; const r = read(f);
    for (const [name, c] of r.columns) if (was.get(name).right && !c.right && !c.named) faults.push(about(`${name}, ${f.way.name}`, r));
  }
  none(faults);
});

test('lists, chapters, versions, days, months, weeks and addresses never take a question away', () => {
  const { file, texts } = maker(SEED + 3); const faults = [];
  for (let n = 0; n < FILES; n += 1) {
    const f = file(false); const before = read(f).columns; const r = read(texts(f));
    for (const [name, c] of r.columns) if (!c.right && !c.named && before.get(name).named) faults.push(about(`${name}, ${f.way.name}`, r));
  }
  none(faults);
});

test('no column of points and no column of accounts answers for another one', () => {
  const { file, texts } = maker(SEED + 8); const faults = [];
  for (let n = 0; n < FILES; n += 1) {
    const f = file(false); const before = read(f).columns; const g = texts(f, ['GPSLatitude', 'Pegel', 'Breite', 'Lat', 'Material', 'Schicht', 'Account #', 'Konto']); const r = read(g);
    for (const [name, c] of r.columns) {
      if (c.right || c.named || (!before.get(name).right && !before.get(name).named)) continue;
      // Accounts under a name that does not tell it say that the point in 1.250 parts thousands: README, what nobody can see.
      if (!(g.columns.some((x) => x.name === 'Account #') && f.columns.find((x) => x.name === name).cells.some(([, t]) => /\d\.\d{3}(?!\d)/.test(t)))) faults.push(about(`${name}, ${f.way.name}`, r));
    }
  }
  none(faults);
});

test('a name for chapters takes no question away from numbers that go down, beside prices that people wrote with a comma', () => {
  const { file, beside } = maker(SEED + 9); const faults = []; const names = ['Weight oz', 'Account', 'Mach number', 'Raum', 'Kostenstelle (2)'];
  for (let n = 0; n < FILES; n += 1) {
    const f = file(false); if (f.way.mark !== '.' || f.days.length < 2) continue; const [top, step] = [[98, 1.37], [8, 0.13], [912, 2.25]][n % 3];
    const r = read(beside(beside(f, 'Preis', (i) => `${12 + (i % 7)},50`), names[n % names.length], (i) => (top - step * i).toFixed(2)));
    for (const [name, c] of r.columns) if (!c.right && !c.named) faults.push(about(`${name}, ${f.way.name}`, r));
  }
  none(faults);
});

test('ordinary files with one column that can only be numbers are read rightly, and asked about only where the point stands in other columns alone', () => {
  const { file } = maker(SEED + 1); const faults = []; let asked = 0;
  for (let n = 0; n < FILES; n += 1) {
    const f = file(true); const r = read(f);
    // Between commas one expects the point, unless the days have points.
    const expected = f.way.mark === ',' || (f.sep === ',' && !/^\d\d\.\d/.test(f.days[0]));
    const shows = (name) => f.columns.find((c) => c.name === name).cells.filter(([, t]) => signIn(t) === '.').length > 1;
    for (const [name, c] of r.columns) { if (!c.right || (c.named && (expected || shows(name)))) faults.push(about(`${name} is asked about or wrong`, r)); asked += c.named; }
  }
  none(faults); assert.ok(asked < FILES / 10, `${asked} questions`);
});

test('titles with a comma never turn the numbers that a program wrote between commas', () => {
  const { file, beside } = maker(SEED + 6); const faults = []; const titles = ['Folie 0,5 l', 'Dose 0,33 l', 'Bohrer 5,5 mm', '0,75 l Lack', '1,5 kg', 'Kabel 3x1,5 mm²', '2,5-kW-Motor', 'Seil'];
  for (let n = 0; n < FILES; n += 1) {
    const f = file(false); if (f.way.mark !== '.' || f.sep !== ',') continue;
    const was = read(f).columns; const r = read(beside(f, 'Titel', (i) => titles[(i + n) % titles.length]));
    for (const [name, c] of r.columns) if (was.get(name).right && !c.right) faults.push(about(`${name}, ${f.way.name}`, r));
  }
  none(faults);
});

test('what a question says for a wrong reading makes the column right and spoils no other without a word', () => {
  const { file, texts } = maker(SEED + 7); const faults = [];
  for (let n = 0; n < FILES; n += 1) {
    let f = file(false); if (n % 2) f = texts(f);
    // Numbers that a program wrote with three decimals and a point, whatever the others have.
    if (n % 3 === 0) f = { ...f, columns: [...f.columns, { name: 'Level', cells: f.days.map((_, r) => [50.879 + r, (50.879 + r).toFixed(3)]) }] };
    const r = read(f);
    for (const w of r.warnings) {
      const [, name, decimal, column, type] = /^column "(.+?)": .*, if not, set (?:decimal: "(.)"|types: \{ "(.+?)": "(.+?)" \})/.exec(w) ?? [];
      if (!name || r.columns.get(name)?.right !== false) continue;
      const after = read(f, decimal ? { decimal } : { types: { [column]: type } }).columns;
      if (!after.get(name).right || [...after].some(([other, c]) => r.columns.get(other).right && !c.right && !c.named)) faults.push(about(`${f.way.name}, ${w}`, r));
    }
  }
  none(faults);
});

test('what a question says for a right reading spoils no number that was right, and all answers together end the questions', () => {
  const { file, texts } = maker(SEED + 4); const faults = [];
  const answer = (w) => {
    const [, name, decimal, column, type] = /^column "(.+?)": .*if that is right, set (?:decimal: "(.)"|types: \{ "(.+?)": "(.+?)" \})/.exec(w) ?? [];
    return name && { name, options: decimal ? { decimal } : { types: { [column]: type } } };
  };
  for (let n = 0; n < FILES / 3; n += 1) {
    let f = file(false); if (n % 2) f = texts(f);
    // A rate that a program wrote beside numbers of people: 1.08 above 1.085.
    if (n % 3 === 0) f = { ...f, columns: [...f.columns, { name: 'Rate', cells: f.days.map((_, r) => [1.08 + (r % 9) / 1000, String(1.08 + (r % 9) / 1000)]) }] };
    const r = read(f); const right = (name) => r.columns.get(name)?.right; const answers = r.warnings.map(answer).filter((a) => a && right(a.name)).map((a) => a.options);
    const all = answers.reduce((o, a) => ({ ...o, ...a, types: { ...o.types, ...a.types } }), {});
    const whole = [...r.columns.values()].every((c) => c.right);
    for (const options of [...answers, ...(whole && answers.length ? [all] : [])]) {
      const after = read(f, options); const spoilt = [...after.columns].some(([name, c]) => right(name) && !c.right && !c.named);
      if (spoilt || (options === all && [...after.columns.values()].some((c) => !c.right || c.named))) faults.push(about(`${f.way.name}, ${JSON.stringify(options)}`, r));
    }
  }
  none(faults);
});

test('the right answer to the question makes every number right, or names the column with the odd cell', () => {
  const { file, spoil } = maker(SEED + 2); const faults = [];
  for (let n = 0; n < FILES / 3; n += 1) {
    const f = file(false); const options = { decimal: f.way.mark }; const plain = read(f, options); const spoilt = read(spoil(f), options);
    if ([...plain.columns.values()].some((c) => !c.right)) faults.push(about(f.way.name, plain));
    if ([...spoilt.columns.values()].some((c) => !c.right && !c.named)) faults.push(about(f.way.name, spoilt));
  }
  none(faults);
});
