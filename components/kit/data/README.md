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

`readCsv(text, options)` gives `{ columns, rows, warnings, separator, decimal }`. It finds the separator, the decimal sign, units (`$ € £ ¥ ₽ ₴ ₹ ₩ %`), losses in brackets, and dates (`2027-03-08`, `8 March 2027`, `03/08/2027`, `2027-03-08 7:40`, `2027/03/08 9:05:33 AM EST`; `20270308` in a column that is called Date or the like, elsewhere with `types: { Booked: 'date' }`), which become ISO texts.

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
| `CHF 1'234.50`, `12,50 EUR` or `1'234.-` in more than half of a column | text, with a warning: write the number alone or with one of the signs above; the code can stand where the number is shown (`"unit"` in the dashboard recipe). Other words beside all numbers (`12.5 kg`) make a text of the column without a warning |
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
3. **Open cells** are read with the sign that has the better evidence, at equal evidence with the comma. Where nothing shows a sign, the point is the decimal sign.
4. **A warning asks** about each column with open cells: it names the first one, how it was read, and what to set if that is right and if it is not.
5. **Nothing is asked** only where nothing in the file, not even a single odd cell, speaks for the other sign, and one of these holds:
   - you gave the sign;
   - the column shows it itself: in two cells (`12.5` and `7.25` beside `1.234`), or in one that tells what the sign of the open ones does (`1.024.621`, `1.234,50` or `0.567` beside `1.234`; the first two settle their column whatever points stand in others, and `1,234.50` beside `1,234` does whatever weak commas do);
   - another column is strong evidence for the comma;
   - the cells are parted by `,`, where one expects the point, and neither days like `13.01.2027`, nor amounts like `1.234 €`, nor words like `Rooms 1,2` (unless a strong column shows the point) hint at a comma.

**In a file with `;`, tabs or `|` a point in another column never answers the question**, because programs write points in every country: `50.73` under Latitude, a temperature, an efficiency. So `1.234` and `1,234` are asked about beside prices such as `10.50`, also where everything was written in one way. One `decimal: '.'` answers it for good. Nor does it between commas for `1.234` beside days like `13.01.2027`; there it only takes away the question that words like `Rooms 1,2` raise.

More closely:

- **Strong** is a column in which two cells show the sign and most of the known cells are numbers (three in four, if it shows a comma between commas), unless they may be lists (`1,2`) or chapters, versions and days (`1.1`, `0.10`, `13.01`). Two cells that can be nothing of the kind settle it, or one in a column of two: `9.75`, `12.00`, `125.5`, `0,25`, `1,1254`, `-6.353,05` or `12,5 €`; so does `12,50` in all of them. One cell is enough if the file has one line, or if it tells what the sign of the open ones does. Between commas `"12,50"` may be a list as well, so the question stays, unless the file has days like `13.01.2027` and one of the prices is no list, which goes up (`89,00`).
- **Weak** are a few numbers among words and one `0.00` among `12,50`; a number that stays text because of a unit or a word behind it (`12,50 EUR`, `12.5 kg`, `12,50-`, `2,5 Zimmer`); four or more decimals behind a point (`50.7374`); `950` above `1.234`; `1 234` or `1'234`, beside which no point parts thousands; and numbers in groups of three that may be accounts, parts, telephones or lists of rooms (`101.200.500`, `101,102,103`): under a name for names (see below), if every number has three digits in front, or, with points, if they only go up over four cells or more. A single number among words, and a comma there that may part a list (`Rooms 1,2`, `ab 22,50`, `2,5-kW-Motor`), raise the question and propose nothing. Nor does, between commas, any comma beside words or units other than a currency (`Dose 0,33 l`): a program may have written the numbers, and people the titles.
- **Accounts and totals look alike.** `10.200.500` in another column, whatever its name is, says what the point in `1.250` does, but nothing about the comma in `1,250`.
- **The comma at equal evidence**: nobody writes `12,5` who does not count so. Between commas `"12,50"` alone yields to a sure point column. Possible lists (`1,2`) and accounts alone make 1234 of `1.234`, but not 1.2 of `1,200`; only in a file with `;` the comma of `1,679` stays the decimal sign beside accounts.
- **A column that shows a sign itself** (`1.08` above `1.085`) keeps it, whatever the others or `decimal` say. Only a single such cell among three or more open ones is taken for a slip where a strong column or `decimal` says otherwise: then the column stays text, with the line of that cell. Where you gave `decimal`, only a column that shows the other sign, in no more cells than are open, is still named.
- **The answer** is mostly `decimal: ','` or `decimal: '.'`. For a column that shows another sign than the file it is `types: { Rate: '1.5' }`, which leaves the others as they are. If the reading is wrong and other columns with open cells would turn as well, it names both. `'number'` does not answer the question about `1.234`. It says that `1,2` is no list, which speaks for the comma, so other columns may be read anew; they are asked about.

