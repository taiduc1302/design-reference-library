# Kits — the ported look with your own content

The ports in [`components/fidelity/`](../fidelity/) reproduce specific published pages: their labels, units and thresholds are the author's. The kits reuse the ports' markup, styles and geometry behind plain JSON inputs, so another project can show its own data in the same look.

| Kit | What it holds | Look taken from |
|---|---|---|
| [`dashboard/`](./dashboard/README.md) | stat card, page header, chart header, toggle, tile slicer, filter panel, notification panel, insight panel, data table, report shell | City Sustainability Scorecard |
| [`charts/`](./charts/README.md) | line chart, bar and column chart, sparkline, delta pill; stacked bars, donut, waterfall, calendar heatmap, bullet, scatter | City Sustainability Scorecard, Assisted Report, Peaches report (one style each); the second group is the kit's own code in the City colours |
| [`schedule/`](./schedule/README.md) | Gantt chart with calendar, links, float and critical path, from JSON or plain text | none, original |
| [`overlays/`](./overlays/README.md) | tooltip, menu, dialog, tabs, toast, command menu | none, original |
| [`print/`](./print/README.md) | letter, report and one-pager as pages or PDF | none, original |
| [`deck/`](./deck/README.md) | presentation with a player, as one HTML file or PDF | none, original |
| [`diagram/`](./diagram/README.md) | flow, architecture with lanes, sequence and quadrant from JSON or Mermaid text | none, original |
| [`data/`](./data/README.md) | a CSV file as the source of a page: reading, sums by month or column, rates, change against the period before | none, original |
| [`motion/`](./motion/README.md) | reveal, travelling lists, times and rules for motion | none, original |
| [`skeleton/`](./skeleton/README.md) | loading states measured from the real component | none, original |
| [`map/`](./map/README.md) | places, lines and areas from GeoJSON with zoom, scale and attribution; tiles only if you name a server | none, original |
| [`site/`](./site/README.md) | a public page: head, hero, figures, rows with pictures, comparison, questions, footer | none, original |
| [`forms/`](./forms/README.md) | forms with labels, checks and errors that say what to do; the same check for a server | none, original |
| [`tour/`](./tour/README.md) | steps that show a page to somebody new | none, original |
| [`icons/`](./icons/README.md) | 82 icons as inline SVG strings | Lucide (vendored, ISC and MIT) |
| [`type/`](./type/README.md) | default typeface with tabular figures, and a six-step scale | Inter (vendored, OFL) |

## One look for all kits

The neutral kits (all with "none, original" above, the charts with `style: 'plain'`, and the data table of the dashboard kit) take their colours and typeface from the page. Set them once:

```css
:root {
  --look-accent: #0B6B53; --look-on-accent: #FFFFFF; --look-accent-soft: #DDEEE8; --look-series-3: #4456C7;
  --look-dark-accent: #7CCBB2; --look-dark-on-accent: #0A231B; --look-dark-accent-soft: #1D4539; --look-dark-series-3: #7C8CF0;
  --look-font: 'Source Sans 3', system-ui, sans-serif;
}
```

| Name | Is |
|---|---|
| `--look-text` | text |
| `--look-muted` | text of second rank, axes, connecting lines |
| `--look-line` | hairlines |
| `--look-edge` | borders of fields and buttons; 3:1 on the surface |
| `--look-surface` | the ground under text |
| `--look-tint` | a ground a little apart: bands, hover, days off |
| `--look-accent` | the one colour: links, main buttons, the first series, bars, focus |
| `--look-accent-soft` | its pale version: bars of a schedule, the main path of a diagram, a chosen row |
| `--look-series-2` … `-6` | the further series of a chart and kinds of a map (2 to 4 there). The defaults go with a blue accent |
| `--look-on-accent` | text on the accent |
| `--look-on-series-2` … `-6` | text on a part of a stacked chart or a donut in that colour. By day white, on 5 dark (`#10192B`), because the default 5 is a gold; by night dark on all. Set it with your own series colour: 4.5:1 |
| `--look-good` | better, done |
| `--look-bad` | worse, errors |
| `--look-on-bad` | text on it |
| `--look-quiet` | what stands back in a presentation: bars that are not the point |
| `--look-font` | the typeface; load it yourself |

The same names after `--look-dark-` hold for the dark theme. **Set both**, or a dark page keeps the default accent. The charts have more names for levels and bands ([list](./charts/plain-css.mjs)). The sheet of the print kit stays white, as paper is.

**Your accent must stand apart from the series.** The defaults are orange (2) and green (3): with a green accent a chart of three lines would have two green ones, and a line has nothing but its colour. So the example sets `--look-series-3` as well.

A property of one kit still wins over the look; set it on the kit's own element (`.kf { --kf-accent: … }`), because on `:root` the kit does not see it, and after the kit's stylesheet. It holds in both themes; `light-dark(#0B6B53, #7CCBB2)` gives each its own colour. The charts in style `plain` take the look only. The kits do not check your colours: text needs 4.5:1 on its ground, lines and fields 3:1; `scripts/check_consumer_page.py` measures the text on the page you built.

A kit draws in the light theme until you say otherwise: hand the same `theme` (`'light'`, `'dark'`, `'auto'`) to every kit on the page. The charts follow it only with `style: 'plain'`; their other styles refuse `'dark'` and `'auto'`.

## Rules

Rules the dashboard and chart kits follow:

