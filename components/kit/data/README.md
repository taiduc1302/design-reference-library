# Data kit

From a CSV file to the numbers a page shows: reading, grouping, measures. It draws nothing; its results are the input of the [chart kit](../charts/README.md) and the [table](../dashboard/README.md).

```js
import { readCsv, summarise, latest, filterRows } from './index.mjs';

const { rows, warnings } = readCsv(await (await fetch('./trips.csv')).text());
mountLineChart(place, summarise(rows, { by: 'Date', step: 'month', value: 'Passengers', split: 'Route' }), { style: 'plain' });
const now = latest(rows, { by: 'Date', step: 'month', value: 'On time', per: 'Planned' });   // { period, value, previousPeriod, previous, change, ratio }
```

A whole page from a file, with filter, figures, charts and table: `python scripts/start_page.py --recipe dashboard --out <folder>`.

## Reading

`readCsv(text, options)` gives `{ columns, rows, warnings, separator, decimal }`. It finds the separator, the decimal sign, units (`$ € %`), losses in brackets, and dates (`2027-03-08`, `8 March 2027`, `03/08/2027`, `2027-03-08 7:40`, `2027/03/08 9:05:33 AM EST`; `20270308` in a column that is called Date or the like, elsewhere with `types: { Booked: 'date' }`), which become ISO texts.

**It does not guess.** What can be read in two ways stays text and stands in `warnings`; print them, or ask the person:

