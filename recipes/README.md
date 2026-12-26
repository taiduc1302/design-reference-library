# Recipes: whole pages to start from

Each folder is a small page made of the kits: `index.html`, `app.mjs` (which part goes where), `data.json` (everything the page says) and `page.css` (your colours). Open one here through a local web server, or take one with you:

```sh
python scripts/start_page.py --list
python scripts/start_page.py --recipe project-page --out ../my-page
```

The command copies these files (`dashboard` also has its `data.csv`), exports the kits the page needs beside them (with licences and `NOTICE.md`), and tells you how to look at it. Then change `data.json`: a wrong entry is named with its place. Nothing of yours is overwritten; a second run into the same folder is refused.

| Recipe | For | Kits |
|---|---|---|
| [`dashboard`](./dashboard/) | numbers that come as a CSV file: figures, charts, a filter, the rows. Put your file in place of `data.csv` and name its columns in `data.json` | data, charts, dashboard |
| [`project-page`](./project-page/) | where a project stands: figures, schedule, map, how something is decided, questions | site, schedule, map, diagram |
| [`public-site`](./public-site/) | a service, a product or a person, with a form to get in touch | site, forms |
| [`article`](./article/) | a long text: contents beside it, tables, code, notes at the foot | site |
| [`calculator`](./calculator/) | a price, a quantity or a duration from a few answers, shown line by line | forms |
| [`comparison`](./comparison/) | three to six offers against the same list, with a recommendation and its reasons | site |
| [`talk`](./talk/) | slides for a browser, for reading and as a PDF (`scripts/build_deck.py`) | deck |
| [`pictures`](./pictures/) | one message as PNG files for a link preview and for posts (`scripts/build_pictures.py`) | charts |
| [`report`](./report/) | a document for paper or as a PDF (`scripts/build_document_pdf.py`) | print |

For a report page in the look of the City Sustainability Scorecard start from [`components/kit/dashboard/examples/ferry-dashboard.html`](../components/kit/dashboard/examples/ferry-dashboard.html).

All people, places and numbers are made up. Original code and texts. Not reviewed by the owner; checked in Chromium only.
