# Handoff: VF-06 Assisted Report port — additions for shared files

Branch `vf/06-assisted-report`. This branch does **not** edit shared files. Whoever merges it applies the additions below (exact text). Port: [`components/fidelity/assisted-report/`](../../components/fidelity/assisted-report/SOURCE.md); catalog fragment: [`catalog/visual-fidelity/fragments/assisted-report.json`](../../catalog/visual-fidelity/fragments/assisted-report.json); evidence: [`docs/evidence/vf-06/`](../evidence/vf-06/report.json).

## 1. `catalog/visual-fidelity/patterns.json`

Append the single object in `catalog/visual-fidelity/fragments/assisted-report.json` → `entry` to `entries` (keep `fidelity_status: SOURCE_ADAPTATION_PENDING`, `reviewer_verdict: PENDING_OWNER_REVIEW`). Then make two small code changes, otherwise the existing checks fail on this entry:

- `tests/fidelity.test.mjs`, test *source pins … match …*: the Assisted Report inventory record has no `html_components`/`css_files`; its files are listed under `entry_points`. Change the `listed` set to
  ```js
  const listed = new Set([...(repo.html_components ?? []).flatMap((c) => [c.html, c.css, c.dax]), ...(repo.css_files ?? []), ...(repo.entry_points ?? [])]);
  ```
  (`source.paths` of the entry are exactly the nine `entry_points`; the cue JSON files are listed separately under `source.data_paths`, which the test does not read.)
- `gallery/fidelity.mjs` `originalPreview(entry)`: the entry has no author screenshot (`original_preview.kind = "LOCAL_UPSTREAM_RENDER"`, no `image_px`/`crop_box_px`), so `cropBackground()` would throw. Add at the top of the function:
  ```js
  if (preview.kind === 'LOCAL_UPSTREAM_RENDER') {
    return evidenceImage("Upstream page, rendered locally", preview.image, preview.alt, preview.note);
  }
  ```
  (`evidenceImage` is defined just below `originalPreview` in the same module; move it above or hoist it — function declarations are hoisted, so no move is needed.)

Optional, recommended: a test mirroring *committed evidence reports no QA failures* for `docs/evidence/vf-06/report.json` (`failures` must be `[]`; every `sections[]` row with `pass === "structure"` must have `changed_pixel_ratio <= 0.03`).

## 2. `gallery/fidelity.mjs` — LIVE mount

Add to the `LIVE` object (the page is a full-viewport scrollytelling layout with fixed chrome, so the gallery links to the demo in a frame instead of mounting it inline):

```js
  async 'assisted-report'() {
    const host = el('div', undefined, 'live-host live-host--frame');
    const frame = document.createElement('iframe');
    frame.src = '../components/fidelity/assisted-report/demo.html';
    frame.title = 'Assisted Report adaptation (live demo, fictional data)';
    frame.loading = 'lazy';
    frame.style.cssText = 'width:100%;height:720px;border:0;border-radius:8px;background:#030303';
    host.append(frame);
    return host;
  },
```

## 3. `package.json`

Append the test file to `scripts.test` (after `components/tests/fidelity-peaches-trade-tower.test.mjs`):

```
components/tests/fidelity-assisted-report.test.mjs
```

## 4. `THIRD_PARTY_NOTICES.md`

Under *Adapted source and vendored assets (from 2026-12-09)*, add rows:

| Path in this repository | Upstream | Licence | Modifications |
|---|---|---|---|
| `components/fidelity/assisted-report/{assisted-report.mjs,assisted-report.css,motion.mjs,charts.mjs,tour.mjs,voice.mjs,fixtures.mjs}` | gusbavia/assisted-report @ `93d90e32f713d51234150fd0a1725f9531967625`: `index.html`, `assets/tokens.css`, `assets/charts.js`, `assets/data.js`, `assets/motion.js`, `assets/sheets.js`, `assets/tour.js`, `assets/voice.js`, sentence cues of `assets/voice/*.json` | MIT, Copyright (c) 2026 Gus Bavia — full text in `components/fidelity/assisted-report/LICENSE-assisted-report.txt` | Markup/CSS scoped and prefixed; Lenis + GSAP ScrollTrigger replaced by native scroll and an in-house rAF tween; ECharts replaced by hand-written SVG; narration audio replaced by a silent clock over the author's cue timings; accessibility additions. Full list: `components/fidelity/assisted-report/SOURCE.md` |
| `components/fidelity/assisted-report/shaders.mjs` | same commit: `assets/shaders.js` | MIT, Copyright (c) 2026 Gus Bavia — same licence copy | Verbatim class body; IIFE wrapper turned into an ES module export; `destroy()` added |
| `components/fidelity/fonts/instrument-sans-latin-400-700.woff2` | Instrument Sans, google/fonts @ `1179807583d55291a13604e30b6affd988d08bb4` `ofl/instrumentsans/InstrumentSans[wdth,wght].ttf` (git blob `3589b81b22d3defc725dfdcdf16b5da7c9adc691`) | SIL OFL 1.1, Copyright 2022 The Instrument Sans Project Authors — `components/fidelity/fonts/OFL-InstrumentSans.txt` | Latin subset, width axis pinned to 100, weight 400–700, roman only; built by `scripts/build_fidelity_font_instrument_sans.py` |

