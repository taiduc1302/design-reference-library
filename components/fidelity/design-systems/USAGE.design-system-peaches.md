# Peaches tokens (`peaches.css`) — how to use them

61 custom properties named `--peach-*`: the colours, fonts, radii, shadows and type sizes of The World of Peaches report, with one opt-in contrast variant. The file holds tokens only; it styles no element. The look itself is described in [DESIGN-peaches.md](./DESIGN-peaches.md) (generated from the same catalogue); where each value was found is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it when you build your own markup in the warm editorial look of the Peaches report: off-white paper, brown ink, one peach-orange accent, a serif display face over a geometric sans.

Do not use it when
- you want to restyle the Peaches ports of this library (`peaches-kpi-row`, `peaches-trade-tower`, the report pages, the tutorial guide): they do not read `--peach-*`. Each has its own properties under its own prefix, listed in its own usage page;
- you need a dark mode: the source has none;
- you need more than seven chart colours that can be told apart;
- text must meet WCAG AA without the opt-in class: the accent, the muted text and the warning colour do not.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/design-systems/peaches.css` | The tokens, declared on `:root`, and the opt-in contrast class. |
| `components/fidelity/fonts/fonts.css` | Jost (weights 300 to 600) and Cormorant Garamond (weight 700 only), vendored under the OFL with their two `woff2` files and licence texts in the same folder. Without it `--peach-font-body` falls back to `system-ui` and `--peach-font-display` to Georgia. |
| `components/fidelity/design-systems/tokens.mjs` | Optional. The same tokens as data (value, role, status, source lines, computed contrast). |
| `components/fidelity/design-systems/DESIGN-peaches.md` | Optional. The look in plain text, to give to a person or an AI agent together with the stylesheet. |
| `components/fidelity/design-systems/shadcn-peaches.css`, `tailwind-peaches.css` | Optional. The tokens under the role names of shadcn/ui (background, primary, muted-foreground …) and as a Tailwind v4 `@theme` block, for a project that already uses those names. Table with contrast: `docs/TOKEN_NAME_MAPPING.md` in the library. |

Keep [`LICENSE-the-world-of-peaches.txt`](./LICENSE-the-world-of-peaches.txt) and the OFL texts of the fonts with the copy. This command copies all of it into another project:

```
python scripts/export_component.py --id design-system-peaches --out <folder>
```

The page below is [`usage-example-peaches.html`](./usage-example-peaches.html). It loads the fonts and `peaches.css`; every colour, font, radius and size in its own style block is a `var(--peach-…)`.

<!-- usage:begin example usage-example-peaches.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Peaches tokens - usage example (fictional data)</title>
<link rel="stylesheet" href="../fonts/fonts.css">
<link rel="stylesheet" href="./peaches.css">
<style>
  /* Everything below reads --peach-* only. */
  body { margin: 0; background: var(--peach-canvas); font-family: var(--peach-font-body); color: var(--peach-text-primary); }
  .ex { max-width: 640px; margin: 16px auto; padding: 0 16px; }
  .ex h1 { margin: 0; font-family: var(--peach-font-display); font-weight: 700; font-size: var(--peach-text-2xl); line-height: 1.1; }
  .ex-sub { margin: 4px 0 16px; font-size: var(--peach-text-lg); color: var(--peach-text-secondary); }
  .ex-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
  .ex-card { padding: 16px; background: var(--peach-surface); border: 1px solid var(--peach-border); border-radius: var(--peach-radius-md); box-shadow: var(--peach-shadow-card); }
  .ex-card--warm { background: var(--peach-surface-warm); box-shadow: var(--peach-ring-accent); }
  .ex-label { margin: 0; font-size: var(--peach-text-sm); letter-spacing: 0.08em; text-transform: uppercase; color: var(--peach-text-muted); }
  .ex-value { margin: 4px 0; font-size: var(--peach-text-xl); font-weight: 500; }
  .ex-rule { margin: 8px 0; border: 0; border-top: 1px solid var(--peach-divider); }
  .ex-up { color: var(--peach-positive); } .ex-down { color: var(--peach-negative); }
  .ex-note { margin: 0; font-size: var(--peach-text-md); color: var(--peach-text-secondary); }
  .ex-link { color: var(--peach-accent); font-size: var(--peach-text-lg); }
  .ex-link:focus-visible { outline: 2px solid var(--peach-focus); outline-offset: 2px; border-radius: var(--peach-radius-xs); }
</style>
</head>
<body>
<!-- Fictional: freight carried by the Harbourline Ferry Network in 2025. -->
<main class="ex">
  <h1>Freight ledger</h1>
  <p class="ex-sub">Harbourline Ferry Network · 2025</p>
  <div class="ex-cards">
    <section class="ex-card ex-card--warm">
      <p class="ex-label">Tonnes carried</p>
      <p class="ex-value">8.4M</p>
      <hr class="ex-rule">
      <p class="ex-note"><span class="ex-down">-2.2%</span> vs 2024</p>
    </section>
    <section class="ex-card">
      <p class="ex-label">Busiest port</p>
      <p class="ex-value">Maren Isles</p>
      <hr class="ex-rule">
      <p class="ex-note"><span class="ex-up">+11.3%</span> vs 2024</p>
    </section>
    <!-- Opt-in contrast variant: the same markup, muted text and accent darkened to WCAG AA. -->
    <section class="ex-card peach-contrast-aa">
      <p class="ex-label">Ports served</p>
      <p class="ex-value">9</p>
      <hr class="ex-rule">
      <p class="ex-note"><a class="ex-link" href="#ports">Port list</a></p>
    </section>
  </div>
  <p id="ports"><a class="ex-link" href="#top">Back to top</a></p>
</main>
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

- `DESIGN_SYSTEMS.systems.peaches.tokens` is an array of `{ group, name, value, status, role, sources, usage, css }` (some with a `note`). `css` is the custom property, `--peach-` followed by `name`; `usage` counts where the value occurs in the source. `status` is `source` (the author's own variable or theme key) or `choice` (the focus colour, added here).
- `DESIGN_SYSTEMS.systems.peaches.contrast` is an array of `{ fg, bg, fg_value, bg_value, kind, ratio, threshold, pass }`, computed by the build.
- `DESIGN_SYSTEMS.systems.peaches.accessible_variant` lists the nine values of the contrast class with the author value beside each.
- `DESIGN_SYSTEMS.systems.peaches.theme` names the author's report theme file and lists the shape and button presets it defines.
- The object is generated (`scripts/build_design_systems.py`) and is not frozen: treat it as read-only. The default export is the same object.

## Custom properties

All 61 are declared on `:root`, so they can be set again on `:root` or on any container, and the nearest value wins (measured: `--peach-text-secondary` set on the example's wrapper recolours the line under the heading). A property set on a container reaches only the rules that read it at or below that container: the example's heading takes its colour by inheritance from `body`, so `--peach-text-primary` set on the wrapper leaves it brown (measured). Set page-wide values on `:root`. The value and role of each single token are in [DESIGN-peaches.md](./DESIGN-peaches.md), sections 2 to 6.

<!-- usage:begin css-groups -->
| Group | Properties and defaults | Declared on | What it is for | Override |
|---|---|---|---|---|
| Surfaces (4) | `--peach-canvas` `#F5F5F4`, `--peach-surface` `#FFFFFF`, `--peach-surface-warm` `#FAF6F0`, `--peach-surface-warm-strong` `#F5EFE6` | `:root` | Page canvas, white card, cream card or panel, the stronger cream of an explanation overlay. | Free. The accent reaches only 3.27:1 on the strong cream; a darker cream lowers it further. |
| Text (4) | `--peach-text-primary` `#3D2F28`, `--peach-text-secondary` `#6B5D52`, `--peach-text-muted` `#98989D`, `--peach-text-faint` `#B8ADA2` | `:root`; set again on `.peach-contrast-aa, [data-peach-contrast="aa"]` | Brown ink for headings and values, a lighter brown for labels, grey for captions, a faint tone for decoration. | Free. `--peach-text-muted` (2.87:1) and `--peach-text-faint` (2.20:1) fail AA as text on white: use the contrast class or darken them for anything a reader must read. |
| Borders and dividers (3) | `--peach-border` `#EDEBE8`, `--peach-border-strong` `#D5CEC7`, `--peach-divider` `#F0EBE4` | `:root` | Card border, the stronger border of a control, the rule inside a card. | Free. All three are decorative (1.18 to 1.55:1 on white). |
| Accent (4) | `--peach-accent` `#C96A3A`, `--peach-accent-light` `#E8906A`, `--peach-accent-soft` `#F2BFA0`, `--peach-accent-import` `#D4A86A` | `:root`; set again on `.peach-contrast-aa, [data-peach-contrast="aa"]` | The peach orange for the selected thing and for exports, two lighter steps, and the sand tone that marks imports. | Free, as a set. `--peach-chart-1`, `--peach-theme-maximum` and `--peach-focus` hold the same orange as literals and `--peach-ring-accent` holds it as rgba: change them too. |
| Status (4) | `--peach-positive` `#4A7A3B`, `--peach-negative` `#C62828`, `--peach-negative-soft` `#A8524B`, `--peach-warning` `#D4892A` | `:root`; set again on `.peach-contrast-aa, [data-peach-contrast="aa"]` | Rising or surplus (green), falling or deficit (red), a softer red, amber. | With care: meaning is carried by colour. `--peach-warning` fails AA as text on white (2.83:1). |
| Chart palette (8) | `--peach-chart-1` `#C96A3A`, `--peach-chart-2` `#E8906A`, `--peach-chart-3` `#D4892A`, `--peach-chart-4` `#3D2F28`, `--peach-chart-5` `#8C7B6B`, `--peach-chart-6` `#6B8F5E`, `--peach-chart-7` `#D4892A`, `--peach-chart-8` `#B84040` | `:root`; set again on `.peach-contrast-aa, [data-peach-contrast="aa"]` | The first eight data colours of the author's report theme, in order. | Free. `--peach-chart-3` and `--peach-chart-7` are the same amber in the source, so the palette has seven distinct colours. |
| Report theme chrome (12) | `--peach-theme-background` `#FCFCFC`, `--peach-theme-foreground` `#202020`, `--peach-theme-secondary-background` `#F9F9F9`, `--peach-theme-table-accent` `#CECECE`, `--peach-theme-first-level-elements` `#202020`, `--peach-theme-second-level-elements` `#646464`, `--peach-theme-third-level-elements` `#838383`, `--peach-theme-good` `#22C55E`, `--peach-theme-bad` `#EF4444`, `--peach-theme-neutral` `#F59E0B`, `--peach-theme-maximum` `#C96A3A`, `--peach-theme-minimum` `#FCFCFC` | `:root`; set again on `.peach-contrast-aa, [data-peach-contrast="aa"]` | The neutral greys and the good, bad, neutral, maximum and minimum colours of the Power BI theme that surrounds the warm HTML visuals (native charts, tables, slicers). | Free, but they are a second palette: use them only to match a native-chart look, not mixed with the warm tokens in one component. |
| Fonts (3) | `--peach-font-body` `'Jost', system-ui, sans-serif`, `--peach-font-display` `'Cormorant Garamond', Georgia, serif`, `--peach-font-theme` `'Segoe UI', system-ui, sans-serif` | `:root` | Jost for body text, Cormorant Garamond for display headings, Segoe UI for the theme chrome. | Add your family in front and keep the fallbacks. Jost and Cormorant Garamond come from `../fonts/fonts.css`; without that file the fallbacks (`system-ui`, Georgia) are used. |
| Radii (6) | `--peach-radius-pill` `999px`, `--peach-radius-lg` `16px`, `--peach-radius-md` `12px`, `--peach-radius-sm` `8px`, `--peach-radius-xs` `3px`, `--peach-radius-hairline` `2px` | `:root` | From a full pill and 16 px panels down to a 2 px hairline. | Free. |
| Shadows and ring (3) | `--peach-shadow-card` `0 2px 12px rgba(61, 47, 40, 0.08)`, `--peach-shadow-panel` `-8px 0 30px rgba(0, 0, 0, 0.04)`, `--peach-ring-accent` `0 0 0 1px rgba(201, 106, 58, 0.15)` | `:root` | Soft card shadow in the ink colour, the shadow of a side panel, the 1 px accent ring of a selected card. | Free. The card shadow holds the ink and the ring holds the accent as literal rgba values. |
| Type scale (9) | `--peach-text-2xs` `8px`, `--peach-text-xs` `9px`, `--peach-text-sm` `10px`, `--peach-text-base` `11px`, `--peach-text-md` `12px`, `--peach-text-lg` `14px`, `--peach-text-xl` `22px`, `--peach-text-2xl` `36px`, `--peach-text-display` `52px` | `:root` | Nine sizes from 8 to 52 px. | Yes, and for a page that scrolls you should (see sizing below). |
| Focus (1) | `--peach-focus` `#C96A3A` | `:root` | Focus ring colour. Added here: the source defines none. | Keep at least 3:1 against the ground behind it. |
<!-- usage:end css-groups -->

