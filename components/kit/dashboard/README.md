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

**See it.** What there is to open depends on the copy you have:

- *An exported copy* (made with `scripts/export_component.py`): `examples/kit-dashboard.html` at the top of the export, a whole page with fictional data. For one item, mount its `EXAMPLE_…` input, for example `mountDataTable(element, EXAMPLE_DATA_TABLE)`; `index.mjs` exports one per item.
- *The library itself* (serve its root over HTTP): [`components/kit/dashboard/examples/items.html`](./examples/items.html) shows every item with stress states, [`components/kit/dashboard/examples/ferry-dashboard.html`](./examples/ferry-dashboard.html) is the whole page. An export carries both pages too. The City preset, the tests, the QA script and the evidence pictures named below stay in the library.

## Items

| Item (`render…` / `mount…`) | Input | Reference size |
|---|---|---|
| `StatCard` | icon, value, label, up to 4 rows; optional explanation that flips up on hover, focus or tap | 222 × 173 |
| `PageHeader` | title, up to 6 `{ label, value, accent? }` | 817 × 63 |
| `ChartHeader` | pill, title, headline, sub line; text segments with tones and trend icons | 560 × 159 |
| `Toggle` | 2–6 `{ id, label }`, `active` | 220 × 25 |
| `TileSlicer` | title, 2–8 `{ id, label, image? / art? / colors? }`, `active` | 369 × 345 |
| `FilterPanel` | title, 1–8 groups of single choice (a select) or multiple choice (checkboxes), summary of what is active, Clear, optional Apply | 234 × 720 as the report's pane; as a block it is as tall as its content |
| `DataTable` | caption, 1–24 columns (key, label, align, number format, sortable), up to 5000 rows; sort, text filter, pages, sticky first column, selection, empty states | fluid; a card per row at 520 px and less |
| `InsightPanel` | headline, text with highlighted values, optional explanation line, rule colour | 471 × 210 in the report; as tall as its content otherwise |
| `NotificationPanel` | title, subtitle, badge, 0–8 toned cards (label, meta, title, text with highlighted values), a light closing card, an empty state | 280 × 720; `height: 'auto'` follows the content |
| `BarList` | title, up to 50 `{ label, value, note?, href?, tone? }`; sorted, on one common scale from zero | fluid, 320 px and more |
| `StatusDot` | `{ label, tone, detail? }`, or a named list of up to 24 | as wide as its words |
| `Tracker` | title, up to 400 `{ label, tone, detail? }` in the order of time, the names of the states | fluid; as many marks in a row as fit |
| `ProgressRing` | label, value of a whole, optional target and caption; words under or beside it | 112 px ring, `size` 64–240 |
| `Timeline` | title, up to 100 events `{ time, title, body?, tone?, current?, group? }` | fluid; the time stands above the event at 420 px and less |
| `EmptyState` | title, text, kind (`empty`, `search`, `error`), up to 2 actions | fluid, 160 px high or more |
| `Skeleton` | the name of a kit item (or `block`) whose data is loading, optional sample input | that of the item |
| `ReportShell` | navigation (1–12 pages), header, up to 3 actions, background frames, positioned visuals, a kit panel as the pane over the page | 1280 × 720, scales |

The full input of each item is in the comment at the top of its module. `renderKitItem(type, input)` renders an item by name, which lets the shell take a page as plain data: `visuals: [{ id, x, y, w, h, item: { type: 'stat-card', input } }]`.

Options shared by the items: `width`, `height`, `bare` (fragment without the host box), `contrast` (next section), `placeholder` for missing values and, on `StatCard`, `PageHeader` and `ChartHeader`, `palette` (colour roles).

## Contrast: use `contrast: 'aa'` when people have to read the page

The default look is the source report's, and part of its text is below the 4.5:1 that WCAG 2 AA asks for: the stat card's row labels (`#999999`, 2.85:1), its red (`#C75B5B`, 4.14:1), the notes in its explanation, white wording on light tiles, hints and footnote of the filter panel, dates and the red badge of the notification panel, the green of the insight panel, disabled buttons. A page with these fails a contrast check.

