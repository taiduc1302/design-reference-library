---
name: design-reference-library
description: Build a dashboard (also from a CSV file), a calendar of documents that are due or missing, KPI card, chart, table, report or letter for paper, slides, a public page, a project page, an article, a form, a price calculator, a comparison of offers, a queue of items to check with their evidence, a schedule (Gantt chart), a diagram, a map, a picture for a post or a link, a guided tour or a token set from design-reference-library instead of improvising a look, then prove the result with a measured PASS/FAIL report. Use when a project's instructions name this library, or when a checkout or an exported copy of it (a folder design-reference-library/ with MANIFEST.json) is at hand and the task is one of these.
---

# Build from design-reference-library

Source-based ports of published reports, kits for your own data and recipes for whole pages: ES modules and CSS without dependencies, copied into a project together with their licences. No package, no CDN, no build step.

**Paths.** `SKILL` is the folder of this file. `LIB` is the library: a checkout (it has `catalog/library-index.json`) or an exported copy (the folder `design-reference-library/` with `MANIFEST.json`). `SKILL` normally is `LIB/skill/design-reference-library/`; if it was copied elsewhere, the project's AGENTS.md or CLAUDE.md names `LIB`, and you add `--lib LIB` in step 1. Write `python3` where `python` is not Python 3. Forward slashes work on Windows, macOS and Linux.

## 1. Pick by need

```
python SKILL/scripts/library_items.py --need "kpi card with trend"
python SKILL/scripts/library_items.py <id>
```

The first lists the items that match (without `--need`: all; `--tag <tag>`: one tag). The second prints one item: what it is for and not for, its limits, the module and stylesheets, the call (of a kit: the call of every part, then the other functions of the module), the file that describes its input, and the look.

- A **kit** (`kit-charts`, `kit-dashboard`, `kit-site`, `kit-forms`, `kit-schedule`, `kit-map`, `kit-diagram`, `kit-print`, `kit-deck`, …) takes your labels and units. A **port** keeps its author's labels, units and thresholds: use one only when your data means the same.
- One page may need two items (KPI cards from one kit, charts from the other). A line `no item is for: ...` names the words the search found nothing for: say them another way before you believe it.
- A whole page: the search also names recipes. `python LIB/scripts/start_page.py --recipe <name> --out <folder>` writes the page, its data file and the kits it needs; it takes the place of step 3.
- If nothing in the whole list fits either, say so. Do not bend an item, and do not improvise a look beside the library.
- An exported copy lists only the items exported into it. More items need a checkout.
- Country flags are not items: `python LIB/scripts/get_flags.py --codes ca,es --out <folder>` loads the ones you name, with their licence (needs a checkout).

## 2. Read before you write

- The item's `USAGE.md`; where there is none yet, its `SOURCE.md` or `README.md` and the comment above its `render…` function. They give the input fields, what is hard-wired and what throws.
- The look, as the `look:` line of step 1 names it. With a design system: its `DESIGN-*.md` (colour roles, type, the pairs that fail contrast, what the look is not for). Without one: the neutral look of the kits, whose colours are the custom properties in the kit's stylesheet; charts join it with `style: 'plain'`. What you add around the item (headings, tables, page background) uses the same colours and font, not new ones.

## 3. Copy the item into the project (needs a checkout)

```
python LIB/scripts/export_component.py --id <id>[,<id>] --out <folder in the project>
```

Name every item of the page at once, and the design system of the `look:` line with them (`--id kit-charts,design-system-city`): a kit does not bring its tokens and `DESIGN-*.md` along.

It writes `<folder>/design-reference-library/`: the code with everything it loads, fonts, licence files, `NOTICE.md`, `MANIFEST.json`, `examples/<id>.html` and this skill. Do not edit exported files: the next export refuses to overwrite a changed file. Restyle through the custom properties that the stylesheet or the usage page of the item lists.

## 4. Mount it with the project's data

- Take the call from what step 1 prints; `examples/<id>.html` shows one call at work, of a kit one part. `mount…(element, input)` returns a handle with `destroy()` and mostly `update(input)`, and owns the children of `element`: give it an empty element that the framework does not render into, and a width: an item fills its place, and in a flex row without `flex: 1 1 220px` or the like it is 0 px wide. `render…(input)` returns an HTML string for server rendering.
- ES modules do not load from `file://`. Serve the project (`python -m http.server 8000` in its folder; another number if that port is taken) and open `http://localhost:8000/…`.
- For paper, a checkout makes the PDF from the same JSON: `python LIB/scripts/build_document_pdf.py --input data.json --out report.pdf` (`kit-print`), `LIB/scripts/build_deck.py` (`kit-deck`). The checks of step 6 look at the page, not at the PDF: open every sheet yourself.
- Wrong input throws an error that names the field: catch it and show an error state. Decide what the reader sees while data loads and when there is none.
- The data of examples and recipes is fictional: never show it as real figures. In a recipe replace the words and figures of `data.json`, and read `app.mjs` for sentences and rules of its own.

## 5. Keep the notices

`NOTICE.md` and the licence files stay with the code, in a built or bundled copy too. Paste the attribution text from `NOTICE.md` into the project's notices, and again after each new export: it names the commit. No item is approved as `SOURCE_FAITHFUL` yet: do not call one that.

## 6. Verify, then report

Run these in the project folder, with the page served as in step 4:

```
python SKILL/scripts/check_consumer_page.py <http://localhost:8000/page.html> --json page-check.json --screenshots shots
python SKILL/scripts/check_consumer_report.py --new design-report.md
python SKILL/scripts/check_consumer_report.py design-report.md --page-results page-check.json --export <folder of step 3>
```

1. The page check measures at 1440, 390 and 320 px: overflow and content that is cut off, Tab reach and order, focus mark, requests to other origins (late ones too), console errors, text alternatives, contrast, placeholder text and reduced motion. It needs Python Playwright with Chromium. Exit code 3 means it could not run: ask before you install anything, or report those points as `NOT_RUN`. Read the `load` line (is it your page?) and open the pictures in `shots/`: a page can pass every measurement and still show the wrong thing.
2. Repair each `FAIL` and run it again: the report check refuses results that are older than the page. A finding marked `[inside a library item]` may come from the item. Look first for the item's own remedy (its `USAGE.md` or `README.md`, the contrast class in its `DESIGN-*.md`). If there is none, put the item with the same input alone on a page that has only the library's stylesheets, and check that page: if the same part fails there too, the item is the cause and the point stays `FAIL`; if not, your page is. The item's own example is not enough for this: it may not use the part that fails.
3. Produce yourself what it cannot measure: slow data, an empty list, a missing value, a wrong field and the longest real label, and look at the page at 390 px. Quote what was on screen.
4. Fill in every line of `design-report.md`: `PASS`, `FAIL` or `NOT_RUN`, and how you know. A `FAIL` that stays also gets one line under "FAIL points that stay": the item, the cause, and the decision with who made it or has to. The empty form is also in `SKILL/REPORT_TEMPLATE.md`.
5. The work ends when the last command exits with 0 (every point `PASS`) or 4 (complete, but points stay open). 1: a `FAIL` has no decision, go on repairing. 2: refused, and the output says why.
6. Hand the report over with the page. Exit code 4 is not a pass: name every `FAIL` and `NOT_RUN` point to the person.
