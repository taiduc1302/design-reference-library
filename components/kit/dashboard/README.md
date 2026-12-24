# Dashboard kit

Parts of a report page in the look of the City Sustainability Scorecard port, fed by plain JSON.

```html
<link rel="stylesheet" href="components/kit/dashboard/kit-dashboard.css">
<div id="card" style="width:222px"></div>
<script type="module">
import { mountStatCard } from './components/kit/dashboard/index.mjs';

const view = mountStatCard(document.querySelector('#card'), {
  icon: { paths: ['M3 12h18M12 3v18'] },
  value: '91.4 %', label: 'On-time departures',
  tone: { delta: -1.2, goodWhen: 'up' },
  rows: [{ label: 'vs last year', value: '-1.2 pts', tone: 'bad', emphasis: true }],
  explanation: { title: 'Punctuality', body: ['Down ', { strong: '1.2 points' }, ' on last year.'] },
});
// view.update(nextInput); view.destroy();
</script>
```

`kit-dashboard.css` is the only sheet to link: it imports the port's stylesheets.

Live pages (serve the repository root over HTTP): [`examples/items.html`](./examples/items.html) shows every item with stress states, [`examples/ferry-dashboard.html`](./examples/ferry-dashboard.html) is a whole page.

## Items

| Item (`render…` / `mount…`) | Input | Reference size |
|---|---|---|
| `StatCard` | icon, value, label, up to 4 rows, explanation that flips up on hover, focus or tap | 222 × 173 |
| `PageHeader` | title, up to 6 `{ label, value, accent? }` | 817 × 63 |
| `ChartHeader` | pill, title, headline, sub line; text segments with tones and trend icons | 560 × 159 |
| `Toggle` | 2–6 `{ id, label }`, `active` | 220 × 25 |
| `TileSlicer` | title, 2–8 `{ id, label, image? / art? / colors? }`, `active` | 369 × 345 |
| `ReportShell` | navigation (1–12 pages), header, up to 3 actions, background frames, positioned visuals | 1280 × 720, scales |

The full input of each item is in the comment at the top of its module. `renderKitItem(type, input)` renders an item by name, which lets the shell take a page as plain data: `visuals: [{ id, x, y, w, h, item: { type: 'stat-card', input } }]`.

Options shared by the items: `width`, `height`, `bare` (fragment without the host box), `placeholder` for missing values and, on `StatCard`, `PageHeader` and `ChartHeader`, `palette` (colour roles).

## Report shell

- The shell is controlled: `onNavigate(pageId)`, `onSelect({ control, id, visual })` and `onAction(actionId)` report what the reader did; call `update(nextInput)` to change the page. Focus stays on the same control.
- From 1000 px up the page is the author's canvas, scaled to the container. Below that the visuals stack; `stack: { span, height, order, surface, hide }` on a visual adjusts how.
- **`html` slots and `overlay` are trusted markup.** Put a kit chart or your own component there, never raw user input. Everything else is escaped.

## Behaviour and accessibility

- The stat card's explanation opens on hover, keyboard focus and tap; Esc closes it. Tap and Esc need the mount function.
- Toggles use `aria-pressed`; tiles are a radio group with arrow keys. Every tile is also a Tab stop.
- Long titles in the page header end in an ellipsis on wide pages and wrap in narrow containers.
- Type is the author's: 9–12 px in many places. That is small for body reading.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme, touch devices.

## Where the look comes from

"City Sustainability Scorecard" by Gus Bavia, MIT ([licence copy](./LICENSE-city-sustainability-scorecard.txt)), `gusbavia/city-sustainability-scorecard` at `87020be37c73b8b5e34c91407919987e55e75780`. Every module exports `DERIVED_FROM` with the port function it reuses and the source paths. Image and URL checks come from the Peaches KPI row port ([licence copy](./LICENSE-the-world-of-peaches.txt)).

[`presets/city.mjs`](./presets/city.mjs) maps the source report's own content onto these inputs. It exists for the equivalence proof; do not start from it for your own data.

The generic functions added to `city-dashboard/` for the kit (`renderNavigator`, `renderToggleGroup`, `renderTileSlicer`, `shellFrameSvg` and others) return the port's markup for the report's own lists.

## Checks

- `node --test components/tests/kit-dashboard.test.mjs`
- `python scripts/qa_kit_dashboard.py` — pixel equivalence with the port, the example pages at 1440 / 1024 / 768 / 390 / 320 px with and without reduced motion, interaction, hostile host CSS. Evidence: [`docs/evidence/kit-dashboard/`](../../../docs/evidence/kit-dashboard/).

Not built: filter, notification and insight panels for free content, tables. The ports [`city-notifications-panel`](../../fidelity/city-notifications-panel/) and [`city-performance-insight`](../../fidelity/city-performance-insight/) keep the author's wording.
