# Consumer report: built from design-reference-library

Fill in every line. Result is exactly one of `PASS`, `FAIL`, `NOT_RUN`. "How it was checked" names the command and its output
line, or what you opened and what you saw, in quotation marks; for `NOT_RUN` it says why, and for `FAIL` what is wrong. A point
that cannot occur on this page is `PASS` with "cannot occur: " and the reason. Never write `PASS` for a check that did not run.
Check the finished file: `python check_consumer_report.py <this file> --page-results page-check.json --export <folder>`
(exit 0: every point PASS, 4: complete with open points, 1: a FAIL without a decision, 2: refused).

## Build

- Page checked: <URL or file of the page you built>
- Library items used: <item ids, separated by commas>
- Library commit: <"commit" of library in MANIFEST.json, or git rev-parse HEAD of the checkout>
- Date: <YYYY-MM-DD>
- Browser and system: <for example Chromium 151 on Windows 11; write NOT_RUN if no browser was used>

## Points

| Point | What must be true | Result | How it was checked |
|---|---|---|---|
| `state-loading` | Loading: the reader sees that data is on its way, and the layout does not jump when it arrives. | <PASS, FAIL or NOT_RUN> | <delay the data and quote what was on screen, or "cannot occur: " and why (the figures are part of the page)> |
| `state-empty` | Empty: no rows or a missing value is shown as such, not as 0, a blank box or a broken chart. | <PASS, FAIL or NOT_RUN> | <feed an empty list and a missing value; quote what was on screen for each> |
| `state-error` | Error: wrong or failed data gives a readable message; the rest of the page still works. | <PASS, FAIL or NOT_RUN> | <feed a wrong field or make the request fail; quote the message on screen> |
| `state-long-text` | Long text: the longest real label, name and number wrap or shorten without covering anything. | <PASS, FAIL or NOT_RUN> | <quote the longest real label and number you used, and name the widths you looked at> |
| `keyboard-focus` | Keyboard: Tab reaches every control in a sensible order, and the focused control is visibly marked. | <PASS, FAIL or NOT_RUN> | <check_consumer_page.py: keyboard-reach, focus-order, focus-visible> |
| `narrow-width` | No horizontal overflow and nothing cut off at 390 and 320 px, nor at any wider size that was measured. | <PASS, FAIL or NOT_RUN> | <check_consumer_page.py: viewport-meta, overflow-390, overflow-320> |
| `contrast` | Text contrast on its real background is at least 4.5:1 (3:1 for large text), chart labels included. | <PASS, FAIL or NOT_RUN> | <check_consumer_page.py: contrast; look yourself at text on a canvas or in a picture file> |
| `real-data` | The page shows the project's real data: no placeholder text, no library fixture data, no undefined or NaN. | <PASS, FAIL or NOT_RUN> | <check_consumer_page.py: placeholders; then write down three values of the page beside the same values of the data source> |
| `licence-notices` | NOTICE.md and the licence files of the export are kept with the code, and the attribution text is in the project. | <PASS, FAIL or NOT_RUN> | <name the file of the project that holds the attribution text; run this script with --export> |
| `no-network` | No CDN and no request to another origin at run time: scripts, styles, fonts and pictures are local. | <PASS, FAIL or NOT_RUN> | <check_consumer_page.py: external-requests> |
| `text-alternatives` | Every chart and picture has a text alternative that states what it shows; icon-only controls have a name. | <PASS, FAIL or NOT_RUN> | <check_consumer_page.py: text-alternatives; then read the names: do they state the finding?> |
| `reduced-motion` | Nothing animates when the reader asks for reduced motion; no information is lost without the motion. | <PASS, FAIL or NOT_RUN> | <check_consumer_page.py: reduced-motion> |
| `console-errors` | No console error, page error or failed request while the page loads and is used. | <PASS, FAIL or NOT_RUN> | <check_consumer_page.py: console-errors> |

## FAIL points that stay

<"nothing", or one line per point that comes from a library item and has no repair on the page: - contrast: item kit-dashboard; cause: what in the item is wrong; decision: what happens now, and who decided or has to>

## Not done, and why

<what is left for a person: for example a screen reader, another browser, a touch device; or "nothing">
