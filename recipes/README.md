# Recipes: whole pages to start from

Each folder is a small page made of the kits: `index.html`, `app.mjs` (which part goes where), `data.json` (everything the page says) and `page.css` (your colours). Open one here through a local web server, or take one with you:

```sh
python scripts/start_page.py --list
python scripts/start_page.py --recipe project-page --out ../my-page
```

The command copies the recipe's files (`dashboard` and `document-calendar` also have a `data.csv`, `review-queue` its pictures), exports the kits the page needs beside them (with licences and `NOTICE.md`), and tells you how to look at it. Then change `data.json`; a mistake in it, or a page opened without a web server, is named at the top of the page. Nothing of yours is overwritten; a second run into the same folder is refused.

**Before it goes public.** The page is drawn by script. A link preview, many search engines and readers without script see only what is in `index.html`. For the four recipes with the site kit run `node write.mjs` in the folder, now and after each change of `data.json`: it puts the words, title, description, language and preview into `index.html`. Schedule, map, diagram and form still need script. In the others write the title into `index.html` yourself.

**Colours and theme.** `"theme": "dark"` or `"auto"` in the site's data reaches the kits inside as well. The dashboard, the document calendar and the review queue take it at the top of `data.json`, the calculator as an option of the form in `app.mjs` (`theme: 'dark'`), the talk as `"light"` or `"dark"`. In these nine `page.css` holds your colours as pairs for both themes. The report is white, as paper is, and the pictures have the colours of their `page.css`: these two have no theme.

**Newer kits.** From a checkout of the library run `python scripts/export_component.py --id kit-site,kit-forms --out ../my-page` with the kits of your recipe. Your files stay as they are, and a kit you changed is not overwritten without `--force`.

| Recipe | For | Kits |
|---|---|---|
| [`dashboard`](./dashboard/) | numbers that come as a CSV file: figures, charts, a filter, the rows. Put your file in place of `data.csv` and name its columns in `data.json`. What the file leaves open (a decimal sign, a day or a month first) is asked on the page | data, charts, dashboard |
| [`document-calendar`](./document-calendar/) | statements, invoices and permits that come again and again: what is late or due today, a table of senders and months, the days of a month, the next steps. Senders and their rules are in `data.json`, what has come is in `data.csv` | data, overlays, icons |
| [`project-page`](./project-page/) | where a project stands: figures, schedule, map, how something is decided, questions | site, schedule, map, diagram |
| [`review-queue`](./review-queue/) | items that wait for a person's check: what matters most first, filters with their numbers, and the evidence of each item beside the list. The reader's marks stay in the browser | data, diagram, overlays, icons |
| [`public-site`](./public-site/) | a service, a product or a person, with a form to get in touch | site, forms |
| [`article`](./article/) | a long text: contents beside it, tables, code, notes at the foot | site |
| [`calculator`](./calculator/) | a price, a quantity or a duration from a few answers, shown line by line | forms |
| [`comparison`](./comparison/) | three to six offers against the same list, with a recommendation and its reasons | site |
| [`talk`](./talk/) | slides for a browser, for reading and as a PDF (`scripts/build_deck.py`) | deck |
| [`pictures`](./pictures/) | one message as PNG files for a link preview and for posts (`scripts/build_pictures.py`) | charts |
| [`report`](./report/) | a document for paper or as a PDF (`scripts/build_document_pdf.py`) | print |

**The dashboard's `data.json`.** Columns are named as in the first line of the file. A name that is not here stops the page with a message. The page speaks English: it writes 1,234.5 and Feb 2027 also for a German file, and has sentences of its own. There is no `"lang"`; another language means changing `app.mjs`.

