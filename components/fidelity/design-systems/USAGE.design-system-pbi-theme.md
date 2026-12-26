# PBI theme (`pbi-theme.css`, `pbi-theme-engine.mjs`) — how to use it

A colour engine and a stylesheet. The engine turns three brand colours into a palette of 39 colours for light or dark mode; the stylesheet holds that palette for one example brand as `--pbi-*` custom properties, three "moods", four border styles, text sizes for three canvas sizes, 21 shape presets and 9 button presets. Both follow the written rules of the pbi-theme skill by Gus Bavia; the look is described in [DESIGN-pbi-theme.md](./DESIGN-pbi-theme.md), the rules and the choices made where they are silent in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it when you need a complete, consistent set of interface and chart colours from a brand's three colours, in light and dark, with a contrast report, or when you want the named shapes and buttons of a Power BI report theme as plain CSS classes.

Do not use it when
- you want the stylesheet's colours as they are: they belong to the example brand of the source (`#20252e`, `#f5b833`, `#3b82f6`), not to any real brand. Run the engine with your colours;
- you need a palette for colour-blind readers: protanopia, deuteranopia and tritanopia are not implemented and throw;
- you expect "cohesive" chart colours for any input: the rules can produce a lime, a cyan and a green at high saturation (SOURCE.md, N-pbi-4);
- you want to write a Power BI theme file: this is CSS and JavaScript only.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/design-systems/pbi-theme.css` | Custom properties on `:root` and `.pbi-theme`, the attribute variants, the shape and button presets. No font file: Segoe UI, Segoe UI Semibold, Segoe UI Light and DIN are system fonts and are not shipped; each stack ends in `system-ui, sans-serif`. |
| `components/fidelity/design-systems/pbi-theme-engine.mjs` | ES module without imports and without a DOM. Needed only for a brand other than the example. |
| `components/fidelity/design-systems/DESIGN-pbi-theme.md` | Optional. The look in plain text, for a person or an AI agent. |
| `components/fidelity/design-systems/shadcn-pbi-theme.css`, `tailwind-pbi-theme.css` | Optional. The tokens under the role names of shadcn/ui (background, primary, muted-foreground …) and as a Tailwind v4 `@theme` block, for a project that already uses those names. Table with contrast: `docs/TOKEN_NAME_MAPPING.md` in the library. |

Keep [`LICENSE-pbi-theme.txt`](./LICENSE-pbi-theme.txt) with the copy. This command copies all of it into another project:

```
python scripts/export_component.py --id design-system-pbi-theme --out <folder>
```

The page below is [`usage-example-pbi-theme.html`](./usage-example-pbi-theme.html): shapes and buttons for a fictional brand, with the palette generated in the page.

<!-- usage:begin example usage-example-pbi-theme.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>PBI theme - usage example (fictional brand)</title>
<link rel="stylesheet" href="./pbi-theme.css">
<style>
  /* Layout only; every colour, radius, font and size comes from pbi-theme.css. */
  body { margin: 0; }
  #report { min-height: 100vh; box-sizing: border-box; padding: 16px; background: var(--pbi-canvas); color: var(--pbi-text-primary); font-family: var(--pbi-font); }
  .ex-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-top: 12px; }
  .ex-card { flex: 1 1 200px; }
  .ex-plain { background: var(--pbi-surface); border: var(--pbi-border-width) solid var(--pbi-border-color); box-shadow: var(--pbi-shadow); } /* a card of your own on the default shape */
  .ex-card .pbi-shape__subtitle { font-size: var(--pbi-text-callout); font-weight: 700; color: var(--pbi-text-primary); }
  .ex-dots { display: flex; gap: 6px; padding: 0; margin: 0; list-style: none; }
  .ex-dots li { inline-size: 22px; block-size: 22px; border-radius: 50%; }
</style>
</head>
<body>
<!-- class="pbi-theme" scopes the theme; data-border picks one of the four documented border styles. -->
<div class="pbi-theme" id="report" data-border="rounded">
  <header class="pbi-shape pbi-shape--report-header">
    <p class="pbi-shape__title">Harbourline Ferry Network</p>
    <p class="pbi-shape__subtitle">Fleet report · week 23</p>
  </header>
  <div class="ex-row">
    <section class="pbi-shape ex-card ex-plain">
      <p class="pbi-shape__title">On-time sailings</p>
      <p class="pbi-shape__subtitle">91.4%</p>
    </section>
    <section class="pbi-shape pbi-shape--metric-highlight ex-card">
      <p class="pbi-shape__title">Vessels in service</p>
      <p class="pbi-shape__subtitle">14 of 16</p>
    </section>
    <section class="pbi-shape pbi-shape--info-card ex-card">
      <p class="pbi-shape__title">Notice</p>
      <p class="pbi-shape__subtitle">Skerry Point pier closed</p>
    </section>
  </div>
  <div class="ex-row">
    <span class="pbi-shape pbi-shape--badge">Draft</span>
    <button type="button" class="pbi-btn pbi-btn--brand">Publish</button>
    <button type="button" class="pbi-btn pbi-btn--surface">Export</button>
    <button type="button" class="pbi-btn">Cancel</button>
    <ul class="ex-dots" aria-label="Chart colours 1 to 8"></ul>
  </div>
</div>
<script type="module">
import { generatePalette, paletteToCssVariables } from './pbi-theme-engine.mjs';

// Fictional brand: Harbourline navy, signal orange and sea teal. Without this script the page shows the
// palette pbi-theme.css was generated for (#20252e, #f5b833, #3b82f6).
const input = {
  primary: '#12324a',
  secondary: '#e8833a',
  tertiary: '#2a9d8f',
  mode: 'light',
  accessibility: 'wcag-aa',
};

const { palette, meta } = generatePalette(input);
const report = document.querySelector('#report');
// Set the 39 engine values on the element that carries class="pbi-theme": the semantic names
// (--pbi-accent, --pbi-chart-1 and so on) are resolved there.
for (const [name, value] of Object.entries(paletteToCssVariables(palette))) report.style.setProperty(name, value);
if (input.mode === 'dark') report.dataset.mode = 'dark';

report.querySelector('.ex-dots').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<li style="background: var(--pbi-chart-${n})"></li>`).join('');
console.info(`${meta.accessibility_adjustments.length} colours changed for contrast`);
</script>
</body>
</html>
```
<!-- usage:end example -->

The same input is `examples[1]` of [`design-system-pbi-theme.input.schema.json`](./design-system-pbi-theme.input.schema.json); `examples[0]` is the example brand of the source. Measured in the example: the Brand button is `rgb(232, 131, 58)` (the secondary colour) with `rgb(27, 31, 34)` text, the first chart dot is `rgb(229, 115, 33)` (the secondary darkened by `wcag-aa`), and the header has 12 px corners.

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `ENGINE_ROWS` | constant (array) | – | Engine table rows as parsed from references/color-engine.md (line numbers in that file). |
| `SLOT_IDS` | constant (array) | – |  |
| `ACCESSIBILITY_MODES` | constant (array) | – |  |
| `UNSUPPORTED_ACCESSIBILITY` | constant (array) | – |  |
| `normHex` | `normHex(value)` | 1 |  |
| `hexToRgb` | `hexToRgb(hex)` | 1 |  |
| `hexToHsl` | `hexToHsl(hex)` | 1 | CSS Color 4 HSL; H = 0 for greys. |
| `hslToHex` | `hslToHex(h, s, l)` | 3 | hsl() to #rrggbb, S and L clamped to 0-100, channels rounded half up. |
| `relativeLuminance` | `relativeLuminance(hex)` | 1 |  |
| `contrastRatio` | `contrastRatio(a, b)` | 2 |  |
| `ratio` | `ratio(a, b)` | 2 | Contrast truncated to 2 decimals (a failure is never rounded up to a pass). |
| `adjustForContrast` | `adjustForContrast(color, backgrounds, target, darker)` | 4 | accessibility.md: change lightness only (hue and saturation kept) until every background passes. |
| `isWarm` | `isWarm(h, s)` | 2 | Choice N-pbi-3: "warm" = hue in [0, 70) or [330, 360) and saturation &gt;= 20 %. |
| `generatePalette` | `generatePalette(input)` | 1 | Generate the 37-slot palette (+ focus and on_accent) for one background mode. |
| `paletteToCssVariables` | `paletteToCssVariables(palette)` | 1 | CSS custom properties (name -&gt; value) for a generated palette, matching pbi-theme.css names. |
| `TEXT_CLASSES_PT` | constant (object) | – | Documented text-class sizes (visual-types.md) and the documented scale formula, for comparison. |
| `scaleByFormula` | `scaleByFormula(base, height)` | 2 | visual-types.md "Scale formula: size_new = size_base * (resolution_height / 720). Round to nearest 0.5pt." |
<!-- usage:end api -->

- **`generatePalette(input)`** returns `{ palette, meta }`. `palette` has the 37 slots named in `SLOT_IDS` plus `focus` and `on_accent`, each a lower-case `#rrggbb` string. `meta` has `warm_secondary` (boolean), `data_hue_shifts` (derived chart colours whose hue was moved by 30° steps to keep them apart) and `accessibility_adjustments` (`{ token, before, after, target }` for every colour an accessibility mode changed) and `warnings` (sentences; empty unless the primary is a grey, black or white). The input is described below.
- **`paletteToCssVariables(palette)`** returns an object of 39 custom property names and values (`bg1` becomes `--pbi-bg1`, `text_black` becomes `--pbi-text-black`, `on_accent` becomes `--pbi-on-accent`). It does not touch the DOM: set them yourself, on the element that has `class="pbi-theme"`.
- Colour helpers, usable on their own: `normHex` (3 or 6 digits to `#rrggbb`), `hexToRgb`, `hexToHsl`, `hslToHex`, `relativeLuminance`, `contrastRatio` (WCAG, unrounded), `ratio` (the same cut to two decimals, so a failure is never rounded up to a pass), `adjustForContrast(color, backgrounds, target, darker)` (returns the adjusted colour, or `null` when no lightness reaches the target), `isWarm(hue, saturation)`.
- `scaleByFormula(base, height)` is the source's size formula for other canvas heights. It disagrees with the source's own table (N-pbi-5); the stylesheet uses the table (`TEXT_CLASSES_PT`).
- `ENGINE_ROWS`, `SLOT_IDS`, `ACCESSIBILITY_MODES`, `UNSUPPORTED_ACCESSIBILITY`, `TEXT_CLASSES_PT` are frozen tables.
- No events, no mount function, no state.

