# With / without comparison toggle — original concept

**Fidelity status:** `ORIGINAL_CONCEPT` (not a port, not a source adaptation) · **QA status:** `VISUALLY_CHECKED` (isolated headless Chromium, evidence below) · **Not** `ADOPTED`. Licence: MIT, like the rest of this repository.

A dependency-free, framework-neutral component that flips one scenario panel between a **without** and a **with** state. Copy, two stat tiles, a split bar and a dot chart change together with a short animated transition. Use it to show the effect of one change on the same situation (a process with and without a tool, a plan with and without a measure). All data in the fixtures is fictional.

## Provenance: what was observed, what is original

The general interaction idea was observed as a visitor on **https://fraserlight.com/** on 2026-12-09 (record `fraserlight-with-without-switch` in [`catalog/web-interaction-references.json`](../../../catalog/web-interaction-references.json); notes in [`docs/WEB_REFERENCE_NOTES_FRASERLIGHT_2026-12-09.md`](../../../docs/WEB_REFERENCE_NOTES_FRASERLIGHT_2026-12-09.md)). The site has no licence, so it is treated as all rights reserved.

**Nothing was copied**: no code, CSS, custom-property names, text, illustration, icon, colour palette, typeface, logo or brand. No capture of the site is stored in this repository; the QA script never loads it.

| | Observed on the site (idea level) | This component (original) |
|---|---|---|
| Interaction | one control flips a whole section between "today" and "with us" | one two-option control flips a scenario panel between "without" and "with" |
| Control | toggle button with `aria-pressed`, labels either side of a small knob | native radio group in a capsule: both options are labelled targets, a sliding thumb marks the choice |
| Visual change | dark → light palette, hand-sketched scattered illustration → clean system diagram, script-animated | the chosen state's surface spreads as a circle from the option the reader picked; copy crossfades; numbers count; a split bar and a dot chart morph |
| Layout | section height constant | panel height constant (both variants share one grid cell) |
| Timing | asymmetric (on slower than off) | asymmetric (with 720 ms, without 520 ms), values 700 ms after an 80 ms lead |
| Copy, palette, type, art | the site's own | own fictional scenario, own palette (validated), system font stack, no illustration assets |

## Design decisions

- **Two-option radio group, not `role="switch"`.** Both states are named views and both labels are visible. With native `<input type="radio">` in a `<fieldset>`, each visible label is the accessible name of its own option ("Without an operator, radio button, 1 of 2"), so no visible label is left out of the accessibility tree (a switch would expose only the "on" label). Keyboard comes from the browser: Tab enters the group on the checked option, arrows move and select, Space selects. Clicking the chosen option does nothing, which matches the segmented look. Additions: **Enter** flips to the other option (requested in the brief; it never submits a host form), **Home** = without, **End** = with. Prefer `role="switch"` instead when the choice is truly on/off for one named feature and only that one label is shown.
- **Announcements.** A visually hidden `role="status"` line gets one short sentence per settled change (300 ms debounce, so fast toggling announces only the final state). The animated numbers are `aria-hidden`; each has a hidden twin with the final value, and the two figures are `role="img"` with labels that state the final values. The hidden state's copy is `aria-hidden` and `visibility: hidden`.
- **No layout shift.** Both copy variants (and both delta notes) are stacked in one grid cell, so the panel keeps the height of the taller one.
- **Motion.** The chosen surface grows as a circle sized to the panel at that moment; when it has finished (or at once without animation, or when the panel is hidden) it switches to a radius that covers any later panel size. All transitions are CSS on `transform`, `opacity`, `clip-path` and colours, except the value tween (one `requestAnimationFrame` loop, ease-out cubic, interrupted tweens start from the value on screen). Mounting never animates (`data-ready` after the first frame). `prefers-reduced-motion: reduce` swaps instantly (also `reducedMotion: true` option).
- **Figures.** Data colours `#c27c0e`, `#4f46e5`, `#0d9488` passed the dataviz palette validator (lightness band, chroma floor, CVD ΔE ≥ 20, normal-vision ΔE ≥ 26, ≥ 3:1 on the white card). The split bar keeps a 2 px surface gap (non-scaling stroke) between parts, values sit in the legend, not on the bar. The dot chart shows open items as filled dots and closed ones as rings, so it does not rely on colour.
- **Forced colours.** The surfaces are hidden, cards and panel get `CanvasText` borders, the thumb is `Highlight` and the chosen label is underlined, bar parts use `Highlight` / `CanvasText` / `GrayText`.
- **No JavaScript.** `renderWithWithoutToggle()` defaults to static markup with no dead controls: the "with" state, a non-interactive capsule (`aria-hidden`) and a visible note that the switch needs JavaScript. `demo.html` ships this snapshot (regenerate with `node components/concepts/with-without-toggle/build-static.mjs`; the Node test fails when it is stale).
- **Host CSS.** Every rule is scoped under `.wwt`; a doubled-class reset (`.wwt.wwt *`) and px sizes keep host rules such as `*{box-sizing:content-box}`, `html{font-size}`, `p`, `span`, `svg`, `fieldset`, `label`, `input`, `.host *` from leaking in. Layout uses container queries on the component itself (`container: wwt / inline-size`), so it adapts to its slot, not to the viewport. Markup carries no inline `style` attributes; per-dot delays and the circle origin are set through the CSSOM.

## API

