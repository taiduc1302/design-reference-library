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

`readCsv(text, options)` gives `{ columns, rows, warnings, separator, decimal }`. It finds the separator, the decimal sign, units (`$ € %`), losses in brackets, and dates (`2027-03-08`, `8 March 2027`, `03/08/2027`), which become ISO texts.

**It does not guess.** What can be read in two ways stays text and stands in `warnings`; print them, or ask the person:

| In the file | What happens |
|---|---|
| `Place;Price, EUR` over `Rome;1,50` | the separator is the sign that stands equally often in every line; where two do, `;` goes before `,`, and it is said unless every comma below the head stands in a number |
| `03/04/2027`, and no day above 12 in the column | text, until you say `dates: 'dmy'` or `'mdy'` |
| one `Total`, a `29.02.2023`, a year of two digits (`03/18/26`, `Jan-27`, `8-Mar-27`; `1.2.27` and `01-02-27` only in a column that is called Date or the like) or both ways of writing among the dates | text, with the line of the first such cell |
| `1926-11-05` or `9999-12-31` in a column of 2026: up to a quarter of the dates, more than 20 years from all others | a date, with a warning that names its line; `types: { Date: 'date' }` says that it is right |
| only `1.234` in a column | the file decides: 1234 beside `12,50`, else 1.234. Where the file shows both signs, has `;` or tabs, days like `13.01.2027`, or the cells say `1.234 €`, there is a warning; `decimal: ','` makes it 1234, `decimal: '.'` 1.234. A column that shows its own sign (`1.08`, `12,50 €`) keeps it, whatever `decimal` says |
| only `"1,234"` in a file with `,` between its cells | 1234, without a word where nothing in the file speaks for a decimal comma: this one cannot be seen |
| `"1,2"` in a file with `,` between its cells | read as 1.2, with a warning, because it may be a list; `types: { Floors: 'text' }` or `decimal: ','` answers it. It does not make 1.2 of `"1,200"` in another column. Prices such as `"12,50"` are not asked about where another column shows `0,5` |
| `1.1` and `1.10` in one column | read as one number, with a warning; `types: { Chapter: 'text' }` keeps the names apart |
| `$5` and `€6` in one column, or one `about 6` among numbers | text, with the line of the first such cell |
| `007`, a whole number of more than 15 digits, `4010-01` | text: a name, not a quantity and not a month |
| `$ (300.00)`, `$ -`, as Excel writes accounts | -300 and 0 |
| empty, `-`, `n/a` among numbers | `null`, counted in `columns[i].missing`; never 0 |
| lines of nothing but separators, as Excel leaves them | left out |
| a line with too many cells, an open quote | refused, with its line |

`types: { Code: 'text' }` sets a column yourself. A workbook (`.xlsx`) is refused: save the sheet as "CSV UTF-8".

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

**Limits.** 200,000 rows, 200 columns, UTF-8. No time zones: a time stays as it is written and counts for its day. No joins of two files.

**Source and status.** Original code. Tested in Node; the dashboard recipe is checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
