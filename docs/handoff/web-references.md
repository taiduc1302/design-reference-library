# Handoff: web interaction references + with/without toggle (ORIGINAL_CONCEPT) — additions for shared files

Branch `vf/web-references` (local commits, not pushed). This branch does **not** edit shared files. Whoever merges it applies the additions below (exact text). Everything listed here was applied to a scratch copy of the branch and checked there (see *Dry run* at the end).

New in this branch:
- Running list of interaction tricks: [`catalog/web-interaction-references.json`](../../catalog/web-interaction-references.json) (11 items: 6 `RESEARCH_LEAD` from fraserlight.com, 5 `SOURCE_ADAPTATION_PENDING` pointers to existing MIT ports), human list [`docs/WEB_INTERACTION_REFERENCES.md`](../WEB_INTERACTION_REFERENCES.md), visitor notes [`docs/WEB_REFERENCE_NOTES_FRASERLIGHT_2026-12-09.md`](../WEB_REFERENCE_NOTES_FRASERLIGHT_2026-12-09.md), validator `tests/web-interaction-references.test.mjs`.
- Original component [`components/concepts/with-without-toggle/`](../../components/concepts/with-without-toggle/NOTES.md) with `components/tests/concept-with-without-toggle.test.mjs`, browser QA `scripts/qa_concept_with_without_toggle.py`, evidence `docs/evidence/concepts/with-without-toggle/`, catalog fragment [`catalog/visual-fidelity/fragments/web-concepts.json`](../../catalog/visual-fidelity/fragments/web-concepts.json).

The reference site has no licence. Nothing from it is in the repository: no code, CSS, text, images, fonts, logo or captures.

## 1. `package.json`

Append both test files to `scripts.test` (after `components/tests/fidelity-assisted-report.test.mjs`, and after `tests/knowledge.test.mjs` respectively):

```
components/tests/concept-with-without-toggle.test.mjs
```
```
tests/web-interaction-references.test.mjs
```

## 2. `catalog/visual-fidelity/patterns.json`

Append the single object in `catalog/visual-fidelity/fragments/web-concepts.json` → `entries[0]` to `entries` (keep `fidelity_status: ORIGINAL_CONCEPT`, `qa_status: VISUALLY_CHECKED`, `reviewer_verdict: PENDING_OWNER_REVIEW`). `entryProblems()` returns `[]` for it. It is the first entry without a source repository, so two existing tests need a guard:

`tests/fidelity.test.mjs`, test *source pins in fidelity entries match catalog/upstreams.json and the inventory* — change the filter:
```js
  for (const entry of catalog.entries.filter((e) => e.source?.repository)) {
```

`tests/fidelity.test.mjs`, test *every source-based entry has a QA report without failures* — after `assert.deepEqual(report.failures, [], \`${entry.id} ${path}\`);` add:
```js
      if (entry.fidelity_status === 'ORIGINAL_CONCEPT') continue; // no upstream to pin
```

(`scripts/catalog_templates.py` and the template-catalog test already skip entries without `source.paths` / `source.repository`.)

## 3. `gallery/fidelity.mjs`

a) `LIVE` — add:
```js
  async 'with-without-toggle'() {
    const [{ mountWithWithoutToggle }, { BASE_INPUT }] = await Promise.all([
      import('../components/concepts/with-without-toggle/with-without-toggle.mjs'),
      import('../components/concepts/with-without-toggle/fixtures.mjs'),
    ]);
    const host = el('div', undefined, 'live-host');
    mountWithWithoutToggle(host, BASE_INPUT, { idPrefix: 'gallery-wwt', headingLevel: 3 });
    return host;
  },
```

b) `originalPreview(entry)` — add at the top of the function, after `const preview = entry.original_preview;`:
```js
  if (preview?.kind === 'THIRD_PARTY_SITE_NOT_CAPTURED') {
    const note = el('p', 'No capture of the reference site is stored or shown (no licence). ', 'panel-note');
    note.append(link('Visit the site', preview.site_url));
    return figure('Reference (not reproduced)', note, preview.note);
  }
```

c) `renderPort(entry)` — replace the two lines that build the source line,
```js
  src.append('Source: ', link(`${s.repository} @ ${s.commit.slice(0, 7)}`, `https://github.com/${s.repository}/tree/${s.commit}`), ` · ${s.license} · ${s.copyright} · `);
  s.paths.forEach((path, i) => { if (i) src.append(', '); src.append(link(path.split('/').pop(), `https://github.com/${s.repository}/blob/${s.commit}/${path}`)); });
```
with
```js
  if (entry.fidelity_status === 'ORIGINAL_CONCEPT') {
    src.append('Idea observed at ', link(s.reference_url, s.reference_url), ` on ${s.observed_on} · licence: ${s.license} · `, link('visitor notes', s.notes));
  } else {
    src.append('Source: ', link(`${s.repository} @ ${s.commit.slice(0, 7)}`, `https://github.com/${s.repository}/tree/${s.commit}`), ` · ${s.license} · ${s.copyright} · `);
    s.paths.forEach((path, i) => { if (i) src.append(', '); src.append(link(path.split('/').pop(), `https://github.com/${s.repository}/blob/${s.commit}/${path}`)); });
  }
