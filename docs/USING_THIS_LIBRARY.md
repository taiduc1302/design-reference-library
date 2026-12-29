# Using this library in another project

For a person or an agent who needs a dashboard part, chart, page or token set in a different repository. Nothing here is published as a package: you copy the files you need, with their licences.

Read this first: no item has the owner's visual verdict yet, so none is `SOURCE_FAITHFUL`. The checks behind each item ran in Chromium on Windows, most of them in Firefox and WebKit too ([what that covers](../components/kit/README.md#browsers)). Your project still needs its own checks.

**For an AI agent.** The short form of this guide is the skill [`skill/design-reference-library/SKILL.md`](../skill/design-reference-library/SKILL.md): pick, read, export, mount, verify, report. Every export carries it. To make the agents of your repository use the library, paste the block of [`AGENTS_SNIPPET.md`](./AGENTS_SNIPPET.md) into its `AGENTS.md` or `CLAUDE.md`.

## Steps

1. **Find the item.** Use the first table below, or `python scripts/export_component.py --list`. The machine-readable form is [`catalog/library-index.json`](../catalog/library-index.json).
2. **Decide between a port and a kit.** A port (`components/fidelity/`) keeps the author's labels, units and thresholds; use it when your data has the same meaning. A kit (`components/kit/`) takes your own wording; start there for any other subject.
3. **Export it** from a checkout of this library:

   ```bash
   python scripts/export_component.py --id kit-dashboard,kit-charts --out ../my-app/vendor
   ```

   This writes `../my-app/vendor/design-reference-library/` with the code, its whole dependency closure, fonts, licence files, `NOTICE.md`, `MANIFEST.json` and one example page per item. Folder positions are kept, so relative imports work. `--flatten` drops the common prefix.
   To try an item with your own data first, serve this checkout and open `gallery/workbench.html`: it draws the item, takes your JSON and copies the page code for the exported folder. Country flags are not in the library: `python scripts/get_flags.py --codes ca,es --out <folder>` loads the ones you name, with their licence.