```js
mountStatCard(element, input, { contrast: 'aa' });       // one item
mountReportShell(element, page, { contrast: 'aa' });     // a whole page: header, visuals and pane
```

```html
<html data-kd-contrast="aa">                             <!-- or once for every kit item on the page -->
```

- Use it for every page that goes to readers, and always when the page must pass an accessibility check. Leave it out only when you need the source report's exact colours.
- Every text of every kit item then reaches at least 4.5:1 on what is painted behind it, also inside an open explanation, under the pointer and on a button with nothing to do. Size, weight and layout do not change; white wording on a tile gets a dark plate, so that any picture works.
- With your own `palette`, a role below 4.5:1 on white is refused with an error that names it. The attribute on the page cannot check that: it only replaces the source report's colours. `contrastRatio(text, background)` gives you the figure for a colour of your own.
- `InsightPanel` and `ChartHeader` have no background of their own: the figures hold on white and on the shell's light grey (`#F7F7F9`), not on a darker surface of yours.
- The focus ring of every control on a light surface is darker too: `#0066CC` instead of the source report's `#04A8D1`, which is 2.78:1 on white and below the 3:1 that a ring needs. The report's filter pane is solid instead of glass, so that no text of the page shows behind the filters.
- The rings of the header icons, the toggle and the close button lie inside the control, because the box around them cuts off a ring outside; the pressed button of a toggle gets a white one, and the ring of a stat card lies above its explanation.
- Text, rings and that pane only. Borders and dots keep the source report's colours. Markup in your own `html` slots is yours.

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
- Contrast: hints (10 px at 50 % white) and the footnote (8 px at 40 % white) are the author's and are below 4.5:1 on the navy, more so in the pane, which lets the page shine through. Use `contrast: 'aa'`, or put nothing there that a reader must see.

## Data table

```js
import { mountDataTable } from './components/kit/dashboard/index.mjs';

const table = mountDataTable(element, {
  caption: 'Routes, summer 2026',
  columns: [
    { key: 'route', label: 'Route' },                                                    // first column: names the row, stays in view
    { key: 'punctuality', label: 'On time', format: { decimals: 1, suffix: ' %' } },     // numeric: right-aligned, tabular figures
    { key: 'change', label: 'Change', format: { decimals: 1, signed: true, suffix: ' pts' }, tone: { goodWhen: 'up' } },
    { key: 'vessel', label: 'Vessel class', sortable: false },
  ],
  rows: [{ id: 'kestrel', route: 'Kestrel Sound', punctuality: 92.4, change: 3.3, vessel: 'Double-ended' }],
  state: { sort: { key: 'punctuality', dir: 'desc' }, pageSize: 10 },
  features: { selection: true },
}, { onChange: (state, { reason }) => save(state) });   // state: { sort, filter, page, pageSize, selected }
```

