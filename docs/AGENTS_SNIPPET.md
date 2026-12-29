# A block for the AGENTS.md or CLAUDE.md of a project that uses this library

Paste one of the two blocks into the instructions file of the consuming repository and replace the paths in angle brackets. The block tells an agent where the library is, that it must build from it instead of improvising a look, and the three commands. Everything else is in the skill it points to ([`skill/design-reference-library/SKILL.md`](../skill/design-reference-library/SKILL.md)), which an agent reads in full each time.

If your agent loads skills from a folder (for example `.claude/skills/`), you can also copy the folder `skill/design-reference-library/` there. Keep the block: it is what names the place of the library.

## The project has a checkout of the library

`<LIB>` is the path of the checkout, `<vendor>` the folder of your project that receives the copies.

<!-- snippet:begin checkout -->
```markdown
## Pages, charts, forms and documents: build from design-reference-library

- The library is at `<LIB>`. Items copied from it live in `<vendor>/design-reference-library/`.
- For a dashboard (also from a CSV file), calendar of documents that are due or missing, KPI card, chart, table, report or letter for paper, slides, public page, project page, article, form, calculator, comparison, queue of items to check, schedule, diagram, map, picture for a post, guided tour or colour and type tokens, read `<LIB>/skill/design-reference-library/SKILL.md` first and build from a library item. Do not improvise a look, add a chart package or link a CDN. If no item fits, say so before you build.
- The three commands:
  1. Pick: `python <LIB>/skill/design-reference-library/scripts/library_items.py --need "<what you need>"`
  2. Copy: `python <LIB>/scripts/export_component.py --id <id> --out <vendor>`
  3. Check: `python <LIB>/skill/design-reference-library/scripts/check_consumer_page.py <page> --json page-check.json`, fill in the report (`check_consumer_report.py --new design-report.md`), then `python <LIB>/skill/design-reference-library/scripts/check_consumer_report.py design-report.md --page-results page-check.json --export <vendor>`. Exit 0: every point passed. Exit 4: complete, but name every open point to the person, it is not a pass. Anything else: not finished.
- Keep `NOTICE.md` and the licence files of the copy with the code. Fixture data is fictional: never show it as real.
```
<!-- snippet:end checkout -->

## The project has only an exported copy

Someone ran the export for you; `<vendor>/design-reference-library/` is in the repository and there is no checkout. The copy holds the skill and the checks.

<!-- snippet:begin export -->
```markdown
## Pages, charts, forms and documents: build from design-reference-library

- A copy of the library items this project uses is in `<vendor>/design-reference-library/` (`MANIFEST.json` lists them). There is no checkout: other items must be exported by someone who has one.
- For a dashboard (also from a CSV file), calendar of documents that are due or missing, KPI card, chart, table, report or letter for paper, slides, public page, project page, article, form, calculator, comparison, queue of items to check, schedule, diagram, map, picture for a post, guided tour or colour and type tokens, read `<vendor>/design-reference-library/skill/design-reference-library/SKILL.md` first and build from an item of the copy. Do not improvise a look, add a chart package or link a CDN. If no item fits, say so before you build.
- The three commands:
  1. Pick: `python <vendor>/design-reference-library/skill/design-reference-library/scripts/library_items.py --need "<what you need>"`
  2. Read: `python <vendor>/design-reference-library/skill/design-reference-library/scripts/library_items.py <id>` names the usage page, the look and the example of the item.
  3. Check: `python <vendor>/design-reference-library/skill/design-reference-library/scripts/check_consumer_page.py <page> --json page-check.json`, fill in the report (`check_consumer_report.py --new design-report.md`), then `python <vendor>/design-reference-library/skill/design-reference-library/scripts/check_consumer_report.py design-report.md --page-results page-check.json --export <vendor>`. Exit 0: every point passed. Exit 4: complete, but name every open point to the person, it is not a pass. Anything else: not finished.
- Do not edit the files of the copy. Keep `NOTICE.md` and the licence files with the code. Fixture data is fictional: never show it as real.
```
<!-- snippet:end export -->

## What the commands were run on

Windows 11, Python 3.14, Node 24 and Chromium 151, from a checkout and from an exported copy. macOS and Linux were not run: the scripts use the Python standard library and no shell commands, and the page check needs Python Playwright on every system.