**What nobody can see** comes out without a question. If your files are of this kind, set `decimal` or `types` yourself:

- **The sign that is meant stands in no cell.** Between commas `1.234` is read with a decimal point and `"1,234"` as 1234, with or without other points beside them, `"1,234 €"` even beside days like `13.01.2027`. A rate `1.085` beside nothing but `12,50` is 1085.
- **It stands only in numbers that go on like chapters**, under a name that ends with a word for names, with or without a number behind it (`Account 2`): Number, No., Pos., Account, Cost centre, Cost center, Chapter, Section, Version, Firmware, Code, ID, Article, SKU, Room, NACE, OZ (Nummer, Nr., Konto, Kostenstelle, Kapitel, Abschnitt, Artikel, Raum, WZ, Ordnungszahl). Accounts such as `1.200.500` are weak evidence there and under Position, Item, Release, Revision, Ziffer and Punkt. Points show nothing there if each line stays at the number in front and adds up to ten behind, or goes to the next number in front (`1.1`, `1.2`, `2.1`, with at most two digits on each side), so `12.2` above `12.5` under Weight oz is taken for chapters, as is a single `12.5`. `12.5` above `7.25`, `412.75` and chapters out of order raise the question.
- **It stands only in numbers that look like months, weeks or running numbers with their year** (`10.2027`, `2027.27`, `2027.001`), whose years are the same or next to each other from line to line: also a rate of `1.1985` above `1.1986`, or alone. `1.1985` above `1.2010` raises the question.
- **It stands only among words that may mean something else**: a point in a cell that holds more than a number with a short unit or a currency (`1.1 Earthworks`, `12.5 hours`), in a time or a model (`7.30 h`, `2.0 TDI`); a comma before a year or a floor (`Jan 12,2027`, `4,2nd floor`); and between commas, beside a column that is sure of the point, a comma that may part a list (`Rooms 10,12` and `about 12,50 each` look alike).
- **A list or an account that is written like an amount.** Two cells such as `"0,25"`, `"4,05"`, `"12,00"` or `"5,1200"` (one in a column of two; with `;` also `7,3`, since a list goes up; all like `12,14` in a file with `;`, tabs or `|`) prove the comma. So `1.250` beside an account, a part or a subnet `10.200.500` is 1250, if neither its name says what it is nor four cells that only go up.
- **More wrong cells than open ones.** A column in which more cells show a wrong sign than are open keeps the wrong sign. So does one in which a single odd cell tells what the sign of the others does: one `1.234.567` among prices of fuel (`1.683`) makes 1683 of them.

## Numbers

| Function | Gives |
|---|---|
| `summarise(rows, { by, value, how, per, split, step, order, limit, most, absent })` | `{ categories, series, step, missing, missingIn? }` for every chart |
| `measure(rows, { value, how, per })` | one number |
| `latest(rows, { by, value, how, per, step, back })` | the last period and the one before; `back: 12` compares with the same month a year ago |
| `filterRows(rows, { Route: 'Loop', Date: { from: '2027-01', to: '2027-02' } })` | the rows that fit; both ends belong to it. A year, quarter (`2027-Q1`), month or day; `01/02/2027` is refused. In a column of months the first or last day of a month stands for the month, and a day between them is refused |
| `distinct(rows, column)`, `periodName('2027-02')`, `writeCsv(rows)` | values for a select, `Feb 2027`, a file to save (with the `columns` of `readCsv` as second argument the numbers keep `$` and `%`) |

- `how`: `sum` (default), `mean`, `median`, `min`, `max`, `count`, `distinct`.
- **Rates: `per`, not `mean`.** `value: 'On time', per: 'Planned'` divides the sums. A mean of daily percentages counts a day with one trip as much as a day with forty.
- Codes that look like months (`2010-01`): `step: 'none'` leaves them as they are.
- A period without rows stays in the row as `null`, so the line has a gap instead of a shortcut. With `split` the same holds for one series.
- **For a stacked chart take `absent: 0`:** a series without rows in a period that has others is 0 there, so the total is whole. One that has rows there and no value is `null`; a series or a category that has no value at all is in the result too, which it is not without the option. Whether a row that is not in the file is nothing or was forgotten cannot be seen: write what is not known as a row with an empty cell. Only for `sum` and `count`.
- `limit` and `most` fold the small categories and series into "Other", worked out from its own rows. What is called "Other" in the file goes there too; `other` gives the rest another name.
- `missing` says how many rows are in no number of the result. Show it when it is not 0; `missingIn` then says for each category how many rows its numbers lack (a count of values lacks only those without a series), and `incomplete` of the stacked chart marks those bars.
- A month that is not over is shorter than the one before: leave it out with `filterRows`, or say so.

**Limits.** 200,000 rows, 200 columns, UTF-8. No time zones: a time stays as it is written and counts for its day; `EST` or `GMT+2` behind it is left out. No joins of two files.

**Source and status.** Original code. Tested in Node; the dashboard recipe is checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
