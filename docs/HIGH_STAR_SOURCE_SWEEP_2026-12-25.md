# High-star source sweep — 2026-12-25

**What this is.** A list of 320 repositories on GitHub, each with at least 10,000 stars on 2026-12-25, that bear on what this library holds or still lacks. For each one: where it is, the commit it was at, its licence as far as it was checked, and one line on what the library could take from it and what it must not take.

**What this is not.** For the sweep nothing was copied, installed or run. Two leads came into the library later as files, with their licences: a subset of the Lucide icons and the typeface Inter (rows 3 and 4 below). Every record is a `RESEARCH_LEAD`: it does not make a pattern `SOURCE_REVIEWED`, and it does not allow any code or asset into the library. A star count measures attention, not quality; the priority is this library's need, not the repository's fame.

Canonical record: [`catalog/high-star-opportunity-matrix.json`](../catalog/high-star-opportunity-matrix.json). Check: `python scripts/validate_high_star_sweep.py` (part of `npm run check`). The same records can be searched in the Knowledge Explorer (`gallery/knowledge.html`, collection "High-star source sweep").

## How it was made

1. GitHub topic search over 81 topics (design-system, charts, dashboard, icons, animation, typography, diagrams, presentation, accessibility and so on) with `stars >= 10000`: 783 repositories.
2. A seed list written by hand for well-known projects that carry no such topic, and for projects below the line that were worth asking about.
3. 408 candidates asked from the GitHub API on 2026-12-25. 86 were below 10,000 stars or not found and were left out; duplicates after renames were joined. 320 remain.
4. For each: stars, licence identifier, default branch, last push and the commit of the default branch, as the API gave them that day.
5. Where the API gave no licence or no clear one (52 repositories), the first lines of the licence file were read. The result is in `license_file_reading`. Thirteen have no licence file at the place the API looks.
6. README files were read for 24 repositories (`readme_read: true`), mostly the new agent-skill projects. Every other note rests on general knowledge of the project and its description, not on a reading of its source at the pinned commit.

## How to read a record

| Field | Meaning |
|---|---|
| `priority` | `HIGH`: closes a gap this library has today. `MEDIUM`: a good second source or a later step. `LOW`: kept so that nobody has to look it up again. |
| `addition_kind` | `PATTERN` behaviour or layout to rebuild as original, dependency-free code. `TOKENS` values or names to map. `ASSET` icons or fonts that can be vendored with their notice. `CHECK` a rule for the QA scripts. `GUIDANCE` written guidance. `TOOL` used beside the library, never vendored. `REFERENCE` link only. |
| `copy_rule` | `VERIFY_THEN_ADAPT`: a permissive licence was reported; before any copy read the licence and notice files at the pinned commit, check the rights of bundled media and fonts, and record path, commit, licence and changes as [`CURATION_RULES.md`](CURATION_RULES.md) asks. `IDEAS_ONLY`: learn from it, write original code; the reason is in `copy_rule_reason` (copyleft or commercial licence, no licence found, trademarks, many authors, a tool). |
| `license_status` | `API_METADATA_ONLY`, `LICENSE_FILE_HEAD_READ` or `NO_LICENSE_FILE_FOUND`. None of the three is a file-level licence review. |

Licence points that are easy to get wrong:

- No licence found means all rights reserved: `greensock/GSAP`, `jlmakes/scrollreveal`, `Popmotion/popmotion`, `desandro/masonry`, `metafizzy/zdog`, `morhetz/gruvbox` and three link lists.
- Licences that look open and are not: `animate-css/animate.css` (Hippocratic License), `DavidHDev/react-bits` (MIT with the Commons Clause), `foundation/yeti` (Functional Source License), `apexcharts/apexcharts.js`, `QuestPDF/QuestPDF`, `remotion-dev/remotion` and `handsontable/handsontable` (free below a limit or for personal use, paid above), `highcharts/highcharts`, `tldraw/tldraw` and `mapbox/mapbox-gl-js` (own terms), `usablica/intro.js` and `shipshapecode/shepherd` (commercial licence for commercial use).
- Copyleft, ideas only: `grafana/grafana`, `plausible/analytics`, `glanceapp/glance`, `netdata/netdata`, `metabase/metabase`, `alvarotrigo/fullPage.js`, `you-dont-need/You-Dont-Need-JavaScript`, `d2lang/d2`, `vercel/satori` (MPL, tool use is fine).
- Icons: `FortAwesome/Font-Awesome` has three licences in one download; brand marks (`simple-icons/simple-icons`, `devicons/devicon`, `tandpfun/skill-icons`, `edent/SuperTinyIcons`) are trademarks whatever the file licence says; `twitter/twemoji` graphics are CC BY 4.0 and need attribution.
- Fonts under the SIL Open Font License can be vendored with their licence file, as the library already does; a reserved font name stays with the original.

## What to add to the library first

Twenty additions, in the order of their use to somebody who builds a page from this library today. Each names the leads it would draw on. "Original" means written here without copying; "vendored" means copied under the licence with its notice. Status on 2026-12-26: the column "Built" says where each one is. "Built" means written, tested in Chromium and read by a second reader where the README says so; the owner has not reviewed the look. The axis steps of No. 7 were compared with d3-array 3.2.4 (`components/tests/kit-chart-types.test.mjs`). Beyond the twenty: forms (`components/kit/forms/`), public pages (`components/kit/site/`), a CSV file as the source of a page (`components/kit/data/`), whole pages to start from (`recipes/`) and pictures for links and posts (`scripts/build_pictures.py`).

| No. | Addition | Why it was missing on 2026-12-25 | Leads | Built |
|---|---|---|---|---|
| 1 | A `DESIGN.md` for each design system (City, Peaches, pbi-theme): one plain-text file an agent reads before it builds a page | Agents have the index and the usage pages, but no single description of how a system looks and where it must not be used | `VoltAgent/awesome-design-md`, `nextlevelbuilder/ui-ux-pro-max-skill`, google-labs-code/stitch-skills, jnsahaj/tweakcn (role names), saadeghi/daisyui | `components/fidelity/design-systems/DESIGN-*.md`, `scripts/build_design_md.py` |
| 2 | A consumer skill with the layout agents expect, and a PASS/FAIL report an agent fills in after it built from the library (states, focus, overflow at 390 px, contrast, real data, notices) | The skill is a draft; nothing makes an agent prove the result | `anthropics/skills`, `pbakaus/impeccable`, `miqdadbadjuber/anti-slop`, Leonxlnx/taste-skill, `thedaviddias/Front-End-Checklist` | `skill/design-reference-library/`, `scripts/check_consumer_report.py` |
| 3 | An icon subset as inline SVG strings, and a licensed flag source | The library has no icons; the Peaches ports draw placeholder art where the author had flags | `lucide-icons/lucide` (vendored, ISC and MIT), tailwindlabs/heroicons, tabler/tabler-icons, lipis/flag-icons | `components/kit/icons/`; flags stay outside, `scripts/get_flags.py` |
| 4 | A default typeface with tabular numbers, vendored | The legacy tokens name Inter after Segoe UI, so numbers and widths differ by machine | `rsms/inter` (OFL), IBM/plex | `components/kit/type/` |
| 5 | A data table in the dashboard kit: sorting, filtering, pagination, column pinning, selection, card view at 390 px | Tables exist only inside the ports | `TanStack/table` (state model), `palantir/blueprint`, `ant-design/ant-design`, wenzhixin/bootstrap-table (card view), satnaing/shadcn-admin (faceted filters) | `components/kit/dashboard/`, `mountDataTable` |
| 6 | Dashboard blocks: bar list, tracker, category bar, progress ring, status dot, timeline, empty state | The kit has six items | `tremorlabs/tremor-npm`, `tabler/tabler`, ColorlibHQ/AdminLTE, umami-software/umami | `components/kit/dashboard/`, blocks; share bars in `components/kit/charts/` |
| 7 | More chart types and stronger checks: area, stacked bar, donut, heatmap calendar, scatter, bullet, waterfall; axis steps tested against a reference; a text alternative per chart | The chart kit has line, bar, column, sparkline and pill | `apache/echarts` (type list, aria text), `d3/d3` (tick and curve reference), frappe/charts, plouc/nivo, vega/vega (schema), highcharts/highcharts (accessible chart described, nothing copied) | `components/kit/charts/` |
| 8 | Contracts for overlays and choice parts: tooltip and popover placement near every edge; dialog, menu, tabs, listbox by keyboard | The ports place tooltips by hand; the kits have no dialog or menu | `floating-ui/floating-ui`, `radix-ui/primitives`, `tailwindlabs/headlessui`, `adobe/react-spectrum`, mui/base-ui | `components/kit/overlays/` |
| 9 | Toast and command menu | The City notification panel is a panel, not a toast; the gallery has no search by keyboard | `emilkowalski/sonner`, dip/cmdk | `components/kit/overlays/` |
| 10 | One tutorial kit out of the two tutorial ports | Two ports, two step formats | `nilbuild/driver.js` | `components/kit/tour/` |
| 11 | Loading states drawn as skeletons of the real geometry | Loading states are text | danilowoz/react-content-loader | `components/kit/skeleton/` |
| 12 | Motion rules and a reveal helper | Motion is decided port by port | `emilkowalski/skills`, motiondivision/motion, juliangarnier/anime, michalsnik/aos, formkit/auto-animate | `components/kit/motion/` |
| 13 | A schedule item: Gantt bars and a timeline from plain text or JSON | Nothing shows time spans, which construction work needs first | `mermaid-js/mermaid` (gantt and timeline grammar), fullcalendar/fullcalendar | `components/kit/schedule/` |
| 14 | A diagram kit over the library's tokens: flow, architecture, quadrant, sequence, with a geometry check | The library has no diagrams | `cathrynlavery/diagram-design`, tt-a1i/archify, yizhiyanhua-ai/fireworks-tech-graph (text policy), excalidraw/excalidraw (exchange format) | `components/kit/diagram/` |
| 15 | A single-file presentation that replaces the `LEGACY_GENERIC` one | The present deck is a generic starter | `zarazhangrui/frontend-slides`, `hakimel/reveal.js` (keyboard, print, URL per slide), slidevjs/slidev (layout names), marp-team/marp, open-slide/open-slide (fixed canvas) | `components/kit/deck/` |
| 16 | Print documents: one-pager, report, letter, with print styles over the tokens | The library has no print output besides figures | `tw93/Kami`, picocss/pico (classless base), typst/typst and vercel/satori (routes to PDF and SVG) | `components/kit/print/` |
| 17 | A mapping of the library's tokens to the names most projects already use | A consumer on Tailwind or the shadcn registry has to translate by hand | `tailwindlabs/tailwindcss`, `shadcn-ui/ui`, chakra-ui/chakra-ui, material-components/material-web | `scripts/build_token_bridges.py` |
| 18 | Page checks for everything the library exports | The QA scripts test the library's own pages, not the consumer's | `thedaviddias/Front-End-Checklist`, `GoogleChrome/lighthouse`, h5bp/html5-boilerplate, darkreader/darkreader (forced dark as a test) | `scripts/check_consumer_page.py` |
| 19 | A map frame with controls and attribution | The Peaches port has a tile-map placeholder | Leaflet/Leaflet, visgl/deck.gl, maplibre/maplibre-gl-js | `components/kit/map/` |
| 20 | Gallery: one named story per state, a playground form made from each `input.schema.json`, copy buttons | The gallery mounts each item in one state | storybookjs/storybook, rjsf-team/react-jsonschema-form, markmead/hyperui, squidfunk/mkdocs-material | `gallery/workbench.html` |

