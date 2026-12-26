# Visitor notes: fraserlight.com (2026-12-09)

**Status:** `RESEARCH_LEAD` only. Not source-reviewed, not adopted, not a port. **Licence:** none found; treated as all rights reserved (`NO_LICENCE_ALL_RIGHTS_RESERVED`). Nothing from the site (code, CSS, text, images, video, fonts, logos, brand) is in this repository. These notes describe what a visitor sees, in this library's own words, so the general interaction ideas can be re-implemented originally.

Machine-readable records: [`catalog/web-interaction-references.json`](../catalog/web-interaction-references.json) (ids `fraserlight-*`). Running list: [WEB_INTERACTION_REFERENCES.md](WEB_INTERACTION_REFERENCES.md). Original implementation of the toggle idea: [`components/concepts/with-without-toggle/`](../components/concepts/with-without-toggle/NOTES.md).

## How it was observed

| | |
|---|---|
| Page | `https://fraserlight.com/` (home page only; no other page was opened, no crawling) |
| robots.txt | allows all agents (checked first) |
| Tools | one text fetch of the page (structure only); Python Playwright with headless Chromium 151 at 1440 × 900 and 390 × 844, with and without `prefers-reduced-motion`, plus emulated forced colours; computed styles, `document.getAnimations()`, a mutation log of the comparison section and the Playwright accessibility snapshot |
| Page loads | 9 loads of the home page in total. The first load let the site's analytics tag run; all later loads blocked the analytics hosts. No form was filled in or submitted |
| Captures | screenshots and frame sequences stayed in the session's temporary folder and are **not** committed (no licence) |
| Licence check | the footer shows only a copyright line with the year and company name; no licence, terms or reuse statement on the page. The map credits OpenStreetMap for its data |

Statements below are marked **[observed]** (seen on screen or read from the DOM/computed styles), **[computed]** (derived from observed values) or **[inferred]** (a reasonable reading, not verified).

## 1. The "today / with us" comparison switch

**What it controls** [observed]. A full-width section whose heading states the problem (AI is used informally in a business, but nobody manages it). Next to the intro sits a switch with a label on each side: a present-tense "today" label on the left and a "with [the company]" label on the right. The switch changes one large illustration below; the heading and the paragraph stay the same.

**The two states** [observed].
- *Off (today):* dark blue-green section. The illustration is drawn in a deliberately rough, hand-sketched line style: rotated, overlapping cards for business tools, wobbling connector lines broken by question marks, a row of people icons with only a few highlighted, a pile of overlapping monthly app subscriptions, a tool card leaking a file into a personal chatbot, and a results card whose bars are empty and marked with question marks.
- *On (with the company):* the whole section turns to a light paper surface with dark ink. The same elements re-assemble into a tidy, orthogonal system diagram: a dark central hub card, four tool cards aligned in two columns with right-angled connectors, the whole people row filled and wired to the hub, a short cost note, and a results card with filled bars.

**What changes** [observed]: palette (dark → light), drawing style (sketch → clean), layout of the diagram (scattered → aligned), short annotations (questions → answers), bar values (empty → filled). Section height is identical in both states (2,250 px at 1440 px), so nothing below moves.

**Transition** [observed].
- Knob: slides in about 0.22 s on a strong ease-out curve; the side labels change colour in 0.2 s.
- The section's state class follows the button state about 120–130 ms later: first the switch moves, then "the light comes on".
- Palette: about eleven registered colour custom properties (`@property`, syntax `<color>`) transition together. Turning on takes 0.65 s on a decelerating curve; turning off takes 0.28 s ease-in, so the light goes off faster than it comes on (asymmetric timing).
- Illustration: animated by script frame by frame (SVG attributes rewritten every frame, including regenerated wobbly path data). Sketch parts fade while clean cards travel from their scattered positions into the grid; bars and the last notes arrive last, roughly 1–1.3 s after the click.
- Rapid double toggling ends in a consistent state.

**Switch anatomy** [observed]: a native `<button type="button">` with `aria-pressed`; about 252 × 46 px in total; pill track 64 × 34 px with a faint inset ring; round 28 px knob carrying a small light-bulb glyph; the knob turns to the warm accent colour with a soft glow when on. The inactive label is drawn at reduced opacity.

