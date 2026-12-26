# Site kit

A public page from plain JSON: for a product, a service, a project or a person. The output is a string of plain HTML that works without script.

```js
import { writeFileSync } from 'node:fs';
import { renderSiteFile } from './index.mjs';

writeFileSync('index.html', renderSiteFile({
  name: 'Harbourline', description: 'Two ferry lines between five quays.', address: 'https://example.com/', preview: 'https://example.com/preview.png',
  nav: [{ label: 'Lines', href: '#lines' }],
  hero: { title: 'Across the bay in 25 minutes', text: 'Two lines, five quays, every day.', actions: [{ label: 'See the lines', href: '#lines' }] },
  sections: [{ type: 'list', id: 'lines', title: 'Lines', items: [{ title: 'Line 1', text: 'North Quay to Lighthouse' }] }],
}, { styles: ['type.css', 'kit-site.css'] }));
```

`renderSite(site)` gives the page's inside only, for a page of your own with `../type/type.css` and `kit-site.css`. Two examples: `EXAMPLE_FERRY`, a service, and `EXAMPLE_ARTICLE`, a long text with contents, a table, code and notes.

| Section | Members | For |
|---|---|---|
| `text` | `body`: a text or a list of texts and [blocks of the print kit](../print/README.md): `heading`, `list`, `steps`, `table`, `figure` (a picture), `note`, `quote`, `code` | everything that is read, an article too |
| `figures` | `items: [{ value, label, note }]` | two to four numbers that matter |
| `rows` | `items: [{ title, text, picture, link }]` | things worth a picture, one under the other |
| `list` | `items: [{ title, text, link }]` | short things of equal weight |
| `steps` | `items: [{ title, text }]` | a real order; the kit writes the numbers |
| `quote` | `quote`, `by` | what somebody really said |
| `pictures` | `items: [picture]`, `ratio` (`4/3`, `1/1`, `16/9` …) for an even grid, `enlarge: true` | a portfolio, a series. An item can be a film: `{ video, title, width, height, poster, captions, caption }` |
| `compare` | `columns`, `rows`; `true` and `false` become Yes and No; `{ value, best: true }` marks the best of a row, `pick` names the column you recommend | a choice between two to six things |
| `contents` | none | links to every section that has a title; on a wide screen beside the text when only text follows |
| `notes` | `items` | footnotes: `[^2]` in a text leads to the second one, and back |
| `questions` | `items: [{ question, answer }]` | |
| `place` | `place`: an id | an empty place for a chart, a map or a form of the other kits |
| `call` | `actions` | the one thing to do at the end |

Every section takes `id`, `title`, `text` and `tone` (`plain`, `tint`, `strong`). A picture is `{ src, alt, width, height, caption, href }`; the size keeps the page still while it loads. The hero takes `meta` (who, when) and `picture`, beside the words or with `wide: true` below them. Texts take `**bold**` and `[words](https://…)`. The rest: `theme`, `labels`, `lang`, `logo`, `home`, `footer: { text, links }`.

Pictures with `enlarge` are links to their file. `enlargePictures(document.body)` in a script of the page opens them in a dialog instead, with the arrow keys to go on.

A link to `#something` that is on no section is refused, and so are script addresses and pictures without a size or an `alt`.

## Write it so

- The title says what the reader gets, in the reader's words: "Across the bay in 25 minutes", not "Reimagining mobility".
- One main action, the same at the top and at the end.
- Take three to six kinds of sections in the order of the reader's questions. No page needs all of them.
- Numbers with their time and source. A quote only from a person who said it and agreed.
- `strong` once on a page.
- Change `--ku-accent`, `--ku-link`, `--ku-strong` and `--ku-font` to your own; a page in the default look says nobody chose it.

**Limits.** 20 sections, 7 links in the head. No forms (forms kit), no carousel, no cookie banner, no blog.

**Source and status.** Original code and pictures; it replaces the old starter in `patterns/website`. Not reviewed by the owner; checked in Chromium only.
