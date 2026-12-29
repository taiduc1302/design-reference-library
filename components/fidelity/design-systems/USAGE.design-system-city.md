# City tokens (`city.css`) — how to use them

69 custom properties named `--city-*`: the colours, radii, shadows, font and type sizes of the City Sustainability Scorecard report, with one opt-in contrast variant. The file holds tokens only; it styles no element. What the look is and how each token is meant to be used is described in [DESIGN-city.md](./DESIGN-city.md) (generated from the same catalogue); where each value was found is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it when you build your own markup in the look of the City report: a light grey canvas, white cards with large radii, one blue accent, and a dark navy navigation column. Typical cases are a scorecard, a ranking, or a report page on a fixed canvas.

Do not use it when
- you want to restyle the City ports of this library (`city-peak-card`, `city-radar`, the report pages and the others): they do not read `--city-*`. Each has its own properties or literal colours, listed in its own usage page;
- you need a dark mode: there is none. "Dark navigation" is one dark column beside light content, not a second theme;
- you need a categorical chart palette: the six chart colours are roles (accent, better, worse, warning, benchmark, inactive);
- you need body text for reading: the largest text size below the headings is 13 px.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/design-systems/city.css` | The tokens, declared on `:root`, and the opt-in contrast class. No other file is needed. |
| `components/fidelity/design-systems/tokens.mjs` | Optional. The same tokens as data (value, role, status, source lines, computed contrast) for a script that draws swatches or checks colours. |
| `components/fidelity/design-systems/DESIGN-city.md` | Optional. The look in plain text, to give to a person or an AI agent together with the stylesheet. |
| `components/fidelity/design-systems/shadcn-city.css`, `tailwind-city.css` | Optional. The tokens under the role names of shadcn/ui (background, primary, muted-foreground …) and as a Tailwind v4 `@theme` block, for a project that already uses those names. Table with contrast: `docs/TOKEN_NAME_MAPPING.md` in the library. |

No font file: the stack starts with Segoe UI, a system font that is not shipped, and falls back to `system-ui`. Keep [`LICENSE-city-sustainability-scorecard.txt`](./LICENSE-city-sustainability-scorecard.txt) with the copy. This command copies all of it into another project:

```
python scripts/export_component.py --id design-system-city --out <folder>
```

The page below is [`usage-example-city.html`](./usage-example-city.html). It loads `city.css` and nothing else; every colour, radius and size in its own style block is a `var(--city-…)`.

<!-- usage:begin example usage-example-city.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City tokens - usage example (fictional data)</title>
<link rel="stylesheet" href="./city.css">
<style>
  /* Everything below reads --city-* only: no colour, radius or size is typed twice. */
  body { margin: 0; background: var(--city-frame); font-family: var(--city-font); color: var(--city-text-primary); }
  .ex { display: flex; flex-wrap: wrap; max-width: 720px; margin: 16px auto; background: var(--city-canvas); border-radius: var(--city-radius-page); overflow: hidden; }
  .ex-nav { flex: 1 1 150px; padding: 20px 16px; background: var(--city-nav-bg); color: var(--city-nav-text); }
  .ex-nav p { margin: 0 0 12px; font-size: var(--city-text-sm); color: var(--city-nav-text-label); text-transform: uppercase; letter-spacing: 0.08em; }
  .ex-nav a { display: block; padding: 8px 10px; border-radius: var(--city-radius-md); font-size: var(--city-text-lg); color: var(--city-nav-text-secondary); text-decoration: none; }
  .ex-nav a[aria-current] { background: var(--city-nav-bg-raised); color: var(--city-nav-text); }
  .ex-nav a:focus-visible { outline: 2px solid var(--city-nav-focus); outline-offset: 2px; }
  .ex-main { flex: 4 1 320px; padding: 20px; }
  .ex-main h1 { margin: 0; font-size: var(--city-text-2xl); font-weight: 600; color: var(--city-heading); }
  .ex-context { margin: 2px 0 16px; font-size: var(--city-text-md); color: var(--city-text-context); }
  .ex-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
  .ex-card { padding: 14px 16px; background: var(--city-surface); border: 2px solid var(--city-border-card); border-radius: var(--city-radius-card); }
  .ex-label { margin: 0; font-size: var(--city-text-md); color: var(--city-text-secondary); }
  .ex-value { margin: 2px 0 8px; font-size: var(--city-text-3xl); font-weight: 700; }
  .ex-rule { margin: 0 0 8px; border: 0; border-top: 1px solid var(--city-divider); }
  .ex-up { color: var(--city-positive); } .ex-down { color: var(--city-negative); }
  .ex-note { margin: 0; font-size: var(--city-text-base); color: var(--city-text-muted); }
  .ex-link { color: var(--city-accent); font-size: var(--city-text-lg); }
  .ex-link:focus-visible { outline: 2px solid var(--city-focus); outline-offset: 2px; border-radius: var(--city-radius-xs); }
</style>
</head>
<body>
<!-- Fictional: on-time sailings of the Harbourline Ferry Network, week 23. -->
<div class="ex">
  <nav class="ex-nav" aria-label="Pages">
    <p>Harbourline</p>
    <a href="#summary" aria-current="page">Summary</a>
    <a href="#routes">Routes</a>
  </nav>
  <main class="ex-main" id="summary">
    <h1>Punctuality</h1>
    <p class="ex-context">Port Maren · week 23</p>
    <div class="ex-cards">
      <section class="ex-card">
        <p class="ex-label">On-time sailings</p>
        <p class="ex-value">91.4%</p>
        <hr class="ex-rule">
        <p class="ex-note"><span class="ex-up">+1.8</span> vs week 22</p>
      </section>
      <section class="ex-card">
        <p class="ex-label">Cancelled</p>
        <p class="ex-value">7</p>
        <hr class="ex-rule">
        <p class="ex-note"><span class="ex-down">+3</span> vs week 22</p>
      </section>
      <!-- Opt-in contrast variant: the same markup, muted and status text darkened to WCAG AA. -->
      <section class="ex-card city-contrast-aa">
        <p class="ex-label">Average delay</p>
        <p class="ex-value">4.2 min</p>
        <hr class="ex-rule">
        <p class="ex-note"><span class="ex-up">-0.6</span> vs week 22</p>
      </section>
    </div>
    <p><a class="ex-link" href="#routes">All routes</a></p>
  </main>
</div>
</body>
</html>
```
<!-- usage:end example -->