| In the file | What happens |
|---|---|
| `Place;Price, EUR` over `Rome;1,50` | the separator is the sign that stands equally often in every line; where two do, `;` goes before `,`, and it is said unless every comma below the head stands in a number |
| `03/04/2027`, and no day above 12 in the column | text, until you say `dates: 'dmy'` or `'mdy'` |
| one `Total`, a `29.02.2023`, a year of two digits (`03/18/26`, `Jan-27`, `8-Mar-27`; `1.2.27` and `01-02-27` only in a column that is called Date or the like) or both ways of writing among the dates | text, with the line of the first such cell |
| `1926-11-05` or `9999-12-31` in a column of 2026: up to a quarter of the dates, more than 20 years from all others | a date, with a warning that names its line; `types: { Date: 'date' }` says that it is right |
| `1.234` or `1,234`, and nothing else in a column | 1.234 or 1234: the file decides, or a warning asks. See [below](#1234-or-1234) |
| `1,2`, `2019,2020` or `(3,4)`: a number, a list or a place in a grid | a number with a decimal comma, and a warning that asks and says what to set for each answer. With `decimal: '.'` it stays text (`"12,50"`, which looks like a price, stays a number and is asked about). Not asked where `-6.353,05` or `12,50 €` stands in the same column or another column leaves no doubt about the comma (years are), for `"12,50"` beside days like `13.01.2027`, nor in a file with `;`, tabs or `|` in which nothing hangs on it |
| `01,02`, `1,2,3`, an address such as `192.168.100.200` | text |
| a last line without a date, where all others have one, that is called `Total` or holds the sum of a column | a row like the others, with a warning that names its line: it doubles every sum. Totals in the middle, two lines of them, or in a file without dates cannot be seen: take them out |
| `1.1` and `1.10` in one column | read as one number, with a warning; `types: { Chapter: 'text' }` keeps the names apart |
| `$5` and `€6` in one column | text, with a warning that names both |
| one `about 6` among numbers, `0.00` among `12,50` | text, with the line of the first such cell |
| `007`, a whole number of more than 15 digits, `4010-01` | text: a name, not a quantity and not a month |
| `$ (300.00)`, `$ -`, as Excel writes accounts | -300 and 0 |
| empty, `-`, `n/a` among numbers | `null`, counted in `columns[i].missing`; never 0 |
| lines of nothing but separators, as Excel leaves them | left out |
| a line with too many cells, an open quote | refused, with its line |

`types: { Code: 'text', Rate: '1.5' }` sets a column yourself: `'text'`, `'number'`, `'date'`, or `'1.5'` and `'1,5'` for numbers with this decimal sign, whatever the others have. A workbook (`.xlsx`) is refused: save the sheet as "CSV UTF-8".

### 1.234 or 1234

One rule answers it for the whole file. It stands in [`numbers.mjs`](./numbers.mjs).

1. **A cell** shows a decimal comma (`12,5`, `1.234,56`, `1.234.567`), a decimal point (`12.5`, `1,234.56`) or nothing, or it is open: `1.234` and `1,234` are numbers with either sign.
2. **A column** that can only be numbers is strong evidence for the sign it shows. Whatever else shows a sign is weak evidence.
3. **Open cells** are read with the sign that has the better evidence, at equal evidence with the comma.
4. **Nothing is asked** where you gave the sign, or where a strong column stands and nothing speaks for the other sign.
5. **Else a warning asks**: it names the column, how its first open cell was read, and what to set if that is right and if it is not.

More closely:

- **Strong** is a column in which two cells show the sign and most of the known cells are numbers (three in four, if it shows a comma between commas), unless they may be lists (`1,2`) or names: chapters, versions and days (`1.1`, `12.5`, `0.10`, `13.01`), hours (`7.45` above `16.15`, nothing but quarters) and what only goes up over four cells or more (`1200.10`, `1200.20`; not if it starts at `0.00` or `0.05`, though its `0.10` may still be a version). Two cells that can be nothing of the kind settle it, or one in a column of two: `9.75`, `12.00`, `125.5`, `0,25`, `1,1254`, `-6.353,05` or `12,5 €`; so does `12,50` in all of them. One cell is enough if the file has one line, or if it stands among open ones and tells what their sign does, as `1.234,50` and `0.567` do. Between commas `"12,50"` may be a list as well, so the question stays, unless the file has days like `13.01.2027` and one of the prices is no list, which goes up (`89,00`).
- **Weak** are a few numbers among words and one `0.00` among `12,50`; a number that stays text because of a unit or a word behind it (`12,50 EUR`, `12.5 kg`, `12,50-`, `2,5 Zimmer`); four or more decimals behind a point (`50.7374`, `1.0854`), which programs write so in every country; places on the earth with any decimals, if the name of their column holds the word Lat, Lon, Lng, Latitude or Longitude (Latitud, Breitengrad, Längengrad), as `LATITUDE_N`, `stopLat` and `Longitude (deg)` do, or Breite, if its largest value is from 20 to 90 (a width of `45.5` is asked about too), or, beside one of a latitude, Long, Longitud or Länge; numbers in three groups or more that may be accounts, parts, telephones, subnets or lists of rooms (`101.200.500`, `101,102,103`): under a name for names or positions (see below), if no number of the column has fewer than three digits in front, or, with points, if they only go up over four cells or more (one cell of another form among them, such as `9,99`, changes nothing); `950` above `1.234`; and `1 234` or `1'234`, beside which no point parts thousands. A single number among words, and a comma there that may part a list (`Rooms 1,2`, `ab 22,50`, `2,5-kW-Motor`), raise the question and propose nothing. Nor does, between commas, any comma beside words or units other than a currency (`Dose 0,33 l`, `1,5 kg`): a program may have written the numbers, and people the titles.
- **The comma at equal evidence**: a point may come from a program or a chapter, but nobody writes `12,5` who does not count so. Between commas `"12,50"` alone yields to a sure point column. Possible lists (`1,2`) and accounts (`101.200.500`) alone make 1234 of `1.234`, but not 1.2 of `1,200`. Where nothing shows a sign, the point is the decimal sign.
- **A column that shows a sign itself** (`1.08` above `1.085`) keeps it, whatever the others or `decimal` say. Only a single such cell among three or more open ones is taken for a slip where a strong column or `decimal` says otherwise: then the column stays text, with the line of that cell.
- **Not asked either** is a column in which `1.024.621` or `1.234,50` tells what the point in `330.579` does, if the other sign has only weak evidence; and, where nothing speaks for the other sign: a column in which two cells show the sign; and the point in a file with `,` between its cells, where one expects it, unless days like `13.01.2027`, amounts like `1.234 €` or words like `Rooms 1,2` hint at a comma. Where you gave `decimal`, only a column that shows the other sign, in no more cells than are open, is still named.
- **The answer** is mostly `decimal: ','` or `decimal: '.'`. For a column that shows another sign than the file it is `types: { Rate: '1.5' }`, which leaves the others as they are. If the reading is wrong and other columns with open cells would turn as well, it names both: `types` for this column, `decimal` for the whole file. `'number'` does not answer the question about `1.234`. It says that `1,2` is no list, which speaks for the comma, so other columns may be read anew; they are asked about.

Apart from that, whatever speaks for the other sign, be it a single odd cell, raises the question. **What nobody can see** comes out without one. If your files are of this kind, set `decimal` or `types` yourself:

- The sign that is meant stands in no cell. Only `1.234`, or only `"1,234"`, between commas is read with a decimal point, `"1,234 €"` even beside days like `13.01.2027`; a rate `1.085` beside nothing but `12,50` is 1085. So with `;` German thousands (`1.234`) beside nothing but the numbers of a program, such as a temperature (`21.35`, `19.80`) or an efficiency (`92.75`), are 1.234.
- It stands only in a column that shows none, because its name ends with a word for names or for hours, with or without a number behind it (`Account 2`). For a point as in `1.1` these are Number, No., Pos., Account, Cost centre, Cost center, Chapter, Section, Version, Firmware, Code, ID, Article, SKU, Room, NACE and OZ (Nummer, Nr., Konto, Kostenstelle, Kapitel, Abschnitt, Artikel, Raum, WZ, Ordnungszahl); for `7.42` From, To, Start, Begin, End, Finish, Time, Departure and Arrival (Von, Bis, Beginn, Anfang, Kommen, Gehen, Ende, Dienstende, Arbeitsende, Schichtende, Feierabend, Zeit, Uhr, Abfahrt, Ankunft, Abflug). In Position, Item, Release or Revision (Ziffer, Punkt) it is weak evidence. An account `101.200.500` is weak evidence for the comma under all these names. Nor does a column of nothing but months, weeks or running numbers with their year (`10.2027`, `2027.27`, `2027.001`); a rate `1.2045` that stands alone in its column looks the same.
- It stands only among words that may mean something else: a point in a cell that holds more than a number with a short unit or a currency (`1.1 Earthworks`, `Invoice 2027.15`, `1.1-1.5` and `12.5 hours` look alike), in a time or a model (`7.30 h`, `2.0 TDI`); a comma before a year or a floor (`Jan 12,2027`, `4,2nd floor`); and between commas, beside a column that is sure of the point, a comma that may part a list (`Rooms 10,12`, `1,3-5,8`, `5,5-dimethyl`, `7,5-stündig` and `about 12,50 each` look alike).
- What is written like a price or a rate is taken for a number. So is a list or a place in a grid, if two of its cells, or one in a column of two, look like `"0,25"`, `"4,05"`, `"12,00"`, `"1201,315"` or `"5,1200"` (but `"0,10"` beside `"7,9"` is asked about), with `;` also like `7,3` (a list goes up), or if all look like `12,14` in a file with `;`, tabs or `|`. So is an article `1200.10`, a position `1.40`, a version `2.45` or a time `7.40`, if neither the name of its column says what it is nor four cells that only go up. So is an account, a part or a subnet such as `1.200.500` or `10.200.100` on the same terms: `1.250` beside it is 1250, and `"1,250"` is 1.25.
- A column in which more cells show a wrong sign than are open keeps the wrong sign. So does one in which a single odd cell tells what the sign of the others does: one `1.234.567` or `1.234,50` among prices of fuel (`1.683`) makes 1683 of them.

## Numbers

| Function | Gives |
|---|---|
| `summarise(rows, { by, value, how, per, split, step, order, limit, most })` | `{ categories, series, step, missing }` for every chart |
| `measure(rows, { value, how, per })` | one number |
| `latest(rows, { by, value, how, per, step, back })` | the last period and the one before; `back: 12` compares with the same month a year ago |
| `filterRows(rows, { Route: 'Loop', Date: { from: '2027-01', to: '2027-02' } })` | the rows that fit; both ends belong to it. A year, quarter (`2027-Q1`), month or day; `01/02/2027` is refused. In a column of months the first or last day of a month stands for the month, and a day between them is refused |
| `distinct(rows, column)`, `periodName('2027-02')`, `writeCsv(rows)` | values for a select, `Feb 2027`, a file to save (with the `columns` of `readCsv` as second argument the numbers keep `$` and `%`) |

- `how`: `sum` (default), `mean`, `median`, `min`, `max`, `count`, `distinct`.
- **Rates: `per`, not `mean`.** `value: 'On time', per: 'Planned'` divides the sums. A mean of daily percentages counts a day with one trip as much as a day with forty.
- Codes that look like months (`2010-01`): `step: 'none'` leaves them as they are.
- A period without rows stays in the row as `null`, so the line has a gap instead of a shortcut.
- `limit` and `most` fold the small categories and series into "Other", worked out from its own rows. What is called "Other" in the file goes there too; `other` gives the rest another name.
- `missing` says how many rows are in no number of the result. Show it when it is not 0.
- A month that is not over is shorter than the one before: leave it out with `filterRows`, or say so.

**Limits.** 200,000 rows, 200 columns, UTF-8. No time zones: a time stays as it is written and counts for its day; `EST` or `GMT+2` behind it is left out. No joins of two files.

**Source and status.** Original code. Tested in Node; the dashboard recipe is checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