**Keyboard and assistive technology** [observed unless marked].
- Reachable with Tab right after the section; Space and Enter toggle (native button); arrow keys do nothing.
- Focus ring: 2 px solid outline with a 2 px offset in a muted blue-green, shown on keyboard focus only.
- Accessible name is a fixed instruction about turning the light on, which stays the same after the switch is pressed; the left "today" label is not part of the name.
- The illustration is one `role="img"` whose label describes both states at once, whatever the switch state. There is no live region, so a screen-reader user gets no feedback beyond "pressed".
- In headless Chromium the page scroll position jumped by several hundred pixels after keyboard toggles (−370 to −1,045 px). Cause not determined; the page uses a smooth-scroll library and the section height does not change.

**Reduced motion** [observed]: the section loads already in the "with" state, and a global rule shortens all transitions to about 1 ms, so toggling is instant.

**Forced colours** (emulated) [observed]: the track and knob disappear and only the bulb glyph remains between the two labels, so the current state is not visible; the sketch illustration of the off state becomes very faint.

**Contrast** [computed]: the dimmed inactive label is about 4.1:1 against the dark surface (15 px, medium weight), below the 4.5:1 text minimum.

**Why it works (task fit)** [inferred]: one binary choice, a big visible consequence, and the same elements in both states. The visitor compares a "before" and "after" of the same thing rather than reading two lists. Starting in the poor state invites the click, and the "light" metaphor matches the rest of the site.

## 2. Overall visual style

- **Type** [observed]: one self-hosted neo-grotesque sans in two weights (regular and medium). Display headings are very large (about 73 px at 1440 px) with tight negative tracking (about −0.035 em) and a line height near 1.04; body 16/24 px. Small numeric step markers (01, 02, 03).
- **Palette** [observed]: a deep blue-green "night" background, misty off-white text, two muted grey-green secondary inks, sea-glass teal accents and a single warm copper accent kept for primary buttons and small marks. Dark sections alternate with light "paper" sections.
- **Spacing and grid** [observed]: fluid side gutter from 16 to 80 px, content capped at 1,280 px, sections about one viewport tall at desktop size, headlines on the left with supporting copy in a right-hand column, hairline dividers between rows.
- **Imagery** [observed]: no photography. Everything is generated or drawn: WebGL light beams, hatched type, line-sketch diagrams, a contour map, a striped sun. A fine film-grain overlay sits on top.
- **Motion language** [observed]: a consistent "light" metaphor (dim → lit, night → paper, sunset at the end); short UI transitions (about 0.2 s), longer scene changes (0.65 s) on decelerating curves; smooth scrolling; a reduced-motion rule exists.
- **Breakpoints** [observed]: two width queries (820 and 1,180 px) and one short-viewport query; no container queries; no forced-colours rule.

## 3. Other notable interactions

1. **Light-beam hero** [observed]: slowly moving volumetric light shafts with drifting dust motes (WebGL) behind a two-tone headline whose first line is dimmed and second line lit. Pointer movement had no clear effect.
2. **Hatched words that develop on scroll** [observed]: three giant step words start as diagonal hatching and fill in to solid type as they enter the viewport; the closing full stop stays a hatched accent mark.
3. **Heading slice reveal** [observed]: some section headings appear in horizontal slices (caught mid-reveal in a full-page capture).
4. **Dark contour map with a pulsing pin** [observed]: full-bleed canvas layers draw terrain contours, a highlighted river, labelled towns and a border line, with a pulsing accent pin for the office.
5. **Sticky sunset footer** [observed]: the footer is `position: sticky` and is uncovered at the end of the page; while scrolling, a striped sun disc sinks toward a warm horizon glow and a giant partly hatched wordmark rises.

## 4. Accessibility issues noted

1. Toggle name does not reflect state and omits the visible "today" label (label-in-name).
2. No announcement of what changed; the illustration label always describes both states.
3. Forced colours: switch state not perceivable; off-state illustration nearly invisible.
4. Inactive label contrast about 4.1:1 [computed].
5. No skip link; the first link is the logo.
6. Keyboard toggling coincided with page scroll jumps (headless Chromium, cause not determined).

## 5. What this library took and did not take

Taken as **ideas only**: a binary "without / with" comparison where one control changes a whole scenario panel; keeping the panel the same size in both states; animating the change instead of cutting; asymmetric timing; starting reduced-motion users on the answer is noted but **not** copied (the original component starts on the "with" state for everyone, so the no-JavaScript, reduced-motion and animated pages agree).

Not taken: any code, CSS, custom-property names, copy, illustration, glyph, colour palette, typeface, logo or brand. The original component uses its own scenario, copy, palette, system fonts, radio-group control, circular "spread" transition, counted numbers, split bar and dot chart.