## API

There is no function to call. `tokens.mjs` exports the catalogue of all three design systems of this folder as one object:

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `DESIGN_SYSTEMS` | constant (object) | – |  |
| `default` | constant (object) | – |  |
<!-- usage:end api -->

- `DESIGN_SYSTEMS.systems.city.tokens` is an array of `{ group, name, value, status, role, sources, usage, css }` (some with a `note`). `css` is the custom property, `--city-` followed by `name`; `usage` counts where the value occurs in the source. `status` is `derived` (a literal value found in the source, role assigned here) or `choice` (added here where the source is silent: the six `chart-*` aliases and the two focus colours).
- `DESIGN_SYSTEMS.systems.city.contrast` is an array of `{ fg, bg, fg_value, bg_value, kind, ratio, threshold, pass }`, computed by the build for the pairs the source uses.
- `DESIGN_SYSTEMS.systems.city.accessible_variant` lists the six values of the contrast class with the author value beside each.
- The object is generated (`scripts/build_design_systems.py`) and is not frozen: treat it as read-only. The default export is the same object.

## Custom properties

All 69 are declared on `:root`, so they can be set again on `:root` or on any container, and the nearest value wins (measured: a rule on a wrapper recolours the link inside it; a rule on `:root` recolours the navigation column). The value and role of each single token are in [DESIGN-city.md](./DESIGN-city.md), sections 2 to 6.

