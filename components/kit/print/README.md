# Print kit

Documents that are read on paper or as a PDF: a letter, a report with contents and numbered sections, a one-pager for a decision. Input is JSON, output is one `<article>` that looks like a sheet on the screen and becomes pages when printed.

```sh
python scripts/build_document_pdf.py --example report --out report.pdf --footer "Winter season 2026/27"
python scripts/build_document_pdf.py --input letter.json --out letter.pdf
python scripts/build_document_pdf.py --input data.json --css page.css --out report.pdf
```

`--css` takes your stylesheet with the `--look-…` colours and typeface; without it the PDF has those of the kit. The files that it names (typefaces, pictures, other stylesheets in `@import`) are looked up from where it lies, as in a browser, and put into the file; one that is not there or stands on the web makes the command fail. Take a typeface with a file for each weight: of a variable one Chromium puts drawings of the letters into a PDF, which can still be copied but take more room.

The PDF has a text layer, tags, bookmarks from the headings, a title and page numbers. `--out report.html` gives one HTML file with the fonts and pictures inside. For both the command fails when a picture or a typeface is missing, when something is wider than the page, when a figure or a table row is taller than it, or when a one-pager needs a second page.

In a page of your own link `../type/type.css` and `kit-print.css` and insert `renderDocument(input)`. For page numbers and a footer line in the browser's print dialog use `renderStandalone(article, { title, lang?, footer?, pageNumbers?, styles })`. They stand outside the sheet and take `--look-font` and `--look-muted` from `:root`.

## Input

| `kind` | Fields |
|---|---|
| `letter` | `from { name, lines }`, `to { name?, lines }`, `date`, `subject`, `greeting`, `body`, `closing`, `signature { name, role? }`, `enclosures?` |
| `report` | `title`, `subtitle?`, `meta?` (texts), `summary?`, `contents?`, `numbered?`, `sections [{ title, body, newPage? }]` |
| `one-pager` | `title`, `lead?`, `figures? [{ label, value, note? }]`, `columns [{ title, body }]`, `footer?` |

All three take `size`: `"A4"` (default), `"Letter"`, `"A3"` or `"Tabloid"` (11 × 17 in); a report and a one-pager also `landscape: true`. Dates and numbers are texts: write them as they should be read.

`body` and `summary` are lists of blocks. A text is a paragraph. An object has exactly one of:

| Block | Value |
|---|---|
| `heading` | text |
| `list`, `steps` | texts, with bullets or numbers |
| `table` | `{ caption?, columns: ["Quay", { label, align: "right" }], rows, total? }`; the first cell of a row is its heading |
| `figure` | `{ html }` (trusted markup, for example a chart of the chart kit with `style: 'plain'`, whose default is the look of a dashboard, or a schedule: see below) or `{ src, alt }`, and `caption?` |
| `photos` | `{ columns?: 2 (3 on a wide sheet, at most 4), ratio?: "4/3", items: [{ src, alt, caption? }] }`: pictures side by side, each shown whole in a frame of one shape |
| `note`, `quote` (with `by?`), `code` | text |
| `pageBreak` | `true` |
| `html` | trusted markup |

**A chart, a schedule, a diagram or a map** is drawn as a string first and stands in `html`. The command adds the stylesheets of these four kits; a page of your own links them after `kit-print.css` (that of the chart kit before it). Markup of another kit comes without its styles. Take `theme: 'light'`, as paper is white.

```js
import { writeFileSync } from 'node:fs';
import { renderSchedule } from './components/kit/schedule/index.mjs';

const plan = { title: 'North Quay berth renewal', tasks: [{ id: 'setup', name: 'Site set-up', start: '2027-03-01', days: 5 }, { name: 'Dredging', after: 'setup', days: 8 }] };
writeFileSync('report.json', JSON.stringify({ kind: 'report', title: 'Winter works', sections: [{ title: 'The plan', body: [{ figure: { html: renderSchedule(plan), caption: 'Working days' } }] }] }));
// then: python scripts/build_document_pdf.py --input report.json --out report.pdf
```

A chart that is given as a string keeps the width it was drawn for. On a phone it is not made so small that its words are lost: it scrolls sideways in its box.

Texts are escaped. `**bold**` and `[words](https://…)` work in every text of a block. Wrong input is refused with the path of the field.

## On paper

- The heading row of a table is repeated on every page; a row, a figure and a note that fit on a page are never cut in two; a heading stays with what follows it. A picture is made at most as high as leaves room for its caption and a heading (200 mm on A4, 120 mm on A4 landscape).
- `size` is the paper size of the browser's print dialog too.
- The contents list has links but no page numbers: browsers cannot give them yet.
- Everything is black on white with one blue for links, and no meaning rests on colour.

**Source and status.** Original code. Not reviewed by the owner; the page is checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library), the PDF with Chromium only, not against PDF/UA.
