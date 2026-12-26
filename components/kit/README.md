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

Rules the dashboard and chart kits follow:

- **No copies.** A kit imports the port's drawing functions and stylesheet. Fed the source report's content, a kit item gives the port's own output: the QA scripts require 0 changed pixels. Where a port's function holds the author's wording (the dashboard kit's three panels), the kit writes the same markup itself and a test compares the strings. The dashboard kit's data table is original code and has no port to be compared with.
- `render…(…)` returns an HTML string without touching the DOM; `mount…(target, …)` adds the behaviour and returns `{ update, destroy }`.
- Every caller string is escaped. Wrong input throws an error that names the path of the value and what was expected.
- All example data is a fictional ferry operator, "Harbourline Ferry Network".

**Status.** A kit is a generalisation, not a port: the fidelity states do not apply to it, and the owner has not reviewed the look yet. Checked in Chromium only (see each README).

Files to copy into another project: `python scripts/export_component.py --id kit-dashboard,kit-charts,kit-schedule,kit-overlays,kit-print,kit-deck,kit-diagram,kit-motion,kit-skeleton,kit-map,kit-tour,kit-data,kit-forms,kit-site,kit-icons,kit-type --out <folder>` (see [`docs/USING_THIS_LIBRARY.md`](../../docs/USING_THIS_LIBRARY.md)).
