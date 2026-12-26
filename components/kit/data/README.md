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
| `03/04/2027`, and no day above 12 in the column | text, until you say `dates: 'dmy'` or `'mdy'` |
| `1.234` alone in a file with `;` | read as 1.234, with a warning; `decimal: ','` makes it 1234 |
| `$5` and `€6` in one column, or one `about 6` among numbers | text, with the line of the first such cell |
| `007`, a number of more than 15 digits | text: a name, not a quantity |
| empty, `-`, `n/a` among numbers | `null`, counted in `columns[i].missing`; never 0 |
| a line with too many cells, an open quote | refused, with its line |

`types: { Code: 'text' }` sets a column yourself. A workbook (`.xlsx`) is refused: save the sheet as "CSV UTF-8".

## Numbers

| Function | Gives |
|---|---|
| `summarise(rows, { by, value, how, per, split, step, order, limit, most })` | `{ categories, series, step, missing }` for every chart |
| `measure(rows, { value, how, per })` | one number |
| `latest(rows, { by, value, how, per, step, back })` | the last period and the one before; `back: 12` compares with the same month a year ago |
| `filterRows(rows, { Route: 'Loop', Date: { from: '2027-01', to: '2027-02' } })` | the rows that fit; both ends belong to it |
| `distinct(rows, column)`, `periodName('2027-02')`, `writeCsv(rows)` | values for a select, `Feb 2027`, a file to save |

- `how`: `sum` (default), `mean`, `median`, `min`, `max`, `count`, `distinct`.
- **Rates: `per`, not `mean`.** `value: 'On time', per: 'Planned'` divides the sums. A mean of daily percentages counts a day with one trip as much as a day with forty.
- A period without rows stays in the row as `null`, so the line has a gap instead of a shortcut.
- `limit` and `most` fold the small categories and series into "Other", worked out from its own rows.
- `missing` says how many rows are in no number of the result. Show it when it is not 0.
- A month that is not over is shorter than the one before: leave it out with `filterRows`, or say so.

**Limits.** 200,000 rows, 200 columns, UTF-8. No time zones: a time stays as it is written and counts for its day. No joins of two files.

**Source and status.** Original code. Tested in Node; the dashboard recipe is checked in Chromium.