| Field | Is |
|---|---|
| `title`, `text?`, `theme?` | heading, one line under it, `light` (default), `dark` or `auto` |
| `file`, `read?` | the CSV file; how it is to be read, as in [`readCsv`](../components/kit/data/README.md#reading): `{ "decimal": ",", "dates": "dmy" }` |
| `date` | the column of dates: the axis of the charts and the filter for a month |
| `filter? { column, label?, all? }` | a column to choose a group from, the words over the list (default: the name of the column), the words for all of them |
| `period? { label?, all? }` | the same words for the months |
| `figures? [{ label, … }]` | the numbers at the top. `lowerIsBetter: true` turns the colours of the change round |
| `charts? [{ type, title, … }]` | `type` is `line` (up to 4 groups), `bar` (3) or `stacked` (6). `wide: true` takes the whole width. `height` is in px (default 260); with more than 14 months or categories, or more than 17 bars of type `bar`, a chart takes the height that it needs instead (a line and the days of one month do not) |
| `table? { title, newestFirst? }` | the rows themselves |

| In a figure or a chart | Is |
|---|---|
| `value` | the column of the numbers |
| `how` | `sum` (default), `mean`, `median`, `min`, `max`, `distinct`, or `count`: without `value` it counts the rows, with it the filled cells |
| `per` | a second column: the sum of `value` divided by the sum of `per`. `percent: true` writes it as % |
| `decimals`, `unit` | how it is written; the unit is read from the file where it stands there (`$5`) |

| Only in a chart | Is |
|---|---|
| `split` | a column: one line, bar or part for each of its groups |
| `by` | another column than the date for the categories: `{ "type": "bar", "title": "Jobs by type", "how": "count", "by": "Type" }` |
| `order`, `limit` | with `by`: `desc` (default, the largest first), `asc`, `name` or `file`; so many categories, the rest is "Other" (default 12) |
| `step` | `day`, `week`, `month`, `quarter` or `year`; without it the page chooses by the length of the time. `none` leaves codes such as `2010-01` as they are |

Groups stand in the order of their names, Bay 2 before Bay 10. Where another order is meant, put it into the names (`1 Low`, `2 High`).

**What is missing in the file.** In a stacked chart of sums or counts a group without rows in a month is nothing there, and the total is whole. A row without its number or its group gives its bar an asterisk, also where there are too many bars for numbers; a bar of which no number is known is a dash. Where means, extremes or rates are stacked, a group without rows is not nothing: its bar has the asterisk too. A row that somebody forgot cannot be seen: write it with an empty cell. A rate is worked out from the rows that have both numbers, and says from how many when some have only one of them. The line under the filters counts the cells that are not known.

**The dashboard on paper.** The charts are drawn anew for the sheet and stand under each other. The table prints the ten rows that are on the screen and the words that they were searched for; "Save these rows as CSV" gives all.

**The report as a PDF** has the colours and the typeface of `page.css` only when the command is told: `python scripts/build_document_pdf.py --input data.json --css page.css --out report.pdf`. The print dialog of the browser takes them by itself.

**Numbers on the dashboard.** `"decimals"` of a figure or a chart says how many decimals it prints. Without it a sum, a minimum and a maximum have as many as their column in the file, a mean and a rate (`"per"`) one more, at most two; where all numbers are below 0.1 the largest shows two digits, so that it does not read 0 (six decimals at most). The rows show up to six. Years, and whole numbers in a column that is called ID, Code, Order No. or the like, have no thousands sign, unless the page adds them up. A chart with more groups than it takes puts the rest, and a group that the file itself calls "Other", under "Other". A month is compared with the month before; values that the file lacks in either are counted beside the change.

**When a document is late.** The state of a document follows from days alone; the rules stand at the top of [`due.mjs`](./document-calendar/due.mjs) and are tested. Each sender in `data.json` has a `rhythm`:

| `"rhythm"` | Due |
|---|---|
| `{ "every": "month", "day": 5 }` | on day 5; `"last"` is the last day of the month, and so is a day that the month does not have (30 is 28 or 29 February) |
| `{ "every": "quarter", "month": 2, "day": "last" }` | in the second month of each quarter: February, May, August, November |
| `{ "every": "year", "month": 3, "day": 31 }` | once a year |
| `{ "every": "once", "date": "2027-03-12" }` | on this day |

`"grace"` is the number of days after the due day in which nothing is late yet; `"from"` and `"until"` are the first and the last day on which something can be due, such as the time of an agreement. Weekends and holidays count like all days. Leave out `"today"` to use the reader's clock, and take `"months": { "back": 8, "count": 12 }` for a table that moves on with the time. Something that was due before the first column is in no count; behind the last column everything up to today counts, and the page asks for other months. The day below a state in the table is the day of that state: due, arrived or processed.

`data.csv` has a line for each document that came: sender, the month **in which it was due** (`2027-02`), the day it arrived, the day it was processed. Excel may turn the month into `Feb-27`; the page reads that too, and a whole day (`2027-02-01`). It asks about a line in whose month nothing was due: mostly the month in which the document came was written there. It also asks when a document came nearer to another due day whose month has no line, and it came more than two weeks early, or more than half a year late, or it arrived after its days of grace and within five days of that other day. A document that really came that late raises the same question until the other line is there. Lines that touch none of the months that count are not asked about.

A reader can note an arrival on the page. The note stays in that browser, belongs to the address and the title of the page, and fills only what the file leaves open; when the file later contradicts it, the page asks, as long as the table has that month. The CSV file with the notes takes the place of `data.csv`: the separator and all other cells stay as they were. Save it before you change the title or the name of a sender. The page approves nothing in any system. On paper folded lists are open, and a table of more than twelve months shows signs and days without words. For another language translate `"words"` and set `"lang"`, and `"dir": "rtl"` for one that is read from the right.

**The review queue.** Its order is worked out, not written: an item that was measured on another version than the one in `"sources"`, one outside its tolerance, one with a value that is not known (`null`), one that agrees. `"groups"` holds these four with their names and reasons, and their order there is the order on the page; inside a group stands first what is needed first, then what is further apart. Every value is compared with the first one, and of several the one that is furthest away counts: `"tolerance": { "percent": 2 }` counts from the value beside it, `{ "amount": 0 }` is for counts, and texts (a steel grade) are the same or not. What is exactly on the limit is inside: the page counts in decimal steps, not in the fractions of the computer. Every number stands there with the decimals that it has in `data.json`, six at most (a very small one keeps two digits; zeros at the end are not kept, `12.50` is shown as 12.5), and 15 digits in all: a computer keeps no more, so a number from 1,000,000,000,000,000 on is named as a mistake. An item without `"compare"` has nothing to be compared with. The `"source"` of a value is the `id` of one of the item's sources, or its place among them (1, 2, …) where two pages of one drawing stand there.

| In an item (`?` may be left out) | Is |
|---|---|
| `id`, `title`, `kind`, `person` | texts. Marks are kept by the `id`; kinds and persons are the choices of the filters |
| `found` | what the check found: a text or a list of texts |
| `sources [{ id, version, page?, place? }]` | where it was measured; each `id` is a name in the `"sources"` at the top. `[]` where there is none |
| `due?`, `waits?` | the day on which it is needed (`2027-03-12`), and what waits for it |
| `compare? { unit?, tolerance, values [{ label, value, source? }] }` | two values or more |
| `tolerance { percent }` or `tolerance { amount }` | how far numbers may be apart; texts have none |
| `picture? { src, alt, caption? }` | a file beside the page or an `https` address, and words that say what it shows |
| `diagram?` | a drawing, as the [diagram kit](../components/kit/diagram/README.md) takes it |
| `history? [{ date, text }]` | what happened before |

- A mark (accepted, sent back, on hold) and a note stay in the browser under the folder of the page, the name in `"store"` and the item's `id`: give a second page in one folder another name, and expect no marks when a page has moved to another address. They are sent nowhere and approve nothing in any system, and the page says so. A mark does not move an item in the list.
- They leave as CSV or JSON, with the time on the reader's clock and its distance from UTC (`2026-12-27T18:30:00-07:00`); the page does not read such a file back. When the values, the tolerance, the sources or the text of an item change afterwards, its mark says so, in the list too, until somebody marks it again; a note alone does not count as a look. How many such marks there are stands beside the number of your marks, and leads through all of them, also those that a filter hides; "Next one waiting" stops at them as well.
- The search goes through everything that the panel shows of an item, numbers also without the signs between the thousands, through the reader's notes and through the words that tell an old mark.
- From 960 x 576 px on, list and panel stand side by side, each scrolls by itself, and the list follows the open item. In a smaller window the panel opens over the list. Printed is the list, then the open item.
- The address holds the filters and the open item behind the `#`, so no server is told what somebody searched for. Marks are not in it.
- An id, a kind or a person is written the same way everywhere: `"Area "` or `"area"` beside `"Area"` is named as a mistake, or it would be a filter of its own; so are `"q-01"` beside `"Q-01"` and signs that nobody sees.
- All words are in `data.json`, also those of the buttons. What stands in braces there, such as `{date}`, is filled in by the page and must stay in its text. `"lang"`, `"dir": "rtl"` and `"diagramWords"` are for another language. A picture lies beside the page: name it in `"picture"` with words that say what it shows.
- 500 items are checked. The list is drawn whole, so thousands need pages or a table of their own.

For a report page in the look of the City Sustainability Scorecard start from [`components/kit/dashboard/examples/ferry-dashboard.html`](../components/kit/dashboard/examples/ferry-dashboard.html).

All people, places and numbers are made up. Original code and texts. Not reviewed by the owner; checked in Chromium, Firefox and WebKit ([what that covers](../components/kit/README.md#browsers)).