```
the live caption
```js
    try { panels.append(figure('Adaptation (live)', await liveFactory(), 'Hover, focus or tap a tile for its explanation.')); }
```
with
```js
    try { panels.append(figure(entry.fidelity_status === 'ORIGINAL_CONCEPT' ? 'Original concept (live)' : 'Adaptation (live)', await liveFactory(), entry.live_hint ?? 'Hover, focus or tap a tile for its explanation.')); }
```
and the actions line
```js
  actions.append(link('Open demo', entry.adaptation.demo), ' · ', link('Provenance (SOURCE.md)', entry.adaptation.provenance), ' · ', link('Licence copy', s.license_copy));
```
with
```js
  actions.append(link('Open demo', entry.adaptation.demo), ' · ', link(entry.fidelity_status === 'ORIGINAL_CONCEPT' ? 'Notes (NOTES.md)' : 'Provenance (SOURCE.md)', entry.adaptation.provenance));
  if (s.license_copy) actions.append(' · ', link('Licence copy', s.license_copy));
```

## 4. `gallery/fidelity.html` → `<head>`

After the last component stylesheet:
```html
<link rel="stylesheet" href="../components/concepts/with-without-toggle/with-without-toggle.css">
```

## 5. `README.md`

In the table under *Source-first visual library*, add a row:

```
| [With / without comparison toggle](components/concepts/with-without-toggle/NOTES.md) | idea observed at https://fraserlight.com/ (no licence; nothing copied) | `ORIGINAL_CONCEPT` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/concepts/with-without-toggle/)) |
```

and, under *External opportunity research (not integrated)*, a bullet:

```
- [Website interaction references («приколюхи»)](docs/WEB_INTERACTION_REFERENCES.md) and [machine-readable list](catalog/web-interaction-references.json): interaction tricks seen on websites (`RESEARCH_LEAD`, ideas only, nothing copied) and in this library's MIT ports. Check: `node --test tests/web-interaction-references.test.mjs`.
```

## 6. `components/README.md` (optional)

In the fidelity note add: "Original concepts (not ports) live in `components/concepts/`: [with / without comparison toggle](concepts/with-without-toggle/NOTES.md)."

## 7. `docs/COMPONENT_PROVENANCE.md` (optional)

> **With / without comparison toggle (WEB-01)** — `components/concepts/with-without-toggle/`: `ORIGINAL_CONCEPT`, MIT (this repository). Interaction idea observed at https://fraserlight.com/ on 2026-12-09 (no licence; nothing copied; record `fraserlight-with-without-switch` in `catalog/web-interaction-references.json`). Own markup, CSS, copy, palette and figures. QA per `docs/evidence/concepts/with-without-toggle/report.json`.

`THIRD_PARTY_NOTICES.md`: **no change** — nothing third-party was copied or vendored.

## 8. `docs/VISUAL_FIDELITY_ROADMAP.md` checkpoint (for the coordinator to paste)

> ## Checkpoint (2026-12-09, WEB-01) — branch `vf/web-references` (local commits, not pushed)
> - **Done:** running list of interaction references (`catalog/web-interaction-references.json`, `docs/WEB_INTERACTION_REFERENCES.md`, fraserlight.com visitor notes) and the original with/without comparison toggle (`components/concepts/with-without-toggle/`, `ORIGINAL_CONCEPT`); fragment `catalog/visual-fidelity/fragments/web-concepts.json`; handoff `docs/handoff/web-references.md`.
> - **Tests run:** `node --test components/tests/concept-with-without-toggle.test.mjs` (16/16), `node --test tests/web-interaction-references.test.mjs` (8/8), `python scripts/qa_concept_with_without_toggle.py --evidence` → 0 failures (Chromium 151).
> - **NOT_RUN:** owner design review, screen readers, Firefox/Safari, real Windows High Contrast, touch devices, zoom, CSP header, RTL, dark theme.
> - **Next action:** apply this handoff to shared files; owner review of the concept.

## Dry run

Sections 1–4 were applied with exact string replacements to a scratch copy of this branch (outside the repository; nothing in the worktree's shared files was changed) on 2026-12-09:

- `npm test` → 181/181 pass (the 157 existing tests plus 16 + 8 new ones);
- `python scripts/validate_catalog.py`, `validate_components.py`, `validate_chanmeng666_research.py` → OK;
- `python scripts/qa_gallery.py` → PASS at 1440 and 390 px: 16/16 entry cards, 13 live mounts, no live-mount errors, no console errors, no external requests, no horizontal overflow. The new card shows "Idea observed at https://fraserlight.com/ … licence: none — idea only, nothing copied", a "Reference (not reproduced)" panel with a link instead of a capture, the live component, and "Open demo · Notes (NOTES.md)".

Sections 5–8 are text only and were not dry-run.
