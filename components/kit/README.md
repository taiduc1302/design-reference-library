# Kits — the ported look with your own content

The ports in [`components/fidelity/`](../fidelity/) reproduce specific published pages: their labels, units and thresholds are the author's. The kits reuse the ports' markup, styles and geometry behind plain JSON inputs, so another project can show its own data in the same look.

| Kit | What it holds | Look taken from |
|---|---|---|
| [`dashboard/`](./dashboard/README.md) | stat card, page header, chart header, toggle, tile slicer, filter panel, notification panel, insight panel, data table, report shell | City Sustainability Scorecard |
| [`charts/`](./charts/README.md) | line chart, bar and column chart, sparkline, delta pill | City Sustainability Scorecard, Assisted Report, Peaches report (one style each) |
| [`icons/`](./icons/README.md) | 82 icons as inline SVG strings | Lucide (vendored, ISC and MIT) |
| [`type/`](./type/README.md) | default typeface with tabular figures, and a six-step scale | Inter (vendored, OFL) |

Rules the dashboard and chart kits follow:

- **No copies.** A kit imports the port's drawing functions and stylesheet. Fed the source report's content, a kit item gives the port's own output: the QA scripts require 0 changed pixels. Where a port's function holds the author's wording (the dashboard kit's three panels), the kit writes the same markup itself and a test compares the strings. The dashboard kit's data table is original code and has no port to be compared with.
- `render…(…)` returns an HTML string without touching the DOM; `mount…(target, …)` adds the behaviour and returns `{ update, destroy }`.
- Every caller string is escaped. Wrong input throws an error that names the path of the value and what was expected.
- All example data is a fictional ferry operator, "Harbourline Ferry Network".

**Status.** A kit is a generalisation, not a port: the fidelity states do not apply to it, and the owner has not reviewed the look yet. Checked in Chromium only (see each README).

Files to copy into another project: `python scripts/export_component.py --id kit-dashboard,kit-charts,kit-icons,kit-type --out <folder>` (see [`docs/USING_THIS_LIBRARY.md`](../../docs/USING_THIS_LIBRARY.md)).