- This item is original code, not a port: there is nothing of the City report in it but the colours and the focus ring. Ideas came from the descriptions of TanStack Table (one plain state object), Blueprint and Ant Design (fixed first column, selection count) and bootstrap-table (card view); no code was copied or read.
- **State.** The table is a function of rows and one state object. The mounted table keeps that state and reports every change (`onChange`, event `kd-table-change`); `update(nextInput)` brings new rows and keeps the reader's sort, filter and selection unless `nextInput.state` is given. Without a browser, `tableView(input)` gives the rows of the page and the counts and `nextTableState(view, action)` the next state.
- **Sorting.** A header is a button: a click, Enter or Space goes ascending, descending, original order; the header cell carries `aria-sort`. Numbers sort by value, with or without `format`; text without regard to case, with the digits in it as whole numbers; a column that holds both has its numbers first. Missing values are always last. Send numbers as numbers: `'-3'` or `'1.5'` in quotes is text and sorts like a version (`'1.9'` before `'1.10'`).
- **Number format.** `format: { decimals, group, decimal, prefix, suffix, signed }`; the defaults draw 1,234.5. With decimals the two signs must differ, so for 1.234,5 give both: `{ decimals: 1, group: '.', decimal: ',' }`. The bar list takes the same format.
- **Filter.** Every word typed must occur in the row, in any column, as it is drawn ("94.8", not 94.8000). A number is also found the way it is typed on a keyboard: 184200 for 184,200 and -2.4 for −2.4. The field keeps its focus while the rows change. On paper it is not there: what was typed follows the line that counts the rows.
- **Pages.** Previous and Next with "Page 2 of 5"; a button at the end is `aria-disabled` and keeps the focus. `features.pagination: false` shows every row.
- **Selection** (`features.selection`). A checkbox per row and one for the page (mixed when part of it is chosen). The selection survives sorting, filtering and paging; it holds the rows' ids, so give each row an `id` (a row without one is known by its position). The status line says "3 selected · 1–10 of 48 rows" and is a live region.
- **Sticky first column.** When the columns need more room than there is, the region scrolls sideways under the first column and becomes a Tab stop. A button that the keyboard reaches is scrolled out beside that column until it is seen whole, and the columns the reader scrolled to stay in view when the rows are drawn anew.
- **Narrow container (520 px and less, so also 390 px screens).** No sideways scrolling: each row is a card, the first cell its title, every other cell a line with the column label at the left. The column headers are hidden there; a "Sort by" select takes their place. With `features.selection` the checkbox for the whole page stands above the cards, with its words beside it.
- **Empty.** No rows at all: `empty.title` and `empty.text`. No row matches the filter: a message with a "Clear filter" button.
- **Colours and theme.** The table takes the page's `--look-…` colours and typeface where they are set (the table of names is in `components/kit/README.md`), a property of its own wins over them (`.cty .kd-table { --kd-t-accent: … }`, on the table and not on `:root`). `{ theme: 'dark' }` or `'auto'` as an option draws it dark; the other items of this kit are light only, as the source report is.
- **Text.** Every cell, label and caption is escaped. `labels` replaces the English wording of the controls (see `TABLE_LABELS`).
- Limits: one text filter for all columns (no filter per column), no grouping, no column resizing or reordering, no virtual scrolling (5000 rows are sorted and filtered in memory; only a page is drawn), cells hold text, not markup. `roles` are written out so that the table keeps its meaning for assistive technology when the card view changes its display; that was not tested with a screen reader.

## Insight panel

```js
renderInsightPanel({
  title: 'Kestrel Sound runs ahead of the network',
  body: ['On-time departures reached ', { value: '92.4 %' }, ', ', { value: '3.3 points above', tone: 'good' }, ' the network average.'],
  explanation: 'Each measure is compared with the mean of the nine routes for the same months.',
});
```

- `{ value }` highlights a figure in the accent blue; `tone: 'good'` or `'bad'` makes it green or red. `{ strong }` is semibold text. `tone` on the panel colours the rule at the left.
- The kit writes what you give it: the sentence is yours. The port composes the author's sentence from five scores; `cityPerformanceInsight` in the City preset shows that mapping.
- `headingLevel` (2–6, default 3) fits the headline into your page's outline.
- Colour is never the only carrier here: say "above" or "fell" in the words too.

## Notification panel

```js
renderNotificationPanel({
  title: 'Service notices', badge: { text: '2 notices', tone: 'critical' },
  items: [
    { tone: 'critical', label: 'Disruption', meta: 'Today', title: 'North Skerries suspended', body: ['Swell above ', { value: '2.5 m' }, '.'] },
    { tone: 'warning', title: 'Old Quay ramp closed for inspection' },
  ],
});
```