## Class names and attributes

<!-- usage:begin classes -->
| Class or attribute | Use |
|---|---|
| `.peach-contrast-aa` | Opt-in on any container: sets nine tokens (muted and faint text, accent, import accent, warning, chart-2, chart-3, chart-7, theme third-level elements) to darker values that pass WCAG AA. Not the author's colours. |
| `[data-peach-contrast="aa"]` | The same variant as an attribute. |
<!-- usage:end classes -->

Inside the class the nine tokens are declared again, so a value you set on `:root` for one of them does not reach it (measured: with `--peach-accent` changed on `:root`, a link inside `.peach-contrast-aa` keeps `rgb(167, 87, 46)`). To change the variant, write your own rule on `.peach-contrast-aa`.

## What not to override

- **Do not edit `peaches.css`.** It is generated; a change is lost at the next build. Put your overrides in your own stylesheet, after it.
- **The accent is stored five times.** `--peach-accent`, `--peach-chart-1`, `--peach-theme-maximum` and `--peach-focus` are the same literal `#C96A3A`, and `--peach-ring-accent` holds it as `rgba(201, 106, 58, 0.15)`. None refers to another.
- **Keep the two palettes apart.** The warm tokens belong to the HTML visuals, the `--peach-theme-*` greys to the Power BI chrome around them. The theme's good and bad (`#22C55E`, `#EF4444`) are not the warm positive and negative (`#4A7A3B`, `#C62828`).
- **Cormorant Garamond is shipped in weight 700 only.** Set display headings to `font-weight: 700`, as the source does; no lighter cut is in `fonts.css`.
- **Do not rename.** Add your own properties under another prefix.

