# Recipes: whole pages to start from

Each folder is a small page made of the kits: `index.html`, `app.mjs` (which part goes where), `data.json` (everything the page says) and `page.css` (your colours). Open one here through a local web server, or take one with you:

```sh
python scripts/start_page.py --list
python scripts/start_page.py --recipe project-page --out ../my-page
```

The command copies the recipe's files (`dashboard` also has its `data.csv`, `review-queue` its pictures), exports the kits the page needs beside them (with licences and `NOTICE.md`), and tells you how to look at it. Then change `data.json`; a mistake in it, or a page opened without a web server, is named at the top of the page. Nothing of yours is overwritten; a second run into the same folder is refused.

**Before it goes public.** The page is drawn by script. A link preview, many search engines and readers without script see only what is in `index.html`. For the four recipes with the site kit run `node write.mjs` in the folder, now and after each change of `data.json`: it puts the words, title, description, language and preview into `index.html`. Schedule, map, diagram and form still need script. In the others write the title into `index.html` yourself.

**Colours and theme.** `"theme": "dark"` or `"auto"` in the site's data reaches the kits inside as well. `page.css` holds your colours as pairs for both themes.

**Newer kits.** From a checkout of the library run `python scripts/export_component.py --id kit-site,kit-forms --out ../my-page` with the kits of your recipe. Your files stay as they are, and a kit you changed is not overwritten without `--force`.

| Recipe | For | Kits |
|---|---|---|
| [`dashboard`](./dashboard/) | numbers that come as a CSV file: figures, charts, a filter, the rows. Put your file in place of `data.csv` and name its columns in `data.json`. What the file leaves open (a decimal sign, a day or a month first) is asked on the page | data, charts, dashboard |
| [`project-page`](./project-page/) | where a project stands: figures, schedule, map, how something is decided, questions | site, schedule, map, diagram |
| [`review-queue`](./review-queue/) | items that wait for a person's check: what matters most first, filters with their numbers, and the evidence of each item beside the list. The reader's marks stay in the browser | data, diagram, overlays |
| [`public-site`](./public-site/) | a service, a product or a person, with a form to get in touch | site, forms |
| [`article`](./article/) | a long text: contents beside it, tables, code, notes at the foot | site |
| [`calculator`](./calculator/) | a price, a quantity or a duration from a few answers, shown line by line | forms |
| [`comparison`](./comparison/) | three to six offers against the same list, with a recommendation and its reasons | site |
| [`talk`](./talk/) | slides for a browser, for reading and as a PDF (`scripts/build_deck.py`) | deck |
| [`pictures`](./pictures/) | one message as PNG files for a link preview and for posts (`scripts/build_pictures.py`) | charts |
| [`report`](./report/) | a document for paper or as a PDF (`scripts/build_document_pdf.py`) | print |

**Numbers on the dashboard.** `"decimals"` of a figure or a chart says how many decimals it prints. Without it a sum, a minimum and a maximum have as many as their column in the file, a mean and a rate (`"per"`) one more, at most two; where all numbers are below 0.1 the largest shows two digits, so that it does not read 0 (six decimals at most). The rows show up to six. Years, and whole numbers in a column that is called ID, Code, Order No. or the like, have no thousands sign, unless the page adds them up. A chart with more groups than it takes puts the rest, and a group that the file itself calls "Other", under "Other". A month is compared with the month before; values that the file lacks in either are counted beside the change.

**The review queue.** Its order is worked out, not written: an item that was measured on another version than the one in `"sources"`, one outside its tolerance, one with a value that is not known (`null`), one that agrees. `"groups"` holds these four with their names and reasons, and their order there is the order on the page; inside a group stands first what is needed first, then what is further apart. Every value is compared with the first one, and of several the one that is furthest away counts: `"tolerance": { "percent": 2 }` counts from the value beside it, `{ "amount": 0 }` is for counts, and texts (a steel grade) are the same or not. What is exactly on the limit is inside: the page counts in decimal steps, not in the fractions of the computer. Every number stands there with the decimals that it has in `data.json`, six at most (a very small one keeps two digits), and 15 digits in all: a computer keeps no more, so a number from 1,000,000,000,000,000 on is named as a mistake. An item without `"compare"` has nothing to be compared with. The `"source"` of a value is the `id` of one of the item's sources, or its place among them (1, 2, …) where two pages of one drawing stand there.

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