## Input

Schema: [`design-system-pbi-theme.input.schema.json`](./design-system-pbi-theme.input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input design-system-pbi-theme.input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `primary` | string | yes | – | Brand colour that gives every neutral its hue: backgrounds, text, borders, shadow, the filter pane. Only its hue is used for those (saturation and lightness are fixed per slot), so a grey, black or white primary counts as hue 0 and tints the neutrals slightly red. Hex with 3 or 6 digits, with or without #, any case, spaces around it allowed. It is also the third data colour when its lightness is inside the band (45 to 65 % light, 55 to 75 % dark); otherwise its lightness is set to 50 % (light) or 55 % (dark) for that slot. Limits: pattern `^\s*#?([0-9a-fA-F]{3}\|[0-9a-fA-F]{6})\s*$`. |
| `secondary` | string | yes | – | The accent: accent_500 is this colour unchanged, accent_50 to accent_700 are tints and shades of it, data_1 is this colour, and warn is this colour when it is warm (hue below 70 or from 330, saturation 20 % or more), else #f59e0b. Same hex forms as primary. Limits: pattern `^\s*#?([0-9a-fA-F]{3}\|[0-9a-fA-F]{6})\s*$`. |
| `tertiary` | string | yes | – | Second chart colour (data_2) and the second anchor for the five derived chart colours. Same hex forms as primary. Limits: pattern `^\s*#?([0-9a-fA-F]{3}\|[0-9a-fA-F]{6})\s*$`. |
| `mode` | "light" \| "dark" | no | `"light"` | Background mode. Light: white is #ffffff. Dark: backgrounds and text are inverted and white becomes a raised dark surface; borders, shadow and the disabled greys keep their light values (the source has no dark formula for them). null is not the default: it throws. |
| `accessibility` | "none" \| "wcag-aa" \| "wcag-aaa" \| "low-vision" \| "achromatopsia" | no | `"none"` | Changes lightness only, hue and saturation kept, until the targets are met: wcag-aa (text_primary and text_secondary 4.5:1 on bg1, data colours and border_primary 3:1), wcag-aaa (the two text colours 7:1, data colours 4.5:1 on bg1), low-vision (all five text colours 7:1, data colours 4.5:1), achromatopsia (the eight data colours spread evenly from 25 to 75 % lightness). Every change is listed in meta.accessibility_adjustments. With a mode other than none the brand colours in data_1 and data_2 may no longer be exact. protanopia, deuteranopia and tritanopia are named by the source but not implemented: they throw. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws design-system-pbi-theme.input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, a string, a number, no argument) | `TypeError` | `input must be an object with primary, secondary and tertiary` |
| `primary` missing | a brand colour is missing | `TypeError` | `primary must be a hex colour such as #c96a3a, got undefined` |
| `secondary` missing | a brand colour is missing | `TypeError` | `secondary must be a hex colour such as #c96a3a, got undefined` |
| `tertiary` missing | a brand colour is missing | `TypeError` | `tertiary must be a hex colour such as #c96a3a, got undefined` |
| `secondary` = `"orange"` | a colour name | `TypeError` | `secondary must be a hex colour such as #c96a3a, got orange` |
| `secondary` = `"rgb(232, 131, 58)"` | any CSS colour syntax other than hex | `TypeError` | `secondary must be a hex colour such as #c96a3a, got rgb(232, 131, 58)` |
| `secondary` = `"#e8833aff"` | hex with an alpha channel (8 or 4 digits) | `TypeError` | `secondary must be a hex colour such as #c96a3a, got #e8833aff` |
| `mode` = `"Dark"` | anything but the two lower-case words | `TypeError` | `mode must be light or dark, got Dark` |
| `mode` = `null` | null (only a missing member takes the default) | `TypeError` | `mode must be light or dark, got null` |
| `accessibility` = `"protanopia"` | protanopia, deuteranopia or tritanopia | `RangeError` | `protanopia: the source gives qualitative guidance only; not implemented (SOURCE.md)` |
| `accessibility` = `"AA"` | an unknown mode | `RangeError` | `unknown accessibility mode AA` |
| `accessibility` = `null` | null (only a missing member takes the default) | `RangeError` | `unknown accessibility mode null` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks design-system-pbi-theme.input.schema.json -->
| Input | Result (no error) |
|---|---|
| `mode` missing | Light mode. |
| `mode` = `"dark"` | Dark backgrounds; the border greys are the same as in light mode; nothing needs a contrast change for this brand. |
| `accessibility` missing | No contrast change: data_1 is the secondary colour exactly and border_primary stays light. |
| `primary` = `" 12324A "` | No #, upper case and spaces around it: read as #12324a. |
| `secondary` = `"#e83"` | Three digits are doubled: #ee8833. |
| `primary` = `123456` | A number is turned into text and read as hex digits (#123456). The schema asks for a string. |
| `primary` = `"#808080"` | A grey primary has no hue; hue 0 is used with the fixed saturations, so the neutrals turn slightly red. meta.warnings says so. |
| `secondary` = `"#2a9d8f"` | A secondary that is not warm: warn falls back to amber. |
<!-- usage:end fallbacks -->

Not validated: whether the three colours work together. Black, white and greys are accepted.

## Custom properties

The 37 engine values, the focus colour and the text-on-accent colour are literals; the semantic names point at them. Everything is declared on `:root, .pbi-theme`, and several groups are set again by the attribute selectors.

<!-- usage:begin css-groups -->
| Group | Properties and defaults | Declared on | What it is for | Override |
|---|---|---|---|---|
| Engine: backgrounds (4) | `--pbi-bg1` `#fcfcfd`, `--pbi-bg2` `#fafafa`, `--pbi-bg3` `#f2f2f3`, `--pbi-white` `#ffffff` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mode="dark"]` | Three background steps and the card surface, in the hue of the primary colour. | Only from `generatePalette`, all 39 engine values together (see below). |
| Engine: text (7) | `--pbi-text-black` `#14161a`, `--pbi-text-primary` `#1b1e22`, `--pbi-text-dark` `#272c34`, `--pbi-text-secondary` `#61656b`, `--pbi-text-muted` `#84868b`, `--pbi-disabled-text` `#8c929b`, `--pbi-outspace-text` `#4e5056` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mode="dark"]` | Five text steps, the text of a disabled control and the text outside the canvas. | Only from `generatePalette`. |
| Engine: borders and lines (7) | `--pbi-border-primary` `#cfd1d3`, `--pbi-border-subtle` `#dddedf`, `--pbi-border-light` `#e2e3e4`, `--pbi-border-chrome` `#e1e2e5`, `--pbi-border-disabled` `#aaaeb6`, `--pbi-shadow-color` `#bfc1c5`, `--pbi-ref-line` `#5c5e60` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mode="dark"]` | Border greys, the shadow colour and the reference-line colour. The same values in light and dark mode. | Only from `generatePalette`. In dark mode these stay light greys (source behaviour). |
| Engine: accent family (5) | `--pbi-accent-50` `#fefaf1`, `--pbi-accent-200` `#f7e7c4`, `--pbi-accent-400` `#e6be65`, `--pbi-accent-500` `#f5b833`, `--pbi-accent-700` `#c08400` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mode="dark"]` | The secondary brand colour (500) with two tints, a softer step and a shade. | Only from `generatePalette`: the presets mix these steps and expect them to belong to one colour. |
| Engine: status (3) | `--pbi-good` `#22c55e`, `--pbi-bad` `#ef4444`, `--pbi-warn` `#f5b833` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mode="dark"]` | Fixed green and red, and a warning colour that is the secondary when it is warm. | Free: these three are independent of the rest. |
| Engine: data colours (8) | `--pbi-data-1` `#f5b833`, `--pbi-data-2` `#3b82f6`, `--pbi-data-3` `#697996`, `--pbi-data-4` `#b1f533`, `--pbi-data-5` `#3bf6ed`, `--pbi-data-6` `#37f654`, `--pbi-data-7` `#6143e5`, `--pbi-data-8` `#e74a86` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mode="dark"]` | Chart palette: the secondary, the tertiary, the primary brought into a lightness band, and five derived hues. | Free, but then check them against each other yourself: the engine spaces their hues. |
| Engine: filter pane (3) | `--pbi-filter-bg` `#fcfcfd`, `--pbi-filter-text` `#1f2229`, `--pbi-filter-checkbox` `#fafafa` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mode="dark"]` | Background, text and checkbox of a filter pane. | Only from `generatePalette`. |
| Added: focus and text on the accent (2) | `--pbi-focus` `#c08400`, `--pbi-on-accent` `#1b1e22` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mode="dark"]` | Focus ring colour and the text colour on an accent fill. Not in the source; computed by the engine from the palette so both stay readable. | Take them from `generatePalette` whenever the accent or the mode changes: in the stylesheet they are literals for the example brand. |
| Semantic names (20) | `--pbi-canvas` `var(--pbi-bg2)`, `--pbi-background` `var(--pbi-bg1)`, `--pbi-surface` `var(--pbi-white)`, `--pbi-surface-muted` `var(--pbi-bg3)`, `--pbi-text-heading` `var(--pbi-text-black)`, `--pbi-border` `var(--pbi-border-primary)`, `--pbi-accent` `var(--pbi-accent-500)`, `--pbi-accent-strong` `var(--pbi-accent-700)`, `--pbi-accent-soft` `var(--pbi-accent-50)`, `--pbi-positive` `var(--pbi-good)`, `--pbi-negative` `var(--pbi-bad)`, `--pbi-warning` `var(--pbi-warn)`, `--pbi-chart-1` `var(--pbi-data-1)`, `--pbi-chart-2` `var(--pbi-data-2)`, `--pbi-chart-3` `var(--pbi-data-3)`, `--pbi-chart-4` `var(--pbi-data-4)`, `--pbi-chart-5` `var(--pbi-data-5)`, `--pbi-chart-6` `var(--pbi-data-6)`, `--pbi-chart-7` `var(--pbi-data-7)`, `--pbi-chart-8` `var(--pbi-data-8)` | `:root, .pbi-theme` | Readable names that point at engine values with `var()`: canvas, surface, heading text, border, accent, positive, negative, warning, chart-1 to chart-8. Use these in your own markup. | Do not set them to literals: they stop following the mode and the engine. They are resolved on the element that has `class="pbi-theme"` (or on `:root`). |
| Mood (12) | `--pbi-padding` `16px`, `--pbi-shadow` `none`, `--pbi-stroke-width` `1.5px`, `--pbi-gridline-opacity` `1`, `--pbi-gridline-style` `solid`, `--pbi-gridline-width` `1px`, `--pbi-legend-order` `-1`, `--pbi-row-padding` `4px`, `--pbi-font` `'Segoe UI', system-ui, sans-serif`, `--pbi-font-weight` `400`, `--pbi-font-emphasis` `'Segoe UI Semibold', 'Segoe UI', system-ui, sans-serif`, `--pbi-font-emphasis-weight` `600` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mood="bold"]`, `.pbi-theme[data-mood="minimal"]` | Card padding and shadow, line weight, gridlines, legend position, table row padding and the two font stacks. `data-mood` sets all of them at once. | Free one by one; `data-mood` is the documented way to change them together. |
| Border style (3) | `--pbi-radius` `6px`, `--pbi-border-width` `1px`, `--pbi-border-color` `var(--pbi-border-primary)` | `:root, .pbi-theme`; set again on `.pbi-theme[data-mood="bold"]`, `.pbi-theme[data-mood="minimal"]`, `.pbi-theme[data-border="default"]`, `.pbi-theme[data-border="rounded"]`, `.pbi-theme[data-border="sharp"]`, `.pbi-theme[data-border="none"]` | Corner radius, border width and border colour of cards, shapes and buttons. Set by the mood and again by `data-border`. | Free; `data-border` is the documented way. |
| Text classes (13) | `--pbi-text-callout` `21pt`, `--pbi-text-largelabel` `12pt`, `--pbi-text-largetitle` `12pt`, `--pbi-text-hero-section-title` `36pt`, `--pbi-text-hero-section-subtitle` `15pt`, `--pbi-text-section-header` `13pt`, `--pbi-text-section-header-large` `18pt`, `--pbi-text-report-header-title` `18pt`, `--pbi-text-report-header-subtitle` `13pt`, `--pbi-text-heading-1` `27pt`, `--pbi-text-heading-2` `22.5pt`, `--pbi-text-heading-3` `18pt`, `--pbi-text-heading-4` `15pt` | `:root, .pbi-theme`; set again on `.pbi-theme[data-resolution="1920x1080"]`, `.pbi-theme[data-resolution="1440x1080"]` | Thirteen named sizes in pt for a 1280 × 720 canvas; `data-resolution` swaps in the documented sizes for 1920 × 1080 and 1440 × 1080. | Free. They are point sizes for a fixed canvas, not for a page that scrolls. |
| Preset internals: title and subtitle (7) | `--title-color` `var(--pbi-text-black)`, `--title-bg` `var(--pbi-bg1)`, `--title-size` `var(--pbi-text-hero-section-title)`, `--title-weight` `700`, `--subtitle-color` `var(--pbi-text-secondary)`, `--subtitle-size` `var(--pbi-text-hero-section-subtitle)`, `--subtitle-weight` `700` | `.pbi-shape--hero-section`, `.pbi-shape--nav-bar-bg`, `.pbi-shape--feature-section`; set again on `.pbi-shape--report-header`, `.pbi-shape--section-header`, `.pbi-shape--feature-section`, `.pbi-shape--section-header-large`, `.pbi-shape--report-header-inversed`, `.pbi-shape--info-card`, `.pbi-shape--dark-card` | Set by each shape preset and read by `.pbi-shape__title` and `.pbi-shape__subtitle`. | On a single shape, to adjust its title or subtitle. Not on a container: the presets set them again. |
| Preset internals: lines (2) | `--line-width` `1px`, `--line-color` `var(--pbi-border-primary)` | `.pbi-shape--divider-vertical`; set again on `.pbi-shape--divider-horizontal`, `.pbi-shape--separator-accent`, `.pbi-shape--separator-light` | Width and colour of the divider and separator shapes. | On a single divider. |
| Preset internals: hover (3) | `--hover-bg` `var(--pbi-bg2)`, `--hover-color` `var(--pbi-text-secondary)`, `--hover-border` `var(--pbi-accent-500)` | `.pbi-btn:where(:not([class*="pbi-btn--"]))`, `.pbi-btn--surface`; set again on `.pbi-btn--icon`, `.pbi-btn--brand`, `.pbi-btn--brand-soft`, `.pbi-btn--placeholder`, `.pbi-btn--subtle-shadow`, `.pbi-btn--surface`, `.pbi-btn--accent-outline`, `.pbi-btn--dark` | Hover colours of a button preset. | On a single button. They have no `pbi-` prefix, so do not reuse these names for your own properties inside the theme. |
<!-- usage:end css-groups -->

Where to set a value (all measured in the example):
- An **engine value** set on a wrapper inside `.pbi-theme` reaches the presets below it, because they read engine values directly (`--pbi-accent-500` on a row turns the accent edge of the Metric Highlight card in it `rgb(1, 2, 3)`).
- A **semantic name** does not follow such a wrapper: `--pbi-chart-1` is `var(--pbi-data-1)` resolved on `.pbi-theme`, so `--pbi-data-1` set on a row leaves the chart dot in it unchanged. Set engine values on the `.pbi-theme` element itself (or on `:root` when you do not use the class).
- The **preset internals** are set by each preset on the shape or button. `--title-color` on the container does nothing for an Info Card; the same property in a rule on `.pbi-shape--info-card` that comes after the stylesheet works.

## Class names and attributes

<!-- usage:begin classes -->
| Class or attribute | Use |
|---|---|
| `.pbi-theme` | The scope. Put it on a container (or use the `:root` defaults without it). Mode, mood, border and resolution attributes work only on this element. |
| `[data-mode="dark"]` | On `.pbi-theme`: the dark palette for the example brand, and `color-scheme: dark`. |
| `[data-mood="bold"]` | On `.pbi-theme`: tighter padding, 4 px radius, a drop shadow, heavier lines, no gridlines, DIN. |
| `[data-mood="minimal"]` | On `.pbi-theme`: wider padding, 10 px radius, no border, thin dashed gridlines, legend below, Segoe UI Light. Without the attribute the mood is "professional". |
| `[data-border="default"]` | On `.pbi-theme`: 6 px radius, 1 px border. |
| `[data-border="rounded"]` | On `.pbi-theme`: 12 px radius, 1 px lighter border. |
| `[data-border="sharp"]` | On `.pbi-theme`: square corners, 1 px border. |
| `[data-border="none"]` | On `.pbi-theme`: 8 px radius, no border. |
| `[data-resolution="1920x1080"]` | On `.pbi-theme`: the text-class sizes documented for that canvas. |
| `[data-resolution="1440x1080"]` | On `.pbi-theme`: the text-class sizes documented for that canvas. Without the attribute the sizes are those for 1280 × 720. |
| `.pbi-shape` | A shape (a block). Alone it is the default preset: transparent, with the theme radius and padding. Add one modifier class for a named preset. |
| `.pbi-shape__title` | Title line inside a shape; its size, weight and colour come from the preset. |
| `.pbi-shape__subtitle` | Subtitle line inside a shape. |
| `.pbi-shape--*` (20): `.pbi-shape--divider-vertical`, `.pbi-shape--divider-horizontal`, `.pbi-shape--separator-accent`, `.pbi-shape--separator-light`, `.pbi-shape--accent-bar-top`, `.pbi-shape--accent-bar-left`, `.pbi-shape--brand-color`, `.pbi-shape--nav-bar-bg`, `.pbi-shape--hero-section`, `.pbi-shape--report-header`, `.pbi-shape--section-header`, `.pbi-shape--feature-section`, `.pbi-shape--background-tertiary`, `.pbi-shape--background-secondary`, `.pbi-shape--section-header-large`, `.pbi-shape--report-header-inversed`, `.pbi-shape--badge`, `.pbi-shape--info-card`, `.pbi-shape--dark-card`, `.pbi-shape--metric-highlight` | The named shape presets of the source (Power BI `visualStyles.shape`). The dividers, separators and accent bars are empty elements; give the bars a length. |
| `.pbi-btn` | A button. Alone it is the default preset (outline). Add one modifier class for a named preset. Hover, `:disabled` and `:focus-visible` are styled. |
| `.pbi-btn--*` (8): `.pbi-btn--surface`, `.pbi-btn--icon`, `.pbi-btn--brand`, `.pbi-btn--brand-soft`, `.pbi-btn--placeholder`, `.pbi-btn--subtle-shadow`, `.pbi-btn--accent-outline`, `.pbi-btn--dark` | The named button presets of the source (Power BI `visualStyles.actionButton`). |
<!-- usage:end classes -->

Six of the 21 shape presets and five of the 9 button presets (the two defaults among them) are not specified by the source ("use text hierarchy colours" only); their values were chosen from the same author's Peaches report theme (SOURCE.md, D4). In the stylesheet each preset has a comment that says `doc` or `choice`.

## What not to override

- **Do not edit `pbi-theme.css`.** It is generated (`scripts/build_design_systems.py`) and a test compares it with the engine.
- **Do not set single engine colours by hand** for backgrounds, text, borders, the accent family or the filter pane. They are computed together: text contrast is judged against `bg1`, the focus colour against `bg2` and `white`, the Brand button text against `accent_500`. Change the three brand colours and take all 39 values from `generatePalette`.
- **Do not leave `--pbi-focus` and `--pbi-on-accent` at the stylesheet's values when you change the accent.** They are literals for the example brand. `paletteToCssVariables` includes both.
- **Do not set `data-mode="dark"` without the dark palette** when you use your own brand: the attribute switches to the example brand's dark values. Either generate with `mode: 'dark'` and set those values (inline values win over the attribute's rule), or keep the attribute only for `color-scheme`.
- **Do not put the attributes on a child.** `data-mode`, `data-mood`, `data-border` and `data-resolution` are matched only on the element with `class="pbi-theme"`.
- **Do not reuse the unprefixed names** `--title-*`, `--subtitle-*`, `--line-*` and `--hover-*` for your own purposes inside the theme.

## Sizing and responsive behaviour

- Nothing in the stylesheet is responsive. Shapes are blocks that fill their container; buttons are `inline-flex` with a minimum height of 2.25 rem.
- Text classes are point sizes for a fixed report canvas (21 pt callout at 1280 × 720). On a page that scrolls, choose your own sizes or scale them.
- Accent bars are 4 px thick and dividers 1 px; a vertical divider has a minimum height of 2 rem, a left accent bar needs a height from you.
- The example page wraps its rows; at 390 px the three cards stack.

## Interaction and accessibility

What you can rely on:
- `.pbi-theme :focus-visible` and `.pbi-btn:focus-visible` draw a 2 px outline in `--pbi-focus`, 2 px away from the element.
- `.pbi-btn:disabled` has its own colours and `cursor: not-allowed`; hover does not apply to it.
- `prefers-reduced-motion: reduce` removes the 120 ms button transition. `forced-colors: active` gives buttons a `ButtonText` border, focus a `Highlight` outline and dividers `CanvasText`.
- `ratio(a, b)` lets you check any pair of the generated palette.

Known gaps:
- Without an accessibility mode the source rules do not guarantee contrast. For the example brand, light mode: `text_muted` on `bg1` 3.55:1, the accent on white 1.78:1, Badge text 3.08:1, border on `bg1` 1.49:1 (SOURCE.md, N-pbi-2). Use `wcag-aa` or check with `ratio`.
- `wcag-aa` darkens `border_primary` to 3:1, which makes every border clearly visible (N-pbi-11), and may change the brand colour in `data_1` (in the example `#e8833a` becomes `#e57321`).
- Text on the Brand button is white or `text_primary`, whichever contrasts more; with a light accent in dark mode neither is readable (N-pbi-9).
- Not run: a screen reader, Firefox, Safari, a real Windows contrast theme.

