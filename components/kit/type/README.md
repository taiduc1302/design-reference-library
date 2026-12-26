# Type kit

Inter as the default face, vendored, so that text and figures have the same width on every machine. The legacy tokens (`tokens/design-tokens.css`) load it; a page of your own links `type.css`.

```html
<link rel="stylesheet" href="components/kit/type/type.css">
<body class="kt"> <p class="kt-display kt-num">94.2 %</p> <p class="kt-small">Updated 14:05</p>
```

| Class | For |
|---|---|
| `kt` | the font family on a page or a region (`--kt-font` changes it) |
| `kt-num` | figures under each other or changing in place: every digit has one width |
| `kt-code` | codes and ids: tabular, with a slashed zero |
| `kt-display`, `kt-title`, `kt-heading`, `kt-body`, `kt-small`, `kt-label` | the steps of the scale; the two largest follow the window width |

- **Do not put it on a port.** The City items are drawn in Segoe UI, Peaches in Jost, the Assisted Report in Instrument Sans; their text boxes are measured for those faces.
- **Before you measure text or draw on a canvas**, wait: `await whenFontReady()` (false: the font did not load, the fallback is in use).
- Weights 400 to 700, roman only: an italic is slanted by the browser. Latin 50 kB; Cyrillic 19 kB, loaded only by a page that has Cyrillic text. Other scripts use the fallback faces.
- `measureText(text, { size, weight })` and `wrapText(text, max, …)` give widths without a browser, for SVG drawn as a string (weights 400 and 600, optical size 14).
- `inter-static-{400,600,700}.woff2` are for the PDF tools of the print and deck kits; a page needs only `type.css`.
- `renderTypeSpecimen({ samples })` shows the scale with your own text; `examples/specimen.html` is one (in a checkout; an export holds its own example page).

**Source and licence.** Inter, `google/fonts@1179807583d55291a13604e30b6affd988d08bb4`, `ofl/inter/Inter[opsz,wght].ttf`, subset by `scripts/build_kit_type.py`. SIL Open Font License 1.1: keep [`OFL-Inter.txt`](./OFL-Inter.txt) with the font files; do not sell the fonts by themselves. The scale and the module are this library's own.