- Only `title`, `items` and each item's `title` are required. Every other text (subtitle, badge, label, meta, body, the closing card) is left out when you do not give it: no empty element, no "undefined". A part that is required and missing throws an error that names it, for example `notifications.items[1].title`.
- Tones are `critical`, `warning` and `info` (the author's red, amber and blue); each has a default icon, or name one of `NOTIFICATION_ICONS` or pass `{ paths }`.
- The author's panel holds three cards. With more, the cards keep their size and the list scrolls; it is then a Tab stop. `height: 'auto'` makes the panel as tall as its content instead.
- No item and no closing card: the panel shows `empty` (default "No notifications") as a status.
- In a report shell pass `overlay: { item: { type: 'notification-panel', input } }` for the report's pane at the right edge (a modal dialog; the shell handles focus, Esc and `onAction('close')`).
- The cards have no buttons or links: this is a panel to read.

## Bar list, status dot, tracker, progress ring, timeline, empty state

Six small blocks in the kit's look. They are original code without a port behind them; their text reaches 4.5:1 without the `contrast` option.

```js
import { mountBarList, mountProgressRing, mountEmptyState } from './components/kit/dashboard/index.mjs';

mountBarList(a, { title: 'Passengers by route', valueLabel: 'June 2026', limit: 5, items: [{ label: 'Kestrel Sound', value: 184200 }, { label: 'Gull Rock', value: 27500 }] });
mountProgressRing(b, { label: 'On-time departures', value: 92.4, decimals: 1, target: 95 });
mountEmptyState(c, { kind: 'search', title: 'No sailings match these filters', actions: [{ id: 'clear', label: 'Clear filters' }] }, { onAction: (id) => {} });
```

- **Bar list**: for a ranking with long names. Bars start at zero and share one scale; negative values are refused, missing ones stand last without a bar. `max` sets the value of a full bar (100 for percentages). `limit` shows the first ones and says how many are left out. It is a real list: the values are text, the bars decoration.
- **Status dot**: the words are required, because colour alone says nothing to many readers; each tone also has its own shape. `hideLabel` keeps them for screen readers and as a tooltip, which touch and keyboard users do not get: use it where the words stand elsewhere on the page. `pulse` stops with reduced motion.
- **Tracker**: one mark per day, trip or delivery, to see when something went wrong and how often. `words` names every state in use; the legend counts them, and each state has its own mark (whole, short, broken, hanging, hollow). Give the reason of a bad day as `detail`: the details stand in a list that opens, because a tooltip reaches neither a finger nor the keyboard. It counts states and computes no rate; write one into `display` if you have it. Up to 31 marks stand in one row with the first and the last label under its ends; more may wrap, and then one line says "from – to".
- **Progress ring**: for one share of one whole. Above the whole the ring is full and the figure says 124%; 99.7% reads ">99%", not 100%. For several shares side by side take a bar list: lengths compare better than arcs.
- **Timeline**: draws the events in the order you give. `datetime` is the same moment for machines; a day that does not exist (31 February) is refused. `group` puts a heading over a run of events (a day, a phase), `current` marks one with the word "Now". The distance between marks is not proportional to time.
- **Empty state**: say what is missing and what to do about it. `search` and `error` are marked as a status (`role="status"`), so that a screen reader can announce them; an empty list is not.
- `headingLevel` (2–6, default 3) fits the titles of bar list, tracker, timeline and empty state into your page's outline.
- Bar list, tracker, timeline and empty state bring a white surface; put the status dot and the ring on a surface of yours. In a report shell all of them take the width of their frame. Give it enough height too: a bar list, a tracker, a timeline or an empty state in a frame that is too low scrolls, the other two are cut.

## Skeleton: while the data is loading

```js
import { mountSkeleton, mountDataTable } from './components/kit/dashboard/index.mjs';

mountSkeleton(element, { item: 'data-table', input: tableWithTypicalWords, label: 'Loading routes' });
const table = mountDataTable(element, await loadRoutes());   // the same element: nothing moves
```

- The item draws itself, then its words become bars of the same length and its icons plain shapes. So every item of the kit has a skeleton, with the item's own size.
- Give `input` the shape you expect: the same number of rows and words of about the same length. Without it a typical shape stands in (`SKELETON_INPUTS`), which is seldom as high as yours. A text that just fits its line can take one line more or less than its bars.
- `{ item: 'block', height: 225 }` is a plain box for a chart or a part of your own.
- The drawing is hidden from assistive technology and takes no focus and no click; `label` is there as a status instead. Nothing says "loaded" afterwards: announce it, or move the focus, where a reader waits for it. For less than about a second of waiting show nothing.
- In a report shell use it as a visual: `item: { type: 'skeleton', input: { item: 'stat-card' } }`.

## Report shell

- The shell is controlled: `onNavigate(pageId)`, `onSelect({ control, id, visual })` and `onAction(actionId)` report what the reader did; call `update(nextInput)` to change the page. Focus stays on the same control.
- From 1000 px up the page is the author's canvas, scaled to the container. Below that the visuals stack; `stack: { span, height, order, surface, hide }` on a visual adjusts how.
- **`html` slots and `overlay` are trusted markup.** Put a kit chart or your own component there, never raw user input. Everything else is escaped.

## Behaviour and accessibility

- The stat card's explanation opens on hover, keyboard focus and tap; Esc closes it. Tap and Esc need the mount function. A card without `explanation` looks the same at rest, does not move and is not a Tab stop.
- Toggles use `aria-pressed`; tiles are a radio group with arrow keys. Every tile is also a Tab stop.
- A header action of the shell can say that its pane is showing: `expanded: true` writes `aria-expanded`.
- Long titles in the page header end in an ellipsis on wide pages and wrap in narrow containers.
- Type is the author's: 9–12 px in many places. That is small for body reading.
- Checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library). Touch is emulated. Not run: screen readers, a real Windows contrast theme, a real phone.

