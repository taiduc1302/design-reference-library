# Type kit

Inter as the default face, vendored, so that text and figures have the same width on every machine. The legacy tokens (`tokens/design-tokens.css`) load it; a page of your own links `type.css`.

```html
<link rel="stylesheet" href="components/kit/type/type.css">
<body class="kt"> <p class="kt-display kt-num">94.2 %</p> <p class="kt-small">Updated 14:05</p>
```

| Class | For |
|---|---|
| `kt` | the font family on a page or a region (`--kt-font` changes it) |
| `kt-num` | figures under each other or changing in place: every digit has one width; not for sentences, as a hyphen gets that width too |
| `kt-code` | codes and ids: tabular, with a slashed zero |
| `kt-display`, `kt-title`, `kt-heading`, `kt-body`, `kt-small`, `kt-label` | the steps of the scale; the two largest follow the window width |

- **Do not put it on a port.** The City items are drawn in Segoe UI, Peaches in Jost, the Assisted Report in Instrument Sans; their text boxes are measured for those faces.
- **Before you measure text or draw on a canvas**, wait: `await whenFontReady(document, { text: 'Łódź, Причал' })` (false: the font did not load, the fallback is in use). `text` is what you will measure or draw; without it only the letters A to Z are waited for.
- Weights 400 to 700, roman only: an italic is slanted by the browser. Latin 50 kB; the letters of Central European, Baltic, Romanian and Turkish names with currency signs 23 kB and Cyrillic 19 kB, each loaded only by a page that has such text. Other scripts, Vietnamese too, use the fallback faces.
- `measureText(text, { size, weight })` and `wrapText(text, max, …)` give widths without a browser, for SVG drawn as a string (weights 400 and 600). The table holds the letters of small text and no kerning, so a width is an estimate, nearly always a little too large: at 11 and 14 px by 0.5 % in the middle and 8 % for words like AVATAR, at 24 px by 5 and 14 %, at 40 px by 9 and 20 %. It can be up to 1.8 % too small, for words with a hyphen (300 texts with tabular figures in Chromium).
- `inter-static-{400,600,700}.woff2` are for the PDF tools of the print and deck kits; a page needs only `type.css`.
- `renderTypeSpecimen({ samples })` shows the scale with your own text; `examples/specimen.html` is one (in a checkout; an export holds its own example page).

**Source and licence.** Inter, `google/fonts@1179807583d55291a13604e30b6affd988d08bb4`, `ofl/inter/Inter[opsz,wght].ttf`, subset by `scripts/build_kit_type.py`. SIL Open Font License 1.1: keep [`OFL-Inter.txt`](./OFL-Inter.txt) with the font files; do not sell the fonts by themselves. The scale and the module are this library's own.