- **No copies.** A kit imports the port's drawing functions and stylesheet. Fed the source report's content, a kit item gives the port's own output: the QA scripts require 0 changed pixels. Where a port's function holds the author's wording (the dashboard kit's three panels), the kit writes the same markup itself and a test compares the strings. The dashboard kit's data table is original code and has no port to be compared with.
- `render…(…)` returns an HTML string without touching the DOM; `mount…(target, …)` adds the behaviour and returns `{ update, destroy }`.
- Every caller string is escaped. Wrong input throws an error that names the path of the value and what was expected.
- All example data is a fictional ferry operator, "Harbourline Ferry Network".

**Status.** A kit is a generalisation, not a port: the fidelity states do not apply to it, and the owner has not reviewed the look yet.

## Browsers

The browser scripts are written for Chromium 151 on Windows. `python scripts/qa_in_browser.py firefox|webkit <script>` runs the same script in Firefox 159 or in WebKit 26.5, the engine of Safari, also on Windows. All kits, recipes, usage examples, the workbench and the galleries went through both; the comparisons of the ports with their sources ran in Chromium only.

- **Only Chromium can be asked** for a PDF, for real touches, and for what a screen reader is told. The scripts of print, diagram, map and tour stop at the first of these questions, so in the other two browsers a part of their checks did not run. `qa_kit_charts.py` goes on after its part for paper and counts it as a failure, and also that these two browsers do not draw a dark system palette; in Firefox a sparkline that changes under a hostile stylesheet is a third. The scripts of deck, site, motion and overlays and `qa_after_mount.py` write NOT_RUN for what they cannot ask, count it apart and go on.
- **Safari's own ways,** no faults of a page: a button gets no focus from the mouse, and Tab leaves out links until the reader turns that on. Checks that count links with Tab, or expect the focus where the mouse was, fail there for this reason (some in `qa_fidelity_design_systems.py`). `qa_local_pages.py` and `qa_kit_site.py` ask the browser first and do not count links where Tab leaves them out; `qa_kit_dashboard.py` uses the keyboard there.
- **Firefox's own ways:** Tab also stops at a list that scrolls, and after a jump to a section every round of Tab begins there. `qa_kit_dashboard.py` had five failures there until 29 December 2026. The checks were wrong, not the kit: they took the border of a card for the ground of a label, did not expect the stop at the list of the filter panel, and read the angle of the target mark of the progress ring from a matrix that Firefox gives in another scale. A sixth came and went, a shade in the scaled report shell under a hostile stylesheet: Firefox now and then draws the same page in other shades, so a pair of pictures that differs is taken again there, twice at most.
- **Not the same pixels.** Letters are drawn a little differently: on slides narrower than about 1000 px one line in fifty may break at another word in WebKit, and in Firefox two charts differ from their port by a shade that nobody sees. The WebKit build for Windows draws the bold letters of Inter as thin as the others.
- **Paper in Firefox and WebKit:** neither makes a PDF here, so the page was looked at in the window with its rules for print, after the event `beforeprint` (28 December 2026). The charts are drawn anew as wide as paper, the heading row and the words of the search stand there, as in Chromium. That the heading row comes again on the next page was seen in Chromium only. The shadow at the edge of a table that scrolls is the same in all three.
- **Touch is emulated.** `python scripts/qa_touch.py` opens every page of the kits, the recipes and the gallery as an iPhone 13 and an iPad Mini and taps, swipes, pinches, turns the screen and doubles the text; in WebKit on Windows it can only tap and turn, the rest is written down there as NOT_RUN. Where the pointer is a finger (`pointer: coarse`) the main controls are 44 px high, everything else at least 24 px, and fields have letters of 16 px, so that Safari does not enlarge the page around them; for a mouse nothing changes. An emulation is a window with touch events, not a phone: it has no thumb, no keyboard over half of the page, no address bar that comes and goes, no Safari.
- **Known limit:** the report shell of the dashboard kit scales its 1280 px canvas down in a window of 1000 to 1280 px, for example a tablet on its side; the names of its pages are 19 to 24 px high there (computed from the scale). Below 1000 px it stacks and they are 44 px.
- **Letters that do not grow:** everything drawn as SVG, because the browser does not enlarge the text inside a drawing (seen in Chromium): the charts in every style, `plain` too, the diagrams, and the names and the scale of the map. Say in the text of the page what a reader has to know from a drawing. The City look (`dashboard`, and every style of the charts but `plain`) holds its letters in boxes of fixed size and does not follow the text size a reader sets in Safari or Android; enlarging the page with two fingers works. The same holds for the ports whose cards have the size of their source (`city-dashboard`, `city-dimension-card`, `city-notifications-panel`, `city-peak-card`, `city-rank-card`, `city-tutorial`, `peaches-dashboard`, `peaches-kpi-row`, `peaches-trade-tower`), for the numbers in the circles of the deck kit's steps and for the drawn thumbnails of the gallery's front page. Everything else in the kits follows up to 200 % (`qa_touch.py` counts the texts that do not); the time axis of the schedule kit then leaves out the year of a month, or the month of a day, that has no room.
- **Nobody has looked** in Safari itself, on a phone, or with a screen reader.

Files to copy into another project: `python scripts/export_component.py --id kit-dashboard,kit-charts,kit-schedule,kit-overlays,kit-print,kit-deck,kit-diagram,kit-motion,kit-skeleton,kit-map,kit-tour,kit-data,kit-forms,kit-site,kit-icons,kit-type --out <folder>` (see [`docs/USING_THIS_LIBRARY.md`](../../docs/USING_THIS_LIBRARY.md)).
