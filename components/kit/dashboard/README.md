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
| `FilterPanel` | title, 1–8 groups of single choice (a select) or multiple choice (checkboxes), summary of what is active, Clear, optional Apply | 234 × 720 as the report's pane; as a block it is as tall as its content |
| `ReportShell` | navigation (1–12 pages), header, up to 3 actions, background frames, positioned visuals, a kit panel as the pane over the page | 1280 × 720, scales |

The full input of each item is in the comment at the top of its module. `renderKitItem(type, input)` renders an item by name, which lets the shell take a page as plain data: `visuals: [{ id, x, y, w, h, item: { type: 'stat-card', input } }]`.

Options shared by the items: `width`, `height`, `bare` (fragment without the host box), `placeholder` for missing values and, on `StatCard`, `PageHeader` and `ChartHeader`, `palette` (colour roles).

## Filter panel

```js
import { mountFilterPanel } from './components/kit/dashboard/index.mjs';

mountFilterPanel(element, {
  title: 'Filters',
  groups: [
    { id: 'season', label: 'Season', options: [{ id: 's26', label: 'Summer 2026' }, { id: 'w25', label: 'Winter 2025–26' }], none: { option: 'All seasons', summary: 'All seasons' } },
    { id: 'route', label: 'Routes', type: 'multiple', value: ['kestrel'], options: [{ id: 'kestrel', label: 'Kestrel Sound' }, { id: 'marrow', label: 'Marrow Point' }] },
  ],
}, { onApply: ({ values }) => showRows(values) });   // values: { season: 's26' | null, route: ['kestrel', …] }
```

- `onApply({ values })` gives the values to filter by: after every change, or only on the Apply button when `actions.apply` names one. `onChange({ values, group, reason })` reports every change of the controls, `onClose()` the close button and Esc. The same three leave the panel as bubbling events `kd-filter-apply`, `kd-filter-change` and `kd-filter-close`.
- The kit does not filter anything: it reports the choice. `filterValues(input)` gives the values of an input without a browser.
- Keyboard: the select and every checkbox are native controls (Tab, arrow keys, Space); Clear and Apply are buttons. A button that has nothing to do is `aria-disabled` and stays in the Tab order.
- For assistive technology: the panel is a group named by its title, a multiple-choice list is a group named by its label and described by its hint, and the summary of active filters is a live region.
- `renderFilterPanel` is a block for a page column: it takes the width of its container, also at 390 px. In a report shell pass `overlay: { item: { type: 'filter-panel', input } }`: the panel is then the report's pane, a modal dialog with the dimmed page and a close button; below 1000 px it is a sheet at the left edge that stays in view while the page scrolls. The shell moves focus into the pane and back, keeps Tab inside it, and reports the choice through `onFilter` and a request to close through `onAction('close')`.
- The pane is the author's 220 × 700 px box as a minimum. More groups make it longer and its frame scrolls.
- Contrast: hints (10 px at 50 % white) and the footnote (8 px at 40 % white) are the author's and are below 4.5:1 on the navy. Do not put anything a reader must see there.

## Report shell

- The shell is controlled: `onNavigate(pageId)`, `onSelect({ control, id, visual })` and `onAction(actionId)` report what the reader did; call `update(nextInput)` to change the page. Focus stays on the same control.
- From 1000 px up the page is the author's canvas, scaled to the container. Below that the visuals stack; `stack: { span, height, order, surface, hide }` on a visual adjusts how.
- **`html` slots and `overlay` are trusted markup.** Put a kit chart or your own component there, never raw user input. Everything else is escaped.

## Behaviour and accessibility

- The stat card's explanation opens on hover, keyboard focus and tap; Esc closes it. Tap and Esc need the mount function.
- Toggles use `aria-pressed`; tiles are a radio group with arrow keys. Every tile is also a Tab stop.
- A header action of the shell can say that its pane is showing: `expanded: true` writes `aria-expanded`.
- Long titles in the page header end in an ellipsis on wide pages and wrap in narrow containers.
- Type is the author's: 9–12 px in many places. That is small for body reading.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme, touch devices.

## Where the look comes from

"City Sustainability Scorecard" by Gus Bavia, MIT ([licence copy](./LICENSE-city-sustainability-scorecard.txt)), `gusbavia/city-sustainability-scorecard` at `87020be37c73b8b5e34c91407919987e55e75780`. Every module exports `DERIVED_FROM` with the port function it reuses and the source paths. Image and URL checks come from the Peaches KPI row port ([licence copy](./LICENSE-the-world-of-peaches.txt)).

[`presets/city.mjs`](./presets/city.mjs) maps the source report's own content onto these inputs. It exists for the equivalence proof; do not start from it for your own data.

The generic functions added to `city-dashboard/` for the kit (`renderNavigator`, `renderToggleGroup`, `renderTileSlicer`, `shellFrameSvg` and others) return the port's markup for the report's own lists.

The filter panel is the exception to "import, do not copy": the port's `renderFilterPanel` holds the author's wording, so `filter-panel.mjs` writes the same markup from the input. A test compares the two strings for the report's own content, and the QA script the pixels.

## Checks

- `node --test components/tests/kit-dashboard.test.mjs`
- `python scripts/qa_kit_dashboard.py` — pixel equivalence with the port, the example pages at 1440 / 1024 / 768 / 390 / 320 px with and without reduced motion, interaction (the filter panel by keyboard, and as the pane of the shell at 1440 and 390 px), hostile host CSS. Evidence: [`docs/evidence/kit-dashboard/`](../../../docs/evidence/kit-dashboard/).

Not built: notification and insight panels for free content, tables. The ports [`city-notifications-panel`](../../fidelity/city-notifications-panel/) and [`city-performance-insight`](../../fidelity/city-performance-insight/) keep the author's wording.