## Sizing and responsive behaviour

The tokens carry no breakpoint and no layout. The sizes (`--peach-text-2xs` 8 px to `--peach-text-display` 52 px) were read from a report drawn on a fixed 1280 × 720 canvas that is scaled as a whole. On a page that scrolls, 8 to 11 px text is too small: set the scale again for your page and keep the proportions. Radii and shadows are in px and do not scale.

The example page reflows by itself (a grid in its own style block).

## Interaction and accessibility

- The tokens define a focus colour (`--peach-focus`) but no focus rule: write `:focus-visible` yourself, as the example does. The colour is the accent, which reaches 3.74:1 on white.
- No reduced-motion, forced-colours or print rule is part of the file.
- Pairs of the source that fail WCAG AA, as computed by the build (text needs 4.5:1, large text and graphics 3:1):

<!-- usage:begin listing contrast-failures -->
| Foreground | Background | Used as | Ratio | Needs |
|---|---|---|---|---|
| `text-muted` | `surface` | text | 2.87 | 4.5 |
| `text-muted` | `canvas` | text | 2.63 | 4.5 |
| `text-faint` | `surface` | text | 2.2 | 4.5 |
| `accent` | `surface` | text | 3.74 | 4.5 |
| `accent` | `surface-warm-strong` | text | 3.27 | 4.5 |
| `accent` | `canvas` | text | 3.43 | 4.5 |
| `accent-import` | `surface` | text | 2.18 | 4.5 |
| `warning` | `surface` | text | 2.83 | 4.5 |
| `border` | `surface` | graphic | 1.18 | 3 |
| `border-strong` | `surface` | graphic | 1.55 | 3 |
| `divider` | `surface` | graphic | 1.18 | 3 |
| `chart-2` | `surface` | graphic | 2.43 | 3 |
| `chart-3` | `surface` | graphic | 2.83 | 3 |
| `chart-7` | `surface` | graphic | 2.83 | 3 |
| `theme-third-level-elements` | `theme-background` | text | 3.69 | 4.5 |
<!-- usage:end listing -->

Not run: a screen reader, Firefox, Safari, a real Windows contrast theme.

## Limits and deviations worth knowing

- The author reuses variable names for different values (SOURCE.md, N-p3); a role here follows the majority use.
- `--peach-chart-3` and `--peach-chart-7` are the same colour in the source theme (N-p1).
- The names are this library's (`--peach-text-muted` and so on), not the author's variable names; those are in the catalogue (deviation D1).
- The owner has not reviewed this look; its status is `SOURCE_ADAPTATION_PENDING`.

## Links

[DESIGN-peaches.md](./DESIGN-peaches.md) · [SOURCE.md](./SOURCE.md) · [peaches.css](./peaches.css) · [fonts.css](../fonts/fonts.css) · [tokens.mjs](./tokens.mjs) · [specimen.html](./specimen.html) · [usage-example-peaches.html](./usage-example-peaches.html) · catalogue: [`catalog/visual-fidelity/design-systems.json`](../../../catalog/visual-fidelity/design-systems.json) · evidence: [`docs/evidence/vf-07/`](../../../docs/evidence/vf-07/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