## Where the look comes from

"City Sustainability Scorecard" by Gus Bavia, MIT ([licence copy](./LICENSE-city-sustainability-scorecard.txt)), `gusbavia/city-sustainability-scorecard` at `87020be37c73b8b5e34c91407919987e55e75780`. Every module exports `DERIVED_FROM` with the port function it reuses and the source paths; for the data table and the blocks it says `original: true` and names the projects the idea came from. Image and URL checks come from the Peaches KPI row port ([licence copy](./LICENSE-the-world-of-peaches.txt)).

`presets/city.mjs` (library only) maps the source report's own content onto these inputs. It exists for the equivalence proof; do not start from it for your own data.

The generic functions added to `city-dashboard/` for the kit (`renderNavigator`, `renderToggleGroup`, `renderTileSlicer`, `shellFrameSvg` and others) return the port's markup for the report's own lists.

The panels are the exception to "import, do not copy": the port's `renderFilterPanel` holds the author's wording and its `renderNotificationsPanel` needs every part, and its `renderPerformanceInsight` composes the author's sentence, so `filter-panel.mjs`, `notification-panel.mjs` and `insight-panel.mjs` write the same markup from the input. A test compares the two strings for the report's own content, and the QA script the pixels.

## Checks

Run them in the library; an exported copy has neither the scripts nor the pictures.

- `node --test components/tests/kit-dashboard.test.mjs`
- `python scripts/qa_kit_dashboard.py` — pixel equivalence with the port, the example pages at 1440 / 1024 / 768 / 390 / 320 px with and without reduced motion, interaction (the filter panel by keyboard, the scrolling notification list, both as the pane of the shell at 1440 and 390 px, the data table by mouse and keyboard and as cards at 390 px; the length of every bar, the painted arc, the line of the timeline and the size of every skeleton against its item), hostile host CSS, one word of 100 characters in every text field at 1440 and 320 px, and with `contrast: 'aa'` the contrast of every text and of the focus ring of every kind of control at 1440 and 390 px. Evidence: `docs/evidence/kit-dashboard/`.

Not built: a category bar (of the sweep's list); a filter per column, grouped rows and cells with graphics in the table (the port's ranking table has in-cell images: [`city-ranking-cells`](../../fidelity/city-ranking-cells/)).
