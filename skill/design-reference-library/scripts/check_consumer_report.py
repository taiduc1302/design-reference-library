#!/usr/bin/env python3
"""Refuse a consumer report that leaves a point out, unanswered or contradicted by a measurement.

    python check_consumer_report.py --new design-report.md      write an empty report to fill in
    python check_consumer_report.py design-report.md             check a filled-in report
    python check_consumer_report.py design-report.md --page-results page-check.json --export vendor

After an agent built a page from design-reference-library it fills in the report: one row per point with
PASS, FAIL or NOT_RUN and how that was checked. This script does not open the page. It checks that
  - every heading line of "Build" is filled in, every point has exactly one row, each result is PASS, FAIL or
    NOT_RUN, and "how it was checked" is an answer of its own: not the hint, not the text of another point; a state
    quotes what was on screen, "real-data" names the three values that were compared,
  - a point that check_consumer_page.py measures says PASS only with --page-results FILE (its --json output,
    repeatable) in which every check of that point is PASS; a measured FAIL is not reported as NOT_RUN,
  - the results belong to the page of the report, are not older than the files that page loaded, and were not
    edited: run this script in the folder in which the page check ran,
  - "licence-notices" says PASS only with --export DIR (the folder that holds design-reference-library/MANIFEST.json),
    the licence files unchanged and the attribution text in a file the answer names,
  - a FAIL that stays has its line in "FAIL points that stay": the library item it comes from, the cause and the
    decision. Only a FAIL that comes from an item can stay; what is wrong on your own markup is repaired.

Exit code: 0 every point is PASS; 4 complete, but not a pass: points stay open, each FAIL with its cause and
decision, each NOT_RUN with its reason; 1 a FAIL without a decision (the work is not finished); 2 refused (the
report is incomplete or contradicted), or a usage error. It cannot tell whether a written answer is true.
Python 3.9+, standard library only, no network.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

RESULTS = ('PASS', 'FAIL', 'NOT_RUN')
EXPORT_DIR = 'design-reference-library'

# id, what must be true, a hint for "how", ids of check_consumer_page.py checks that measure it (prefix match).
POINTS = [
    ('state-loading', 'Loading: the reader sees that data is on its way, and the layout does not jump when it arrives.',
     'delay the data and quote what was on screen, or "cannot occur: " and why (the figures are part of the page)', ()),
    ('state-empty', 'Empty: no rows or a missing value is shown as such, not as 0, a blank box or a broken chart.',
     'feed an empty list and a missing value; quote what was on screen for each', ()),
    ('state-error', 'Error: wrong or failed data gives a readable message; the rest of the page still works.',
     'feed a wrong field or make the request fail; quote the message on screen', ()),
    ('state-long-text', 'Long text: the longest real label, name and number wrap or shorten without covering anything.',
     'quote the longest real label and number you used, and name the widths you looked at', ()),
    ('keyboard-focus', 'Keyboard: Tab reaches every control in a sensible order, and the focused control is visibly marked.',
     'check_consumer_page.py: keyboard-reach, focus-order, focus-visible', ('keyboard-reach', 'focus-order', 'focus-visible')),
    ('narrow-width', 'No horizontal overflow and nothing cut off at 390 and 320 px, nor at any wider size that was measured.',
     'check_consumer_page.py: viewport-meta, overflow-390, overflow-320', ('viewport-meta', 'overflow-390', 'overflow-320')),
    ('contrast', 'Text contrast on its real background is at least 4.5:1 (3:1 for large text), chart labels included.',
     'check_consumer_page.py: contrast; look yourself at text on a canvas or in a picture file', ('contrast',)),
    ('real-data', "The page shows the project's real data: no placeholder text, no library fixture data, no undefined or NaN.",
     'check_consumer_page.py: placeholders; then write down three values of the page beside the same values of the data source', ('placeholders',)),
    ('licence-notices', 'NOTICE.md and the licence files of the export are kept with the code, and the attribution text is in the project.',
     'name the file of the project that holds the attribution text; run this script with --export', ()),
    ('no-network', 'No CDN and no request to another origin at run time: scripts, styles, fonts and pictures are local.',
     'check_consumer_page.py: external-requests', ('external-requests',)),
    ('text-alternatives', 'Every chart and picture has a text alternative that states what it shows; icon-only controls have a name.',
     'check_consumer_page.py: text-alternatives; then read the names: do they state the finding?', ('text-alternatives',)),
    ('reduced-motion', 'Nothing animates when the reader asks for reduced motion; no information is lost without the motion.',
     'check_consumer_page.py: reduced-motion', ('reduced-motion',)),
    ('console-errors', 'No console error, page error or failed request while the page loads and is used.',
     'check_consumer_page.py: console-errors', ('console-errors',)),
]
POINT_IDS = [p[0] for p in POINTS]
NEVER_THE_ITEM = ('licence-notices', 'no-network', 'real-data')  # an item of the library cannot be the cause of these
OPEN = 4  # exit code: complete, but points stay open
IN_ITEM = '[inside a library item]'  # how check_consumer_page.py marks a finding on markup of the library
BUILD_FIELDS = [
    ('Page checked', 'URL or file of the page you built'),
    ('Library items used', 'item ids, separated by commas'),
    ('Library commit', '"commit" of library in MANIFEST.json, or git rev-parse HEAD of the checkout'),
    ('Date', 'YYYY-MM-DD'),
    ('Browser and system', 'for example Chromium 151 on Windows 11; write NOT_RUN if no browser was used'),
]
VAGUE = {'ok', 'okay', 'yes', 'done', 'checked', 'tested', 'verified', 'works', 'fine', 'good', 'looks good', 'looks fine', 'n/a', 'na', 'none',
         'manually', 'manual', 'visually', 'by eye', 'see above', 'same', 'same as above', 'todo', 'tbd', 'pass', 'fail', 'not run', 'not_run', '-', '?'}
RESULT_HINT = 'PASS, FAIL or NOT_RUN'
STAYS = 'FAIL points that stay'
STAYS_HINT = '"nothing", or one line per point that comes from a library item and has no repair on the page: - contrast: item kit-dashboard; cause: what in the item is wrong; decision: what happens now, and who decided or has to'
STAYS_LINE = re.compile(r'^[-*]\s+`?([\w-]+)`?\s*:\s*item\s+`?([\w-]+)`?\s*;\s*cause:\s*(.*?)\s*;\s*decision:\s*(.*)$', re.IGNORECASE)
NOT_DONE = 'Not done, and why'
NOT_DONE_HINT = 'what is left for a person: for example a screen reader, another browser, a touch device; or "nothing"'
# The hints of the empty report, in angle brackets. Only these count as unanswered: a tag such as <svg> in an answer is fine.
HINTS = [f'<{h}>' for h in [RESULT_HINT, STAYS_HINT, NOT_DONE_HINT] + [hint for _, hint in BUILD_FIELDS] + [p[2] for p in POINTS]]
MIN_HOW_WORDS = 4


class Refused(Exception):
    pass


def template() -> str:
    lines = [
        '# Consumer report: built from design-reference-library',
        '',
        'Fill in every line. Result is exactly one of `PASS`, `FAIL`, `NOT_RUN`. "How it was checked" names the command and its output',
        'line, or what you opened and what you saw, in quotation marks; for `NOT_RUN` it says why, and for `FAIL` what is wrong. A point',
        'that cannot occur on this page is `PASS` with "cannot occur: " and the reason. Never write `PASS` for a check that did not run.',
        'Check the finished file: `python check_consumer_report.py <this file> --page-results page-check.json --export <folder>`',
        '(exit 0: every point PASS, 4: complete with open points, 1: a FAIL without a decision, 2: refused).',
        '',
        '## Build',
        '',
    ]
    lines += [f'- {name}: <{hint}>' for name, hint in BUILD_FIELDS]
    lines += ['', '## Points', '', '| Point | What must be true | Result | How it was checked |', '|---|---|---|---|']
    lines += [f'| `{pid}` | {text} | <{RESULT_HINT}> | <{hint}> |' for pid, text, hint, _ in POINTS]
    lines += ['', f'## {STAYS}', '', f'<{STAYS_HINT}>']
    lines += ['', f'## {NOT_DONE}', '', f'<{NOT_DONE_HINT}>', '']
    return '\n'.join(lines)


def split_row(line: str) -> list[str]:
    """Cells of one Markdown table row; an escaped \\| stays inside its cell."""
    body = line.strip()
    if body.startswith('|'):
        body = body[1:]
    if body.endswith('|') and not body.endswith('\\|'):
        body = body[:-1]
    return [cell.replace('\\|', '|').strip() for cell in re.split(r'(?<!\\)\|', body)]


def plain(cell: str) -> str:
    return cell.replace('`', '').replace('*', '').strip()


def hint_in(text: str) -> str | None:
    return next((h for h in HINTS if h in text), None)


def unanswered(text: str) -> str | None:
    """Why a free-text answer says nothing, or None when it is an answer."""
    value = plain(text)
    if not value:
        return 'is empty'
    hint = hint_in(text)
    if hint:
        return f'still holds the hint of the empty report ({hint[:40]}...)'
    if value.lower().strip(' .!') in VAGUE:
        return f'says only "{value}"'
    return None


def parse(text: str) -> tuple[dict, dict, dict, list[str]]:
    """(build fields, rows by point id, FAIL points that stay by point id, problems found while reading)."""
    problems: list[str] = []
    build: dict[str, str] = {}
    rows: dict[str, dict] = {}
    stays: dict[str, dict] = {}
    section = None
    known_fields = {name.lower(): name for name, _ in BUILD_FIELDS}
    for number, raw in enumerate(text.replace('\r\n', '\n').split('\n'), 1):
        line = raw.strip()
        heading = re.match(r'#{1,6}\s+(.*)', line)
        if heading:
            title = heading.group(1).strip().lower()
            section = 'build' if title == 'build' else 'points' if title == 'points' else 'stays' if title == STAYS.lower() else 'not-done' if title.startswith('not done') else 'other'
            if section == 'not-done':
                build.setdefault(NOT_DONE, '')
            continue
        if section == 'not-done':
            build[NOT_DONE] = (build[NOT_DONE] + ' ' + line).strip()
            continue
        if section == 'stays':
            entry = STAYS_LINE.match(line)
            if entry:
                point, item, cause, decision = entry.groups()
                if point in stays:
                    problems.append(f'{point}: two lines in "{STAYS}" (line {number})')
                stays[point] = {'item': item, 'cause': plain(cause), 'decision': plain(decision), 'line': number}
            elif hint_in(line):
                problems.append(f'"## {STAYS}" is not answered (write "nothing" when no FAIL stays)')
            elif line and plain(line).lower().strip(' .') not in ('nothing', 'none'):
                problems.append(f'line {number}: "{STAYS}" takes lines of the form "- <point>: item <id>; cause: ...; decision: ..."')
            continue
        if section == 'build':
            field = re.match(r'[-*]\s+([^:]+):(.*)', line)
            if field and field.group(1).strip().lower() in known_fields:
                name = known_fields[field.group(1).strip().lower()]
                if name in build:
                    problems.append(f'Build: "{name}" is given twice (line {number})')
                build[name] = field.group(2).strip()
        elif section == 'points' and line.startswith('|'):
            cells = split_row(line)
            first = plain(cells[0]) if cells else ''
            if first.lower() == 'point' or (first and set(first) <= set('-: ')):
                continue
            if len(cells) != 4:
                problems.append(f'line {number}: a point row has 4 cells (point, what must be true, result, how), found {len(cells)}; '
                                'write a | inside a cell as \\|')
                continue
            if first in rows:
                problems.append(f'{first}: the point has two rows (line {rows[first]["line"]} and line {number})')
                continue
            rows[first] = {'line': number, 'result': plain(cells[2]), 'how': cells[3]}
    return build, rows, stays, problems


def check_build(build: dict) -> list[str]:
    problems = []
    for name, _ in BUILD_FIELDS:
        if name not in build:
            problems.append(f'Build: the line "- {name}: ..." is missing')
            continue
        why = unanswered(build[name])
        if why:
            problems.append(f'Build: "{name}" {why}')
    if NOT_DONE not in build:
        problems.append(f'the section "## {NOT_DONE}" is missing (write "nothing" when nothing is left)')
    elif not plain(build[NOT_DONE]) or hint_in(build[NOT_DONE]):
        problems.append(f'"## {NOT_DONE}" is not answered (write "nothing" when nothing is left)')
    date = plain(build.get('Date', ''))
    if date and not hint_in(build['Date']) and not re.fullmatch(r'\d{4}-\d{2}-\d{2}', date):
        problems.append(f'Build: "Date" must be YYYY-MM-DD, found "{date}"')
    return problems


def item_ids(build: dict) -> list[str]:
    return [i for i in (plain(part) for part in re.split(r'[,;]', build.get('Library items used', ''))) if i]


def check_rows(rows: dict) -> list[str]:
    problems = []
    for pid in POINT_IDS:
        if pid not in rows:
            problems.append(f'{pid}: the point has no row')
    for pid in rows:
        if pid not in POINT_IDS:
            problems.append(f'{pid or "(empty)"}: not a point of this report (line {rows[pid]["line"]}); the points are {", ".join(POINT_IDS)}')
    for pid in POINT_IDS:
        row = rows.get(pid)
        if not row:
            continue
        result = row['result']
        if result not in RESULTS:
            shown = f'"{result}"' if result and not hint_in(result) else 'nothing'
            problems.append(f'{pid}: no result (found {shown}); write PASS, FAIL or NOT_RUN')
        why = unanswered(row['how'])
        if why:
            problems.append(f'{pid}: "How it was checked" {why}')
        elif len(plain(row['how']).split()) < MIN_HOW_WORDS:
            label = {'NOT_RUN': 'why the check did not run', 'FAIL': 'what is wrong'}.get(result, 'the command and its output line, or what you opened and saw')
            problems.append(f'{pid}: "How it was checked" is too short to be checked by a reader ("{plain(row["how"])}"); give {label}')
        else:
            problems += weak_answer(pid, result, plain(row['how']))
    return problems + repeated_answers(rows)


def squeeze(text: str) -> str:
    """Only the words that carry the answer: without the ids of points and checks, quotation marks and punctuation."""
    ids = sorted(POINT_IDS + [m for p in POINTS for m in p[3]], key=len, reverse=True)
    text = re.sub('|'.join(re.escape(i) for i in ids), ' ', text.lower())
    return ' '.join(re.findall(r'[\w%]+', text))


def quotes(text: str) -> list[str]:
    return [q for q in re.findall(r'"([^"]{2,})"|\u201c([^\u201d]{2,})\u201d', text) for q in q if q]


def weak_answer(pid: str, result: str, how: str) -> list[str]:
    """An answer of enough words that still gives a reader nothing to look up."""
    hint = next(p[2] for p in POINTS if p[0] == pid)
    if squeeze(how) in squeeze(hint):  # nothing left counts too
        return [f'{pid}: "How it was checked" repeats the hint of the form; write what you ran or opened, and what it showed']
    if result != 'PASS' or re.search(r'\bcannot occur\b', how, re.IGNORECASE):
        if result == 'PASS' and not pid.startswith('state-'):
            return [f'{pid}: "cannot occur" answers only the four states; this point is measured or compared on every page']
        return []
    if pid.startswith('state-') and not quotes(how):
        return [f'{pid}: PASS needs the words or the label that were on screen, in quotation marks, or "cannot occur: " and why']
    if pid == 'real-data' and len(re.findall(r'\d[\d.,]*', re.sub(r'\b\w+\.(?:py|json|html|mjs|js|csv)\b', '', how))) + len(quotes(how)) < 3:
        return [f'{pid}: PASS needs the three values you compared with the data source, for example "1,284 = trips[0].count"']
    return []


def repeated_answers(rows: dict) -> list[str]:
    first: dict[str, str] = {}
    problems = []
    for pid in POINT_IDS:
        row = rows.get(pid)
        if not row or unanswered(row['how']) or row['result'] == 'NOT_RUN':
            continue  # several points may be NOT_RUN for one reason
        said = squeeze(plain(row['how']))
        if said in first:
            problems.append(f'{pid}: "How it was checked" is the answer of {first[said]} again; say what was checked for this point')
        else:
            first[said] = pid
    return problems


def fingerprint(data: dict) -> str:
    """The same sum as digest_of() in check_consumer_page.py."""
    lines = [str(data.get('checked_on')), str(data.get('browser'))]
    for entry in data['targets']:
        lines.append(f"target {entry.get('target')} {entry.get('url')}")
        lines += [f"{c.get('id')} {c.get('result')} {c.get('detail')}" for c in entry.get('checks', [])]
        lines += [f"{f.get('path')} {f.get('sha256')}" for f in entry.get('files', [])]
    return hashlib.sha256('\n'.join(lines).encode('utf-8')).hexdigest()


def read_results(files: list[str]) -> list[dict]:
    """The --json files of check_consumer_page.py."""
    out = []
    for name in files:
        path = Path(name)
        try:
            data = json.loads(path.read_text(encoding='utf-8-sig'))
        except (OSError, json.JSONDecodeError) as error:
            raise Refused(f'--page-results {name}: cannot be read as JSON ({error})') from error
        if not isinstance(data, dict) or data.get('tool') != 'check_consumer_page' or not isinstance(data.get('targets'), list) or not data['targets']:
            raise Refused(f'--page-results {name}: not the --json output of check_consumer_page.py')
        if not data.get('digest'):
            raise Refused(f'--page-results {name}: written by an older check_consumer_page.py; run the page check again')
        if data['digest'] != fingerprint(data):
            raise Refused(f'--page-results {name}: the results were changed after the page check wrote them; run it again')
        out.append({**data, 'name': name, 'folder': path.resolve().parent})
    return out


def address(text: str) -> tuple[str, str]:
    """(host or '', path without a leading slash, index.html filled in) of a URL or a file name."""
    parts = urlsplit(text.replace('\\', '/'))
    path = parts.path if parts.scheme in ('http', 'https') else text.replace('\\', '/').split('?', 1)[0].split('#', 1)[0]
    path = re.sub(r'^(\./|/)+', '', path)
    if not path or path.endswith('/') or '.' not in path.rsplit('/', 1)[-1]:
        path = (path.rstrip('/') + '/index.html').lstrip('/')
    return (parts.netloc.lower() if parts.scheme in ('http', 'https') else ''), path


def same_page(named: str, target: dict) -> bool:
    host, path = address(named)
    for other in (str(target.get('target')), str(target.get('url'))):
        other_host, other_path = address(other)
        if host and other_host and host != other_host:
            continue
        if path == other_path or path.endswith('/' + other_path) or other_path.endswith('/' + path):
            return True
    return False


def ids_for(measures: tuple, target: dict) -> list[str]:
    """The checks behind a point; with the narrow widths go all other widths that were measured."""
    more = [c.get('id') for c in target.get('checks', []) if str(c.get('id')).startswith('overflow-')] if 'overflow-390' in measures else []
    return list(dict.fromkeys([*measures, *more]))


def check_results(build: dict, rows: dict, results: list[dict]) -> tuple[list[str], list[str]]:
    """(problems, notes): do the page results belong to this report, and what do they say about its points?"""
    problems, notes = [], []
    targets = [(data, target) for data in results for target in data['targets']]
    page = plain(build.get('Page checked', ''))
    if results and page and not hint_in(build['Page checked']):
        named = [word.strip('().') for word in re.split(r'[\s,;]+', page) if re.search(r'[./]', word.strip('().'))] or [page]
        for data, target in targets:
            if not any(same_page(name, target) for name in named):
                problems.append(f'Build: "Page checked" is {page}, but {data["name"]} was measured on {target.get("url")}: that is evidence for another page')
        for name in named:
            if not any(same_page(name, target) for _, target in targets):
                problems.append(f'Build: no page results for {name}')
    system, day = plain(build.get('Browser and system', '')), plain(build.get('Date', ''))
    for data in results:
        browser = re.match(r'(\w+) (\d+)', data.get('browser') or '')
        if browser and system and not hint_in(build['Browser and system']) and browser.group(0).lower() not in system.lower():
            problems.append(f'Build: "Browser and system" is "{system}", {data["name"]} was measured with {data["browser"]}')
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}', day) and str(data.get('checked_on')) > day:
            problems.append(f'Build: "Date" is {day}, before {data["name"]} was written ({data.get("checked_on")})')
        used = {k: v for k, v in (data.get('options') or {}).items() if v}
        if used.get('allow_fixture_data') and rows.get('real-data', {}).get('result') == 'PASS':
            problems.append(f'real-data: the report says PASS, but the page check ran with --allow-fixture-data ({data["name"]}): the example data of the library was let through')
        strange = [origin for origin in used.get('allow_origin') or [] if (urlsplit(origin).hostname or '') not in ('localhost', '127.0.0.1', '::1')]
        if strange and rows.get('no-network', {}).get('result') == 'PASS':
            problems.append(f'no-network: the report says PASS, but the page check was told to allow {", ".join(strange)} ({data["name"]})')
        if used.get('allow_text'):
            notes.append(f'{data["name"]}: these texts were not counted as placeholders: {", ".join(used["allow_text"])}')
        changed, unknown = [], 0
        for record in {f['path']: f for t in data['targets'] for f in t.get('files', [])}.values():
            local = next((base / record['local'] for base in (Path.cwd(), data['folder']) if record.get('local') and (base / record['local']).is_file()), None)
            if local is None:
                unknown += 1
            elif sha256(local) != record['sha256']:
                changed.append(record['local'])
        if changed:
            problems.append(f'{data["name"]} is older than the page: {", ".join(changed[:4])}{" and more" if len(changed) > 4 else ""} changed after the page check; run it again')
        elif unknown:
            notes.append(f'{data["name"]}: {unknown} file(s) of the page were not found from here, so it was not checked that they are unchanged')
    for pid, _, _, measures in POINTS:
        result = rows.get(pid, {}).get('result')
        if not measures or result not in RESULTS:
            continue
        if result == 'PASS' and not results:
            problems.append(f'{pid}: PASS needs the measurement: give --page-results with the --json file of check_consumer_page.py, or write NOT_RUN and why')
            continue
        for data, target in targets:
            by_id = {c.get('id'): c for c in target.get('checks', [])}
            for check_id in ids_for(measures, target):
                measured = (by_id.get(check_id) or {}).get('result', 'NOT_RUN')
                detail = str((by_id.get(check_id) or {}).get('detail', 'this check is not in the file'))[:160]
                if measured == 'FAIL' and result != 'FAIL':
                    problems.append(f'{pid}: the report says {result}, but check_consumer_page.py measured FAIL for {check_id} ({target.get("target", "?")}: {detail})')
                elif measured != 'PASS' and result == 'PASS':
                    problems.append(f'{pid}: the report says PASS, but check_consumer_page.py did not measure {check_id} ({target.get("target", "?")}: {detail}); write NOT_RUN and why')
    return problems, notes


def check_stays(build: dict, rows: dict, stays: dict, results: list[dict]) -> tuple[list[str], list[str]]:
    """The FAIL points that are left as they are: only what comes from an item of the library, with cause and decision."""
    problems, notes = [], []
    used = item_ids(build)
    for pid, line in stays.items():
        if pid not in POINT_IDS:
            problems.append(f'"{STAYS}", line {line["line"]}: {pid} is not a point of this report')
            continue
        if rows.get(pid, {}).get('result') != 'FAIL':
            problems.append(f'{pid}: listed in "{STAYS}", but its result is {rows.get(pid, {}).get("result") or "missing"}')
            continue
        if pid in NEVER_THE_ITEM:
            problems.append(f'{pid}: this FAIL cannot come from a library item; repair it')
            continue
        if line['item'] not in used:
            problems.append(f'{pid}: "{STAYS}" names the item {line["item"]}, which is not in "Library items used"')
        for part in ('cause', 'decision'):
            why = unanswered(line[part])
            if why or len(line[part].split()) < MIN_HOW_WORDS:
                problems.append(f'{pid}: the {part} in "{STAYS}" {why or "is too short to act on"} ("{line[part]}")')
        measures = next(p[3] for p in POINTS if p[0] == pid)
        if not measures:
            continue
        if not results:
            problems.append(f'{pid}: a measured FAIL can stay only with its measurement: give --page-results')
        if pid == 'console-errors':
            continue  # an error message names no element
        for data in results:
            for target in data['targets']:
                failed = [c for c in target.get('checks', []) if c.get('id') in ids_for(measures, target) and c.get('result') == 'FAIL']
                if failed and not target.get('library_styles'):
                    notes.append(f'{pid}: the page loads no stylesheet from a library folder (a bundled page?), so it was not checked that the failing parts belong to {line["item"]}')
                    continue
                own = [i for c in failed for i in (c.get('items') or [str(c.get('detail'))]) if IN_ITEM not in i and 'Tab order:' not in i]
                if own:
                    problems.append(f'{pid}: {len(own)} measured failure(s) are not inside a library item, they are your page\'s own; repair them first: {"; ".join(own[:3])[:300]}')
    return problems, notes


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def is_same(path: Path, digest: str | None) -> bool:
    """Whether the file is the one with this SHA-256. Git may have changed its line ends in between; that is no change."""
    data = path.read_bytes()
    text = data if b'\0' in data else data.replace(b'\r\n', b'\n')
    return digest in [hashlib.sha256(d).hexdigest() for d in (data, text, text.replace(b'\n', b'\r\n'))]


def attribution_parts(notice: Path) -> list[str]:
    """What the attribution text of NOTICE.md states: where the code comes from, at which commit, and every copyright line."""
    text = notice.read_text(encoding='utf-8', errors='replace') if notice.is_file() else ''
    block = re.search(r'## Attribution text.*?```text\n(.*?)```', text, re.DOTALL)
    if not block:
        return [EXPORT_DIR]
    stated = r'https://github\.com/[\w.-]+/' + EXPORT_DIR + r'|commit [0-9a-f]{40}|Copyright (?:\([^()]*\)|[^();,.\n]|\.(?=\S))+'
    return list(dict.fromkeys(' '.join(part.split()) for part in re.findall(stated, block.group(1)))) or [EXPORT_DIR]


def attribution_file(how: str, root: Path, folders: list[Path]) -> tuple[Path | None, list[str]]:
    """The file named in the answer, outside the export, that holds most of the attribution text, and what it lacks of it."""
    parts = attribution_parts(root / 'NOTICE.md')
    best: tuple[Path | None, list[str]] = (None, parts)
    for name in re.findall(r'[\w./\\-]+', how):
        for base in folders:
            path = (base / name.strip('.')).resolve()
            try:
                if not path.is_file() or root.resolve() in path.parents:
                    continue
                text = ' '.join(path.read_text(encoding='utf-8', errors='replace').split())
            except OSError:
                continue
            lacks = [part for part in parts if part not in text]
            if len(lacks) < len(best[1]):
                best = (path, lacks)
    return best


def check_against_export(build: dict, rows: dict, folder: str, report: Path, results: list[dict]) -> list[str]:
    start = Path(folder)
    root = next((c for c in (start / EXPORT_DIR, start) if (c / 'MANIFEST.json').is_file()), None)
    if root is None:
        raise Refused(f'--export {folder}: no MANIFEST.json in it or in its {EXPORT_DIR}/ folder')
    try:
        manifest = json.loads((root / 'MANIFEST.json').read_text(encoding='utf-8'))
    except json.JSONDecodeError as error:
        raise Refused(f'--export {folder}: MANIFEST.json is not valid JSON ({error})') from error
    problems = []
    exported = [i['id'] for i in manifest.get('items', [])]
    unknown = [] if hint_in(build.get('Library items used', '')) else [i for i in item_ids(build) if i not in exported]
    if unknown:
        problems.append(f'Build: "Library items used" names {", ".join(unknown)}, not in the export (it holds {", ".join(exported)})')
    commit = plain(build.get('Library commit', ''))
    real = (manifest.get('library') or {}).get('commit')
    stated = commit.split()[0].strip('.,;()') if commit else ''
    if real and stated and not hint_in(build.get('Library commit', '')) and not (len(stated) >= 7 and real.startswith(stated)):
        problems.append(f'Build: "Library commit" is {stated}, the export was made from {real[:12]} (give at least 7 characters of it)')
    hashes = {f['path']: f['sha256'] for f in manifest.get('files', [])}
    needed = [manifest.get('notice') or 'NOTICE.md'] + [entry['file'] for entry in manifest.get('licences', [])]
    bad = []
    for rel in dict.fromkeys(needed):
        path = root / rel
        if not path.is_file():
            bad.append(f'{rel} is missing')
        elif rel in hashes and not is_same(path, hashes[rel]):
            bad.append(f'{rel} was changed')
    if bad and rows.get('licence-notices', {}).get('result') == 'PASS':
        problems.append(f'licence-notices: the report says PASS, but in {root.as_posix()}: {"; ".join(bad)}')
    elif bad:
        print(f'note: licence files of the export: {"; ".join(bad)}')
    elif rows.get('licence-notices', {}).get('result') == 'PASS':
        found, lacks = attribution_file(plain(rows['licence-notices']['how']), root, [Path.cwd(), report.resolve().parent])
        if found is None:
            problems.append('licence-notices: the report says PASS, but names no file of the project that holds the attribution text of NOTICE.md '
                            '(looked in the files the answer names, from the current folder and from the folder of the report)')
        elif lacks:
            problems.append(f'licence-notices: the report says PASS, but {found.name} does not hold the whole attribution text of this export: it lacks '
                            f'"{lacks[0]}"{f" and {len(lacks) - 1} more" if len(lacks) > 1 else ""}; paste the text from NOTICE.md again')
    # The library files the page loaded must be the ones of this export.
    for data in results:
        for target in data['targets']:
            ours = {f['path'].split(f'/{EXPORT_DIR}/', 1)[1]: f['sha256'] for f in target.get('files', []) if f'/{EXPORT_DIR}/' in f['path']}
            other = [path for path, digest in ours.items() if hashes.get(path) != digest
                     and not (path in hashes and (root / path).is_file() and sha256(root / path) == digest and is_same(root / path, hashes[path]))]
            if other:
                problems.append(f'{data["name"]}: the page loaded library files that are not the ones of this export: {", ".join(other[:3])}{" and more" if len(other) > 3 else ""}')
            elif not ours:
                print(f'note: {data["name"]}: the page loaded no file from a {EXPORT_DIR}/ folder (a bundled page?), so the results cannot be tied to this export')
    return problems


def check(path: Path, page_results: list[str], export: str | None) -> dict:
    text = path.read_text(encoding='utf-8-sig')
    build, rows, stays, problems = parse(text)
    if not rows and not build:
        problems.append('no "## Build" lines and no "## Points" table found: start from --new FILE')
    problems += check_build(build) + check_rows(rows)
    results = read_results(page_results)
    more, notes = check_results(build, rows, results)
    problems += more
    more, more_notes = check_stays(build, rows, stays, results)
    problems += more
    if export:
        problems += check_against_export(build, rows, export, path, results)
    elif rows.get('licence-notices', {}).get('result') == 'PASS':
        problems.append('licence-notices: PASS needs --export with the folder that holds the copy, or write NOT_RUN and why')
    return {'problems': problems, 'notes': notes + more_notes, 'build': build, 'rows': rows, 'stays': stays}


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):  # a Windows console of another code page must not stop the run
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(encoding='utf-8', errors='replace')
    parser = argparse.ArgumentParser(description='Check a consumer report of design-reference-library (see the module docstring).')
    parser.add_argument('report', nargs='?', help='the filled-in report (Markdown)')
    parser.add_argument('--new', metavar='FILE', help='write an empty report to FILE (an existing file is not overwritten)')
    parser.add_argument('--template', action='store_true', help='print the empty report')
    parser.add_argument('--page-results', action='append', default=[], metavar='FILE', help='--json output of check_consumer_page.py; repeat for more pages')
    parser.add_argument('--export', metavar='DIR', help=f'folder that holds {EXPORT_DIR}/MANIFEST.json')
    parser.add_argument('--json', metavar='FILE', help='also write the outcome as JSON')
    args = parser.parse_args(argv)
    if args.template:
        sys.stdout.buffer.write(template().encode('utf-8'))
        return 0
    if args.new:
        target = Path(args.new)
        if target.exists():
            print(f'ERROR: {target} exists; it is not overwritten', file=sys.stderr)
            return 2
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(template(), encoding='utf-8', newline='\n')
        print(f'wrote {target}: fill in {len(BUILD_FIELDS)} build lines and {len(POINTS)} points, then run this script on it')
        return 0
    if not args.report:
        parser.error('give the report file, or --new FILE')
    path = Path(args.report)
    if not path.is_file():
        print(f'ERROR: {path} not found', file=sys.stderr)
        return 2
    try:
        found = check(path, args.page_results, args.export)
    except Refused as error:
        print(f'ERROR: {error}', file=sys.stderr)
        return 2
    problems, build, rows, stays = found['problems'], found['build'], found['rows'], found['stays']
    counts = {r: sum(1 for pid in POINT_IDS if rows.get(pid, {}).get('result') == r) for r in RESULTS}
    undecided = [pid for pid in POINT_IDS if rows.get(pid, {}).get('result') == 'FAIL' and pid not in stays]
    if problems:
        outcome, code = 'REFUSED', 2
    elif undecided:
        outcome, code = 'COMPLETE_WITH_FAILURES', 1
    elif counts['FAIL'] or counts['NOT_RUN']:
        outcome, code = 'COMPLETE_WITH_OPEN_POINTS', OPEN
    else:
        outcome, code = 'COMPLETE', 0
    if args.json:
        Path(args.json).write_text(json.dumps({
            'tool': 'check_consumer_report', 'report': path.as_posix(), 'outcome': outcome, 'exit_code': code, 'counts': counts, 'problems': problems, 'notes': found['notes'], 'build': build,
            'points': [{'id': pid, 'result': rows.get(pid, {}).get('result'), 'how': rows.get(pid, {}).get('how'), **({'stays': stays[pid]} if pid in stays else {})} for pid in POINT_IDS],
        }, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    for problem in problems:
        print(f'PROBLEM: {problem}')
    for note in found['notes']:
        print(f'note: {note}')
    for pid in POINT_IDS:
        row = rows.get(pid)
        if row and row['result'] in ('FAIL', 'NOT_RUN') and not problems:
            print(f'{row["result"]:8} {pid}: {plain(row["how"])[:200]}')
            if pid in stays:
                print(f'         stays: item {stays[pid]["item"]}; cause: {stays[pid]["cause"][:200]}; decision: {stays[pid]["decision"][:200]}')
    summary = f'{len(POINT_IDS)} points: PASS {counts["PASS"]}, FAIL {counts["FAIL"]}, NOT_RUN {counts["NOT_RUN"]}'
    if code == 2:
        print(f'REFUSED: {path.name}: {len(problems)} problem(s); {summary}')
    elif code == 1:
        print(f'COMPLETE_WITH_FAILURES: {path.name}: {summary}. Repair {", ".join(undecided)} and check again; what comes from a library item and has no repair goes into "{STAYS}".')
    elif code == OPEN:
        print(f'COMPLETE_WITH_OPEN_POINTS: {path.name}: {summary}. This is not a pass: name every open point to the person when you hand the page over.')
    else:
        print(f'COMPLETE: {path.name}: {summary}')
    return code


if __name__ == '__main__':
    sys.exit(main())