<!-- usage:begin css-groups -->
| Group | Properties and defaults | Declared on | What it is for | Override |
|---|---|---|---|---|
| Surfaces (4) | `--city-canvas` `#F7F7F9`, `--city-frame` `#EFEDED`, `--city-surface` `#FFFFFF`, `--city-surface-tint` `#F7F7F9` | `:root` | Page frame, canvas behind the cards, card fill, tinted fill inside tables. | Free. Keep the canvas darker than the surface, or the cards lose their edge (the card border is nearly white). |
| Borders and dividers (4) | `--city-border-card` `#F5F5F5`, `--city-divider` `#F0F0F0`, `--city-border` `#E4E4E7`, `--city-separator` `#CBD5E1` | `:root` | Card outline, rule inside a card, control border, separator in the header line. | Free. The first two are decorative (1.01 to 1.13:1 on white); do not rely on them to mark a boundary. |
| Text (6) | `--city-heading` `#0A1628`, `--city-text-primary` `#1A1A1A`, `--city-text-strong` `#333333`, `--city-text-secondary` `#666666`, `--city-text-context` `#64748B`, `--city-text-muted` `#999999` | `:root`; set again on `.city-contrast-aa, [data-city-contrast="aa"]` | Page title, KPI values, benchmark values, card labels, header context line, captions. | Free. `--city-text-muted` fails AA as text (2.84:1 on white): use the contrast class or darken it for anything a reader must read. |
| Accent (3) | `--city-accent` `#0066CC`, `--city-accent-strong` `#1565C0`, `--city-accent-soft` `#E3F2FD` | `:root` | The one highlight colour: selected series, links, active controls; a stronger and a tinted step. | Free, as a set of three. `--city-chart-1`, `--city-focus` and `--city-shadow-accent` hold the same blue as literals: change them too. |
| Status (6) | `--city-positive` `#4A9B9B`, `--city-positive-strong` `#357B7B`, `--city-negative` `#C75B5B`, `--city-negative-strong` `#C62828`, `--city-negative-soft` `#FFEBEE`, `--city-warning` `#E67E22` | `:root`; set again on `.city-contrast-aa, [data-city-contrast="aa"]` | Better (teal), worse (muted red), warning (orange), each as text or mark; one tinted background for worse. | With care: meaning is carried by colour alone in the source. `--city-positive` (3.25:1), `--city-negative` (4.13:1) and `--city-warning` (2.84:1) fail AA as text on white. |
| Charts (11) | `--city-chart-inactive` `#E0E0E0`, `--city-chart-line` `#1874CA`, `--city-chart-benchmark` `#B0BEC5`, `--city-gridline` `#C8C6C4`, `--city-axis-label` `#B3B3B3`, `--city-chart-1` `#0066CC`, `--city-chart-2` `#4A9B9B`, `--city-chart-3` `#C75B5B`, `--city-chart-4` `#E67E22`, `--city-chart-5` `#B0BEC5`, `--city-chart-6` `#E0E0E0` | `:root`; set again on `.city-contrast-aa, [data-city-contrast="aa"]` | Series roles: the trend line, the grey of everything not in focus, the benchmark, gridlines and axis labels. `--city-chart-1` to `--city-chart-6` repeat accent, positive, negative, warning, benchmark and inactive as literals. | Free for the roles. Do not read `--city-chart-1` to `--city-chart-6` as a categorical palette: only four of them can be told apart and two are greys. |
| Dark navigation (12) | `--city-nav-bg` `#0A1628`, `--city-nav-bg-raised` `#1A2942`, `--city-nav-bg-deep` `#0F1C2E`, `--city-nav-backdrop` `#002F49`, `--city-nav-text` `#FFFFFF`, `--city-nav-text-secondary` `#B8C5D6`, `--city-nav-text-muted` `#8A9AB0`, `--city-nav-text-label` `#7D92A8`, `--city-nav-divider` `#3B4A61`, `--city-nav-accent` `#66B2FF`, `--city-nav-negative` `#FF6B6B`, `--city-nav-warning` `#FFB74D` | `:root` | The navy column and the dark cards: three background steps, the dimming colour behind a tutorial, four text steps, a divider and the three signal colours lightened for a dark ground. | As a set: every `--city-nav-text*` value is tuned to `--city-nav-bg` (5.65 to 18.12:1). A light `--city-nav-bg` makes all of them unreadable. |
| Radii (8) | `--city-radius-card` `15px`, `--city-radius-page` `32px`, `--city-radius-pill` `32.5px`, `--city-radius-inner` `10px`, `--city-radius-md` `8px`, `--city-radius-sm` `6px`, `--city-radius-xs` `4px`, `--city-radius-hairline` `2px` | `:root` | Corner radii from the page frame (32 px) and cards (15 px) down to a 2 px hairline. | Free. |
| Shadows (2) | `--city-shadow-panel` `0 6px 24px rgba(0, 0, 0, 0.3)`, `--city-shadow-accent` `0 2px 4px rgba(0, 102, 204, 0.3)` | `:root` | Shadow of a floating panel and the blue glow under an accent button. | Free. `--city-shadow-accent` holds the accent as a literal rgba value. |
| Font and type scale (11) | `--city-font` `'Segoe UI', system-ui, sans-serif`, `--city-text-2xs` `8px`, `--city-text-xs` `9px`, `--city-text-sm` `10px`, `--city-text-base` `11px`, `--city-text-md` `12px`, `--city-text-lg` `13px`, `--city-text-xl` `17px`, `--city-text-2xl` `22px`, `--city-text-3xl` `25px`, `--city-text-display` `42px` | `:root` | The font stack (Segoe UI, a system font that is not shipped, then `system-ui`) and ten sizes from 8 to 42 px. | Sizes: yes, and for a page that scrolls you should (see sizing below). The stack: add your own first family, keep the fallbacks. |
| Focus (2) | `--city-focus` `#0066CC`, `--city-nav-focus` `#66B2FF` | `:root` | Focus ring on light content and on the dark column. Added here: the source defines none. | Keep at least 3:1 against the ground behind it (both defaults pass). |
<!-- usage:end css-groups -->

## Class names and attributes