Order of work that this suggests: 1 to 4 need no new behaviour and make every later page better; 5 to 9 fill the kits; 13 to 16 add the output kinds the library lacks; 17 to 20 make reuse easier.

## Limits of this sweep

- Stars and commits are those of one day. Pins are for finding the same state again, not a statement that the state was reviewed.
- The notes of 296 records were written without reading the source at the pinned commit.
- Not searched: design systems published only as websites, Figma community files, paid template shops, npm packages without a public repository, repositories below 10,000 stars (86 candidates fell below the line, among them several that are better sources than their star count suggests: the W3C ARIA practices, axe-core, Open Props, Radix Colors, Observable Plot, Vega-Lite, Frappe Gantt, Tufte CSS, GOV.UK and USWDS design systems, Carbon, Primer React).
- No pattern was tried in a browser for this sweep.

## The records

<!-- BEGIN GENERATED TABLES: python scripts/validate_high_star_sweep.py --write-doc -->

### Design guidance for AI agents (23)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [anthropics/skills](https://github.com/anthropics/skills) | 212k | No licence file at the repository root | HIGH | GUIDANCE | IDEAS_ONLY | Reference layout of an agent skill (SKILL.md, when-to-use text, bundled scripts); model for this library's own consumer skill. No licence reported for the repository: read each skill's own licence file before quoting anything. |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 171k | MIT | HIGH | GUIDANCE | VERIFY_THEN_ADAPT | Skill that reasons from a product brief to a design system (style, palette, type pairing, chart choice); study its searchable CSV data model as a way to let an agent pick an item of this library by need. |
| [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | 146k | MIT | HIGH | GUIDANCE | IDEAS_ONLY | DESIGN.md convention: one plain-text design-system file an agent reads. Write a DESIGN.md for each design system of this library (City, Peaches, pbi-theme) in the same section order. Their files describe third-party brands: do not copy them. |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | 131k | Apache-2.0 | HIGH | GUIDANCE | VERIFY_THEN_ADAPT | Critique and audit commands for agent-made UI (named anti-patterns, before and after pairs). Idea: a "critique" checklist for pages built from this library, each rule with a detector where one is possible. |
| [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) | 84.0k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | 54 diagram types drawn as one self-contained HTML and SVG file in the caller's palette. The library has no diagram items: take the type list and the "onboard to a palette" step as the plan for a diagram kit over the library's tokens. |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | 68.1k | MIT | HIGH | GUIDANCE | VERIFY_THEN_ADAPT | Animation decision rules written by a practitioner (when to animate, durations, easing, review of animations). Distil into the library's own motion rules and a motion review checklist; cite, do not copy text. |
| [zarazhangrui/frontend-slides](https://github.com/zarazhangrui/frontend-slides) | 35.1k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Zero-dependency single-file HTML presentations with style previews to choose from; the library's presentation pattern is LEGACY_GENERIC: rebuild it as a single-file deck item with the same constraints. |
| [miqdadbadjuber/anti-slop](https://github.com/miqdadbadjuber/anti-slop) | 11.9k | MIT | HIGH | CHECK | VERIFY_THEN_ADAPT | Rulebook with a mandatory PASS/FAIL report for generated UI and copy; idea: a PASS/FAIL report an agent must fill in after building from this library (states, focus, overflow, contrast, real data). |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | 133k | MIT | MEDIUM | GUIDANCE | VERIFY_THEN_ADAPT | Brief-to-layout workflow with a browser check of the result at phone width; compare with this library's QA scripts and take the review questions as ideas. |
| [tt-a1i/archify](https://github.com/tt-a1i/archify) | 114k | Apache-2.0 | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Validated standalone HTML diagrams that stay editable offline; ideas for a self-contained diagram item with a geometry validator (no overlaps, text inside boxes). |
| [hugohe3/ppt-master](https://github.com/hugohe3/ppt-master) | 86.8k | MIT | MEDIUM | TOOL | IDEAS_ONLY | Document to native, editable PowerPoint through SVG; reference for a slide export path of the library's figures. Not vendored. |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 36.3k | No licence file at the repository root | MEDIUM | GUIDANCE | IDEAS_ONLY | Agent skills that review interfaces against written guidelines; compare rule wording with this library's acceptance contract. No licence reported: link only. |
| [alchaincyf/huashu-design](https://github.com/alchaincyf/huashu-design) | 32.8k | MIT | MEDIUM | GUIDANCE | VERIFY_THEN_ADAPT | One-sentence brief to launch animation, clickable prototype, editable deck or print-grade infographic, with a style library of samples; study the infographic and deck structure. |
| [google-labs-code/stitch-skills](https://github.com/google-labs-code/stitch-skills) | 19.0k | Apache-2.0 | MEDIUM | GUIDANCE | VERIFY_THEN_ADAPT | Skills around DESIGN.md and design-to-code loops; check the DESIGN.md sections they expect before writing this library's own files. |
| [yizhiyanhua-ai/fireworks-tech-graph](https://github.com/yizhiyanhua-ai/fireworks-tech-graph) | 12.2k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Technical diagrams with a strict text policy (refuses visible truncation, reports the full label) and PNG export that reads the size back; take both checks for the library's render CLI. |
| [jnsahaj/tweakcn](https://github.com/jnsahaj/tweakcn) | 10.7k | Apache-2.0 | MEDIUM | TOKENS | VERIFY_THEN_ADAPT | Visual theme editor over a fixed set of semantic variables; take the variable list as a check that the library's design systems name the same roles (background, card, popover, primary, muted, accent, destructive, border, ring, chart 1 to 5). |
| [abi/screenshot-to-code](https://github.com/abi/screenshot-to-code) | 81.9k | MIT | LOW | TOOL | IDEAS_ONLY | Screenshot to HTML by a model; useful only as a comparison for the library's source-to-adaptation pixel checks. A copy of a screenshot is not a licence to the design. |
| [penpot/penpot](https://github.com/penpot/penpot) | 63.8k | MPL-2.0 | LOW | TOOL | IDEAS_ONLY | Open design tool with design tokens support; a place to round-trip the library's tokens. MPL-2.0: tool use only. |
| [op7418/guizang-ppt-skill](https://github.com/op7418/guizang-ppt-skill) | 31.7k | AGPL-3.0 | LOW | REFERENCE | IDEAS_ONLY | Slide skill; AGPL-3.0: ideas only, nothing copied. |
| [onlook-dev/onlook](https://github.com/onlook-dev/onlook) | 28.7k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | Visual editor that writes back to code; reference for how a design system is exposed to an editing agent. |
| [wandb/openui](https://github.com/wandb/openui) | 23.1k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | Describe-and-render UI playground; comparison only. |
| [GLips/Figma-Context-MCP](https://github.com/GLips/Figma-Context-MCP) | 16.5k | MIT | LOW | TOOL | IDEAS_ONLY | Gives an agent layout data from a design file; relevant if a consumer keeps designs in Figma. |
| [chuspeeism/dashi-ppt-skill](https://github.com/chuspeeism/dashi-ppt-skill) | 12.1k | AGPL-3.0 | LOW | REFERENCE | IDEAS_ONLY | Slide skill; AGPL-3.0: ideas only. |

### Component systems (43)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | 132k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Copy-the-source distribution with a registry file per component: the same idea as this library's export tool. Take the registry schema (files, dependencies, variables) as a model for library-index.json, and the component list (command, sheet, sonner, data table, chart, sidebar) as the kit backlog. |
| [ant-design/ant-design](https://github.com/ant-design/ant-design) | 101k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Enterprise patterns with written design values: table (sticky header, fixed columns, expandable rows), descriptions, statistic, steps, result and empty states. Take the state lists and the data-entry rules. |
| [tailwindlabs/headlessui](https://github.com/tailwindlabs/headlessui) | 28.9k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Unstyled, accessible behaviour (menu, listbox, combobox, dialog, disclosure, tabs, popover): the contract to match when the dashboard kit gains menus and dialogs. |
| [palantir/blueprint](https://github.com/palantir/blueprint) | 22.3k | Apache-2.0 | HIGH | PATTERN | VERIFY_THEN_ADAPT | Desktop, data-dense interfaces: table with frozen columns and cell selection, tree, tag input, non-ideal state, hotkeys dialog. Closest in spirit to an estimator's working screens. |
| [radix-ui/primitives](https://github.com/radix-ui/primitives) | 19.9k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Accessible primitives with documented keyboard and focus behaviour; the reference for dialog, popover, tooltip, tabs, toggle group and slider contracts in the kits. |
| [adobe/react-spectrum](https://github.com/adobe/react-spectrum) | 16.2k | Apache-2.0 | HIGH | PATTERN | VERIFY_THEN_ADAPT | React Aria: the most carefully written interaction and internationalisation behaviour (press, focus ring, date and number fields, table selection); take its test cases as acceptance lines for the kits. |
| [twbs/bootstrap](https://github.com/twbs/bootstrap) | 176k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | The widest known component vocabulary and its documented states (alerts, badges, breadcrumb, pagination, offcanvas, toasts); use as the completeness list for the kits. Reboot is a good reference for base styles. |
| [mui/material-ui](https://github.com/mui/material-ui) | 99.6k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Documented accessibility and keyboard contracts per component; reference for the kits' keyboard tests. |
| [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits) | 55.0k | LICENSE.md: MIT with Commons Clause 1.0 | MEDIUM | PATTERN | IDEAS_ONLY | 220 animated components in plain CSS and Tailwind variants: text reveals, backgrounds, micro interactions. Licence file: MIT with the Commons Clause (the components may not be sold as such): ideas only. |
| [saadeghi/daisyui](https://github.com/saadeghi/daisyui) | 43.3k | MIT | MEDIUM | TOKENS | VERIFY_THEN_ADAPT | Many named themes over a small fixed set of semantic colour roles; take the role list and the theme switch by data attribute as a model for the library's design systems. |
| [chakra-ui/chakra-ui](https://github.com/chakra-ui/chakra-ui) | 40.8k | MIT | MEDIUM | TOKENS | VERIFY_THEN_ADAPT | Semantic tokens with light and dark values and a documented recipe model; compare with the pbi-theme colour engine. |
| [mantinedev/mantine](https://github.com/mantinedev/mantine) | 32.2k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Large set with hooks, dates, charts and notifications; its charts wrap a chart library with theme colours: the same job as the chart kit. |
| [magicuidesign/magicui](https://github.com/magicuidesign/magicui) | 24.5k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Animated landing-page blocks (marquee, bento grid, number ticker, animated beam); ideas for the website pattern, rebuilt without dependencies. |
| [microsoft/fluentui](https://github.com/microsoft/fluentui) | 20.5k | LICENSE: MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Fluent 2 tokens and components; reference for office-like interfaces (a report beside a spreadsheet). Licence file: MIT. |
| [shoelace-style/shoelace](https://github.com/shoelace-style/shoelace) (archived) | 13.8k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Framework-free web components with CSS parts and custom properties; archived: reference for theming by custom properties, the approach the kits use. |
| [primer/css](https://github.com/primer/css) | 13.1k | MIT | MEDIUM | TOKENS | VERIFY_THEN_ADAPT | GitHub's design system: functional colour roles, spacing and type scales, state styles for code-like interfaces; reference for neutral, tool-like pages. |
| [markmead/hyperui](https://github.com/markmead/hyperui) | 12.3k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Copy-and-paste HTML blocks with no JavaScript, grouped by purpose (marketing, application, e-commerce); model for a blocks section of the gallery. |
| [mui/base-ui](https://github.com/mui/base-ui) | 11.7k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Unstyled components by the Radix, Floating UI and MUI authors; current reference for accessible behaviour without styles. |
| [material-components/material-web](https://github.com/material-components/material-web) | 11.6k | Apache-2.0 | MEDIUM | TOKENS | VERIFY_THEN_ADAPT | Material 3 as web components with a token set per component; reference for token naming. |
| [cosscom/ui](https://github.com/cosscom/ui) | 11.4k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Large set of copy-paste components (formerly Origin UI): inputs with add-ons, date pickers, steppers, timelines; backlog source for form items. |
| [ElemeFE/element](https://github.com/ElemeFE/element) | 53.9k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Older desktop component set; superseded by element-plus. |
| [ionic-team/ionic-framework](https://github.com/ionic-team/ionic-framework) | 52.9k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Mobile patterns as web components (action sheet, segment, refresher); reference for narrow-width behaviour of the kits. |
| [Semantic-Org/Semantic-UI](https://github.com/Semantic-Org/Semantic-UI) | 51.0k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Naming by meaning (ui primary button); historical reference. |
| [jgthms/bulma](https://github.com/jgthms/bulma) | 50.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | CSS-only component set; reference for class naming without JavaScript. |
| [vuetifyjs/vuetify](https://github.com/vuetifyjs/vuetify) | 41.1k | LICENSE.md: MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Material components for Vue; data table and date picker behaviour as reference. Licence file: MIT. |
| [heroui-inc/heroui](https://github.com/heroui-inc/heroui) | 31.5k | Apache-2.0 | LOW | PATTERN | VERIFY_THEN_ADAPT | Polished motion defaults on accessible primitives; reference. |
| [layui/layui](https://github.com/layui/layui) | 30.6k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Classic dependency-free module set; reference for no-build delivery. |
| [element-plus/element-plus](https://github.com/element-plus/element-plus) | 27.9k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Table, tree and form patterns for dense admin screens; reference. |
| [quasarframework/quasar](https://github.com/quasarframework/quasar) | 27.2k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | One code base for web and mobile; reference. |
| [youzan/vant](https://github.com/youzan/vant) | 24.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Mobile commerce components; narrow-width reference. |
| [nostalgic-css/NES.css](https://github.com/nostalgic-css/NES.css) | 21.9k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Style experiment; shows how far a look can go with CSS only. |
| [birobirobiro/awesome-shadcn-ui](https://github.com/birobirobiro/awesome-shadcn-ui) | 21.0k | MIT | LOW | REFERENCE | IDEAS_ONLY | List of projects built on the shadcn registry; a source of further leads. |
| [tusen-ai/naive-ui](https://github.com/tusen-ai/naive-ui) | 18.7k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Themeable Vue set; reference. |
| [uiverse-io/galaxy](https://github.com/uiverse-io/galaxy) | 15.7k | MIT | LOW | PATTERN | IDEAS_ONLY | 3,000 small CSS elements by many authors (buttons, loaders, toggles); each file names its author: treat as ideas, attribute if one is adapted. |
| [tamagui/tamagui](https://github.com/tamagui/tamagui) | 14.3k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Shared tokens for web and native; reference. |
| [assistant-ui/assistant-ui](https://github.com/assistant-ui/assistant-ui) | 13.8k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Chat interface primitives (thread, composer, tool call display); relevant when a consumer shows an agent conversation. |
| [mdbootstrap/TW-Elements](https://github.com/mdbootstrap/TW-Elements) | 13.2k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Tailwind component set; reference. |
| [segmentio/evergreen](https://github.com/segmentio/evergreen) | 12.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Calm enterprise set (side sheet, table, empty states); reference. |
| [creativetimofficial/ui](https://github.com/creativetimofficial/ui) | 12.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Dashboard blocks on the shadcn registry; reference. |
| [jdan/98.css](https://github.com/jdan/98.css) | 11.7k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | A faithful style port done with CSS only and semantic HTML: a good example of "source-faithful" as a method. |
| [unovue/shadcn-vue](https://github.com/unovue/shadcn-vue) | 10.9k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Registry idea for Vue; reference. |
| [DouyinFE/semi-design](https://github.com/DouyinFE/semi-design) | 10.9k | LICENSE: MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Design-to-code tokens with a theme store; reference. Licence file: MIT. |
| [rough-stuff/wired-elements](https://github.com/rough-stuff/wired-elements) | 10.9k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Hand-drawn look for wireframes; idea for a "draft, not final" style of figures. |

### CSS foundations (16)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss) | 99.2k | MIT | HIGH | TOKENS | VERIFY_THEN_ADAPT | The default scales (spacing, type, radius, shadow, the colour palette in 11 steps) are the most widely shared vocabulary; give the library's tokens a mapping table to these names so that consumers on Tailwind can adopt a design system directly. |
| [h5bp/html5-boilerplate](https://github.com/h5bp/html5-boilerplate) | 57.7k | MIT | MEDIUM | CHECK | VERIFY_THEN_ADAPT | Baseline of a correct page (meta, print styles, no-JavaScript state); check the library's demo and export pages against it. |
| [you-dont-need/You-Dont-Need-JavaScript](https://github.com/you-dont-need/You-Dont-Need-JavaScript) | 20.6k | GPL-3.0 | MEDIUM | PATTERN | IDEAS_ONLY | Interactions done with CSS and HTML only (accordion, tabs, carousel, tooltip): fits the dependency-free rule. GPL-3.0: learn the techniques, write own code. |
| [picocss/pico](https://github.com/picocss/pico) (archived) | 16.8k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Semantic HTML styled without classes, light and dark; archived. Model for a classless base stylesheet for exported reports. |
| [animate-css/animate.css](https://github.com/animate-css/animate.css) | 83.2k | LICENSE: Hippocratic License 2.1 | LOW | PATTERN | IDEAS_ONLY | Named keyframe set; reference for names and for its reduced-motion rule. Licence file: Hippocratic License 2.1, not a standard open-source licence: ideas only. |
| [necolas/normalize.css](https://github.com/necolas/normalize.css) | 53.5k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Browser default corrections; reference for the base layer of exported pages. |
| [Dogfalo/materialize](https://github.com/Dogfalo/materialize) | 38.7k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Older Material CSS framework; reference. |
| [AllThingsSmitty/css-protips](https://github.com/AllThingsSmitty/css-protips) | 30.3k | CC0-1.0 | LOW | GUIDANCE | IDEAS_ONLY | Short CSS techniques; reference. |
| [foundation/yeti](https://github.com/foundation/yeti) | 29.8k | LICENSE: Functional Source License 1.1, MIT Future License | LOW | REFERENCE | IDEAS_ONLY | Successor work of Foundation; licence file: Functional Source License 1.1 (becomes MIT later): not open source today, nothing copied. |
| [IanLunn/Hover](https://github.com/IanLunn/Hover) | 29.4k | license.txt: free for personal and open-source use, paid for commercial use | LOW | PATTERN | IDEAS_ONLY | Hover effects by name; licence differs for commercial use: ideas only. |
| [mdbootstrap/mdb-ui-kit](https://github.com/mdbootstrap/mdb-ui-kit) | 24.2k | License.txt: MIT for the free packages | LOW | REFERENCE | VERIFY_THEN_ADAPT | Material look on Bootstrap; licence file: MIT for the free packages. |
| [pure-css/pure](https://github.com/pure-css/pure) | 23.7k | LICENSE: BSD licence (Yahoo) | LOW | PATTERN | VERIFY_THEN_ADAPT | Very small CSS modules; reference for size discipline. Licence file: BSD. |
| [thomaspark/bootswatch](https://github.com/thomaspark/bootswatch) | 14.7k | MIT | LOW | TOKENS | VERIFY_THEN_ADAPT | Many themes over one variable set; reference. |
| [tachyons-css/tachyons](https://github.com/tachyons-css/tachyons) | 11.7k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Functional CSS with a documented scale; reference. |
| [picturepan2/spectre](https://github.com/picturepan2/spectre) | 11.3k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Light CSS framework; reference. |
| [milligram/milligram](https://github.com/milligram/milligram) | 10.2k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Minimal CSS framework; reference. |

### Charts (28)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [d3/d3](https://github.com/d3/d3) | 114k | ISC | HIGH | PATTERN | VERIFY_THEN_ADAPT | The reference for scales, ticks ("nice" steps), shapes, stacks, hierarchy and geo projections. The chart kit computes its own axis steps: test them against d3-scale ticks and d3-shape curves for the same input. ISC: small pure functions may be adapted with the notice. |
| [apache/echarts](https://github.com/apache/echarts) | 68.0k | Apache-2.0 | HIGH | PATTERN | VERIFY_THEN_ADAPT | Option-object chart API with a large gallery (boxplot, candlestick, heatmap, sankey, sunburst, treemap, gauge, funnel, parallel); take the chart type list as the kit backlog and its aria description generator as a model for text alternatives. |
| [tremorlabs/tremor-npm](https://github.com/tremorlabs/tremor-npm) | 16.5k | Apache-2.0 | HIGH | PATTERN | VERIFY_THEN_ADAPT | Dashboard building blocks close to this library's kits: KPI card, bar list, tracker, category bar, progress circle, spark charts, delta badge. Take the block list as the dashboard kit backlog. |
| [chartjs/Chart.js](https://github.com/chartjs/Chart.js) | 67.9k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Eight basic chart types with sensible defaults and decimation; reference for tooltip and legend behaviour. |
| [recharts/recharts](https://github.com/recharts/recharts) | 28.0k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Composable SVG charts; reference for responsive container and synchronised charts. |
| [matplotlib/matplotlib](https://github.com/matplotlib/matplotlib) | 23.6k | No single licence file at the repository root (licence texts are kept in a folder) | MEDIUM | TOKENS | IDEAS_ONLY | Colour maps (viridis family) and style sheets; reference for sequential and diverging palettes in print figures. No single licence file at the repository root: read the licence folder before reusing colour map data. |
| [rough-stuff/rough](https://github.com/rough-stuff/rough) | 21.7k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Hand-drawn rendering of shapes; idea for a sketch style that marks a figure as a draft. |
| [airbnb/visx](https://github.com/airbnb/visx) | 21.1k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Low-level chart parts (axis, grid, annotation, brush, legend) as separate pieces; the same decomposition the chart kit should have. |
| [tradingview/lightweight-charts](https://github.com/tradingview/lightweight-charts) | 18.5k | Apache-2.0 | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Fast time series on canvas with crosshair and price scale; reference for long time series (thousands of points) where SVG is slow. |
| [plotly/plotly.js](https://github.com/plotly/plotly.js) | 18.4k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Scientific chart types and a full JSON figure schema; model for the render CLI's figure description. |
| [frappe/charts](https://github.com/frappe/charts) | 15.1k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Small dependency-free SVG charts with a heatmap calendar; closest in size and approach to the chart kit. |
| [mwaskom/seaborn](https://github.com/mwaskom/seaborn) | 14.2k | BSD-3-Clause | MEDIUM | TOKENS | VERIFY_THEN_ADAPT | Statistical chart defaults and named palettes (colour-blind safe set); reference for palette choice and for distribution charts. |
| [plouc/nivo](https://github.com/plouc/nivo) | 14.2k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Wide chart set with consistent theming and server-side rendering; reference for bump, stream, waffle, calendar and marimekko charts (the library has a waffle). |
| [antvis/G2](https://github.com/antvis/G2) | 12.7k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Grammar of graphics with marks and transforms; reference for chart composition. |
| [vega/vega](https://github.com/vega/vega) | 12.1k | BSD-3-Clause | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Declarative chart specification as JSON; model for a figure description that can be validated by schema before drawing. |
| [leeoniya/uPlot](https://github.com/leeoniya/uPlot) | 10.8k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Very small and fast time series chart; reference for performance budgets and for cursor synchronisation. |
| [bokeh/bokeh](https://github.com/bokeh/bokeh) | 20.5k | BSD-3-Clause | LOW | REFERENCE | VERIFY_THEN_ADAPT | Interactive charts from Python; reference for linked brushing. |
| [dair-ai/ml-visuals](https://github.com/dair-ai/ml-visuals) | 17.5k | MIT | LOW | ASSET | IDEAS_ONLY | Editable figure templates for presentations; credit asked for. Reference for explanatory figures. |
| [apexcharts/apexcharts.js](https://github.com/apexcharts/apexcharts.js) | 15.2k | LICENSE.md: dual licence, free community licence below a revenue limit, paid above | LOW | PATTERN | IDEAS_ONLY | Interactive SVG charts (range bar for timelines, radial bar); licence file: dual model (free community licence below a revenue limit, paid above): ideas only. |
| [chartist-js/chartist](https://github.com/chartist-js/chartist) | 13.5k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Charts styled by CSS classes; the styling approach the kit uses. |
| [highcharts/highcharts](https://github.com/highcharts/highcharts) | 12.5k | license.txt: points to the vendor shop (commercial licensing) | LOW | REFERENCE | IDEAS_ONLY | Commercial licence: nothing copied. Its accessibility module (keyboard navigation of points, sonification, data table fallback) is the best written description of an accessible chart. |
| [antvis/G6](https://github.com/antvis/G6) | 12.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Graph layout and interaction; reference for network diagrams. |
| [jacomyal/sigma.js](https://github.com/jacomyal/sigma.js) | 12.3k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Large graphs on WebGL; reference. |
| [perspective-dev/perspective](https://github.com/perspective-dev/perspective) | 12.1k | Apache-2.0 | LOW | REFERENCE | VERIFY_THEN_ADAPT | Pivot table and charts over streaming data; reference for a pivot item. |
| [cytoscape/cytoscape.js](https://github.com/cytoscape/cytoscape.js) | 11.3k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Graph analysis and drawing; reference. |
| [FormidableLabs/victory](https://github.com/FormidableLabs/victory) | 11.3k | LICENSE.txt: MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Composable charts for web and native; licence file: MIT. |
| [keen/dashboards](https://github.com/keen/dashboards) | 11.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Static responsive dashboard layouts (grids of chart cells); old but simple: layout reference. |
| [vega/altair](https://github.com/vega/altair) | 10.5k | BSD-3-Clause | LOW | REFERENCE | VERIFY_THEN_ADAPT | Python interface to Vega-Lite; reference. |

### Dashboards and admin templates (26)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [tabler/tabler](https://github.com/tabler/tabler) | 42.3k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Clean HTML dashboard kit without a framework: page layouts, cards with sparklines, datagrid, empty states, steps, timelines, status dots. Closest free HTML reference for the dashboard kit; MIT. |
| [grafana/grafana](https://github.com/grafana/grafana) | 78.6k | AGPL-3.0 | MEDIUM | REFERENCE | IDEAS_ONLY | The reference for monitoring dashboards: panel grid, time range picker, variables, thresholds, stat and gauge panels. AGPL-3.0: ideas only, nothing copied. |
| [apache/superset](https://github.com/apache/superset) | 76.1k | Apache-2.0 | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | BI dashboards: filter bar with scoping, cross-filtering, chart gallery by purpose. Take the filter behaviour as acceptance lines for the kit's filter panel. |
| [metabase/metabase](https://github.com/metabase/metabase) | 51.1k | LICENSE.txt: AGPL outside the enterprise folder, commercial licence inside | MEDIUM | REFERENCE | IDEAS_ONLY | Question-first BI with plain-language chart settings and good empty states; licence file: AGPL outside the enterprise folder, commercial inside: ideas only. |
| [ColorlibHQ/AdminLTE](https://github.com/ColorlibHQ/AdminLTE) | 45.7k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Long-lived admin template: small box, info box, direct chat, timeline, cards with tools; block list for the dashboard kit. |
| [umami-software/umami](https://github.com/umami-software/umami) | 41.0k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Simple analytics page: metric bar with change, one time chart, ranked tables with bars. Same composition as a KPI row plus ranking cells. |
| [ant-design/ant-design-pro](https://github.com/ant-design/ant-design-pro) | 39.0k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Enterprise page templates (analysis, monitor, workplace, list with filters, step form, result, exception); page type list for the gallery. |
| [satnaing/shadcn-admin](https://github.com/satnaing/shadcn-admin) | 17.4k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Admin screens on the shadcn registry: data table with faceted filters, command menu, settings forms, error pages; current reference for those four. |
| [koala73/worldmonitor](https://github.com/koala73/worldmonitor) | 96.2k | AGPL-3.0 | LOW | REFERENCE | IDEAS_ONLY | Live situational dashboard; AGPL-3.0: ideas only (panel density, map beside feeds). |
| [PanJiaChen/vue-element-admin](https://github.com/PanJiaChen/vue-element-admin) | 90.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Classic admin layout (sidebar, tags view, permission pages); reference. |
| [netdata/netdata](https://github.com/netdata/netdata) | 82.0k | GPL-3.0 | LOW | REFERENCE | IDEAS_ONLY | Dense real-time metric pages; GPL-3.0: ideas only. |
| [streamlit/streamlit](https://github.com/streamlit/streamlit) | 47.0k | Apache-2.0 | LOW | PATTERN | VERIFY_THEN_ADAPT | Metric, columns and status elements with a very small API; model for plain JSON inputs. |
| [gradio-app/gradio](https://github.com/gradio-app/gradio) | 44.4k | Apache-2.0 | LOW | PATTERN | VERIFY_THEN_ADAPT | Input and output blocks for model demos; reference. |
| [glanceapp/glance](https://github.com/glanceapp/glance) | 38.8k | AGPL-3.0 | LOW | REFERENCE | IDEAS_ONLY | Personal dashboard of feeds; AGPL-3.0: ideas only. |
| [refinedev/refine](https://github.com/refinedev/refine) | 36.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | CRUD screens generated from resources; reference for list, show and edit page structure. |
| [vbenjs/vue-vben-admin](https://github.com/vbenjs/vue-vben-admin) | 34.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Modern admin shell with preferences drawer; reference. |
| [plausible/analytics](https://github.com/plausible/analytics) | 30.2k | AGPL-3.0 | LOW | REFERENCE | IDEAS_ONLY | One-page analytics with top-list tables; AGPL-3.0: ideas only. |
| [getredash/redash](https://github.com/getredash/redash) | 28.9k | BSD-2-Clause | LOW | PATTERN | VERIFY_THEN_ADAPT | Query result dashboards with parameters; reference. |
| [lissy93/dashy](https://github.com/lissy93/dashy) | 27.3k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Status tiles and many colour themes; reference. |
| [marmelab/react-admin](https://github.com/marmelab/react-admin) | 27.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Data-provider driven admin; reference for list filters and bulk actions. |
| [akveo/ngx-admin](https://github.com/akveo/ngx-admin) | 25.7k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Angular admin with themes; reference. |
| [plotly/dash](https://github.com/plotly/dash) | 24.6k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Python dashboards with callbacks; reference. |
| [ColorlibHQ/gentelella](https://github.com/ColorlibHQ/gentelella) | 21.6k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Older Bootstrap admin template; reference. |
| [Kanaries/pygwalker](https://github.com/Kanaries/pygwalker) | 16.0k | Apache-2.0 | LOW | REFERENCE | VERIFY_THEN_ADAPT | Drag-and-drop chart building over a data frame; reference. |
| [coreui/coreui-free-bootstrap-admin-template](https://github.com/coreui/coreui-free-bootstrap-admin-template) | 12.3k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Bootstrap admin template; widget list reference. |
| [epicmaxco/vuestic-admin](https://github.com/epicmaxco/vuestic-admin) | 11.0k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Vue admin template; reference. |

### Icons and emoji (20)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | 26.7k | LICENSE: ISC for Lucide, MIT for the icons that come from Feather | HIGH | ASSET | VERIFY_THEN_ADAPT | Consistent 24 px stroke icons (ISC, parts MIT from Feather). The library has no icon set: vendor a small named subset as inline SVG strings with the licence notice. Licence file read: ISC, and MIT for the icons that come from Feather; both notices go with any copy. |
| [google/material-design-icons](https://github.com/google/material-design-icons) | 54.6k | Apache-2.0 | MEDIUM | ASSET | VERIFY_THEN_ADAPT | Material Symbols, Apache-2.0; a second icon option where a consumer already uses Material. |
| [feathericons/feather](https://github.com/feathericons/feather) | 26.0k | MIT | MEDIUM | ASSET | VERIFY_THEN_ADAPT | The 280 icon origin of Lucide, MIT; simplest licence if a tiny set is enough. |
| [tailwindlabs/heroicons](https://github.com/tailwindlabs/heroicons) | 24.0k | MIT | MEDIUM | ASSET | VERIFY_THEN_ADAPT | Outline, solid and small sizes of the same icon, MIT; reference for size variants (16, 20, 24). |
| [tabler/tabler-icons](https://github.com/tabler/tabler-icons) | 23.1k | MIT | MEDIUM | ASSET | VERIFY_THEN_ADAPT | More than 5,000 stroke icons, MIT; widest free choice with one style. |
| [lipis/flag-icons](https://github.com/lipis/flag-icons) | 12.6k | MIT | MEDIUM | ASSET | VERIFY_THEN_ADAPT | Country flags as SVG, MIT. The Peaches ports use flag pictures: a licensed flag source for other data than the author's. |
| [microsoft/fluentui-system-icons](https://github.com/microsoft/fluentui-system-icons) | 11.1k | MIT | MEDIUM | ASSET | VERIFY_THEN_ADAPT | Fluent icons in regular and filled, many sizes, MIT; fits office-like pages. |
| [FortAwesome/Font-Awesome](https://github.com/FortAwesome/Font-Awesome) | 77.1k | LICENSE.txt: Font Awesome Free License (icons CC BY 4.0, fonts SIL OFL 1.1, code MIT) | LOW | REFERENCE | IDEAS_ONLY | Mixed licences (icons CC BY 4.0, fonts OFL, code MIT) and brand icons: link only; not vendored. |
| [simple-icons/simple-icons](https://github.com/simple-icons/simple-icons) | 26.4k | CC0-1.0 | LOW | REFERENCE | IDEAS_ONLY | Brand marks under CC0 for the data, but every mark is a trademark of its owner: not vendored. |
| [ionic-team/ionicons](https://github.com/ionic-team/ionicons) | 18.3k | MIT | LOW | ASSET | VERIFY_THEN_ADAPT | Icon set with outline, filled and sharp variants, MIT. |
| [twitter/twemoji](https://github.com/twitter/twemoji) | 17.8k | MIT | LOW | ASSET | VERIFY_THEN_ADAPT | Emoji as SVG; graphics CC BY 4.0, code MIT: attribution needed. |
| [edent/SuperTinyIcons](https://github.com/edent/SuperTinyIcons) | 15.5k | LICENSE: MIT (the marks themselves are trademarks) | LOW | REFERENCE | IDEAS_ONLY | Brand marks under 1 kB; trademarks: not vendored. |
| [helloianneo/ian-xiaohei-illustrations](https://github.com/helloianneo/ian-xiaohei-illustrations) | 13.7k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Illustration set; reference for spot illustrations in empty states. |
| [tandpfun/skill-icons](https://github.com/tandpfun/skill-icons) | 13.6k | MIT | LOW | REFERENCE | IDEAS_ONLY | Technology marks for profile pages; trademarks: not vendored. |
| [react-icons/react-icons](https://github.com/react-icons/react-icons) | 12.7k | LICENSE: MIT for the wrapper; each icon set keeps its own licence | LOW | REFERENCE | IDEAS_ONLY | Wrapper around many sets, each with its own licence: use the original set instead. |
| [devicons/devicon](https://github.com/devicons/devicon) | 11.9k | MIT | LOW | REFERENCE | IDEAS_ONLY | Technology marks; trademarks: not vendored. |
| [Templarian/MaterialDesign](https://github.com/Templarian/MaterialDesign) | 11.3k | LICENSE: Pictogrammers Free License (icons Apache 2.0) | LOW | REFERENCE | VERIFY_THEN_ADAPT | Community Material icons; licence file: Pictogrammers Free License (icons Apache 2.0). |
| [dicebear/dicebear](https://github.com/dicebear/dicebear) | 10.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Deterministic avatars from a seed; idea for fictional people in example data without photographs. |
| [microsoft/fluentui-emoji](https://github.com/microsoft/fluentui-emoji) | 10.3k | MIT | LOW | ASSET | VERIFY_THEN_ADAPT | Emoji in flat and 3D styles, MIT. |
| [astrit/css.gg](https://github.com/astrit/css.gg) | 10.1k | LICENSE.md: own licence agreement from version 2.1.2 (earlier versions MIT) | LOW | REFERENCE | IDEAS_ONLY | Icons drawn in pure CSS; licence file: own licence agreement from version 2.1.2 (earlier versions MIT): not vendored. |

### Typefaces and text (14)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [rsms/inter](https://github.com/rsms/inter) | 20.2k | OFL-1.1 | HIGH | ASSET | VERIFY_THEN_ADAPT | Interface typeface with tabular numbers, slashed zero and case-sensitive forms, OFL-1.1. The legacy tokens name Inter after Segoe UI: vendor a subset as the library's default face so that pages look the same on every system. |
| [chenglou/pretext](https://github.com/chenglou/pretext) | 51.2k | LICENSE: MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Text measurement and line breaking without touching the DOM. The render CLI and the chart labels need text widths in Node: study it as the way to detect label overflow without a browser. Licence file: MIT. |
| [google/fonts](https://github.com/google/fonts) | 21.0k | No licence file at the repository root: one licence file per font family | MEDIUM | ASSET | IDEAS_ONLY | Source of openly licensed families with a licence file per family; the place to take a family from when a design system needs one (the library already vendors OFL fonts this way). |
| [IBM/plex](https://github.com/IBM/plex) | 11.9k | OFL-1.1 | MEDIUM | ASSET | VERIFY_THEN_ADAPT | Sans, serif and mono of one family with condensed widths, OFL-1.1; option for report typography. |
| [tonsky/FiraCode](https://github.com/tonsky/FiraCode) | 82.3k | OFL-1.1 | LOW | ASSET | VERIFY_THEN_ADAPT | Monospace with ligatures, OFL-1.1; option for code and number columns. |
| [subframe7536/maple-font](https://github.com/subframe7536/maple-font) | 30.4k | OFL-1.1 | LOW | ASSET | VERIFY_THEN_ADAPT | Rounded monospace, OFL-1.1. |
| [microsoft/cascadia-code](https://github.com/microsoft/cascadia-code) | 28.0k | LICENSE: SIL Open Font License 1.1 with a reserved font name | LOW | ASSET | VERIFY_THEN_ADAPT | Monospace, licence file: SIL Open Font License 1.1 with a reserved font name. |
| [be5invis/Iosevka](https://github.com/be5invis/Iosevka) | 23.6k | OFL-1.1 | LOW | ASSET | VERIFY_THEN_ADAPT | Narrow monospace for dense tables, OFL-1.1. |
| [KaTeX/KaTeX](https://github.com/KaTeX/KaTeX) | 20.6k | MIT | LOW | TOOL | IDEAS_ONLY | Formula typesetting to HTML, MIT; for reports with formulas. |
| [adobe-fonts/source-code-pro](https://github.com/adobe-fonts/source-code-pro) | 20.5k | OFL-1.1 | LOW | ASSET | VERIFY_THEN_ADAPT | Monospace, OFL-1.1. |
| [githubnext/monaspace](https://github.com/githubnext/monaspace) | 20.0k | OFL-1.1 | LOW | ASSET | VERIFY_THEN_ADAPT | Monospace superfamily with texture healing, OFL-1.1. |
| [sparanoid/chinese-copywriting-guidelines](https://github.com/sparanoid/chinese-copywriting-guidelines) | 15.9k | MIT | LOW | GUIDANCE | VERIFY_THEN_ADAPT | Rules for mixed Latin and CJK text; model for the library's own number, unit and punctuation rules. |
| [JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono) | 13.3k | OFL-1.1 | LOW | ASSET | VERIFY_THEN_ADAPT | Monospace, OFL-1.1. |
| [mathjax/MathJax](https://github.com/mathjax/MathJax) | 11.0k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | Formula rendering with speech text; Apache-2.0. |

### Colour and themes (8)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [darkreader/darkreader](https://github.com/darkreader/darkreader) | 22.7k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Generated dark mode by colour analysis; use as a test: open the library's pages under a forced dark transform and look for lost contrast. |
| [catppuccin/catppuccin](https://github.com/catppuccin/catppuccin) | 20.1k | MIT | MEDIUM | TOKENS | VERIFY_THEN_ADAPT | Four flavours of one palette with a written style guide on which colour serves which role; model for documenting role by role. |
| [gka/chroma.js](https://github.com/gka/chroma.js) | 10.6k | LICENSE: BSD-style licence, three clauses | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Colour scales and interpolation in perceptual spaces; reference to test the pbi-theme colour engine (same input, same steps). Licence file: BSD-style, three clauses. |
| [mbadolato/iTerm2-Color-Schemes](https://github.com/mbadolato/iTerm2-Color-Schemes) | 27.4k | LICENSE: MIT for the collection | LOW | TOKENS | IDEAS_ONLY | Hundreds of terminal palettes; reference only: the collection is MIT by its licence file, the schemes come from many authors. |
| [dracula/dracula-theme](https://github.com/dracula/dracula-theme) | 23.6k | MIT | LOW | TOKENS | VERIFY_THEN_ADAPT | One dark palette specified for many tools, MIT; model for a palette specification page. |
| [altercation/solarized](https://github.com/altercation/solarized) | 16.0k | MIT | LOW | TOKENS | VERIFY_THEN_ADAPT | Palette built on fixed lightness relations; reference for light and dark from one set of hues. |
| [morhetz/gruvbox](https://github.com/morhetz/gruvbox) | 15.9k | No licence file found | LOW | TOKENS | IDEAS_ONLY | Retro palette; no licence reported: reference only. |
| [chriskempson/tomorrow-theme](https://github.com/chriskempson/tomorrow-theme) | 14.0k | LICENSE.md: MIT | LOW | TOKENS | VERIFY_THEN_ADAPT | Base16 origin; reference. |

### Motion (22)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 114k | Apache-2.0 | MEDIUM | TOOL | IDEAS_ONLY | HTML, CSS and seekable animations rendered to deterministic video; a path to film the library's animated items (Assisted Report) frame by frame. |
| [juliangarnier/anime](https://github.com/juliangarnier/anime) | 76.5k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Small animation engine with timelines and staggering, MIT; reference for the in-house tween that replaced GSAP in the Assisted Report port. |
| [motiondivision/motion](https://github.com/motiondivision/motion) | 37.4k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Layout and gesture animation with spring physics, MIT; reference for spring parameters and reduced-motion handling. |
| [michalsnik/aos](https://github.com/michalsnik/aos) | 28.1k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Reveal on scroll by data attributes; tiny idea that an IntersectionObserver and a class can do: candidate for an original dependency-free reveal helper. |
| [formkit/auto-animate](https://github.com/formkit/auto-animate) | 14.0k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | One function that animates list changes (add, remove, move); idea for kit lists and tables when data updates. |
| [3b1b/manim](https://github.com/3b1b/manim) | 98.1k | MIT | LOW | TOOL | IDEAS_ONLY | Programmatic explanatory animation; reference for how a figure builds up step by step. |
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | 81.4k | LICENSE.md: Remotion License (free for individuals and small companies, company licence otherwise) | LOW | TOOL | IDEAS_ONLY | Video from React components; company licence: not for vendoring. |
| [alvarotrigo/fullPage.js](https://github.com/alvarotrigo/fullPage.js) | 35.3k | GPL-3.0 | LOW | REFERENCE | IDEAS_ONLY | Full-screen section scrolling; GPL-3.0 or commercial: ideas only. |
| [airbnb/lottie-web](https://github.com/airbnb/lottie-web) | 33.4k | MIT | LOW | TOOL | IDEAS_ONLY | Plays exported vector animations; a dependency, so only a reference here. |
| [greensock/GSAP](https://github.com/greensock/GSAP) | 33.0k | No licence file at the repository root | LOW | REFERENCE | IDEAS_ONLY | No licence file at the repository root and no licence reported: nothing copied. The upstream Assisted Report used it; the port already replaced it. |
| [VincentGarreau/particles.js](https://github.com/VincentGarreau/particles.js) | 30.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Particle backgrounds; decorative, low task fit. |
| [pmndrs/react-spring](https://github.com/pmndrs/react-spring) | 29.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Spring animation; reference. |
| [jlmakes/scrollreveal](https://github.com/jlmakes/scrollreveal) | 22.5k | No licence file found | LOW | REFERENCE | IDEAS_ONLY | Reveal on scroll; no licence reported: nothing copied. |
| [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas) | 21.6k | MIT | LOW | TOOL | IDEAS_ONLY | Animations written as code with a timeline editor; reference. |
| [nexu-io/openmotion](https://github.com/nexu-io/openmotion) | 20.9k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | Video written as HTML by an agent; reference. |
| [Popmotion/popmotion](https://github.com/Popmotion/popmotion) | 20.2k | No licence file found | LOW | REFERENCE | IDEAS_ONLY | Animation functions; no licence reported. |
| [mojs/mojs](https://github.com/mojs/mojs) | 19.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Motion graphics shapes and bursts; reference. |
| [darkroomengineering/lenis](https://github.com/darkroomengineering/lenis) | 18.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Smooth scroll, MIT; the upstream Assisted Report used it and the port uses native scroll instead: keep it that way. |
| [theatre-js/theatre](https://github.com/theatre-js/theatre) | 13.4k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | Timeline editor for web animation; reference. |
| [barbajs/barba](https://github.com/barbajs/barba) | 13.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Page transitions; reference. |
| [catdad/canvas-confetti](https://github.com/catdad/canvas-confetti) | 12.9k | ISC | LOW | PATTERN | VERIFY_THEN_ADAPT | Celebration effect; decorative. |
| [tweenjs/tween.js](https://github.com/tweenjs/tween.js) | 10.2k | LICENSE: MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Tween engine; licence file: MIT. |

### Interaction parts (24)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [floating-ui/floating-ui](https://github.com/floating-ui/floating-ui) | 33.1k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Positioning of tooltips and popovers (flip, shift, size, arrow) as small pure functions, MIT. The ports place tooltips by hand: take the middleware list as test cases (near every edge, inside a scrolling parent). |
| [nilbuild/driver.js](https://github.com/nilbuild/driver.js) | 27.4k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Product tours and element highlighting without dependencies, MIT. The library has two tutorial ports: compare overlay, focus trap, keyboard and step API, and generalise them into one tutorial kit. |
| [emilkowalski/sonner](https://github.com/emilkowalski/sonner) | 13.7k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Toast notifications with stacking, swipe to dismiss, promise states and good defaults, MIT; model for a notification toast in the dashboard kit (the City notification panel is a panel, not a toast). |
| [react-grid-layout/react-grid-layout](https://github.com/react-grid-layout/react-grid-layout) | 22.5k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Draggable, resizable dashboard grid with breakpoints; the layout description (x, y, w, h per breakpoint) matches what extract_pbi_layout.py produces: use the same shape for the report shell. |
| [danilowoz/react-content-loader](https://github.com/danilowoz/react-content-loader) | 14.0k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Skeleton placeholders drawn as SVG that follow the final layout; the kits have loading states: draw them as skeletons of the real component geometry. |
| [dip/cmdk](https://github.com/dip/cmdk) | 13.5k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Command menu with fuzzy filtering and keyboard control; model for a search and command item in the gallery and the report shell. |
| [nolimits4web/swiper](https://github.com/nolimits4web/swiper) | 41.9k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Touch slider; reference for swipe thresholds and accessibility labels of carousels. |
| [zenorocha/clipboard.js](https://github.com/zenorocha/clipboard.js) | 34.1k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Copy to clipboard; today a few lines with the Clipboard API: idea for a copy button on code and export commands in the gallery. |
| [SortableJS/Sortable](https://github.com/SortableJS/Sortable) | 31.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Drag to reorder lists; reference for keyboard alternative. |
| [kenwheeler/slick](https://github.com/kenwheeler/slick) | 28.5k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Old carousel; reference only. |
| [dimsemenov/PhotoSwipe](https://github.com/dimsemenov/PhotoSwipe) | 25.3k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Image lightbox with zoom gestures; reference for evidence picture viewing in the gallery. |
| [usablica/intro.js](https://github.com/usablica/intro.js) | 23.5k | license.md: commercial licence needed for commercial use | LOW | REFERENCE | IDEAS_ONLY | Product tours; licence file: a commercial licence is needed for commercial use: ideas only. |
| [t4t5/sweetalert](https://github.com/t4t5/sweetalert) | 22.2k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Styled alert dialogs; older. |
| [sweetalert2/sweetalert2](https://github.com/sweetalert2/sweetalert2) | 18.1k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Accessible alert, confirm and toast in one; reference for focus return and aria roles. |
| [clauderic/dnd-kit](https://github.com/clauderic/dnd-kit) | 18.1k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Drag and drop with keyboard sensors and screen-reader announcements; reference for accessible reordering. |
| [desandro/masonry](https://github.com/desandro/masonry) | 16.7k | No licence file found | LOW | REFERENCE | IDEAS_ONLY | Cascading grid; no licence reported. |
| [shipshapecode/shepherd](https://github.com/shipshapecode/shepherd) | 13.8k | LICENSE.md: AGPL-3.0 or commercial licence | LOW | REFERENCE | IDEAS_ONLY | Product tours; licence file: AGPL-3.0 or commercial: ideas only. |
| [fkhadra/react-toastify](https://github.com/fkhadra/react-toastify) | 13.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Toasts; reference. |
| [taye/interact.js](https://github.com/taye/interact.js) | 12.9k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Drag, resize and gestures with snapping; reference. |
| [atlassian/pragmatic-drag-and-drop](https://github.com/atlassian/pragmatic-drag-and-drop) | 12.8k | LICENSE: Apache-2.0 | LOW | PATTERN | VERIFY_THEN_ADAPT | Small drag and drop core on the platform API with an accessibility guide; licence file: Apache-2.0. |
| [atomiks/tippyjs](https://github.com/atomiks/tippyjs) (archived) | 12.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Tooltip behaviour (delay, interactive, follow cursor); archived: reference. |
| [CodeSeven/toastr](https://github.com/CodeSeven/toastr) (archived) | 12.1k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Old toast library; archived. |
| [timolins/react-hot-toast](https://github.com/timolins/react-hot-toast) | 11.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Toasts; reference. |
| [haltu/muuri](https://github.com/haltu/muuri) | 10.9k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Sortable, filterable grid layouts; reference. |

### Tables, forms and dates (18)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [TanStack/table](https://github.com/TanStack/table) | 28.9k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Headless table logic as pure functions: sorting, filtering, grouping, pagination, column sizing, pinning, row selection, MIT. The dashboard kit's table needs exactly this model: take the feature list and state shape as the contract. |
| [react-hook-form/react-hook-form](https://github.com/react-hook-form/react-hook-form) | 45.0k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Form state with validation timing rules (on blur, on change after first error); take the timing rules for a form item. |
| [fullcalendar/fullcalendar](https://github.com/fullcalendar/fullcalendar) | 20.9k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Month, week, list and timeline calendar views, MIT core; reference for a schedule or working-days view. |
| [flatpickr/flatpickr](https://github.com/flatpickr/flatpickr) | 16.4k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Small dependency-free date picker with range mode, MIT; model for a date range item of the filter panel. |
| [rjsf-team/react-jsonschema-form](https://github.com/rjsf-team/react-jsonschema-form) | 16.0k | Apache-2.0 | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Forms generated from JSON Schema. Every item of this library has an input.schema.json: idea for a playground form generated from the schema on each usage page. |
| [jaredpalmer/formik](https://github.com/jaredpalmer/formik) | 34.3k | Apache-2.0 | LOW | PATTERN | VERIFY_THEN_ADAPT | Form state; reference. |
| [dream-num/univer](https://github.com/dream-num/univer) | 32.8k | Apache-2.0 | LOW | REFERENCE | VERIFY_THEN_ADAPT | Spreadsheet, document and slide engine; too large to adapt: reference for spreadsheet-like tables. |
| [bvaughn/react-virtualized](https://github.com/bvaughn/react-virtualized) | 27.1k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Windowed rendering of long lists; reference for large tables. |
| [select2/select2](https://github.com/select2/select2) | 25.9k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Searchable select with tagging; reference for combobox behaviour. |
| [handsontable/handsontable](https://github.com/handsontable/handsontable) | 22.1k | LICENSE.txt: own dual licence (personal or evaluation use free, commercial use paid) | LOW | REFERENCE | IDEAS_ONLY | Spreadsheet grid; own dual licence (personal or evaluation use free, commercial use paid): nothing copied. |
| [enyo/dropzone](https://github.com/enyo/dropzone) | 18.4k | LICENSE: MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | File drop area with previews; licence file: MIT. |
| [pqina/filepond](https://github.com/pqina/filepond) | 16.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | File upload with progress states; reference for upload states. |
| [ag-grid/ag-grid](https://github.com/ag-grid/ag-grid) | 15.7k | LICENSE.txt: MIT for the community packages, commercial licence for the enterprise packages | LOW | REFERENCE | IDEAS_ONLY | Feature list of a full data grid (pivot, range selection, master detail); licence file: community packages MIT, enterprise packages commercial: ideas only. |
| [myliang/x-spreadsheet](https://github.com/myliang/x-spreadsheet) | 14.6k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Canvas spreadsheet; reference. |
| [react-dates/react-dates](https://github.com/react-dates/react-dates) | 12.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Accessible date range picker; old, keyboard model still a reference. |
| [szimek/signature_pad](https://github.com/szimek/signature_pad) | 12.1k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Smooth signature drawing on canvas; reference for an approval field. |
| [wenzhixin/bootstrap-table](https://github.com/wenzhixin/bootstrap-table) | 11.8k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Table features by data attributes (search, card view on narrow screens); the card view is the idea to take for 390 px. |
| [logaretm/vee-validate](https://github.com/logaretm/vee-validate) | 11.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Form validation; reference. |

### Diagrams and whiteboards (15)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [mermaid-js/mermaid](https://github.com/mermaid-js/mermaid) | 91.6k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Diagrams from text (flowchart, sequence, gantt, timeline, quadrant, sankey), MIT. The library has no gantt or timeline: take the gantt and timeline text grammar as the input shape of an original schedule item, and its theme variables for mapping to the design systems. |
| [excalidraw/excalidraw](https://github.com/excalidraw/excalidraw) | 138k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Hand-drawn whiteboard with an open file format, MIT; the format is a good exchange target for diagram items (archify already exports it). |
| [xyflow/xyflow](https://github.com/xyflow/xyflow) | 39.5k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Node-based editors and flow diagrams with handles, minimap and controls, MIT; reference for a process-flow item. |
| [d2lang/d2](https://github.com/d2lang/d2) | 26.3k | MPL-2.0 | MEDIUM | TOOL | IDEAS_ONLY | Diagram language with good automatic layout and themes; MPL-2.0: tool use only. Reference for layout quality. |
| [tldraw/tldraw](https://github.com/tldraw/tldraw) | 52.0k | LICENSE.md: tldraw license (own terms) | LOW | REFERENCE | IDEAS_ONLY | Infinite canvas kit; own licence (key needed in production): nothing copied. |
| [AykutSarac/jsoncrack.com](https://github.com/AykutSarac/jsoncrack.com) | 44.7k | Apache-2.0 | LOW | PATTERN | VERIFY_THEN_ADAPT | Data shown as a node graph; idea for showing a JSON input beside its rendered component on usage pages. |
| [DayuanJiang/next-ai-draw-io](https://github.com/DayuanJiang/next-ai-draw-io) | 37.7k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | Diagram generation into the draw.io format; reference. |
| [konvajs/konva](https://github.com/konvajs/konva) | 15.5k | LICENSE: MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Canvas scene graph; licence file: MIT. |
| [plait-board/drawnix](https://github.com/plait-board/drawnix) | 15.2k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Whiteboard with mind map and flow chart; reference. |
| [plantuml/plantuml](https://github.com/plantuml/plantuml) | 13.5k | LGPL-3.0 | LOW | TOOL | IDEAS_ONLY | UML from text; LGPL-3.0: tool use only. |
| [markmap/markmap](https://github.com/markmap/markmap) | 13.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Markdown outline as a mind map; idea for a table of contents view of long reports. |
| [wanglin2/mind-map](https://github.com/wanglin2/mind-map) | 13.3k | MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Mind map library; reference. |
| [alyssaxuu/flowy](https://github.com/alyssaxuu/flowy) | 12.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Minimal flowchart builder without dependencies; reference for snapping blocks. |
| [didi/LogicFlow](https://github.com/didi/LogicFlow) | 11.8k | Apache-2.0 | LOW | REFERENCE | VERIFY_THEN_ADAPT | Flow chart editing framework; reference. |
| [jgraph/drawio](https://github.com/jgraph/drawio) | 10.0k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | Diagram editor with an open XML format; exchange format only. |

### Maps and 3D (18)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | 123k | MIT | MEDIUM | TOOL | IDEAS_ONLY | The 3D engine behind most web 3D; MIT. Out of scope for a dependency-free library: reference for viewer controls and camera presets when a consumer shows a model beside a dashboard. |
| [Leaflet/Leaflet](https://github.com/Leaflet/Leaflet) | 46.1k | BSD-2-Clause | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Small map library with clear control conventions (zoom, attribution, layers, scale), BSD-2-Clause. The Peaches port uses a tile-map placeholder: take the control and attribution conventions for a map frame item. |
| [visgl/deck.gl](https://github.com/visgl/deck.gl) | 14.9k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Data layers on maps (hexbin, arc, heatmap, trips), MIT; layer type list as a backlog for map figures. |
| [bilawalsidhu/gods-eye-view](https://github.com/bilawalsidhu/gods-eye-view) | 70.2k | LICENSE: MIT | LOW | REFERENCE | VERIFY_THEN_ADAPT | Geospatial viewer; licence file: MIT. |
| [pixijs/pixijs](https://github.com/pixijs/pixijs) | 49.3k | MIT | LOW | TOOL | IDEAS_ONLY | 2D WebGL renderer; reference for very large point sets. |
| [pmndrs/react-three-fiber](https://github.com/pmndrs/react-three-fiber) | 34.7k | MIT | LOW | TOOL | IDEAS_ONLY | three.js in React; reference. |
| [BabylonJS/Babylon.js](https://github.com/BabylonJS/Babylon.js) | 26.8k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | 3D engine with inspector; reference. |
| [aframevr/aframe](https://github.com/aframevr/aframe) | 17.8k | MIT | LOW | TOOL | IDEAS_ONLY | 3D scenes as HTML elements; reference. |
| [CesiumGS/cesium](https://github.com/CesiumGS/cesium) | 16.1k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | Globe and terrain with time; reference for time sliders over geography. |
| [originalankur/maptoposter](https://github.com/originalankur/maptoposter) | 14.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Minimal city map posters by theme; idea for a location figure style in reports. Map data has its own licence (OpenStreetMap attribution). |
| [marceloprates/prettymaps](https://github.com/marceloprates/prettymaps) | 14.4k | AGPL-3.0 | LOW | REFERENCE | IDEAS_ONLY | Stylised maps; AGPL-3.0: ideas only. |
| [openlayers/openlayers](https://github.com/openlayers/openlayers) | 12.7k | BSD-2-Clause | LOW | TOOL | IDEAS_ONLY | Full GIS map library, BSD-2-Clause; reference. |
| [mapbox/mapbox-gl-js](https://github.com/mapbox/mapbox-gl-js) | 12.5k | LICENSE.txt: Mapbox terms of service, for use with Mapbox products only | LOW | REFERENCE | IDEAS_ONLY | Vector maps; proprietary licence since version 2: nothing copied. |
| [maplibre/maplibre-gl-js](https://github.com/maplibre/maplibre-gl-js) | 12.4k | LICENSE.txt: BSD-style licence, three clauses | LOW | TOOL | IDEAS_ONLY | Open fork for vector maps; BSD-3-Clause by its file: reference for style specification (a JSON style is a design token set for maps). |
| [keplergl/kepler.gl](https://github.com/keplergl/kepler.gl) | 12.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Geospatial analysis interface (layer panel, filters with time playback); reference for a filter panel beside a map. |
| [metafizzy/zdog](https://github.com/metafizzy/zdog) | 10.8k | No licence file found | LOW | REFERENCE | IDEAS_ONLY | Pseudo-3D illustrations; no licence reported. |
| [Turfjs/turf](https://github.com/Turfjs/turf) | 10.6k | MIT | LOW | TOOL | IDEAS_ONLY | Geospatial calculations as small functions, MIT; reference for area and length test values. |
| [pmndrs/drei](https://github.com/pmndrs/drei) | 10.3k | MIT | LOW | TOOL | IDEAS_ONLY | Helpers for three.js scenes; reference. |

### Presentations, reports and documentation (31)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [hakimel/reveal.js](https://github.com/hakimel/reveal.js) | 72.8k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | HTML presentations: slide grid, fragments, speaker notes, overview, print to PDF, MIT. Reference contract for the single-file deck item (keyboard map, URL per slide, print styles). |
| [tw93/Kami](https://github.com/tw93/Kami) | 12.9k | MIT | HIGH | PATTERN | VERIFY_THEN_ADAPT | Layout rules and nine document templates for an agent to produce PDF, PNG and editable slides (one-pager, report, letter, resume, portfolio, changelog). The library has no print documents: take the template list and write original print styles over the library's tokens. |
| [storybookjs/storybook](https://github.com/storybookjs/storybook) | 92.1k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Component workshop: stories as named states with controls and interaction tests. The gallery mounts each item in one state: take "one named story per state" (empty, loading, error, long labels, narrow) as the structure of demo pages. |
| [typst/typst](https://github.com/typst/typst) | 58.1k | Apache-2.0 | MEDIUM | TOOL | IDEAS_ONLY | Typesetting system with fast PDF output; a route to print-quality reports from the library's figures (SVG in, PDF out). Tool use only. |
| [slidevjs/slidev](https://github.com/slidevjs/slidev) | 49.9k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Slides from Markdown with layouts (cover, two columns, image right, quote, fact); take the layout names as the layout set of the deck item. |
| [squidfunk/mkdocs-material](https://github.com/squidfunk/mkdocs-material) | 27.7k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Documentation theme with admonitions, tabs, annotations and search; reference for the look of the usage pages and for content tabs (input, output, schema). |
| [vercel/satori](https://github.com/vercel/satori) | 14.3k | MPL-2.0 | MEDIUM | TOOL | IDEAS_ONLY | HTML and CSS to SVG without a browser; MPL-2.0: tool use only. A possible second route for the render CLI where Chromium is not available. |
| [marp-team/marp](https://github.com/marp-team/marp) | 12.9k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Markdown to slides with theme CSS and directives; reference for a theme file per design system. |
| [open-slide/open-slide](https://github.com/open-slide/open-slide) | 10.4k | MIT | MEDIUM | PATTERN | VERIFY_THEN_ADAPT | Slides written by an agent on a fixed 1920 x 1080 canvas with scaling and comments on elements; the fixed-canvas rule is the same as the report pages of this library (1280 x 720). |
| [meta/docusaurus](https://github.com/meta/docusaurus) | 67.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Documentation site conventions (sidebar, versioning, admonitions); reference for the usage pages. |
| [impress/impress.js](https://github.com/impress/impress.js) | 38.1k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Zooming canvas presentations; reference. |
| [carbon-app/carbon](https://github.com/carbon-app/carbon) | 36.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Code as a styled picture; idea for code figures in articles. |
| [posquit0/Awesome-CV](https://github.com/posquit0/Awesome-CV) | 29.1k | LPPL-1.3c | LOW | REFERENCE | IDEAS_ONLY | Print document template; LPPL: reference. |
| [badges/shields](https://github.com/badges/shields) | 27.6k | Apache-2.0 | LOW | PATTERN | VERIFY_THEN_ADAPT | Status badges as SVG with text measured on the server; the fidelity and QA states of the gallery could be drawn the same way. |
| [highlightjs/highlight.js](https://github.com/highlightjs/highlight.js) | 25.0k | BSD-3-Clause | LOW | TOOL | IDEAS_ONLY | Syntax highlighting, BSD-3-Clause; reference. |
| [vuejs/vitepress](https://github.com/vuejs/vitepress) | 18.6k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Fast documentation site with a clean default theme; reference. |
| [diegomura/react-pdf](https://github.com/diegomura/react-pdf) | 16.9k | MIT | LOW | TOOL | IDEAS_ONLY | PDF documents from components; reference for page-break rules. |
| [iamgio/quarkdown](https://github.com/iamgio/quarkdown) | 16.5k | GPL-3.0 | LOW | REFERENCE | IDEAS_ONLY | Markdown to papers and slides; GPL-3.0: ideas only. |
| [alshedivat/al-folio](https://github.com/alshedivat/al-folio) | 16.4k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Academic site theme; reference for publication lists. |
| [cobiwave/simplefolio](https://github.com/cobiwave/simplefolio) | 14.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | One-page portfolio template; reference for the website pattern. |
| [QuestPDF/QuestPDF](https://github.com/QuestPDF/QuestPDF) | 14.2k | LICENSE.md: dual licence (community and professional or enterprise) | LOW | REFERENCE | IDEAS_ONLY | PDF layout engine; dual licence (community and paid): ideas only. |
| [adityatelange/hugo-PaperMod](https://github.com/adityatelange/hugo-PaperMod) | 14.1k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Fast, plain blog theme with light and dark; reference for article pages. |
| [shikijs/shiki](https://github.com/shikijs/shiki) | 14.0k | MIT | LOW | TOOL | IDEAS_ONLY | Syntax highlighting with editor themes; reference. |
| [shuding/nextra](https://github.com/shuding/nextra) | 14.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Documentation theme; reference. |
| [fuma-nama/fumadocs](https://github.com/fuma-nama/fumadocs) | 13.9k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Documentation framework; reference. |
| [mmistakes/minimal-mistakes](https://github.com/mmistakes/minimal-mistakes) | 13.6k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Long-lived site theme with many layouts; reference. |
| [PrismJS/prism](https://github.com/PrismJS/prism) | 13.2k | MIT | LOW | TOOL | IDEAS_ONLY | Syntax highlighting; reference. |
| [gnab/remark](https://github.com/gnab/remark) | 13.0k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Markdown slides in one HTML file; the single-file idea. |
| [presenton/presenton](https://github.com/presenton/presenton) | 12.4k | Apache-2.0 | LOW | TOOL | IDEAS_ONLY | Presentation generator; reference. |
| [jxnblk/mdx-deck](https://github.com/jxnblk/mdx-deck) | 11.5k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Slides from MDX; old, reference. |
| [FormidableLabs/spectacle](https://github.com/FormidableLabs/spectacle) | 10.2k | MIT | LOW | PATTERN | VERIFY_THEN_ADAPT | Presentation components; reference. |

### Checklists, lists and audits (14)

| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |
|---|---:|---|---|---|---|---|
| [thedaviddias/Front-End-Checklist](https://github.com/thedaviddias/Front-End-Checklist) | 75.1k | MIT | HIGH | CHECK | VERIFY_THEN_ADAPT | Checklist of a finished page (head, HTML, fonts, CSS, images, JavaScript, accessibility, performance) with priority per line, MIT. Turn the lines that a script can test into a check of every exported page of this library. |
| [GoogleChrome/lighthouse](https://github.com/GoogleChrome/lighthouse) | 31.4k | Apache-2.0 | HIGH | CHECK | VERIFY_THEN_ADAPT | Automated audits (performance, accessibility, best practices) with documented rules, Apache-2.0. Tool use: run it on the gallery and on exported examples and record the scores as evidence; no code copied. |
| [bradtraversy/design-resources-for-developers](https://github.com/bradtraversy/design-resources-for-developers) | 67.7k | MIT | MEDIUM | REFERENCE | IDEAS_ONLY | Large list of free design resources by kind (stock, icons, fonts, colours, CSS, charts); a source of further leads, each to be checked on its own. |
| [alexpate/awesome-design-systems](https://github.com/alexpate/awesome-design-systems) | 26.6k | Unlicense | MEDIUM | REFERENCE | IDEAS_ONLY | Table of public design systems and what each documents (components, voice and tone, designers kit, source code); further leads and a completeness list for this library's design systems. |
| [thedaviddias/Front-End-Performance-Checklist](https://github.com/thedaviddias/Front-End-Performance-Checklist) | 17.4k | MIT | MEDIUM | CHECK | VERIFY_THEN_ADAPT | Performance lines with priority; the testable ones (image sizes, font loading, unused CSS) fit the consumer simulation. |
| [mdn/content](https://github.com/mdn/content) | 11.2k | LICENSE.md: prose under CC BY-SA 2.5; code examples under their own terms | MEDIUM | GUIDANCE | IDEAS_ONLY | Reference documentation of the web platform, including ARIA roles and CSS; the source to cite for behaviour claims in usage pages. CC BY-SA prose: link, do not copy. |
| [microsoft/Web-Dev-For-Beginners](https://github.com/microsoft/Web-Dev-For-Beginners) | 97.4k | MIT | LOW | GUIDANCE | VERIFY_THEN_ADAPT | Teaching material; reference for plain explanations. |
| [brillout/awesome-react-components](https://github.com/brillout/awesome-react-components) | 49.2k | CC0-1.0 | LOW | REFERENCE | IDEAS_ONLY | List of React components by function; further leads. |
| [dypsilon/frontend-dev-bookmarks](https://github.com/dypsilon/frontend-dev-bookmarks) | 48.2k | No licence file found | LOW | REFERENCE | IDEAS_ONLY | Old list; no licence reported. |
| [goabstract/Awesome-Design-Tools](https://github.com/goabstract/Awesome-Design-Tools) | 42.3k | MIT | LOW | REFERENCE | IDEAS_ONLY | List of design tools by kind; further leads. |
| [gztchan/awesome-design](https://github.com/gztchan/awesome-design) | 17.9k | No licence file found | LOW | REFERENCE | IDEAS_ONLY | List of design resources; no licence reported. |
| [terkelg/awesome-creative-coding](https://github.com/terkelg/awesome-creative-coding) | 15.8k | No licence file found | LOW | REFERENCE | IDEAS_ONLY | List for generative and shader work; relevant to the Assisted Report shaders. No licence reported. |
| [aniftyco/awesome-tailwindcss](https://github.com/aniftyco/awesome-tailwindcss) | 15.2k | CC0-1.0 | LOW | REFERENCE | IDEAS_ONLY | List of Tailwind resources; further leads. |
| [neutraltone/awesome-stock-resources](https://github.com/neutraltone/awesome-stock-resources) | 15.0k | CC0-1.0 | LOW | REFERENCE | IDEAS_ONLY | List of stock photo, icon and font sources with licence notes; for placeholder art with clear rights. |

<!-- END GENERATED TABLES -->
