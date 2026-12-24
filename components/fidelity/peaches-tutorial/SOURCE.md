# Peaches Tutorial Guide — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *The World of Peaches* by Gus Bavia — the four “How to read” guides (pages Overview, Production, Trade, Tabular View) |
| Repository / pin | [gusbavia/the-world-of-peaches](https://github.com/gusbavia/the-world-of-peaches) @ `0692068e53acf75550c0290824f0fc0aa6090a8a` (HEAD and clean tree verified) |
| Measures | `dax/Page-1---Tutorial-Guide.dax`, `dax/Page-2---Tutorial-Guide.dax`, `dax/Page-3---Tutorial-Guide.dax`, `dax/Page-4---Tutorial-Guide.dax` (fragments also in `html-components/Page-{1..4}---Tutorial-Guide.html` and `html-components/css/`) |
| How the guide is shown | `src/Report/sections/00{1..4}_*/visualContainers/*/config.json` (guide = hidden `htmlContent` visual; “How to Read” image visual with bookmark link; “Close Icon” image visual), `src/Report/bookmarks/{Tutorial 1..4, Close 1..4}/`, theme `src/StaticResources/RegisteredResources/Peach.Themee8249776197099797.json` → `visualStyles.image` presets “How to Read” and “Close Icon”, press-state measures `dax/Page-0---0031---How-to-Read-Hover.dax`, `dax/Page-0---0041---Close-Icon-Hover-SVG.dax`; geometry in `catalog/visual-fidelity/report-layouts/peaches.json` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`LICENSE-the-world-of-peaches.txt`](./LICENSE-the-world-of-peaches.txt) (byte-identical to upstream `LICENSE`) |
| Reference sizes | guide visual 1011.72 × 598.52 (p1), 1010 × 598 (p2), 1011 × 598 (p3), 978.82 × 550 (p4); close icon 22 × 21 / 21.11² / 21.28 × 20.39 / 21.11²; trigger 217.85 × 183.69 |
| External assets | Page 4 requests Google Fonts (Cormorant Garamond 700, Jost 300–600) → replaced by the vendored OFL files in `components/fidelity/fonts/`. No images; the button art is the author's SVG code (theme JSON, MIT), copied byte-for-byte and checked against the source. |
| Original preview | None: no author screenshot shows a guide (`docs/screenshots/` has overview, production, trade only). Paired evidence uses the DAX reconstruction. |

## What was ported

- **Pages 1–3 (`variant: 'panel'`)** — a 55 % white overlay with `backdrop-filter: blur(6px)` over the page and a 340 px white side panel: badge (info icon, “HOW TO READ”, 9 px, 0.25 em tracking), 24 px serif title, 11 px subtitle, a scrolling list of numbered items (14 px serif number at 30 % accent, 13 px heading with a 13 px icon at 55 % opacity, 11 px description at line-height 1.6, 10 px italic tip), page 3's italic note, 3 px scrollbar, item hover (6 % accent background, `translateX(4px)`, accent heading and number, 0.25 s / 0.2 s). Every declaration of the `<style>` block is kept with its value; copy and icon geometry are verbatim (`guides.mjs`).
- **Page 4 (`variant: 'card'`)** — the white 16 px-radius card on `#F5F5F4`: pill badge with book icon, 22 px Cormorant title, five sections (12 px icons, 11 px uppercase accent titles), item marks (24 px tiles in four tones from the inline styles), inline pills and coloured runs, the RAG legend, dividers, the warm “Pro tip” box, thin `#EDEBE8` scrollbar. The measure's colour VARs are exported as `CARD_PALETTE` under their DAX names.
- **Report behaviour** — the “How to Read” image button (theme preset art: default `#3D2F28`, hover `#4A3830`, press = measure 003.1) applies bookmark *Tutorial N*, which shows the guide visual and the “Close Icon” image visual (theme default/hover art, press = measure 004.1); the close icon applies *Close N*, which hides both. The close icon sits where the report puts it (from the right edge of the guide visual for pages 1–3, from the left of the card for page 4). The guide appears and disappears without animation, as bookmarks do.

