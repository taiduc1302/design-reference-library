# Print kit

Documents that are read on paper or as a PDF: a letter, a report with contents and numbered sections, a one-pager for a decision. Input is JSON, output is one `<article>` that looks like a sheet on the screen and becomes pages when printed.

```sh
python scripts/build_document_pdf.py --example report --out report.pdf --footer "Winter season 2026/27"
python scripts/build_document_pdf.py --input letter.json --out letter.pdf
```

The PDF has a text layer, tags, bookmarks from the headings, a title and page numbers. `--out report.html` gives one HTML file with the fonts and pictures inside. For both the command fails when a picture is missing, when something is wider than the page, when a figure or a table row is taller than it, or when a one-pager needs a second page.

In a page of your own link `../type/type.css` and `kit-print.css` and insert `renderDocument(input)`. For page numbers and a footer line in the browser's print dialog use `renderStandalone(article, { title, lang?, footer?, pageNumbers?, styles })`.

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
| `figure` | `{ html }` (trusted markup, for example a chart of the chart kit with `style: 'plain'`, whose default is the look of a dashboard: the command adds that kit's stylesheet, a page of your own links it) or `{ src, alt }`, and `caption?` |
| `photos` | `{ columns?: 2 (3 on a wide sheet, at most 4), ratio?: "4/3", items: [{ src, alt, caption? }] }`: pictures side by side, each shown whole in a frame of one shape |
| `note`, `quote` (with `by?`), `code` | text |
| `pageBreak` | `true` |
| `html` | trusted markup |

Texts are escaped. `**bold**` and `[words](https://…)` work in every text of a block. Wrong input is refused with the path of the field.

## On paper

- The heading row of a table is repeated on every page; a row, a figure and a note that fit on a page are never cut in two; a heading stays with what follows it. A picture is made at most as high as leaves room for its caption and a heading (200 mm on A4, 120 mm on A4 landscape).
- `size` is the paper size of the browser's print dialog too.
- The contents list has links but no page numbers: browsers cannot give them yet.
- Everything is black on white with one blue for links, and no meaning rests on colour.

**Source and status.** Original code. Not reviewed by the owner; the page is checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library), the PDF with Chromium only, not against PDF/UA.
