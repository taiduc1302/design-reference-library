# City tutorial walkthrough — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

One parameterised component for the report's step-by-step tutorial: the 23 step measures (cards) and the report behaviour around them (page dimming, card position, arrow, image buttons, bookmark sequence), for the five pages that carry tutorial groups.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — tutorial opened by the sidebar **Tutorial** button |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` (clone verified at the pin, clean tree) |
| Measures (23) | `dax/02-tutorial-walkthrough/Tutorial-Page-1---0{1..7}-*.dax`, `Tutorial-Page-2---0{1,2,3,4,7}-*.dax`, `Tutorial-Page-3---0{1..6}-*.dax`, `Tutorial-Page-4---0{1,2,3,4,7}-*.dax` (static HTML strings; `html-components/` has fragments only) |
| Report behaviour | `src/Report/sections/00{1..5}_*/visualContainers/*Tutorial 0N*` (groups, children relative to the group) → absolute boxes in [`catalog/visual-fidelity/report-layouts/city.json`](../../../catalog/visual-fidelity/report-layouts/city.json); bookmarks `src/Report/bookmarks/{Open,Close} Tutorial *`, `Tutorial 0N - Page 04`, `Tutoria 01 - Page 04`, `Close Tutorial` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`../city-shared/LICENSE-city-sustainability-scorecard.txt`](../city-shared/LICENSE-city-sustainability-scorecard.txt) |
| Reference size | Canvas 1280 × 720; card visuals 300–361 × 221–459 (per step in `TUTORIALS`) |
| External assets | None. The measures' two icons (filter funnel, bell with "calmPulse" dot) and the four button images are SVG data URIs written by the author (MIT code); no raster media, fonts, CDN images or video are referenced |
| Original preview | `docs/screenshots/temporal-analysis.png` at the pin shows Temporal Analysis step 3 of 7 (crop comparison below; the screenshot is not copied into this repository) |

## How the report builds a step (reconstructed)

Each page has seven hidden groups **Tutorial 01 … 07** (z order = step order). A group holds:

