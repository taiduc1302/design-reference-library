# Recipes: whole pages to start from

Each folder is a small page made of the kits: `index.html`, `app.mjs` (which part goes where), `data.json` (everything the page says) and `page.css` (your colours). Open one here through a local web server, or take one with you:

```sh
python scripts/start_page.py --list
python scripts/start_page.py --recipe project-page --out ../my-page
```

The command copies the recipe's files (`dashboard` and `document-calendar` also have a `data.csv`), exports the kits the page needs beside them (with licences and `NOTICE.md`), and tells you how to look at it. Then change `data.json`; a mistake in it, or a page opened without a web server, is named at the top of the page. Nothing of yours is overwritten; a second run into the same folder is refused.

**Before it goes public.** The page is drawn by script. A link preview, many search engines and readers without script see only what is in `index.html`. For the four recipes with the site kit run `node write.mjs` in the folder, now and after each change of `data.json`: it puts the words, title, description, language and preview into `index.html`. Schedule, map, diagram and form still need script. In the others write the title into `index.html` yourself.

**Colours and theme.** `"theme": "dark"` or `"auto"` in the site's data reaches the kits inside as well. `page.css` holds your colours as pairs for both themes.

**Newer kits.** From a checkout of the library run `python scripts/export_component.py --id kit-site,kit-forms --out ../my-page` with the kits of your recipe. Your files stay as they are, and a kit you changed is not overwritten without `--force`.

| Recipe | For | Kits |
|---|---|---|
| [`dashboard`](./dashboard/) | numbers that come as a CSV file: figures, charts, a filter, the rows. Put your file in place of `data.csv` and name its columns in `data.json`. What the file leaves open (a decimal sign, a day or a month first) is asked on the page | data, charts, dashboard |
| [`document-calendar`](./document-calendar/) | statements, invoices and permits that come again and again: what is late or due today, a table of senders and months, the days of a month, the next steps. Senders and their rules are in `data.json`, what has come is in `data.csv` | data, overlays, icons |
| [`project-page`](./project-page/) | where a project stands: figures, schedule, map, how something is decided, questions | site, schedule, map, diagram |
| [`public-site`](./public-site/) | a service, a product or a person, with a form to get in touch | site, forms |
| [`article`](./article/) | a long text: contents beside it, tables, code, notes at the foot | site |
| [`calculator`](./calculator/) | a price, a quantity or a duration from a few answers, shown line by line | forms |
| [`comparison`](./comparison/) | three to six offers against the same list, with a recommendation and its reasons | site |
| [`talk`](./talk/) | slides for a browser, for reading and as a PDF (`scripts/build_deck.py`) | deck |
| [`pictures`](./pictures/) | one message as PNG files for a link preview and for posts (`scripts/build_pictures.py`) | charts |
| [`report`](./report/) | a document for paper or as a PDF (`scripts/build_document_pdf.py`) | print |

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

For a report page in the look of the City Sustainability Scorecard start from [`components/kit/dashboard/examples/ferry-dashboard.html`](../components/kit/dashboard/examples/ferry-dashboard.html).

All people, places and numbers are made up. Original code and texts. Not reviewed by the owner; checked in Chromium, Firefox and WebKit ([what that covers](../components/kit/README.md#browsers)).
