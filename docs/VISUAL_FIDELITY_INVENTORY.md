# VF-01 — Upstream source inventory (2026-12-09)

Machine-readable record: [`catalog/visual-fidelity/upstream-inventory.json`](../catalog/visual-fidelity/upstream-inventory.json), produced by [`scripts/inventory_upstreams.py`](../scripts/inventory_upstreams.py) from fresh clones of the four repositories. The script refuses to run unless each clone's `HEAD` equals the pin in `catalog/upstreams.json` and the tree is clean; it only reads files (run it with `python -I`).

**Listing is not clearance.** The code in all four repositories is MIT (Copyright (c) 2026 Gus Bavia). Photographs, flags, icons fetched from APIs, narration audio, fonts and third-party libraries are separate rights questions and are classified below.

## Pins (all four equal to `main` HEAD on 2026-12-09)

| Repository | Commit | Commit date | Tracked files | Licence file |
|---|---|---|---|---|
| gusbavia/the-world-of-peaches | `0692068e53acf75550c0290824f0fc0aa6090a8a` | 2026-08-06 | 402 | MIT |
| gusbavia/city-sustainability-scorecard | `87020be37c73b8b5e34c91407919987e55e75780` | 2026-08-10 | 5,395 | MIT |
| gusbavia/assisted-report | `93d90e32f713d51234150fd0a1725f9531967625` | 2026-07-15 | 55 | MIT |
| gusbavia/pbi-theme | `3f3d2ac7fc4761defffbc7f09a9c0c6c096d074e` | 2026-06-11 | 8 | MIT |

## README claims checked against the files

| Claim | README | Found | Result |
|---|---|---|---|
| Peaches HTML component templates | 17 | 17 (`html-components/*.html`; 16 with a CSS file; 4 are tutorial guides; 1 is `_Test-Donut-SVG`) | matches |
| Peaches DAX measures | 45 | 45 `.dax` files | matches |
| City HTML component templates | 74 | 74 (29 with a CSS file; 23 tutorial steps) | matches |
| City DAX measures | 223 | 223 `.dax` files in 14 folders | matches |
| PBI Theme semantic colours | 37 | 33 slots in the semantic-map groups (4 background, 5 text, 6 border, 5 accent, 2 disabled, 3 status, 8 data) + 4 filter-pane colours; only 25 are listed as token rows | matches as a generator spec, not a fixed palette |
| PBI Theme shape presets | 21 | 21 (20 named + default) | matches |
| PBI Theme button presets | 9 | 9 (including default) | matches |

Every Peaches and City template carries its full working source in `dax/` (the `.html` files are fragments split at `<!--{DAX}-->`). **Ports must start from the `.dax` file**, which holds the complete markup, inline styles and formulas; VF-03 did this.

## Original previews

| Repository | File | Pixels | Use |
|---|---|---|---|
| Peaches | `docs/screenshots/overview.png`, `production.png`, `trade.png` | ≈5104 × 2872 (1280 × 720 canvas at ≈3.99×) | Reference by pinned URL; not vendored (hero photography) |
| Peaches | `src/StaticResources/RegisteredResources/Page_*.png` (4) | 2560 × 1440 | Page backgrounds/wireframes; not vendored |
| City | `docs/screenshots/home.png`, `executive-summary.png`, `temporal-analysis.png` | ≈1280 × 717 | Reference by pinned URL |
| City | `Page_*.svg` (5, ~560 KB each), navigation background PNG, `industrial-smokestacks…png`, `close-x-svgrepo-com*.png` (3) | — | Not vendored: SVG Repo icons and the photo need their own licence check |
| Assisted Report | none (run `index.html` locally to view) | — | VF-06 must capture its own original preview |
| PBI Theme | none | — | Text references only |

## External resources referenced by the source

| Kind | Where | Policy for ports |
|---|---|---|
| Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) | Peaches (26 refs in 18 files), Assisted Report | Vendor the OFL families locally (done for Jost and Cormorant Garamond) |
| Author media CDN (`pub-…r2.dev`) | Peaches (30), City (21) | Photos/video loops; licence not stated. Replace with original art or caller-supplied media |
| `flagcdn.com` | Peaches | Caller-supplied flag URLs |
| `api.iconify.design` | City (15) | Inline only icons whose icon-set licence is verified |
| `images.unsplash.com` | City (3) | Do not vendor; original art |
| Script CDNs (`cdn.jsdelivr.net`, `esm.sh`) and libraries (GSAP, Lenis, ECharts, Paper Shaders) | Assisted Report | Check each library licence before VF-06; prefer no-dependency rewrites |
| ElevenLabs API and generated `assets/voice/*.mp3` (20 files) | Assisted Report | Never run `tools/make-voice.mjs`; do not vendor the audio |
| HTML Content custom visual metadata (Daniel Marsh-Patrick) | Peaches, City `src/CustomVisuals/` | Power BI only; not needed on the web |

Theme files: Peaches `Peach.Theme…json` (palette starts `#C96A3A, #E8906A, #D4892A, #3D2F28, #8C7B6B, #6B8F5E …`) plus Microsoft base themes `CY26SU02`/`CY25SU11`; these feed VF-07.

## VF-04 classification

`python scripts/catalog_templates.py` turns the inventory into [`template-catalog.json`](../catalog/visual-fidelity/template-catalog.json): all 91 templates with category, pattern family, priority, source paths, per-template external hosts and source risks (rights-unclear media, Google Fonts, inline script, video) and port status. Result on 2026-12-09: 49 P1 (41 without source risks), 6 P2, 36 P3 (27 tutorial steps, 6 icons, 2 media covers, 1 test); 2 ported (`Page-1---001---KPI-Row`, `Page-3---005---KPI-Trade-Tower`).

## Candidate order for VF-04 (from the inventory)

1. Peaches: `Page-3---005---KPI-Trade-Tower`, `Page-2---000---KPI-Row`, `Page-1---002---Overview-Trend-Chart`, `Page-1---003---Continental-Share`, `Page-3---002---Trade-Bar-Chart`, `Page-2---001---Production-Waffle`, `Page-4---001---Tabular-View`.
2. City: `Card-Rank---*` (5), `Page-2---City-Performance-Radar-Elegant-HTML`, `Page-1---Ranking-Display-Sparkline`, `Filter-Panel---Complete`, `Page-2---Insight---Performance-Analysis`, `Page-4---*-YoY-Pill` (5), `Page-1---*---HTML-Header-V2` (3).
3. Tutorial guides (27) and the `_Test` template are low priority: they are report-specific onboarding, not reusable patterns.