4. **Open the example** (`examples/<id>.html`) through a local web server. ES modules do not load from `file://`.
5. **Put your data in.** The input contract is in the item's `USAGE.md` and `input.schema.json` where they exist, otherwise in the comment above its `render…` function. Wrong input throws an error that names the field.
6. **Keep the notices.** `NOTICE.md` holds a text to paste into your project. The MIT and OFL files must stay with the code.
7. **Check it in your project**: your real labels (length, language), narrow width, keyboard, contrast on your background. Two scripts help, from a checkout or from the exported copy (see [Checks and the report](#checks-and-the-report)).

**A whole page instead of one item.** `python scripts/start_page.py --list` names the [recipes](../recipes/README.md): a dashboard from a CSV file, a calendar of documents that are due or missing, a project page, a public site with a form, a queue of items to check with their evidence, a talk, a report. `--recipe project-page --out ../my-page` copies one and exports its kits beside it; after that you replace the words and figures in its `data.json`, and in `app.mjs` where the page works something out (the calculator).

**A whole look instead of one item.** Each design system carries a `DESIGN.md` (`DESIGN-city.md`, `DESIGN-peaches.md`, `DESIGN-pbi-theme.md` beside its stylesheet; exported with it and named as `design_doc` in the manifest): colours with their roles, type, radii, shadows, the pairs that fail contrast, what the look is for and not for, and the items of the library that exist in it. Copy it into a project as `DESIGN.md` and tell the agent to build in that look.

**The same look under the names your project uses.** For a project built on shadcn/ui names or Tailwind v4, each design system also has `shadcn-<look>.css` and `tailwind-<look>.css`: [the mapping with its contrast table](TOKEN_NAME_MAPPING.md).

To update later, run the same export again. Files you changed are not overwritten without `--force`. `--verify <folder>` lists what differs from the manifest.

## What to start with

<!-- BEGIN GENERATED: decision-table (python scripts/build_library_index.py) -->
| Need | Tag | Start with (components first) | Also inside these pages |
|---|---|---|---|
| One KPI or score card: headline value with context (change, rank, range, small trend). | `kpi-card` | `city-dimension-card`, `city-peak-card`, `city-rank-card`, `peaches-kpi-row`, `peaches-trade-tower`, `with-without-toggle`, `kit-dashboard` | `city-executive-summary`, `city-report-pages` |
| A row or group of KPI cards designed to be read together. | `kpi-row` | `peaches-kpi-row` | `assisted-report`, `peaches-report-pages` |
| A complete dashboard or report page: canvas, frame, navigation and visuals. | `dashboard-page` | `city-executive-summary`, `city-report-pages`, `peaches-report-pages` | - |
| Page frame with sidebar, header and page navigator into which visuals are placed. | `page-shell` | `kit-dashboard` | `city-executive-summary`, `city-report-pages`, `peaches-report-pages` |
| Welcome or cover page with entry buttons. | `cover-page` | `city-report-pages`, `peaches-report-pages` | - |
| Letter, report or one-pager for paper and PDF. | `print-document` | `kit-print` | - |
| Slides with a player. | `presentation` | `kit-deck` | - |
| Boxes and lines: flow, architecture, sequence, quadrant. | `diagram` | `kit-diagram` | - |
| Movement on a page, its times and rules. | `motion` | `kit-motion` | - |
| What a page shows without data: loading skeleton, empty state, error. | `loading` | `kit-dashboard`, `kit-skeleton` | - |
| Geographic or tile map. | `map` | `kit-map` | `peaches-report-pages` |
| Line or trend chart with axes, markers or call-outs. | `chart-line` | `kit-charts` | `assisted-report`, `city-executive-summary`, `city-report-pages`, `peaches-report-pages` |
| Bar or column chart. | `chart-bar` | `kit-charts` | `assisted-report`, `city-executive-summary`, `city-report-pages`, `peaches-report-pages` |
| Other chart forms: share ring, waffle, waterfall, donut, combo. | `chart-other` | `peaches-test-donut`, `kit-charts` | `assisted-report`, `peaches-report-pages` |
| Time spans of tasks: Gantt chart, milestones, critical path. | `schedule` | `kit-schedule` | - |
| Radar (spider) chart. | `radar` | `city-radar` | `city-report-pages` |
| Word-sized trend line without axes. | `sparkline` | `city-dimension-card`, `city-ranking-cells`, `city-trend-sparkline`, `kit-charts` | `city-report-pages` |
| Small pill that shows a change against the previous period. | `delta-pill` | `city-rank-card`, `city-ranking-cells`, `city-yoy-pill`, `kit-charts` | `city-report-pages` |
| Data table (grouping, sorting, in-cell graphics). | `table` | `city-ranking-cells`, `city-trend-sparkline`, `city-yoy-pill`, `kit-dashboard` | `city-executive-summary`, `city-report-pages`, `peaches-report-pages` |
| Rank of one entity among peers, or a ranked list. | `ranking` | `city-rank-card`, `city-ranking-cells`, `peaches-trade-tower`, `kit-dashboard` | `city-executive-summary`, `city-report-pages` |
| Narrative or generated insight text block. | `insight-panel` | `city-notifications-panel`, `city-performance-insight`, `kit-dashboard` | `city-report-pages` |
| Notification or alert panel. | `notifications` | `city-notifications-panel`, `kit-dashboard` | `city-report-pages` |
| Filter pane or slicers. | `filter-panel` | `kit-dashboard` | `city-report-pages`, `peaches-report-pages` |
| Page navigator, sidebar navigation or anchor menu. | `navigation` | `city-tutorial`, `kit-dashboard`, `kit-overlays` | `assisted-report`, `city-executive-summary`, `city-report-pages`, `peaches-report-pages` |
| View switch, segmented buttons or metric selector. | `toggle` | `with-without-toggle`, `kit-dashboard` | `city-executive-summary`, `peaches-report-pages` |
| Tooltip, menu, dialog, toast or command menu. | `overlay` | `kit-overlays` | - |
| Form with fields, checks and errors. | `form` | `kit-forms` | - |
| Public page of a product, a service, a project or a person. | `website` | `kit-site` | - |
| Before/after or with/without comparison of one scenario. | `comparison` | `with-without-toggle` | - |
| Explanation overlay revealed on hover, keyboard focus or tap. | `hover-detail` | `city-dimension-card`, `city-peak-card`, `city-rank-card`, `peaches-kpi-row`, `peaches-trade-tower`, `kit-dashboard` | `city-executive-summary`, `city-report-pages`, `peaches-report-pages` |
| Events in order of time. | `timeline` | `kit-dashboard` | - |
| Guided tutorial overlay on top of a page. | `tutorial-overlay` | `city-tutorial`, `peaches-tutorial`, `kit-tour` | - |
| Scroll-driven narrative page. | `scrollytelling` | `assisted-report` | - |
| Timed captions, guided tour or briefing playback. | `narration` | `assisted-report` | - |
| Colour, type, radius and shadow tokens as CSS custom properties. | `design-tokens` | `design-system-city`, `design-system-pbi-theme`, `design-system-peaches`, `design-tokens-data` | - |
| Machine-readable tokens with provenance (JS or JSON). | `token-data` | `design-tokens-data` | - |
| Palette generator from brand colours. | `color-engine` | `design-system-pbi-theme` | - |
| Light and dark mode values. | `light-dark` | `design-system-city`, `design-system-pbi-theme` | - |
| Font families and type scale. | `typography` | `kit-type`, `design-system-pbi-theme`, `design-system-peaches` | - |
| Icons as inline SVG. | `icon` | `kit-icons` | - |
| Numbers from a CSV file: reading, grouping, measures. | `data-file` | `kit-data` | - |
| Logic without a visual of its own (selection, formatting, palette maths). | `logic-helper` | `city-metric-image` | - |
| Command-line helper run from a library checkout. | `tooling` | `get-flags`, `render-cli` | - |
| For the agent that builds in another project: the skill, the report it fills in and the checks of its page. | `consumer-check` | `check-consumer-page`, `check-consumer-report`, `consumer-skill` | - |
<!-- END GENERATED: decision-table -->

## All items

SSR "yes" means that the render function returns its HTML string in plain Node, without a browser.

<!-- BEGIN GENERATED: item-table (python scripts/build_library_index.py) -->
| Item id | Kind | Use it for | Not for | Reference size | SSR | Fidelity / QA |
|---|---|---|---|---|---|---|
| `city-dimension-card` | component | A score card with value, caption and a ten-year sparkline; a Quick Guide slides up on hover, focus or tap. Includes an overall-baseline variant. | Series that are not 2015-2024: the x axis is fixed to those years. | 222 x 191 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-metric-image` | component | Logic only: returns the image for the selected metric (parameter order 0-4) from your own image set, with original placeholder tiles as the default. | Anything visual on its own: it returns an image URL or null. | - | yes (import only) | SOURCE_ADAPTATION_PENDING / CODE_TESTED |
| `city-notifications-panel` | component | A 280 x 720 px side panel of up to three toned alert cards with a badge and a help footer; three ready variants plus a generic shell for your own copy. | More than three alerts (fixed height, content clips) or alerts that need an action button. | 280 x 720 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-peak-card` | component | A card that states the best and worst year of one metric over a history, the range between them and a one-line action; analysis slides up on hover, focus or tap. | A metric without a multi-year history; comparing entities (it describes one entity's own best and worst years). | 184 x 213 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-performance-insight` | component | A short generated narrative (strongest and weakest dimension, balance) with a coloured rule, from five 0-100 scores. | Metrics where lower is better, unless you adapt the phrases (source observation N1). | 471 x 210 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-radar` | component | A five-axis SVG radar of 0-100 scores with rings, value dots and two-line axis labels. | More or fewer than five axes, or scores outside 0-100 (values above 100 are drawn outside the chart). | 515 x 508 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-rank-card` | component | A rank card: current rank among peers with count-up, last year's rank and a change pill; insights slide up on hover, focus or tap. | A rank without the full peer list: the card computes the dense rank from every city's value. | 180 x 184 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-ranking-cells` | component | Three in-cell 77 x 22 px images for a ranking table of all cities: gap to benchmark, trend sparkline and year-on-year change. | A single cell on its own (the colours mean top or bottom three of the table); reading values off the sparkline. | 77 x 22 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-trend-sparkline` | component | An in-cell 76 x 22 px sparkline image of a combined score up to a given year, with low and peak bullets. | Reading values: it has no axes. Not a general chart. | 76 x 22 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-tutorial` | component | A modal step-by-step walkthrough over a 1280 x 720 report page: dimmed page, positioned step card with arrow, Close / Next / Start / Finish and keyboard control. | Steps that need data or interactive content inside the card (the cards are static copy); a non-modal hint (it dims and blocks the page). | 1280 x 720 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-yoy-pill` | component | An in-cell 76 x 22 px pill image with the year-on-year change, coloured when it is one of the three largest rises or falls of the series. | Use outside a year-by-year table: the colour rule needs the whole series. | 76 x 22 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `peaches-kpi-row` | component | A hero tile plus three KPI cards, each with a headline value, the change against the previous period and a leader with its share. | Metrics that do not have the shape value + change + leader/share; a single KPI. | 982 x 210 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `peaches-test-donut` | component | A 400 x 400 px dark tile with a segmented donut and a centre value: the author's test draft, kept for provenance and as a sketch. | Production charts (the Continental Share ring of the Peaches report is the finished form); values that matter without labels. | 400 x 400 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `peaches-trade-tower` | component | A narrow vertical KPI column: penetration ratio, a short list of entities with bars, a top trader and a three-row ranking. | A single KPI (use the KPI row); more than four producers or three ranks. | 198 x 551 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `peaches-tutorial` | component | A "How to read" guide beside one page: a trigger button opens a side panel (or a card) that lists the visuals of the page with a short explanation each. | Multi-step product tours (there is no step sequencing) or content users must act on. | 1012 x 599 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `with-without-toggle` | component | One two-option control that flips a scenario panel between a without and a with state: copy, up to four stat tiles, a split bar and a dot chart change together. | A plain on/off setting for one named feature (use a switch); comparisons of more than two states. | - | yes | ORIGINAL_CONCEPT / VISUALLY_CHECKED |
| `kit-charts` | kit | Line, area, bar and column charts, share bars, sparklines and change pills for your own data, in a neutral look (light and dark, no stylesheet needed) or in the City scorecard, Assisted Report or Peaches look; grouped bars, stacked bars, donut, waterfall, calendar heatmap, bullet and scatter charts, neutral or in the City colours. | Radar, matrix heatmap or stacked areas; stacked bars, donut, waterfall, calendar, bullet or scatter charts in the Assisted Report or Peaches look, or column charts there. | - | yes | - / - |
| `kit-dashboard` | kit | Stat cards, page and chart headers, toggle, tile slicer, a filter panel (single and multiple choice, Clear, Apply), a notification panel, an insight panel, a data table (sort, filter, pages, selection, cards on narrow screens), a bar list, status dots, a tracker (one mark per day with its state), a progress ring, a timeline, empty states, loading skeletons of every item, and a scaling report shell for your own data, in the City scorecard look. | A table with a filter per column, grouped rows or graphics in cells. The filter panel reports the choice; it does not filter your data. Notifications that need a button. A generated insight: the insight panel shows the sentence you give it. | - | yes | - / - |
| `kit-data` | kit | A CSV file as the source of a page: reads separators, units and dates, sums by month, route or any column, rates as sum over sum, the change against the period before; its results are the input of the charts and the table. | Anything visual, workbooks (.xlsx), more than 200,000 rows, joins of several files. | - | yes (import only) | - / - |
| `kit-deck` | kit | A presentation from JSON in nine layouts (title, section, statement, points, steps, number, compare, figure, table) with a player: keys, overview, notes, address per slide. One HTML file or a PDF; readable on a phone. | A file that others edit in PowerPoint; slide animations. | - | yes | - / - |
| `kit-diagram` | kit | Flow and architecture (with lanes), sequence and quadrant diagrams as SVG from JSON or from the common part of Mermaid. The layout is computed without a browser and checked: no box, line or text covers another. The same content follows as text. | Charts of numbers (chart kit), time spans (schedule kit), drawings placed by hand, more than 60 boxes. | - | yes | - / - |
| `kit-forms` | kit | Forms from plain JSON: text, numbers with units, dates, choices, files and questions that depend on an answer, with checks, errors and an answer from the server. checkForm runs the same check without a page. | Filters of a dashboard (dashboard kit), forms in several steps, repeating groups, rich text. | - | yes | - / - |
| `kit-icons` | kit | 82 named icons (navigation, actions, status, data, objects) as inline SVG strings in the text colour, with or without a text alternative. | Brand marks and logos, illustrations, country flags (get-flags loads those); a state shown by the icon alone. | - | yes | - / - |
| `kit-map` | kit | Places, lines and areas from GeoJSON with drag, zoom, keyboard, scale bar, attribution and a list of the places; also as still HTML with an inline SVG. | Drawings with their own coordinates, routing, address search, more than 500 features. | - | yes | - / - |
| `kit-motion` | kit | Rules, times and curves for motion, a reveal for parts further down a page, and a list that travels to its new order after a sort or a filter. | Decoration, loops, numbers that count up, page transitions. | - | yes (import only) | - / - |
| `kit-overlays` | kit | Tooltip, menu button, modal dialog with an answer, tabs, toasts and a searchable command menu, with the keyboard behaviour of the ARIA Authoring Practices, on the native dialog and popover. | Choosing one value (use a native select), submenus, a guided tour. | - | yes | - / - |
| `kit-print` | kit | A letter, a report with contents and numbered sections, or a one-page decision paper from JSON, for paper and PDF: tables with a repeated heading row, figures, photos side by side, notes, page numbers; A4, Letter, A3 or 11 × 17 in, upright or landscape. | Slides; forms to fill in; a contract that needs PDF/UA or PDF/A. | - | yes | - / - |
| `kit-schedule` | kit | Gantt chart of whole days: work calendar and holidays, finish-to-start links with lag, float and critical path, progress, baseline and milestones, from JSON or from plain text in Mermaid gantt syntax. | Hours, resources, start-to-start links or negative lag. The contract programme itself: check that in a scheduling tool. | - | yes | - / - |
| `kit-site` | kit | A public page from plain JSON: head, hero, figures, rows with pictures, lists, steps, comparison, questions, call and footer; as a string or as a whole HTML file with title, description and link preview. Works without script. | Dashboards (dashboard kit), documents for paper (print kit), shops, blogs with many pages. | - | yes | - / - |
| `kit-skeleton` | kit | Loading states with the geometry of the real component: measured from an example or from what is shown now, or drawn on a server from a saved shape. | Loading shorter than about 300 ms; errors and empty states. | - | yes | - / - |
| `kit-tour` | kit | Steps that show a page to somebody new: one part is lit, a card beside it explains it; keys, focus and a way out are built in. | Help texts that must be there all the time, long manuals, pages in the look of City or Peaches (use their tutorial ports). | - | yes | - / - |
| `kit-type` | kit | Inter as a vendored default typeface with a six-step scale, tabular figures and a slashed zero, so that text has the same width on every machine. | The ports: their text boxes are measured for Segoe UI, Jost or Instrument Sans. Italic text; scripts other than Latin and Cyrillic; Vietnamese. | - | yes | - / - |
| `design-system-city` | design-system | Neutral light content with a dark navy navigation panel: --city-* colours, chart roles and focus tokens. | A categorical chart palette: chart-1..6 alias semantic colours (accent, positive, negative, warning, benchmark, inactive). | - | n/a | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `design-system-pbi-theme` | design-system | A 37-slot semantic palette (light and dark) generated from three brand colours, with mood, border and text-class tables, 21 shape presets and 9 button presets. | A fixed brand palette: pbi-theme.css is the engine output for the documented example inputs; run generatePalette with your own colours. | - | yes (import only) | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `design-system-peaches` | design-system | Warm editorial light theme: author colours, Jost and Cormorant Garamond type, radii and shadows as --peach-* custom properties. | Dark mode (no dark source theme). | - | n/a | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `design-tokens-data` | token-data | All three design systems as one JavaScript object (DESIGN_SYSTEMS): every token with value, status and source location, for build scripts, documentation or non-CSS targets. | Styling a page directly: link the CSS token files instead. | - | yes (import only) | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `assisted-report` | page | A long-form results briefing that scrolls itself chapter by chapter with timed captions, chart focus, pause and a transcript; readable as static HTML without JavaScript. | Free data exploration (it is a linear briefing); two instances on one page (fixed chrome, window-level scroll and Esc handling). | 1440 x 900 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-executive-summary` | page | One 1280 x 720 scorecard page: dark sidebar navigator, four score cards with flip-up explanations, metric tiles and a Trend / Compare / Ranking view switch. | Entities without the five City dimensions and a yearly history; use the single City components for other compositions. | 1280 x 720 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `city-report-pages` | page | The whole six-page scorecard report: Welcome, Executive Summary, Performance, Ranking, Temporal Analysis, 10 Year Overview, with filter pane and notification panels as dialogs. | A report with other dimensions or page structure without re-deriving the layout; single visuals (use the City components). | 1280 x 720 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `peaches-report-pages` | page | A five-page analytical report (Overview, Trade, Production, Tabular View, Welcome) with sidebar navigator, Year/Region slicers and metric buttons on a 1280 x 720 canvas. | A different report without re-deriving the layout: the geometry is the author's canvas and the data shape is country x year production and trade. | 1280 x 720 | yes | SOURCE_ADAPTATION_PENDING / VISUALLY_CHECKED |
| `check-consumer-page` | tool | Measure a page built from the library at 1440, 390 and 320 px: overflow, Tab reach, focus mark, requests to other origins, console errors, text alternatives, contrast, placeholder text, reduced motion. | A verdict on loading, empty, error and long-text states, on what a text alternative says, or on other browsers and screen readers. | - | n/a | - / - |
| `check-consumer-report` | tool | Refuse the PASS/FAIL report of a build when a point is missing, unanswered or copied, says PASS without or against the measurement, rests on results of another page, or a licence file of the export is gone; tell a finished report with open points (exit code 4) from a pass (0). | Checking the page: it reads the report, the page-check results and the export manifest only. | - | n/a | - / - |
| `consumer-skill` | tool | Instructions for an agent in another repository: pick an item, read its usage page and look, export, mount, verify, report. Copied into every export. | Work on the library itself: read AGENTS.md of the library for that. | - | n/a | - / - |
| `get-flags` | tool | Load the country flags you name as SVG files, or as one module of data: addresses, from a pinned commit of flag-icons (MIT), with their licence. For the flagUrl fields of the ports and for pages of your own. | Languages: a flag stands for a country. Use from an exported copy: it is a tool of the library checkout and is not exported. | - | n/a | - / - |
| `render-cli` | tool | Render an item to an HTML file or PNG from the command line, from a library checkout. | Use from an exported copy: it is a tool of the library checkout and is not exported. | - | n/a | - / - |
<!-- END GENERATED: item-table -->

## Layout, motion and checks per item

"Checks not run" counts the entries of `not_run` in the index; read them before you rely on an item.

<!-- BEGIN GENERATED: behaviour-table (python scripts/build_library_index.py) -->
| Item id | Host in the example | Layout switches at (container width) | Viewport queries | Reduced motion | Forced colours | Focus styles | Own custom properties | Checks not run |
|---|---|---|---|---|---|---|---|---|
| `city-dimension-card` | box | - | - | yes | yes | yes | 1 (`--cdc-*`) | 7 |
| `city-metric-image` | - | - | - | - | - | - | - | 2 |
| `city-notifications-panel` | box | max-width: 240px | - | yes | yes | - | 6 (`--cnp-*`) | 8 |
| `city-peak-card` | box | max-width: 150px | - | yes | yes | yes | 3 (`--cpk-*`) | 7 |
| `city-performance-insight` | width | max-width: 300px | - | - | yes | - | - | 7 |
| `city-radar` | aspect | - | - | yes | yes | - | - | 7 |
| `city-rank-card` | box | max-width: 117px, max-width: 101px | - | yes | yes | yes | 1 (`--crk-*`) | 8 |
| `city-ranking-cells` | inline | - | - | yes | yes | - | - | 7 |
| `city-trend-sparkline` | inline | - | - | yes | - | - | - | 7 |
| `city-tutorial` | aspect | - | - | yes | yes | yes | 1 (`--ctu-*`) | 8 |
| `city-yoy-pill` | inline | - | - | - | - | - | - | 7 |
| `peaches-kpi-row` | width | max-width: 900px, max-width: 560px | - | yes | yes | yes | 12 (`--u*`, `--wop-*`) | 5 |
| `peaches-test-donut` | aspect | - | - | - | yes | - | - | 6 |
| `peaches-trade-tower` | width | - | - | yes | yes | yes | 9 (`--u*`, `--wtt-*`) | 6 |
| `peaches-tutorial` | aspect | - | - | yes | yes | yes | 5 (`--wpt-*`) | 7 |
| `with-without-toggle` | fluid | min-width: 760px, min-width: 420px | - | yes | yes | yes | 26 (`--wwt-*`) | 9 |
| `kit-charts` | fluid | max-width: 999px, min-width: 999.02px, max-width: 520px, max-width: 300px, max-width: 240px, max-width: 150px, max-width: 117px, max-width: 101px | max-width: 1180px, min-width: 1001px, max-width: 1000px, min-width: 901px, max-width: 900px, max-width: 720px, max-width: 560px, max-width: 30rem | yes | yes | yes | 2 (`--fill*`, `--kc-*`) | 6 |
| `kit-dashboard` | fluid | min-width: 1000px, max-width: 999px, max-width: 640px, max-width: 520px, max-width: 420px, max-width: 400px, max-width: 300px, max-width: 260px, max-width: 240px, max-width: 150px, max-width: 117px, max-width: 101px | max-width: 30rem | yes | yes | yes | - | 6 |
| `kit-data` | - | - | - | - | - | - | - | 1 |
| `kit-deck` | fluid | max-width: 39.99rem | max-width: 30rem | yes | yes | yes | 8 (`--kk-*`) | 5 |
| `kit-diagram` | fluid | - | max-width: 30rem | - | yes | yes | 12 (`--kw-*`) | 4 |
| `kit-forms` | fluid | - | max-width: 30rem | - | yes | yes | 10 (`--kf-*`) | 5 |
| `kit-icons` | fluid | - | - | yes | - | - | - | 4 |
| `kit-map` | fluid | - | max-width: 30rem | - | yes | yes | 15 (`--kx-*`) | 6 |
| `kit-motion` | - | - | - | yes | - | - | 5 (`--km-*`) | 4 |
| `kit-overlays` | fluid | - | max-width: 30rem | yes | yes | yes | 16 (`--ko-*`) | 5 |
| `kit-print` | fluid | - | max-width: 52rem, max-width: 30rem | - | - | - | 8 (`--kp-*`) | 4 |
| `kit-schedule` | fluid | max-width: 72rem, max-width: 44rem, min-width: 44.01rem | max-width: 30rem | yes | yes | yes | 17 (`--ks-*`, `--stop*`) | 6 |
| `kit-site` | page | - | min-width: 76rem, min-width: 52rem, max-width: 30rem | - | yes | yes | 16 (`--ku-*`) | 5 |
| `kit-skeleton` | fluid | - | - | yes | yes | - | 1 (`--kl-*`) | 4 |
| `kit-tour` | fluid | - | max-width: 30rem | - | yes | yes | 8 (`--kg-*`) | 5 |
| `kit-type` | fluid | - | max-width: 30rem | - | - | - | - | 4 |
| `design-system-city` | - | - | - | - | - | - | 69 (`--city-*`) | 8 |
| `design-system-pbi-theme` | - | - | - | yes | yes | yes | 99 (`--hover-*`, `--line-*`, `--pbi-*`, `--subtitle-*`, `--title-*`) | 8 |
| `design-system-peaches` | - | - | - | - | - | - | 61 (`--peach-*`) | 8 |
| `design-tokens-data` | - | - | - | - | - | - | - | 8 |
| `assisted-report` | page | - | max-width: 1180px, min-width: 1001px, max-width: 1000px, min-width: 901px, max-width: 900px, max-width: 720px, max-width: 560px, max-width: 30rem | yes | yes | yes | 35 (`--ar-*`) | 8 |
| `city-executive-summary` | fluid | max-width: 999px, max-width: 520px | - | yes | yes | yes | 3 (`--cty-*`) | 6 |
| `city-report-pages` | fluid | max-width: 999px, max-width: 520px, max-width: 300px, max-width: 240px, max-width: 150px, max-width: 117px, max-width: 101px | max-width: 30rem | yes | yes | yes | 5 (`--ctu-*`, `--cty-*`, `--ox*`) | 6 |
| `peaches-report-pages` | fluid | max-width: 999px, min-width: 999.02px, max-width: 900px, max-width: 560px, max-width: 520px | - | yes | yes | yes | 24 (`--u*`, `--wop-*`, `--wopd-*`, `--wtt-*`) | 6 |
<!-- END GENERATED: behaviour-table -->

## Checks and the report

Both scripts live in the skill folder and are copied into every export, so they run in a project that has no checkout; `scripts/check_consumer_page.py` and `scripts/check_consumer_report.py` start the same code from the usual place.

```bash
python skill/design-reference-library/scripts/check_consumer_page.py app/report.html --json page-check.json --screenshots shots
python skill/design-reference-library/scripts/check_consumer_report.py --new design-report.md
python skill/design-reference-library/scripts/check_consumer_report.py design-report.md --page-results page-check.json --export ../my-app/vendor
```

- **The page check** opens your page (a file, which it serves itself, or an address on localhost) in headless Chromium at 1440, 390 and 320 px and prints `PASS`, `FAIL` or `NOT_RUN` for: horizontal overflow and content that is cut off, the viewport tag, Tab reach and order, a visible focus mark on every control, requests to other origins (ten minutes of page time included), console errors, text alternatives, contrast, placeholder text and library fixture names, and motion under reduced motion. It needs Python Playwright with Chromium; without it the exit code is 3 and nothing counts as passed. `--self-test` runs it against two pages without a fault and five with planted faults, some of them hidden on purpose. Its docstring lists what it cannot measure.
- **The report** ([`REPORT_TEMPLATE.md`](../skill/design-reference-library/REPORT_TEMPLATE.md)) has thirteen points: loading, empty, error and long-text states, keyboard and focus, narrow width, contrast, real data, licence notices, no network, text alternatives, reduced motion, console errors. Each gets `PASS`, `FAIL` or `NOT_RUN` and how it was checked.
- **The report check** refuses (exit code 2) a report with a missing, doubled, unanswered or copied answer; a `PASS` without the measurement, or against it; page results of another page, older than the page or edited; and licence notices that are not in the project. Otherwise it ends in one of three ways: 0, every point is `PASS`; 4, complete, but not a pass, because points stay open; 1, a `FAIL` has no decision yet. A `FAIL` can stay only when it comes from a library item, with its cause and the decision under "FAIL points that stay"; a fault of your own page is repaired. The check cannot tell whether a written answer is true.

## In a framework

Every item is an ES module without dependencies. `mount…(element, input)` owns the children of that element: give it an empty element that the framework does not render into, call `update` when the data changes and `destroy` on unmount.

```jsx
function StatCard({ input }) {
  const host = useRef(null);
  const view = useRef(null);
  useEffect(() => { view.current = mountStatCard(host.current, input); return () => view.current.destroy(); }, []);
  useEffect(() => { view.current?.update(input); }, [input]);
  return <div ref={host} />;
}
```

This React example is an illustration; it was not run in this repository. For server rendering use the `render…` string and call `mount…` in the browser: it renders again, it does not attach to the existing markup.

## Figures without a web front end

`python scripts/render_component.py --id city-radar --input scores.json --out radar.png` turns JSON into PNG, HTML or SVG. See [`RENDERING_FIGURES.md`](./RENDERING_FIGURES.md).

## When you maintain the library

After adding or changing an item: edit [`catalog/library-index.meta.json`](../catalog/library-index.meta.json), run `python scripts/build_library_index.py`, then `python scripts/build_design_md.py` (the `DESIGN.md` files list the items of each look), then `npm run check`. `python scripts/qa_consumer_simulation.py` exports the items into an empty folder and opens them there. After a change of what an item draws or does, `python scripts/visual_regression.py <commit before it>` lists every page that looks different, and `python scripts/qa_touch.py` uses the pages as a phone and a tablet would (emulated). After a change in `skill/design-reference-library/` run `python scripts/build_library_index.py` too (the index lists the files of the skill, and the export refuses a stale list), write `REPORT_TEMPLATE.md` again with `check_consumer_report.py --new` when the points changed, and run `python scripts/check_consumer_page.py --self-test`.