`computeTutorialModel` resolves a source guide (or validates a custom one) and derives the close-icon box from the report geometry; `renderTutorialGuide` returns the guide layer as an HTML string (all text escaped, icons only from the source registry); `renderHowToReadButton` the trigger; `mountTutorialGuide(host, guide, options)` adds behaviour.

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | `.tg-*` / page 4 classes and inline styles → scoped `wpt-*` classes with root resets; semantic `section[role=dialog]`, `header`, `h2`/`h3`/`h4`, `ol`/`li`, `p` | Reusable, CSP-friendly (no inline styles), robust in hosts; identical pixels (hostile-CSS state 0.00 %) |
| D2 | No | `100vh` → 100 % of the host area; the panel is `min(340px, 100%)` wide | The measure fills its visual; hosts narrower than 340 px (phones) keep the panel inside the screen |
| D3 | No | Dialog semantics: `role="dialog"`, `aria-modal`, labelled by the title, described by the subtitle; on open focus moves to the close button, Tab cycles inside, Esc closes, focus returns to the trigger; the covered host content is `inert` while open; the trigger has `aria-expanded`/`aria-controls`/`aria-haspopup` | The report's image buttons and HTML visual are not keyboard-operable dialogs |
| D4 | No | The trigger toggles (a second activation closes); its hit area is the visible button (the report's image visual is clickable over its whole 218 × 184 box) | Disclosure-button convention |
| D5 | No | Overlay click does nothing by default (as in the report); `closeOnOverlay: true` opts in | Faithful default |
| D6 | No | The scrolling list becomes focusable (`tabindex=0`, `role=region`, labelled, inset focus outline) only while it overflows | Keyboard scrolling |
| D7 | No | Reduced motion: no hover translate, no transitions, no smooth scrolling. Forced colours: dialog border, `CanvasText` icons, bordered pills/marks/buttons, RAG dots keep their colours | Accessibility |
| D8 | No | Text is selectable (the visual's container sets `user-select: none`) | No visual effect |
| D9 | No | Fonts default to what the report renders (N2); `--wpt-sans` / `--wpt-serif` select the declared Jost / Cormorant (load `components/fidelity/fonts/fonts.css`) | Reproduces the published look; declared faces available on request |
| D10 | No | Titles get a `max-width` that ends at the close icon (no effect on the four source titles); custom guides place the close icon top-right and reserve 29 px | Long titles never run under the close icon |
| D11 | No | Custom guides: `{variant:'panel', title, subtitle?, items:[{icon, title, description, tip?}], note?}` or `{variant:'card', title, subtitle?, sections:[…], tip?}`; icons by name from the source set; invalid input throws | Parameterised, no caller markup |

## Source observations

- **N1 — the HTML Content container.** The visual (`htmlContent443BE3AD55E043BF878BED274D3A6855` 1.6.0.0, package in `src/CustomVisuals/`) renders the measure in an iframe whose `#htmlViewer` gets the default content formatting inline (`'Segoe UI', wf_segoe-ui_normal, helvetica, arial, sans-serif`, colour `#000`, left) under W3.CSS 4.10 (`line-height: 1.5`). This port and its QA use 16 px (the value measured on the City report); the package code's default is `11pt` (`contentFormatting.font.size: 11`) — **open question**. Only the header line boxes depend on it: rendering the source at 11 pt instead of 16 px changes 1.91 % (p1) / 2.35 % (p4) of pixels (measured). Consequence kept: page 4's text inherits the container font (Segoe UI on Windows), not the `body{font-family:'Jost'…}` of the measure; only the title uses a loaded face.
- **N2 — fonts on pages 1–3.** The measures name Jost and Cormorant Garamond but load neither, so the report shows the fallbacks (Arial/Helvetica Neue, Georgia). Corroborated by the report geometry: the hand-placed close icons sit 26.75 / 21.75 / 25.5 px after the titles when they are set in Georgia, but 67.3 / 70.2 / 59.7 px with Cormorant; on page 4, which loads Cormorant, the gap is 21.4 px (title widths measured in Chromium on Windows; inference ASSUMED).
- **N3 — “region''s”.** Page 3 writes `Each region''s contribution`; DAX string literals do not escape `'`, so the report shows two apostrophes (also in the TMDL). Kept verbatim; a caller can supply corrected copy as a custom guide.
- **N4 — bookmarks.** *Tutorial 2* applies only to the close icon, *Tutorial 3*, *Tutorial 4* and *Close 3* only to the trigger (“selected visuals” bookmarks, `options.targetVisualNames`). By Power BI's bookmark semantics, the guides of pages 2–4 would then not appear (page 2 would show only the close icon). Analysis of the JSON, not observed in Power BI (NOT_RUN). The port implements page 1's working behaviour for all four guides.
- **N5 — blur through the visual's iframe.** Measured in Chromium 151: `backdrop-filter` inside an iframe blurs the embedding page also for sandboxed and cross-site iframes, so the overlay blur is kept as declared.
- **N6** — Page 4 declares `_Muted` but never uses it; it loads Jost 300–600 but no element renders in Jost (N1). `.tg-item` declares `padding-bottom:18px` and then `padding:10px 12px` (the latter wins; kept).
- **N7 — contrast (computed, WCAG):** subtitle `rgba(61,47,40,.45)` 2.54:1, page 3 note 2.25:1, item numbers 1.43:1 (decorative), badge / section titles `#C96A3A` 3.75:1, tips `#B85C30` 4.55:1, descriptions `#5C4A42` 8.36:1; page 4: text `#6B5D52` 6.34:1, “Watch” `#E6A23C` 2.19:1, tip 5.89:1, white on accent pill 3.75:1, close icon strokes `#8C7B6B` 4.07:1. Below AA for small text: subtitle, note, badge, Watch — kept (source palette).

## Evidence (2026-12-10, Chromium 151.0.7922.34 via Playwright, Windows 11)

`python scripts/qa_fidelity_misc_templates.py --peaches <checkout> --city <checkout> --evidence` → [`docs/evidence/vf-04-misc/`](../../../docs/evidence/vf-04-misc/) (`tutorial--*.png`, `report.json`). Reconstruction: each measure's `RETURN` string evaluated by `scripts/dax_eval.py`, placed in an iframe document with the visual's own stylesheet (read from the checkout's `.pbiviz.json`, not copied) and the container formatting of N1, over a synthetic page; the close-icon image visual overlaid at its report offset with the theme art (`object-fit: contain` for “Fit”, hover state emulated). One substitution: page 4's Google Fonts `<link>` → vendored `fonts.css`. Viewports are the visual sizes rounded to whole px, DPR 2 (statistics on the full captures; the committed comparison sheets are downscaled to 50 %).

| State | Pixels differing |
|---|---|
| Each guide (4), each guide scrolled to the end (4), item hover on pages 1–3 (3), close-icon hover (p1, p4) | 0.00 % |
| Host page with hostile CSS (p1, p4) | 0.00 % |
| Declared fonts (p3, both sides with Jost/Cormorant available) | 0.00 % |
| Trigger default and hover vs the theme art in a 218 × 184 “Fit” image box | 0.00 % |
| Keyboard focus on the close icon | 0.03 % — the added focus outline only (differences confined to the 30 × 29 px box around the icon) |

Demo (`demo.html`) at 1440/1024/768/390/320 px × reduced motion: no horizontal overflow, dialog inside its area, no external requests or console errors; keyboard open from the trigger, focus on the close icon with a visible outline, Tab stays in the dialog, covered content inert, Esc closes and returns focus, close icon closes, no hover movement and no transitions under reduced motion, dialog border under forced colours.

**NOT_RUN:** owner visual verdict; Power BI rendering (container font size N1, bookmark behaviour N4, image-visual scaling); Firefox/Safari; screen readers; touch devices (only Chromium emulation of clicks); macOS/Linux fonts.

## Use

```html
<link rel="stylesheet" href="/components/fidelity/fonts/fonts.css"><!-- page 4 title (Cormorant) -->
<link rel="stylesheet" href="/components/fidelity/peaches-tutorial/peaches-tutorial.css">
<nav><div id="how-to"></div></nav>
<main id="page-area"><!-- the visuals the guide explains --></main>
<script type="module">
  import { mountTutorialGuide } from '/components/fidelity/peaches-tutorial/peaches-tutorial.mjs';
  const guide = mountTutorialGuide(document.querySelector('#page-area'), 'overview', { triggerHost: document.querySelector('#how-to') });
  // or { trigger: existingButton }; guide.open(), guide.close(), guide.update('trade'), guide.destroy()
</script>
```

Use it to explain the visuals of one page next to the page; keep it to a handful of items. Do not use it for multi-step product tours (no step sequencing) or for content users must act on. Keep the MIT notice with any copy.
