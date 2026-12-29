# Site kit

A public page from plain JSON: for a product, a service, a project or a person. The output is a string of plain HTML that works without script.

Take it with you, together with the typeface, its font files and the licences:

```sh
python scripts/export_component.py --id kit-site --out my-site
```

Save this as `my-site/make.mjs` and run `node make.mjs` there; `index.html` is the finished page.

```js
import { writeFileSync } from 'node:fs';
import { renderSiteFile } from './design-reference-library/components/kit/site/index.mjs';

const kit = 'design-reference-library/components/kit';
writeFileSync('index.html', renderSiteFile({
  name: 'Harbourline', description: 'Two ferry lines between five quays.', address: 'https://example.com/', preview: 'https://example.com/preview.png',
  nav: [{ label: 'Lines', href: '#lines' }],
  hero: { title: 'Across the bay in 25 minutes', text: 'Two lines, five quays, every day.', actions: [{ label: 'See the lines', href: '#lines' }] },
  sections: [{ type: 'list', id: 'lines', title: 'Lines', items: [{ title: 'Line 1', text: 'North Quay to Lighthouse' }] }],
}, { styles: [`${kit}/type/type.css`, `${kit}/site/kit-site.css`] }));
```

To start from a whole page with a form, a map or a schedule, take one of the pages in `recipes/` of the library. For a file of your own, `fillSiteFile(html, site)` puts the page, its title, description, language and preview into it and leaves the rest. Further options of `renderSiteFile`: `scripts` (module addresses) and `css` (rules of your own, see below).

`renderSite(site)` gives the page's inside only, for a page of your own with `../type/type.css` and `kit-site.css`. Two examples: `EXAMPLE_FERRY`, a service, and `EXAMPLE_ARTICLE`, a long text with contents, a table, code and notes.

| Section | Members | For |
|---|---|---|
| `text` | `body`: a text or a list of texts and [blocks of the print kit](../print/README.md): `heading`, `list`, `steps`, `table`, `figure` (a picture), `note`, `quote`, `code` | everything that is read, an article too |
| `figures` | `items: [{ value, label, note }]` | two to four numbers that matter |
| `rows` | `items: [{ title, text, picture, link }]` | things worth a picture, one under the other |
| `list` | `items: [{ title, text, link }]` | short things of equal weight |
| `steps` | `items: [{ title, text }]` | a real order; the kit writes the numbers |
| `quote` | `quote`, `by` | what somebody really said |
| `pictures` | `items: [picture]`, `ratio` (`4/3`, `1/1`, `16/9` …) for an even grid, which crops what has another shape; `enlarge: true` | a portfolio, a series. Without `ratio` every picture is whole, in rows of one height. An item can be a film: `{ video, title, width, height, poster, captions, caption }` |
| `compare` | `columns`, `rows`; `true` and `false` become Yes and No; `{ value, best: true }` marks the best of a row, `pick` names the column you recommend | a choice between two to six things |
| `contents` | none | links to every section that has a title (`#part-2` is the second section, if it has no `id`); on a wide screen beside the text when only `text` and `notes` follow |
| `notes` | `items` | footnotes: `[^2]` in a text, not in a title or a label, leads to the second one, and back |
| `questions` | `items: [{ question, answer }]` | |
| `place` | `place`: an id | an empty place for a chart, a map or a form of the other kits |
| `call` | `actions` | the one thing to do at the end |

Every section takes `id`, `title`, `text` and `tone` (`plain`, `tint`, `strong`). A picture is `{ src, alt, width, height, caption, href }`; the size keeps the page still while it loads. The hero takes `meta` (who, when) and `picture`, beside the words or with `wide: true` below them. Texts take `**bold**` and `[words](https://…)`. The rest: `theme` (`light`, `dark`, `auto`), `lang`, `logo`, `home`, `footer: { text, links }`, and `labels` for the words of the kit, so that no English is left on a page in another language: `skip`, `nav`, `footer`, `yes`, `no`, `best`, `pick`, `contents`, `notes`, `note`, `back`, `table`.

Pictures with `enlarge` are links to their file. `enlargePictures(document.body)` in a script of the page opens them in a dialog instead, with the arrow keys or a swipe to go on; its `labels` are `dialog`, `close`, `before`, `after` and `count`. A picture that is embedded as `data:` has no file to open and is refused there.

An address is `https:`, `http:`, `mailto:`, `tel:`, a path or the `#id` of a section, in a text as everywhere else. A link to `#something` that is on no section is refused, and so are script addresses, `example.com` without its `https://`, and pictures without a size or an `alt`.

## Write it so

- The title says what the reader gets, in the reader's words: "Across the bay in 25 minutes", not "Reimagining mobility".
- One main action, the same at the top and at the end.
- Take three to six kinds of sections in the order of the reader's questions. No page needs all of them.
- Numbers with their time and source. A quote only from a person who said it and agreed.
- `strong` once on a page.
- Choose your own colours and typeface; a page in the default look says nobody chose it.

## Your colours

One rule after the kit's stylesheet, or in `css`. A pair is for the light and the dark theme, a single colour for both:

```css
.ku {
  --ku-accent: light-dark(#9A3412, #F6B594); /* the main button, and the text on it: */
  --ku-on-accent: light-dark(#FFFFFF, #10192B);
  --ku-link: light-dark(#9A3412, #F6B594);
  --ku-strong: light-dark(#4A1D0B, #6B2D13); /* the ground of the tone `strong`, and its text: */
  --ku-on-strong: #F4F7FB;
  --ku-font: 'Your typeface', sans-serif;
}
```

The kit does not check them: text needs a contrast of 4.5 against its ground, so a light accent such as yellow needs a dark `--ku-on-accent`. The others are `--ku-ground`, `--ku-tint`, `--ku-text`, `--ku-muted`, `--ku-line`, `--ku-wide` and `--ku-radius`. Kits inside a `place` have properties and a `theme` of their own.

**Limits.** 20 sections, 7 links in the head. No forms (forms kit), no carousel, no cookie banner, no blog. A `place` is empty without script. The colours need a browser of 2024 or later (`light-dark()`).

**Source and status.** Original code and pictures; it replaces the old starter in `patterns/website`. Not reviewed by the owner; checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