## Limits and deviations worth knowing

- A grey, black or white primary has no hue; the engine uses hue 0 with the fixed saturations of the source, so the neutrals come out slightly red (`#808080` gives `text_black` `#1a1414`). `meta.warnings` says so; the palette is the source's formula, unchanged (N-pbi-13).
- Borders, shadow and disabled colours have no dark formula in the source: dark mode keeps the light greys (N-pbi-7).
- The engine exists twice, in JavaScript here and in Python in the build script; a test compares both on 50 combinations of colours, mode and accessibility mode.
- The owner has not reviewed this look; its status is `SOURCE_ADAPTATION_PENDING`.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[DESIGN-pbi-theme.md](./DESIGN-pbi-theme.md) · [SOURCE.md](./SOURCE.md) · [pbi-theme.css](./pbi-theme.css) · [pbi-theme-engine.mjs](./pbi-theme-engine.mjs) · [specimen.html](./specimen.html) · [design-system-pbi-theme.input.schema.json](./design-system-pbi-theme.input.schema.json) · [usage-example-pbi-theme.html](./usage-example-pbi-theme.html) · catalogue: [`catalog/visual-fidelity/design-systems.json`](../../../catalog/visual-fidelity/design-systems.json) · evidence: [`docs/evidence/vf-07/`](../../../docs/evidence/vf-07/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)
