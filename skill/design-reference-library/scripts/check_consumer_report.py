#!/usr/bin/env python3
"""Refuse a consumer report that leaves a point out, unanswered or contradicted by a measurement.

    python check_consumer_report.py --new design-report.md      write an empty report to fill in
    python check_consumer_report.py design-report.md             check a filled-in report
    python check_consumer_report.py design-report.md --page-results page-check.json --export vendor

After an agent built a page from design-reference-library it fills in the report: one row per point with
PASS, FAIL or NOT_RUN and how that was checked. This script does not look at the page. It checks that
  - every heading line of "Build" is filled in and every point has exactly one row,
  - each result is PASS, FAIL or NOT_RUN, and "how it was checked" says something (a command and its
    output line, what was opened and seen, or why the check could not run),
  - with --page-results FILE (the --json output of check_consumer_page.py, repeatable): no point says PASS
    where that script measured FAIL,
  - with --export DIR (the folder that holds design-reference-library/MANIFEST.json): the items named in
    the report are in the export, and "licence-notices" does not say PASS while NOTICE.md or a licence
    file listed in the manifest is missing or changed.

Exit code: 0 the report is complete and no point is FAIL; 1 complete, but at least one point is FAIL (the
work is not finished); 2 refused (the report is incomplete or contradicted), or a usage error.
Python 3.9+, standard library only, no network.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

RESULTS = ('PASS', 'FAIL', 'NOT_RUN')
EXPORT_DIR = 'design-reference-library'

# id, what must be true, a hint for "how", ids of check_consumer_page.py checks that measure it (prefix match).
POINTS = [
    ('state-loading', 'Loading: the reader sees that data is on its way, and the layout does not jump when it arrives.',
     'delay the data (or read the code path) and say what was on screen', ()),
    ('state-empty', 'Empty: no rows or a missing value is shown as such, not as 0, a blank box or a broken chart.',
     'feed an empty list and a missing value; say what was on screen', ()),
    ('state-error', 'Error: wrong or failed data gives a readable message; the rest of the page still works.',
     'feed a wrong field or make the request fail; say what was on screen', ()),
    ('state-long-text', 'Long text: the longest real label, name and number wrap or shorten without covering anything.',
     'name the longest real values you used and the widths you looked at', ()),
    ('keyboard-focus', 'Keyboard: Tab reaches every control in a sensible order, and the focused control is visibly marked.',
     'check_consumer_page.py: keyboard-reach, focus-order, focus-visible', ('keyboard-reach', 'focus-order', 'focus-visible')),
    ('narrow-width', 'No horizontal overflow at 390 px (and 320 px), and nothing is cut off there.',
     'check_consumer_page.py: viewport-meta, overflow-390, overflow-320', ('viewport-meta', 'overflow-')),
    ('contrast', 'Text contrast on its real background is at least 4.5:1 (3:1 for large text), chart labels included.',
     'check_consumer_page.py: contrast (HTML text only); look at chart labels yourself', ('contrast',)),
    ('real-data', "The page shows the project's real data: no placeholder text, no library fixture data, no undefined or NaN.",
     'check_consumer_page.py: placeholders; then compare three values with the data source', ('placeholders',)),
    ('licence-notices', 'NOTICE.md and the licence files of the export are kept with the code, and the attribution text is in the project.',
     'name where the attribution text is; run this script with --export', ()),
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
NOT_DONE = 'Not done, and why'
NOT_DONE_HINT = 'what is left for a person: for example a screen reader, another browser, a touch device; or "nothing"'
# The hints of the empty report, in angle brackets. Only these count as unanswered: a tag such as <svg> in an answer is fine.
HINTS = [f'<{h}>' for h in [RESULT_HINT, NOT_DONE_HINT] + [hint for _, hint in BUILD_FIELDS] + [p[2] for p in POINTS]]
MIN_HOW_WORDS = 4


class Refused(Exception):
    pass


def template() -> str:
    lines = [
        '# Consumer report: built from design-reference-library',
        '',
        'Fill in every line. Result is exactly one of `PASS`, `FAIL`, `NOT_RUN`. "How it was checked" names the command and its output',
        'line, or what you opened and what you saw; for `NOT_RUN` it says why, and for `FAIL` what is wrong. A point that cannot occur on',
        'this page (no asynchronous data, no chart) is `PASS` with the reason you know that. Never write `PASS` for a check that did not run.',
        'Check the finished file: `python check_consumer_report.py <this file>` (exit 0: complete, 1: a point is FAIL, 2: refused).',
        '',
        '## Build',
        '',
    ]
    lines += [f'- {name}: <{hint}>' for name, hint in BUILD_FIELDS]
    lines += ['', '## Points', '', '| Point | What must be true | Result | How it was checked |', '|---|---|---|---|']
    lines += [f'| `{pid}` | {text} | <{RESULT_HINT}> | <{hint}> |' for pid, text, hint, _ in POINTS]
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


def parse(text: str) -> tuple[dict, dict, list[str]]:
    """(build fields, rows by point id, problems found while reading)."""
    problems: list[str] = []
    build: dict[str, str] = {}
    rows: dict[str, dict] = {}
    section = None
    known_fields = {name.lower(): name for name, _ in BUILD_FIELDS}
    for number, raw in enumerate(text.replace('\r\n', '\n').split('\n'), 1):
        line = raw.strip()
        heading = re.match(r'#{1,6}\s+(.*)', line)
        if heading:
            title = heading.group(1).strip().lower()
            section = 'build' if title == 'build' else 'points' if title == 'points' else 'not-done' if title.startswith('not done') else 'other'
            if section == 'not-done':
                build.setdefault(NOT_DONE, '')
            continue
        if section == 'not-done':
            build[NOT_DONE] = (build[NOT_DONE] + ' ' + line).strip()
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
    return build, rows, problems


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
    return problems


def measured_failures(files: list[str]) -> tuple[dict, list[str]]:
    """{check id: [detail, ...]} of every FAIL in the given check_consumer_page.py results."""
    failed: dict[str, list[str]] = {}
    seen: list[str] = []
    for name in files:
        path = Path(name)
        try:
            data = json.loads(path.read_text(encoding='utf-8-sig'))
        except (OSError, json.JSONDecodeError) as error:
            raise Refused(f'--page-results {name}: cannot be read as JSON ({error})') from error
        if not isinstance(data, dict) or data.get('tool') != 'check_consumer_page' or not isinstance(data.get('targets'), list):
            raise Refused(f'--page-results {name}: not the --json output of check_consumer_page.py')
        for target in data['targets']:
            for check in target.get('checks', []):
                seen.append(check['id'])
                if check.get('result') == 'FAIL':
                    failed.setdefault(check['id'], []).append(f'{target.get("target", "?")}: {str(check.get("detail", ""))[:160]}')
    return failed, seen


def check_against_page(rows: dict, files: list[str]) -> list[str]:
    failed, _ = measured_failures(files)
    problems = []
    for pid, _, _, measures in POINTS:
        if not measures or rows.get(pid, {}).get('result') != 'PASS':
            continue
        for check_id, details in failed.items():
            if any(check_id == m or (m.endswith('-') and check_id.startswith(m)) for m in measures):
                problems.append(f'{pid}: the report says PASS, but check_consumer_page.py measured FAIL for {check_id} ({details[0]})')
    return problems


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_against_export(build: dict, rows: dict, folder: str) -> list[str]:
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
        elif rel in hashes and sha256(path) != hashes[rel]:
            bad.append(f'{rel} was changed')
    if bad and rows.get('licence-notices', {}).get('result') == 'PASS':
        problems.append(f'licence-notices: the report says PASS, but in {root.as_posix()}: {"; ".join(bad)}')
    elif bad:
        print(f'note: licence files of the export: {"; ".join(bad)}')
    return problems


def check(text: str, page_results: list[str], export: str | None) -> tuple[list[str], dict, dict]:
    build, rows, problems = parse(text)
    if not rows and not build:
        problems.append('no "## Build" lines and no "## Points" table found: start from --new FILE')
    problems += check_build(build) + check_rows(rows)
    if page_results:
        problems += check_against_page(rows, page_results)
    if export:
        problems += check_against_export(build, rows, export)
    return problems, build, rows


def main(argv: list[str] | None = None) -> int:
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
        problems, build, rows = check(path.read_text(encoding='utf-8-sig'), args.page_results, args.export)
    except Refused as error:
        print(f'ERROR: {error}', file=sys.stderr)
        return 2
    counts = {r: sum(1 for pid in POINT_IDS if rows.get(pid, {}).get('result') == r) for r in RESULTS}
    outcome = 'REFUSED' if problems else 'COMPLETE_WITH_FAILURES' if counts['FAIL'] else 'COMPLETE'
    if args.json:
        Path(args.json).write_text(json.dumps({
            'tool': 'check_consumer_report', 'report': path.as_posix(), 'outcome': outcome, 'counts': counts, 'problems': problems, 'build': build,
            'points': [{'id': pid, 'result': rows.get(pid, {}).get('result'), 'how': rows.get(pid, {}).get('how')} for pid in POINT_IDS],
        }, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    for problem in problems:
        print(f'PROBLEM: {problem}')
    for pid in POINT_IDS:
        row = rows.get(pid)
        if row and row['result'] in ('FAIL', 'NOT_RUN') and not problems:
            print(f'{row["result"]:8} {pid}: {plain(row["how"])[:200]}')
    summary = f'{len(POINT_IDS)} points: PASS {counts["PASS"]}, FAIL {counts["FAIL"]}, NOT_RUN {counts["NOT_RUN"]}'
    if problems:
        print(f'REFUSED: {path.name}: {len(problems)} problem(s); {summary}')
        return 2
    if counts['FAIL']:
        print(f'COMPLETE_WITH_FAILURES: {path.name}: {summary}. Repair the FAIL points, check again and update the report.')
        return 1
    print(f'COMPLETE: {path.name}: {summary}' + ('. NOT_RUN is not a pass: say so when you hand the page over.' if counts['NOT_RUN'] else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