```js
import { mountWithWithoutToggle, renderWithWithoutToggle } from './with-without-toggle.mjs';
const view = mountWithWithoutToggle(element, input, { idPrefix: 'pricing', onChange: (next, prev) => {} });
view.setState('without');            // { animate = true, announce = true }
view.toggle(); view.getState();      // 'with' | 'without'
view.update(nextInput);              // keeps the current state
view.destroy();
const html = renderWithWithoutToggle(input, { idPrefix: 'x' });            // static, no controls
const live = renderWithWithoutToggle(input, { idPrefix: 'x', interactive: true, state: 'without', headingLevel: 3 });
```

Also exported: `render`, `mount` (aliases), `normalizeInput`, `escapeHtml`, `formatNumber`, `withUnit`, `formatDelta`, `splitGeometry`, `dotDelays`, `washGeometry`, `nextStateForKey`, `valuesFor`, `lerpValues`, `figureLabels`, `CONCEPT`, `STATES`, `LIMITS`, `MOTION`.

Options for `mount`: `idPrefix` (letters, digits, `_`, `-`), `initialState`, `headingLevel` (2–5; the panel headline is one level lower), `reducedMotion`, `onChange`.

### Input

| Field | Type | Notes |
|---|---|---|
| `title` | string | required; `eyebrow`, `intro`, `footnote` optional |
| `labels` | object | `group` (fieldset legend), `without`, `with`, `baseline`, `deltaSuffix`, `noChange`, `dotsOpen`, `dotsClosed`, `staticNote` (`{state}` is replaced by the state label) |
| `initialState` | `'with'` \| `'without'` | default `'with'` (also the no-JavaScript state) |
| `states.without`, `states.with` | `{ headline, summary?, announce? }` | `announce` is the status sentence; keep it short |
| `metrics[]` | `{ id, label, unit?, deltaUnit?, decimals?, without, with }` | 0–4 stat tiles; values ≥ 0; the "with" tile shows the change vs "without" (`%` deltas in `pts`) |
| `split` | `{ label, unit?, decimals?, parts: [{ id, label, without, with }] }` | optional; 2–3 parts; bar scaled to the larger total |
| `dots` | `{ label, without, with }` | optional; integers 0–60 open items |

Strings are trimmed, limited to 400 characters and HTML-escaped. Ids match `/^[a-z][a-z0-9-]{0,31}$/` and must be unique.

## Adapting it

- Theme through the custom properties on `.wwt` (`--wwt-ink*`, `--wwt-panel-*`, `--wwt-thumb-*`, `--wwt-series-*`, durations). Re-run the contrast test and the palette validator for new colours.
- Replace the fixtures with your scenario; keep numbers honest and say when they are illustrative.

**Do not use it** for more than two states (use tabs or a segmented control), for navigation, to hide information that exists in only one state, or to present illustrative "after" numbers as measured results.

## Files

`with-without-toggle.mjs` (module), `with-without-toggle.css`, `fixtures.mjs` (base, long labels, minimal, hostile text), `demo.html` + `demo.mjs`, `build-static.mjs`. Tests: [`components/tests/concept-with-without-toggle.test.mjs`](../../tests/concept-with-without-toggle.test.mjs). Browser QA: [`scripts/qa_concept_with_without_toggle.py`](../../../scripts/qa_concept_with_without_toggle.py). Evidence: [`docs/evidence/concepts/with-without-toggle/`](../../../docs/evidence/concepts/with-without-toggle/report.json).

## QA (2026-12-09)

- `node --test components/tests/concept-with-without-toggle.test.mjs` — 16/16 pass: static vs interactive markup, escaping of hostile strings, input validation, number/delta formats, bar geometry, dot delays, wash geometry, keyboard helpers, all fixtures in both states, demo snapshot up to date, CSS scoping (every selector starts with `.wwt`; no `@import`, `url()`, `@font-face` or `!important`), WCAG contrast of the colour tokens, no network or dependency in the module.
- `python scripts/qa_concept_with_without_toggle.py --evidence` — **0 failures** (Chromium 151, headless): demo at 1440, 1024, 768, 390, 320 px × with/without reduced motion, both states and the long-label fixture — no horizontal overflow, nothing outside the component, no console errors, no request outside the local server. Keyboard: Tab lands on the checked option, focus ring 2 px solid `#4338ca` offset 3 px; ArrowLeft/ArrowRight, Space (no change), Enter (flip, twice), Home, End, clicks, clicking the chosen option (no change) all pass; five fast clicks settle on the last choice with exactly one announcement. Timing: thumb 380 ms, "without" surface 520 ms, "with" surface 720 ms, copy 280/420 ms after 120 ms, first value sampled 91 → 72 → 56 → 43 → 38 → 38 at about 0, 125, 245, 410, 810 and 1,300 ms (sampling jitter of a few ms between runs), all transitions finished by 1.3 s; afterwards the surface switches to a full-cover radius, so resizing to 390 px leaves no uncovered corner. Reduced motion: value final after 40 ms, no running transition. Forced colours (emulated): thumb over the chosen option, chosen label underlined, panel border 1 px, surfaces hidden, bar parts distinct. Hostile host CSS: 0.00 % changed pixels at 1440 and 390 px in both states. No JavaScript: static "with" state, no inputs, note visible, no overflow, panel text and figure geometry identical to the mounted component.

**NOT_RUN:** screen readers (NVDA, JAWS, VoiceOver, TalkBack); Firefox and Safari; real Windows High Contrast themes (only Chromium's emulation); touch devices; browser zoom and text-only zoom (320 px width covers reflow only); a real `Content-Security-Policy` header; right-to-left languages; a dark theme (not designed); owner design review; any project adoption QA.
