# Assisted Report — source adaptation (VF-06)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL` and **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *Assisted Report* — "Not a dashboard. A briefing.": a voice-guided financial report built as a scrollytelling landing page, by Gus Bavia |
| Repository | [gusbavia/assisted-report](https://github.com/gusbavia/assisted-report) |
| Pinned commit | `93d90e32f713d51234150fd0a1725f9531967625` (clone verified clean at that HEAD on 2026-12-09) |
| Files | [`index.html`](https://github.com/gusbavia/assisted-report/blob/93d90e32f713d51234150fd0a1725f9531967625/index.html), [`assets/tokens.css`](https://github.com/gusbavia/assisted-report/blob/93d90e32f713d51234150fd0a1725f9531967625/assets/tokens.css), [`assets/charts.js`](https://github.com/gusbavia/assisted-report/blob/93d90e32f713d51234150fd0a1725f9531967625/assets/charts.js), [`assets/data.js`](https://github.com/gusbavia/assisted-report/blob/93d90e32f713d51234150fd0a1725f9531967625/assets/data.js), [`assets/motion.js`](https://github.com/gusbavia/assisted-report/blob/93d90e32f713d51234150fd0a1725f9531967625/assets/motion.js), [`assets/sheets.js`](https://github.com/gusbavia/assisted-report/blob/93d90e32f713d51234150fd0a1725f9531967625/assets/sheets.js), [`assets/shaders.js`](https://github.com/gusbavia/assisted-report/blob/93d90e32f713d51234150fd0a1725f9531967625/assets/shaders.js), [`assets/tour.js`](https://github.com/gusbavia/assisted-report/blob/93d90e32f713d51234150fd0a1725f9531967625/assets/tour.js), [`assets/voice.js`](https://github.com/gusbavia/assisted-report/blob/93d90e32f713d51234150fd0a1725f9531967625/assets/voice.js), sentence cues of [`assets/voice/*.json`](https://github.com/gusbavia/assisted-report/tree/93d90e32f713d51234150fd0a1725f9531967625/assets/voice) |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — copy in [`LICENSE-assisted-report.txt`](./LICENSE-assisted-report.txt) |
| Not used | the 20 narration mp3 files (ElevenLabs-generated, voice terms not stated), `tools/make-voice.mjs` (never run; calls a paid API), the CDN libraries Lenis 1.1.14, ECharts 5.5.1, GSAP 3.12.5 + ScrollTrigger and Paper Shaders `@latest` (re-implemented, not copied), the Google Fonts request |

Font: Instrument Sans (© 2022 The Instrument Sans Project Authors, SIL OFL 1.1) from `google/fonts@1179807583d55291a13604e30b6affd988d08bb4` `ofl/instrumentsans/InstrumentSans[wdth,wght].ttf` (git blob `3589b81b`), Latin subset, wdth 100, wght 400–700, built by `scripts/build_fidelity_font_instrument_sans.py`. Licence text: `../fonts/OFL-InstrumentSans.txt`.

The data is the author's simulated data for a fictional company ("Meridian Industries Group", `assets/data.js`). It is the default fixture; replace it with your own.

## What was ported

| Upstream | Here | How |
|---|---|---|
| `index.html` markup and `<style>` block, `assets/tokens.css` | `assisted-report.css`, `renderAssistedReport()` | Same element order and nesting for every section (nav pill, hero with shader canvas, hero sheet, cube, scroll cue, KPI strip, divider words, Growth, margin two-col, seam, paper half with sticky background, Segments, Regions, Cash flow, Five-year table, Receivables, closing orbit, footer); every declaration with the same values, including fluid `clamp()` scales, the `--ease-out` curve, gradients, the three inline section paddings and the life layer (grain, custom cursor, spotlight). |
| `assets/voice.js` style block and markup | `assisted-report.css`, `voice.mjs` | Orb (64 px, arc r = 37 with 232.48 dash, ring, five bars), CC button, label pill, cinema captions, dark-glass menu with "Full briefing" and the nine chapter chips — same values. |
| `assets/voice.js` engine | `tour.mjs` (pure), `voice.mjs` (DOM) | Same state machine (idle / menu / live / paused), labels ("Briefing · 03/09", "… · in detail", "At your service", "Paused · resumes when you step away", "Briefing complete"), caption window (t0 − 0.08 s … t1 + 0.22 s), arc progress, glide plan (frame the panel, tall targets bottom-aligned + 36 px), glide duration (max(2.2, distance/vh × 2.4) capped at max(2, remaining × 0.7), power2.inOut), 1050 ms breath between chapters, 700 ms before "Anything else, sir?", attention pause (pointer moved onto a data panel within 400 ms; resume 1100 ms after leaving), manual scroll pause (wheel / touch / scroll keys; resume 1800 ms after the last), orb click (idle → menu, paused → resume, otherwise stop), backdrop dismiss, Esc stops, `data-voice-toggle` hero button. |
| `assets/tour.js` + `assets/voice/*.json` | `fixtures.mjs` | The nine chapters (title, target, short line, deep-dive line), the greeting and follow-up lines, every sentence cue, and each mp3's duration measured from its frame count (e.g. hero 10.005 s, segments-detail 29.179 s). |
| `assets/charts.js` | `charts.mjs` | Ten charts as SVG: four sparklines, quarterly revenue area with mark point, EBITDA margin line with labels, segment bars, region donut, cash waterfall, AR aging heatmap. Same colours, widths, symbols, gradients, axis/label/grid styling and number formats. Layout reproduces ECharts: nice ticks (splitNumber 5), `containLabel` grids, the line smoothing algorithm of `poly.ts`, area opacity 0.7, the pie outer-label layout, crisp 1 px lines. Measured against ECharts 5.5.1 output in Chromium: every axis/data label within 0.6 px and every series path within 0.01 px (`node --test` pins the sparkline path and donut label lines to the ECharts coordinates). |
| `assets/motion.js` | `motion.mjs` | Word split, reveal on enter (IntersectionObserver, threshold 0.15, −8 % bottom margin, sentinels for clipped items, stagger 70/90/110 ms), parallax (0.08, applied on scroll from the transformed rect, as upstream), anchor glides (Lenis `scrollTo(…, { offset: −20 })`: 1.55 s, `1.001 − 2^(−10t)`). |
| `assets/sheets.js` | `motion.mjs` | Hero sheet (rotateX 0→10, scale 1→0.92, y 0→−70, autoAlpha 1→0.35, perspective 1200, origin 50 % 85 %, scrub 1.2), panel entrances `left/right/iso` (start top 99 %, end top 48 %, scrub 1.4, perspective 1400, origin 50 % 100 %), highlight sweep (top 88 % → 55 %), closing orbit (rotateY −30→330, rotateX 7), custom cursor (quickTo 0.12 / 0.45 s power3.out), hero mouse parallax (0.9 s), card spotlight — same values and GSAP transform order. |
| `assets/charts.js` counters | `motion.mjs` `initCounters` | IntersectionObserver 0.5, 1.6 s, `1 − 2^(−10p)`. |
| `assets/shaders.js` | `shaders.mjs` | **Verbatim** class, shaders and uniforms (author's own WebGL2 code); hero options from `index.html` (`ember`, `#030303`/`#07301b`/`#2BFF88`, speed 0.1, intensity 0.62, focus [1.22, 0.6]). |

Class and token mapping: every upstream class `x` became `ar-x` and every custom property `--x` became `--ar-x`; state classes `is-*` became `ar-is-*`; ids become `<idPrefix>-<id>` (default `ar-top`, `ar-chart-revenue`, …). `data-reveal`, `data-split`, `data-stagger`, `data-enter`, `data-parallax`, `data-count`, `data-chart` and `data-voice-toggle` keep their names.

## Deviations (reviewer acceptance pending for all)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | **Yes** | No narration audio. A silent clock runs for each chapter's measured audio duration and drives captions, progress arc, glide and chapter holds from the author's cue timings. The orb's five bars follow a deterministic stand-in envelope while a sentence is active (upstream: WebAudio analyser of the real voice). Optional, off by default: the browser's `speechSynthesis` reads the same lines (a different voice; a chapter waits for the utterance to finish before moving on). Nothing plays without a click. | Generated audio with unstated rights may not be copied; no paid API calls. |
| D2 | **Yes** | The paper-half "Soft Warp" background (Paper Shaders `warpFragmentShader`, `@latest` from esm.sh) is replaced by an original WebGL2 swirl (`paper-warp.mjs`) fed with the same colours and parameters; skipped under reduced motion and without WebGL2, as upstream. The pattern is similar in tone, not identical. | No CDN or unpinned dependency; library licence not adopted. |
| D3 | **Yes** | Native scrolling: no Lenis wheel smoothing / inertia. Anchor links and the tour glide still animate with the author's curves (Lenis expo-out 1.55 s; GSAP power2.inOut). | No dependency; native scroll keeps assistive-technology and browser scrolling intact. |
| D4 | No | GSAP ScrollTrigger replaced by an in-house scrub engine: same start/end positions, scrub lag (power3.out over 1.2 / 1.4 s), immediate "from" state, transform order; trigger boxes measured as ScrollTrigger does (at mount, resize, `load` and web-fonts-ready; a panel in its "from" state, N7). | No dependency. |
| D5 | **Yes** | ECharts replaced by hand-written SVG. Static geometry matches (see above); entrance animation approximated (line clip reveal 2.2 s cubicOut with symbols popping in as the clip passes, bars grow from their base, donut sweeps from 12 o'clock, heatmap appears without animation as observed), tooltips rebuilt with the same colours, padding, 13 px font, border, radius and shadow but simpler markup; hover emphasis simplified (sector +5 px, bar 0.9 opacity, heatmap shadow). Charts render after `document.fonts.ready`. | No dependency (ECharts is ~1 MB). |
| D6 | No | Google Fonts → vendored Instrument Sans Latin subset, roman only, width 100. | No network request; no italic is rendered by the page. |
| D7 | No | Selectors scoped under `.ar-root` with `ar-` prefixes; body rules applied to the root; base resets so host-page element styles do not leak in; `overflow-x: clip` on the root instead of `hidden` on `body` (keeps the sticky background working inside a host). | Reusable inside other pages; hostile-CSS check passes. |
| D8 | No | `shaders.js` wrapped as an ES module (body unchanged) with `destroy()` added. `destroy()` of the page ends every timer, tween and frame at once and gives both WebGL contexts back. | Module loading and clean unmount. |
| D9 | No | Accessibility additions: chart panels are focusable groups labelled by their title (a panel that waits for its entrance is at opacity 0 but not `visibility: hidden` as with GSAP's autoAlpha, so Tab and screen readers reach it), a section link also moves the place where Tab goes on, and keyboard focus on a chart pauses the briefing like the pointer does (resumes 1.1 s after focus leaves); each chart has `role="img"` with a data summary; split headlines keep an `aria-label`; first table column uses `<th scope="row">` with the same declarations; skip link and a "Briefing transcript" `<details>` after the footer hold every narration line; a polite status line announces chapter, pause, resume and stop; the visual caption is `aria-hidden` (upstream announced every sentence through `aria-live`). | Keyboard and screen-reader access; captions announced sparingly. |
| D10 | No | Briefing menu is `role="dialog" aria-modal="true"`, focus moves to "Full briefing", Tab stays inside, focus returns to the opener; a closed menu is `visibility: hidden`. | Keyboard operability. |
| D11 | No | A pause/resume button (same 30 px style as CC) appears while a chapter plays or is paused; a pause from it does not auto-resume. | User-controlled pause (roadmap VF-06). |
| D12 | No | Speech recognition is opt-in ("Answer by voice" in the menu hint line; upstream listened whenever the menu opened, which prompts for the microphone). A second opt-in button turns on the browser voice (D1). Both buttons appear only when the browser supports them. | No unrequested microphone or speech. |
| D13 | No | Space / arrow keys pressed on a button or other control do not count as manual scrolling. | Upstream: Space on the orb during playback paused and immediately resumed. |
| D14 | No | Reduced motion additionally stops the idle orb bars, the hint pulse, the paused-ring breath and UI transitions; glides are instant (as upstream), no shader animation (one static frame, as upstream), no warp, no scrub, no counters. | `prefers-reduced-motion`. |
| D15 | No | `forced-colors` rules: gradient-clipped headings use `CanvasText`, controls get borders, decorative layers hide. | Upstream headings become invisible in forced colours. |
| D16 | No | KPI and segment values are rendered with their final numbers in the HTML; the counters start from zero only when the page mounts with motion. | Readable without JavaScript (`@media (scripting: none)` shows the texts that otherwise wait for their reveal; the charts stay empty panels with a text alternative). |
| D17 | No | CC preference key `assisted-report-cc` (option `storageKey`); storage errors ignored. | Avoid collisions; sandboxed frames. |
| D18 | No | Upstream re-frames the current chapter on `window.load`; the component mounts after load, so this re-frame is not implemented. | Not applicable to a mounted component. |
| D19 | No | For reports of another size or content; the author's report is drawn as before (152 strings compared: the page, ten charts at two sizes, tooltips, spoken topics). One to three KPI tiles or segment cards fill their row; the cube takes one to four faces and the ring one to six, evenly turned; a quarterly axis of up to ten labels is not thinned to one in four; the year in tooltips and text alternatives is the last of `fin.years` (upstream: "FY25"); a total below zero hangs from the zero line; spoken topics find the chapter by what it shows; the menu heading can be replaced (`briefing.menuTitle`). Off by default: `fitLabels` (donut names, heatmap column labels and waterfall bars that collide at phone width upstream). | Usable with other data ([USAGE.md](./USAGE.md)). |
| D20 | No | The first movement into a tile or panel pauses the briefing at once. Upstream looks at the movement before it, because browsers send `mouseover` ahead of `pointermove`: a pointer that rested and then entered a tile with one movement paused only at the next element or movement across an edge. | The pause the source describes, also after a rest and at a low frame rate. |

Source observations kept as-is (not deviations): **N1** ECharts lays out axis labels with widths measured in the default `sans-serif` family while drawing them in Instrument Sans — reproduced, it is what keeps every grid edge in place. **N2** Contrast below WCAG AA (computed): `--ink-dim` #5e5e5e on #030303 3.18:1 and on #0d0d0d 3.00:1 (eyebrows, KPI labels, dark axis labels); `--navy-dim` #9a9fa9 on #f6f5f0 2.43:1 and on white 2.66:1 (paper eyebrows, chart units, waterfall/heatmap axis); white on #12b76a 2.62:1 (strong heatmap cells); #12b76a on white 2.62:1 (CAGR column, segment margins). Override the `--ar-*` tokens where AA is required. **N3** The menu greets "sir" and the copy is fixed to the fictional company — content, not layout. **N4** Upstream Paper Shaders is loaded as `@latest`, so the original background is not reproducible over time. **N5** `.hero-canvas-2` exists in the CSS but no element uses it (kept). **N6** In headless Chromium (SwiftShader), a hero WebGL canvas that is not animating (reduced motion, or frozen for QA) shows compositing noise in a band where it meets the fixed grain layer — identical on the upstream page; not checked on a GPU; QA hides the grain for its static-frame check. **N7** ScrollTrigger measures trigger boxes at `load`/resize, and a panel that is its own trigger is measured in its "from" state (y + 90 px, rotateX 16°, scale 0.96 for `iso`), so entrances start later than the transform-free position suggests — reproduced (D4). Web fonts that arrive after `load` leave those positions stale until the next refresh; the QA refreshes the upstream page once after fonts load so both sides are compared in the same state.

## Evidence

2026-12-09, Chromium 151.0.7922.34 (Playwright, headless), Windows 11. Command: `python scripts/qa_fidelity_assisted_report.py --upstream <clean clone at the pin> --evidence` → **0 failures**; files in [`docs/evidence/vf-06/`](../../../docs/evidence/vf-06/report.json). The repository has no author screenshots, so the original preview is the upstream `index.html` served from the pinned clone and rendered in the same Chromium with its CDN libraries (loaded at QA time only).

**Section-by-section pixel difference** (viewport captures at DPR 1, share of pixels with any channel differing by more than 24; every section was captured at the *same* scroll offset on both pages because the layouts are equal; hero shader frozen at t = 2.0 on both sides; *structure* = Paper Shaders blocked upstream and the port's warp off; *full* = both backgrounds on, upstream still animating — its larger, sub-threshold colour drift shows in the mean difference of 3–7 levels on the paper half, D2):

| Section | 1440 structure | 1440 full | 390 structure | 390 full |
|---|---|---|---|---|
| hero | 0.41 % | 0.43 % | 0.26 % | 0.26 % |
| growth | 0.16 % | 0.16 % | 0.25 % | 0.25 % |
| revenue | 0.15 % | 0.15 % | 0.51 % | 0.51 % |
| margin | 0.24 % | 0.24 % | 0.53 % | 0.53 % |
| segments | 0.11 % | 0.11 % | 0.20 % | 0.20 % |
| segbars | 0.19 % | 0.19 % | 0.78 % | 0.79 % |
| regions | 0.19 % | 0.18 % | 0.62 % | 0.62 % |
| waterfall | 0.17 % | 0.17 % | 1.57 % | 1.58 % |
| summary | 0.06 % | 0.06 % | 0.23 % | 0.24 % |
| aging | 0.74 % | 0.74 % | 1.65 % | 1.65 % |
| closing | 0.31 % | 0.30 % | 0.54 % | 0.53 % |
| footer | 0.08 % | 0.08 % | 0.31 % | 0.31 % |

The remaining differences are anti-aliasing of text and SVG edges (stacked sheets with difference maps: `compare-*.png`). Largest: 390 px aging heatmap and waterfall (~1.6 %), where ECharts' sub-pixel text placement and the port's differ slightly on narrow charts.

**Chart geometry against ECharts SVG output** (1440 px): all 105 axis/data labels of the six main charts within 0.6 px, series paths within 0.01 px (pinned in `node --test` for the revenue sparkline and the donut label lines).

**Behaviour parity** (full briefing started on both pages, upstream playing its real mp3 files): chapters 01–04 hold at scroll offsets 36 / 1915 / 2319 / 4046 px on **both** pages (Δ 0 px); same chapter labels; 9 identical caption sentences sampled. At 1.6 s after opening the menu the upstream still shows "Good morning, sir." while the port already shows the second sentence: the upstream starts its audio only after the mp3 loads, the silent clock starts at once.

**Port checks** (demo page): 1440, 1024, 768, 390 and 320 px, each with and without `prefers-reduced-motion` — no horizontal overflow, no console errors, no request outside the local server, Instrument Sans loaded, all reveals done after reading through, 10/10 charts rendered; under reduced motion: reveal transitions `0s`, no scrub transforms, hero frame static (≤ 0.05 % pixel change over 0.7 s with the grain hidden, N6), glide instant. Keyboard: 11 Tabs reach the orb (2 px solid focus ring), Enter opens the menu with focus on "Full briefing", Tab reaches "Overview", focus is trapped (Shift+Tab wraps to the last button), Enter plays the Overview deep dive (focus back on the orb, caption "The year in overview."), Shift+Tab reaches the pause button, Enter pauses (label "Paused") and it stays paused for 2.5 s, Enter resumes, Esc stops ("Briefing stopped." in the status line). CC off hides the caption. Pointer moved onto a KPI tile pauses ("Paused · resumes when you step away"), resumes 1.1–1.5 s after leaving; a wheel step pauses and resumes after 1.8 s. Forced colours (emulated): headline fill `CanvasText`, orb bordered, grain hidden. Hostile host CSS (`*{box-sizing:content-box}`, `div{line-height:2}`, `span{letter-spacing:3px}`, `p`, `h1–h3`, `button`, `a`, `svg`, `section`, `table/td/th`, `nav`, `footer` rules): 0.00 % change at 1440 and 390 px in the hero, waterfall and table.

**NOT_RUN:** owner/reviewer visual verdict (needed for `SOURCE_FAITHFUL`); Firefox and Safari; NVDA/VoiceOver; audible `speechSynthesis` output and speech recognition with a microphone (only the opt-in controls were exercised by code); Windows High Contrast with a real theme; touch devices (`touchmove` pause is code-path only); shaders on a real GPU (QA used SwiftShader); any project adoption QA.

## Use

```html
<link rel="stylesheet" href="/components/fidelity/fonts/fonts.css">
<link rel="stylesheet" href="/components/fidelity/assisted-report/assisted-report.css">
<main id="report"></main>
<script type="module">
  import { mountAssistedReport } from '/components/fidelity/assisted-report/assisted-report.mjs';
  import { REPORT } from '/components/fidelity/assisted-report/fixtures.mjs';
  const view = mountAssistedReport(document.querySelector('#report'), REPORT, { idPrefix: 'ar' });
  // view.engine.start() / .stop() / .togglePause(); view.destroy();
</script>
```

Input: every member the page reads is checked, and a missing or wrong one throws a `TypeError` that names its path. Members, options, errors and a second, shorter report: [USAGE.md](./USAGE.md), [`input.schema.json`](./input.schema.json), [`usage-example.html`](./usage-example.html). If you change the narration, give it real durations and sentence cues (from your own recording or by reading time); the briefing never invents timings.

`renderAssistedReport(report, { idPrefix })` returns the escaped static page (readable without JavaScript, transcript included). Options of `mountAssistedReport`: `idPrefix`, `reducedMotion` (default: the media query), `shaders` (default true), `paperWarp` (default true), `fitLabels` (default false), `storageKey`.

**Do not** use it as a dashboard replacement for people who need to explore data freely (it is a linear briefing); do not ship the upstream mp3 files or call a TTS API from the page; do not present the simulated figures as real; do not mount two instances on one page (fixed chrome, window-level scroll and Esc handling); do not label a deployment `SOURCE_FAITHFUL` or `ADOPTED` without the reviewer verdict and project QA; keep the MIT notice when copying the CSS or modules.