<!-- usage:begin classes -->
| Class or attribute | Use |
|---|---|
| `.city-contrast-aa` | Opt-in on any container: sets six tokens (muted text, positive, negative, warning, chart-4, chart-5) to darker values that pass WCAG AA on white and canvas. Not the author's colours. |
| `[data-city-contrast="aa"]` | The same variant as an attribute, for markup where a class is awkward. |
<!-- usage:end classes -->

The variant changes only the six tokens named in the stylesheet; `--city-chart-6`, the gridline, the card border and the divider stay below 3:1 because they are decorative. Measured in the example: the note text of a plain card is `rgb(153, 153, 153)`, inside `.city-contrast-aa` it is `rgb(113, 113, 113)`.

## What not to override

- **Do not edit `city.css`.** It is generated; a change is lost at the next build. Put your overrides in your own stylesheet, after it.
- **Do not change a value and keep the name when the meaning changes.** `--city-positive` is "better", `--city-negative` is "worse". If your accent is red, set `--city-accent`; do not point "worse" at another hue.
- **The accent is stored four times.** `--city-accent`, `--city-chart-1` and `--city-focus` are the same literal `#0066CC`, and `--city-shadow-accent` holds it as `rgba(0, 102, 204, 0.3)`. None refers to another, so a new accent means setting all four.
- **The navigation set belongs together.** The four `--city-nav-text*` values and the three nav signal colours are only readable on `--city-nav-bg` and its two neighbours.
- **Do not rename.** Other consumers rely on the names; add your own properties under another prefix.

## Sizing and responsive behaviour

The tokens carry no breakpoint and no layout. The sizes (`--city-text-2xs` 8 px to `--city-text-display` 42 px) were read from a report drawn on a fixed 1280 × 720 canvas that is scaled as a whole. On a page that scrolls, 8 to 11 px text is too small: set the scale again for your page, or multiply it, and keep the proportions. Radii and shadows are in px and do not scale.

The example page reflows by itself (flex and grid in its own style block); at 390 px the navigation column moves above the cards.

## Interaction and accessibility

- The tokens define colours for focus (`--city-focus` on light, `--city-nav-focus` on the dark column) but no focus rule: write `:focus-visible` yourself, as the example does.
- No reduced-motion, forced-colours or print rule is part of the file.
- Pairs of the source that fail WCAG AA, as computed by the build (text needs 4.5:1, large text and graphics 3:1):

<!-- usage:begin listing contrast-failures -->
| Foreground | Background | Used as | Ratio | Needs |
|---|---|---|---|---|
| `text-muted` | `surface` | text | 2.84 | 4.5 |
| `text-muted` | `canvas` | text | 2.66 | 4.5 |
| `positive` | `surface` | text | 3.25 | 4.5 |
| `negative` | `surface` | text | 4.13 | 4.5 |
| `warning` | `surface` | text | 2.84 | 4.5 |
| `border-card` | `surface` | graphic | 1.09 | 3 |
| `border-card` | `canvas` | graphic | 1.01 | 3 |
| `divider` | `surface` | graphic | 1.13 | 3 |
| `chart-4` | `surface` | graphic | 2.84 | 3 |
| `chart-5` | `surface` | graphic | 1.9 | 3 |
| `chart-6` | `surface` | graphic | 1.32 | 3 |
| `gridline` | `surface` | graphic | 1.7 | 3 |
| `nav-divider` | `nav-bg` | graphic | 2.01 | 3 |
<!-- usage:end listing -->

Every pair on the dark column passes (5.65 to 18.12:1) except the nav divider. Not run: a screen reader, Firefox, Safari, a real Windows contrast theme.

## Limits and deviations worth knowing

- No author theme exists for this report. Every value is a literal found in the author's measures, visual formatting or page backgrounds; the role names are this library's reading of where each value is used (SOURCE.md, N-c1).
- The source uses two conventions for "better": teal on the trend pages, the accent blue on the first page's gap values (N-c4). The tokens keep both; `--city-positive` is the teal.
- The dark column's navy replaces a photograph in the source (deviation D6).
- The page heading and the navigation background are the same `#0A1628` under two names.
- The owner has not reviewed this look; its status is `SOURCE_ADAPTATION_PENDING`.

## Links

[DESIGN-city.md](./DESIGN-city.md) · [SOURCE.md](./SOURCE.md) · [city.css](./city.css) · [tokens.mjs](./tokens.mjs) · [specimen.html](./specimen.html) · [usage-example-city.html](./usage-example-city.html) · catalogue: [`catalog/visual-fidelity/design-systems.json`](../../../catalog/visual-fidelity/design-systems.json) · evidence: [`docs/evidence/vf-07/`](../../../docs/evidence/vf-07/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