And extend the *Not vendored* sentence: "…narration audio (including the 20 ElevenLabs-generated `assets/voice/*.mp3` of gusbavia/assisted-report; only their sentence timings and durations are used), the Paper Shaders library (an original approximation is used instead), Lenis, GSAP and ECharts (re-implemented, not copied)."

`components/fidelity/assisted-report/paper-warp.mjs` is original to this repository (MIT); no notice row needed.

## 5. `docs/COMPONENT_PROVENANCE.md`

Add after the Peaches entries:

> **Assisted Report (VF-06)** — `components/fidelity/assisted-report/`: source adaptation of gusbavia/assisted-report @ `93d90e3` (MIT). Whole voice-guided scrollytelling briefing: hero with the author's WebGL2 ShaderLab glow, KPI strip with sparklines, revenue area, margin line, segment bars, region donut, cash waterfall, five-year table, receivables heatmap, closing orbit; orb with progress arc, cinema captions + CC, briefing menu (full briefing or one section in detail), chapter glide-and-hold, attention pause (pointer or keyboard focus on a data panel, manual scroll), pause button, Esc. Fidelity `SOURCE_ADAPTATION_PENDING`; QA per `docs/evidence/vf-06/report.json`. Deviations D1–D18 in its `SOURCE.md`; material: D1 (no audio; silent clock), D2 (Paper Shaders replaced), D3 (native scroll instead of Lenis smoothing), D5 (SVG instead of ECharts).

## 6. `components/README.md`

In the fidelity note, after "(first: [Peaches KPI Row](fidelity/peaches-kpi-row/SOURCE.md))" add: "; whole-page briefing: [Assisted Report](fidelity/assisted-report/SOURCE.md)".

## 7. `README.md`

If the README lists source adaptations, add: "Assisted Report — voice-guided scrollytelling briefing (VF-06, `SOURCE_ADAPTATION_PENDING`)".

## 8. `docs/VISUAL_FIDELITY_ROADMAP.md` checkpoint (for the coordinator to paste)

> ## Checkpoint (2026-12-09, VF-06) — branch `vf/06-assisted-report` (local commits, not pushed)
> - **VF-06 done (pending owner review):** `components/fidelity/assisted-report/` ports the whole gusbavia/assisted-report page without dependencies; fragment `catalog/visual-fidelity/fragments/assisted-report.json`; handoff `docs/handoff/assisted-report.md`.
> - **Tests run:** `node --test components/tests/fidelity-assisted-report.test.mjs` (23/23 pass); `npm test` (70/70, unchanged files) and the three validators pass; `python scripts/qa_fidelity_assisted_report.py --upstream <clone> --evidence` → 0 failures (Chromium 151): 12 sections x 1440/390 px vs the upstream page, structure pass max 1.66 % changed pixels (390 px aging), 1440 px max 0.74 %; tour chapter holds 01–04 at identical scroll offsets (Δ 0 px); 105 chart labels within 0.6 px of ECharts; hostile CSS 0.00 %; 5 widths x reduced motion, keyboard path, forced colours pass. Evidence: `docs/evidence/vf-06/`.
> - **NOT_RUN:** owner verdict, Firefox/Safari, screen readers, audible speechSynthesis output, speech recognition with a microphone, real Windows High Contrast theme, touch devices.
> - **Next action:** owner review of material deviations D1, D2, D3, D5; apply this handoff to shared files; then VF-07.