* **Background Filter** — rectangle 1280 × 720, fill `#002F49` at 53 % transparency (alpha 0.47), 30 px rounded corners (0 on *10 Year Overview*), no outline; it dims the whole page and blocks clicks.
* **HTML Content visual** with the step measure — transparent background, header off, no padding set (5 px default), text 16 px / line-height 1.5, content laid out border-box (MEASURED: the card is 280 px wide including its border in the author screenshot and starts at the visual's y + 5 + 10 px).
* **Arrow** — shape `triangleRight`, fill `#4A9B9B`, outline `#357B7B`, 43.3 × 41.1, rotation 0/90/180/270°: a right triangle whose right-angle corner (bottom-left at 0°, turning clockwise) points at the explained area. Absent on steps 1 and 7.
* **Image buttons** — `sourceUrl` SVG data URIs with `hover`/`press` variants: CLOSE (60 × 24 art in a 38.2 × 14.7 box), NEXT (38.7 × 14.7), *Start Tutorial* (120 × 28 in 98.9 × 30) on step 1, *Close Tutorial and Explore* (180 × 28 in 222.2 × 32.2) on step 7.

Sequence (`visualLink` → bookmark → visible group, checked by the QA against the clone): the page's Tutorial button opens group 1; *Start Tutorial* and NEXT open the next group; CLOSE and *Close Tutorial and Explore* hide every group. There is no way back.

| Page | Steps (measure per group) | Bookmarks |
|---|---|---|
| Executive Summary | P1-01 … P1-07 | `Open Tutorial N`, `Close Tutorial N` |
| Performance | P2-01, **P1-02**, P2-02, P2-03, P2-04, **P1-06**, P2-07 | `Open/Close Tutorial N - Page 2` |
| Ranking | P3-01, P3-02, P3-03, P3-04, P3-05, **P1-06**, P3-06 | `Open/Close Tutorial 0N - Page 03` (some `- Page 3`) |
| Temporal Analysis | P4-01, **P1-02**, P4-02, P4-03, P4-04, **P1-06**, P4-07 | `Tutoria 01 - Page 04`, `Tutorial 0N - Page 04`, one `Close Tutorial` |
| 10 Year Overview | same groups as Temporal Analysis | none of its own (N4) |

## What was ported

* **Cards** (`renderTutorialCard`): every element, copy and declaration of the 23 measures (gradient `#0A1628 → #1a2942`, 1 px `#4A9B9B` border, 6 px radius, 20 px padding, max-width 280/290 px, `0 6px 24px` shadow, `Segoe UI, sans-serif`; 9 px uppercase step label with 1 px tracking; 16/17 px titles at line-height 1.2; 12 px leads at 1.4 with 8/10/12 px gaps; filter callout with ①/② and the funnel icon; 2 × 2 KPI and metric tiles; Trend/Compare/Ranking pills and mode list; page list; takeaways; orange pro-tip with the pulsing bell; 28/50 px spacers reserved for the overlaid buttons; italic footnotes; the 40 × 2 px progress bar with each measure's width, including the inconsistent ones, N1–N2).
* **Steps** (`TUTORIALS`, `computeTutorialStep`, `renderTutorialStep`): per page the seven groups with source path, measure name, step label, title, plain-text body, progress, card visual box, arrow box/angle, buttons and an assumed target box (below); dimming, arrow and buttons at their report positions and z order. Button art is the report's own `sourceUrl` SVG (default and hover/press) drawn in an `<img>` fitted with `object-fit: contain`, inside a real `<button>`.
* **Behaviour** (`mountTutorial`): open at step 1 (or any step), Start/Next → next step, Close/Finish → close, steps scaled with the target; plus D4–D6.

`target` per step (key, label, box) is **assumed**, not in the source: the visual(s) the arrow points at and the copy describes, as a union of their report boxes (e.g. Temporal step 3 → the five line charts). It is `null` on steps 1 and 7 and on the unreachable 10 Year Overview.

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | Inline styles → `ctu-*` classes, values unchanged; root resets (incl. the measured border-box) shield the overlay from host CSS; positions passed as `--x/--y/--w/--h/--z` custom properties | Reusable, CSP-friendlier markup; same pixels (0.00 %) |
| D2 | No | Semantic elements with identical rendering: kicker `p`, title `h2` (dialog label), lead `p`, tiles/pills/modes/page list/takeaways as `ul role=list` + `li` (the takeaways' `<br>` lines become list items; bullets, ①② and emoji stay plain text as in the source) | Screen-reader structure; 0.00 % |
| D3 | No | The measures' two `<img>` data-URI icons → the same SVG paths inline (`aria-hidden`), so forced colours can recolour them; the bell's `calmPulse` keyframes (opacity 1 / 0.2, 6 s) run on `fill-opacity` and stop under reduced motion | Forced colours, reduced motion; 0.00 % |
| D4 | No | Added way back: ArrowLeft / PageUp, and a BACK button (original art in the CLOSE style, left of the top button) that is invisible in the canvas until it has keyboard focus and always visible in the sheet; ArrowRight / PageDown = next; Esc = close | The source has no Back and no keyboard path |
| D5 | No | Dialog semantics (`role="dialog"`, `aria-modal`, labelled by the step title, described by step label, lead and a hidden key hint), focus moved to the dialog, trapped (Tab/Shift+Tab, focusin), returned to the trigger on close; mounted with `focus: false` it leaves keys and focus to the page, and is not `aria-modal`, until the reader enters it; Next/Back keep focus on the same control and announce the new step in a `role=status` region; 2-tone focus ring; pointer targets grown to ≥ 24 × 24 CSS px at any scale by invisible hit areas (Close/Back upwards, Next downwards) | Image visuals are not keyboard or screen-reader operable; 38 × 15 px targets |
| D6 | **Yes** | Below 1000 px visual width of the target the step opens as a bottom sheet fixed to the viewport (full-width up to 560 px, card chrome on the sheet, no arrow, no spacers, 44 px HTML buttons Back / Close / Next with the source colours; primary buttons use dark `#0A1628` text on `#4A9B9B` as the source's active pill does, because white on it is 3.25:1) | A 1280 × 720 overlay scaled to a phone puts 6 px text on 30 % size buttons |
| D7 | No | The overlay is mounted in a host element covering the canvas and scales itself (`transform: scale(width / 1280)`; none at 1:1); clicking the dimmed page does nothing (as the source) | Attachable to any page shell |
| D8 | No | *10 Year Overview* kept as an unreachable page (`reachable: false`, no trigger); its buttons stay on the page instead of switching to Temporal Analysis (N4) | Completeness without reproducing a navigation defect |
| D9 | No | `targetsFor(step)` hook: the host returns the element a step explains; it gets `data-tutorial-target="<key>"` while the step is open and is scrolled into view in the sheet | Lets the shell highlight what the arrow points at |

## Source observations (kept)

* **N1** Performance shows "Step 1 of 7", "Step 2 of 7" (reused P1-02), "Step 3 of 7", "Step 4 of 7", **"Step 5 of 6"** (P2-04), "Step 6 of 7" (reused P1-06), "Step 7 of 7"; progress 20, 28, 40, 50, 67, 85.7, 100 %.
* **N2** Temporal Analysis / 10 Year Overview progress 14.3, 28 (P1-02), **28.6** (step 3), 42.9, 57.1, 85.7, 100 %; Executive Summary 14, 28, 42, 56, 70, 85.7, 100 %; Ranking 14.3 … 100 % in even steps. File numbers do not match step positions (P2-02 is step 3, P3-06 and P2/P4-07 are step 7).
* **N3** P1-02 (filters) and P1-06 (navigation) are reused on every page; P1-06 lists four pages (not Welcome or 10 Year Overview) and P1-07 still says "Navigate via left sidebar".
* **N4** *10 Year Overview* has the seven groups but no Tutorial button; their Start/Next/Close buttons open bookmarks captured on Temporal Analysis (they would switch page), and its Background Filter has square corners.
* **N5** Executive Summary step 1: the 98.9 × 30 image titled "Close Button" draws *Start Tutorial* (opens step 2); the group titled "Start Button" holds the CLOSE image.
* **N6** Close bookmarks are per step on pages 1–3 and one shared `Close Tutorial` on page 4; the page-4 trigger bookmark is named `Tutoria 01 - Page 04`, one page-2 bookmark has a trailing space. Same effect everywhere.
* **N7** Card content overflow: Ranking step 2 (P3-02 in a 300 × 223.3 visual) overflows its visual by 4 px (the card's bottom margin; clipped identically upstream and here).
* **N8** Contrast (computed over the gradient `#0A1628` / `#1a2942`): step label `#4A9B9B` 5.57 / 4.48 : 1 at 9 px; lead `#b8c5d6` 10.4 / 8.3; notes `#8a9ab0` 6.3 / 5.1 at 9–10 px italic; P3-03 "highlighted in blue" `#0066CC` **3.26 / 2.62 : 1**; tile labels 4.92 / 3.91; pro tip `#E67E22` 5.23 / 4.17; button art white on `#4A9B9B` **3.25 : 1** with CLOSE/NEXT drawn at about 6.7 px (11 px × 0.613); the card border and arrow against the dimmed white page 1.15 : 1. Kept in the canvas; the sheet uses dark-on-teal buttons (D6).
* **N9** The bell's pulse runs indefinitely inside an SVG image, ignoring motion preferences (stopped under reduced motion here, D3).
* **N10** MEASURED on `temporal-analysis.png`: Power BI draws the arrow about 1 px up-left of its box and 2–3 px shorter along each leg; the CLOSE image sits about 1 px further left than a centred `contain` fit. The adaptation uses the report boxes (deltas in the evidence).

## Evidence (2026-12-09, Chromium via Playwright, Windows 11)

`python scripts/qa_fidelity_city_tutorial.py --upstream <clone at the pin> --evidence` (Chromium 151.0.7922.34, Playwright headless) → **0 failures**; report and images in [`docs/evidence/vf-04-city-tutorial/`](../../../docs/evidence/vf-04-city-tutorial/) (`report.json`; `compare-*.png` stack upstream reconstruction, adaptation, difference map).

**Source checks.** Clone at the pin, clean tree; 23 distinct measures referenced by the groups, each file's `-- Measure:` header matching the visual's field; `TUTORIALS` equals `report-layouts/city.json` for all 35 groups (visual box and z, measure, arrow box/angle/style, buttons identified by their decoded SVG text, Background Filter); the bookmark chain read from `src/Report/bookmarks` matches the sequence on pages 1–4 (Next/Start → next group, Close/Finish → none); on *10 Year Overview* it points at Temporal-page bookmarks (recorded, N4).

**Reconstruction.** Each measure string is evaluated by `scripts/dax_eval.py` (no values needed: the measures have no VARs) and placed in an HTML Content visual at its report box — 5 px padding, 16 px / 1.5, border-box, transparent — over the Background Filter on a white 1280 × 720 page. The adaptation is mounted on the same page (`layout: 'canvas'`, `focus: false`). Steps with the bell wait 3.5 s on both sides (inside the pulse's opacity-1 window). DPR 2.

| Comparison | States | Pixels differing |
|---|---|---|
| Card (clip = visual box; adaptation's buttons and arrow hidden) | 35 page steps: Executive Summary 1–7, Performance 1–7, Ranking 1–7, Temporal Analysis 1–7, 10 Year Overview 1–7 (all 23 measures) | **0.00 % each** |
| Composition (full canvas; upstream adds the image buttons from their `sourceUrl` with `object-fit: contain` and the arrow polygon) | the same 35 | **0.00 % each** |
| Hostile host CSS (`div{display:flex;padding;line-height}`, `p`, `h2`, `ul/li`, `strong`, `button`, `svg`, `*{box-sizing:content-box}`) vs plain | Temporal 3, Executive Summary 5, Performance 7 | 0.00 % each |

Content overflow measured on both sides: only Ranking step 2 (4 px, N7).

**Crop comparison with the author screenshot** (`docs/screenshots/temporal-analysis.png`, Temporal Analysis step 3; screenshot = page cropped by 1 px at top/left; adaptation at DPR 1 over a white page). Edges found by colour with the same code in both images; differences in px: card left 0, right 0, top 1, bottom 1; arrow top 1, left 1, top leg end 2, left leg end 3 (N10); CLOSE box 2, NEXT box 1; progress fill 1; step label 1, title 1, lead block 2. Masked pixel diff over card, arrow and buttons: 10.23 % (threshold 40) — text anti-aliasing (Power BI ClearType vs headless grayscale) and the 1 px vertical offset; difference map drawn on the adaptation (`crop-diff-map.png`). The screenshot itself is not copied.

**Behaviour** (34 checks, all pass): open → dialog role, `aria-modal`, labelled by the step title, focus on the dialog; Tab and Shift+Tab stay inside; Start → step 2 and Next → step 3 keep focus on Next and announce "Tutorial · Step 3 of 7: Trend Line Chart"; ArrowRight/ArrowLeft; Back reachable by keyboard, visible only when focused in the canvas, opens the previous step; hover swaps to the report's hover art; `targetsFor` marks the target; Close above / Next below get ≥ 24 px hit areas that stay separate; Esc closes and returns focus to the trigger; step 7 is last; *Close Tutorial and Explore* and CLOSE close; `onClose` reasons `escape`/`finish`/`api`; no console errors; no non-local requests; the bell pulse runs with motion allowed and no animation runs under reduced motion; forced colours show system-coloured text buttons; hostile CSS as above.

**Widths** (demo, Temporal step 3, × motion no-preference/reduce): 1440 (canvas) and 1024, 768, 390, 320 (bottom sheet: the demo frame is narrower than 1000 px) — no horizontal overflow, card inside the frame / sheet inside the viewport, sheet buttons ≥ 44 px, sheet Tab order Back → Close → Next → Back, no errors.

**City page shell** (`components/fidelity/city-dashboard`, used read-only, wiring as in `docs/handoff/city-tutorial.md`): at 1280 px the shell's own Tutorial button opens the overlay over its canvas and the step-2 arrow sits next to the shell's filter icon (marked as the target; offset 4 px / −4 px); at 768 px the stacked shell gets the bottom sheet; Esc returns focus to the shell's Tutorial button (`shell-1280-step2.png`, `shell-768-step1.png`).

Node: `node --test components/tests/fidelity-city-tutorial.test.mjs` — 9 tests pass (pin and paths, page sequences, geometry vs `city.json`, verbatim labels/progress, model and validation, markup safety and ARIA ids, card blocks, arrow points, fixtures and guards).

**NOT_RUN:** owner verdict; Power BI rendering of the 34 steps without an author screenshot; hover/press art pixel-compared against Power BI (swap verified only); Firefox/Safari; screen readers (NVDA, JAWS, VoiceOver); real touch devices; Windows High Contrast themes (forced-colors emulation only); macOS/Linux fonts (Segoe UI fallback); the other City page shells (only Executive Summary exists).

## Use

```js
import { mountTutorial } from '/components/fidelity/city-tutorial/city-tutorial.mjs';
// host: an element covering the 1280 x 720 page (position: relative/absolute; made relative if static)
const tutorial = mountTutorial(host, {
  page: 'temporal-analysis',            // executive-summary | performance | ranking | temporal-analysis | ten-year-overview
  onClose: ({ reason, step }) => {},    // reason: close | finish | escape | api; focus returns to the trigger
  targetsFor: (step) => step.target && shell.querySelector(`[data-tutorial-key='${step.target.key}']`),
});
tutorial.next(); tutorial.prev(); tutorial.goTo(5); tutorial.close(); // or destroy() without onClose
```

Load `city-tutorial.css`. Do not use it for tours whose steps need data or interactive content inside the card (the cards are static copy), or as a non-modal hint (it dims and blocks the page).
