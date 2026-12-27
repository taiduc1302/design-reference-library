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
| `1,2`, `2019,2020` or `(3,4)`: a number, a list or a place in a grid | a number with a decimal comma, and a warning that asks; `types: { Floors: 'text' }` or `decimal: ','` answers it, with `decimal: '.'` it stays text (`"12,50"`, which looks like a price, stays a number). Not asked where another column leaves no doubt about the comma, such as `12,5 €` or `0,25` (years are), for `"12,50"` beside days like `13.01.2027`, nor in a file with `;`, tabs or `|` in which nothing hangs on it |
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

`types: { Code: 'text' }` sets a column yourself. A workbook (`.xlsx`) is refused: save the sheet as "CSV UTF-8".

### 1.234 or 1234

One rule answers it for the whole file. It stands in [`numbers.mjs`](./numbers.mjs).

1. **A cell** shows a decimal comma (`12,5`, `1.234,56`, `1.234.567`), a decimal point (`12.5`, `1,234.56`) or nothing, or it is open: `1.234` and `1,234` are numbers with either sign.
2. **A column** is strong evidence for a sign if two of its cells show it and most of its known cells are numbers, unless they may be lists (`1,2`) or chapters, versions and days (`1.1`, `12.5`, `0.10`, `13.01`). Two cells, or half of them, that can be nothing of the kind settle it: `9.75`, `12.00` or `125.5` (not in a column called Position), `0,25` or `1,1254`; so does `12,50` in all of them. One cell is enough if the file has one line, or if it stands among open ones and tells what their sign does, as `1.234,50` and `0.567` do. Between commas `"12,50"` votes as strongly, but may be a list as well, so the question stays. Everything else that shows a sign is weak evidence: a few numbers among words, one `0.00` among `12,50`, a number that stays text because of its unit (`12,50 EUR`, `12.5 kg`, `12,50-`) or its words (`12,5 Stunden`); also `950` above `1.234`, and `1 234` or `1'234`, beside which no point parts thousands. A single number among words raises the question and proposes nothing.
3. **Open cells** are read with the sign of more strong columns, else of more weak ones, else as whole thousands. Possible lists alone (`1,2`) make 1234 of `1.234`, but not 1.2 of `1,200`. Where nothing shows a sign, the point is the decimal sign. A column that shows a sign itself (`1.08` above `1.085`) keeps it, whatever the others or `decimal` say. Only a single such cell among three or more open ones is taken for a slip where a strong column or `decimal` says otherwise: then the column stays text, with the line of that cell.
4. **Nothing is asked** where you gave `decimal` (only a column that shows the other sign, in no more cells than are open, is still named; `types: { Rate: 'number' }` says that it is right), or where nothing speaks for the other sign and a strong column stands. Nor where nothing speaks for the comma in a file with `,` between its cells, not even days like `13.01.2027`, amounts like `1.234 €` or words like `Rooms 1,2`: there the point is what one expects.
5. **Else a warning asks**: it names the column, how its first open cell was read, and what to set if that is right and if it is not (`decimal: ','` or `decimal: '.'`).

So whatever speaks for the other sign, be it a single odd cell, raises the question. **What nobody can see** comes out without one. If your files are of this kind, set `decimal` or `types` yourself:

- The sign that is meant stands in no cell. Only `1.234`, or only `"1,234"`, between commas is read with a decimal point, `"1,234 €"` even beside days like `13.01.2027`; a rate `1.085` beside nothing but `12,50` is 1085, and `1.234` beside nothing but a rate `1.0854` is 1.234.
- The sign that is meant stands only where it may be something else: `1.1` in a column called Number, No., Pos., Account, Chapter, Section, Version, Code or ID and `7.30` in one called From, To, Start, End, Time, Departure or Arrival (in German as well); a month or a week with its year (`10.2027`, `2027.27`); a point in a cell that holds more than a number with a short unit or a currency (`1.1 Earthworks`, `Invoice 2027.15`, `1.1-1.5` and `12.5 hours` look alike); a time or a model (`7.30 h`, `2.0 TDI`); and, beside a column that is sure of the point, a comma among words that may part a list (`Rooms 10,12`, `1,3-5,8` and `about 12,50 each` look alike).
- What is written like a price or a rate is taken for a number. So is a list or a place in a grid, if two of its cells or half of them look like `"0,25"`, `"4,05"`, `"12,00"`, `"1201,315"` or `"5,1200"` (but `"0,10"` beside `"7,9"` is asked about), with `;` also like `7,3` (a list goes up), or if all look like `12,14` in a file with `;`, tabs or `|`. So is an article `1200.10`, a position `1.40`, a version `2.45` or a time `6.00` or `15.45`, if the name of its column does not say what it is.
- A column in which more cells show a wrong sign than are open keeps the wrong sign.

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
