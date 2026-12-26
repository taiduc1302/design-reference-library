#!/usr/bin/env python3
"""Check of the print kit: the sheets on the screen and the PDF files read back (headless Chromium, no network).

Screen: example page at 1200, 390 and 320 px without overflow. PDF: page size, page count, text, table heading on every
page, no row cut in two, headings not alone at the foot, page numbers and footer, bookmarks, title, tags, embedded Inter.
Failures that must be noticed: a one-pager on two pages, a missing picture, a table wider than the page, a refused document.

Requires pypdf besides Playwright. Usage: python scripts/qa_kit_print.py     (files: .qa-output/kit-print/)
"""
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-print'
FOOTER = 'Harbourline "works" office'


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def build(name, *args):
    run = subprocess.run([sys.executable, str(ROOT / 'scripts' / 'build_document_pdf.py'), '--out', str(OUT / name), *args], capture_output=True, encoding='utf-8', errors='replace')
    return run.returncode, run.stdout + run.stderr


def bookmarks(items):
    return [t for i in items for t in (bookmarks(i) if isinstance(i, list) else [i.title])]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    results = []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    base = {'title': 'T', 'columns': [{'title': 'C', 'body': ['x']}], 'kind': 'one-pager'}
    letter = {'kind': 'report', 'size': 'Letter', 'title': 'On Letter paper', 'sections': [{'title': 'S', 'body': ['One page.']}]}
    inputs = {
        'long': {**base, 'columns': [{'title': 'C', 'body': ['Words that go on. ' * 40] * 12}]}, 'missing': {**base, 'columns': [{'title': 'C', 'body': [{'figure': {'src': 'no-such.png', 'alt': 'x'}}]}]},
        'outside': {**base, 'columns': [{'title': 'C', 'body': [{'figure': {'src': 'https://example.org/x.png', 'alt': 'x'}}]}]}, 'refused': {**base, 'colour': 'red'}, 'us': letter,
        'wide': {'kind': 'report', 'title': 'T', 'sections': [{'title': 'S', 'body': [{'table': {'columns': [f'Column number {i}' for i in range(14)], 'rows': [[f'unbreakable{i}' for i in range(14)]]}}]}]},
    }
    for name, value in inputs.items():
        (OUT / f'{name}.json').write_text(json.dumps(value), encoding='utf-8')
    jobs = {**{k: (f'{k}.pdf', '--example', k, '--footer', FOOTER) for k in ('letter', 'report', 'one-pager')}, **{k: (f'{k}.pdf', '--input', str(OUT / f'{k}.json')) for k in inputs}, 'html': ('report.html', '--example', 'report')}
    with ThreadPoolExecutor(3) as pool:
        done = dict(zip(jobs, pool.map(lambda a: build(*a), jobs.values())))

    for name in ('letter', 'report', 'one-pager', 'us', 'html'):
        check(f'{name}: made without a problem', done[name][0] == 0, done[name][1][-300:])
    for name, words in {'long': "takes 3 pages", 'missing': 'no-such.png', 'outside': 'https://example.org/x.png', 'refused': 'colour is not a field here', 'wide': 'wider than the page'}.items():
        code, said = done[name]
        check(f'{name}: noticed and the command fails', code == 1 and (words in said or (name == 'long' and re.search(r'takes \d+ pages', said))), (code, said[-200:]))

    readers = {k: PdfReader(OUT / f'{k}.pdf') for k in ('letter', 'report', 'one-pager', 'us')}
    pages = {k: [p.extract_text() for p in r.pages] for k, r in readers.items()}
    check('one page each: letter and one-pager', len(pages['letter']) == 1 and len(pages['one-pager']) == 1, {k: len(v) for k, v in pages.items()})
    sizes = {k: tuple(round(float(v)) for v in r.pages[0].mediabox[2:]) for k, r in readers.items()}
    check('page sizes', all(abs(a - b) <= 1 for a, b in zip(sizes['report'] + sizes['us'], (595, 842, 612, 792))), sizes)
    text = pages['report']; total = len(text)
    check('report: page numbers and footer on every page', total >= 3 and all(re.search(rf'{i + 1}\s*/\s*{total}(?!\d)', t) and FOOTER in t for i, t in enumerate(text)), [t[-60:] for t in text])
    rows = [sorted(int(m) for m in re.findall(r'^(\d{1,2}) \d{1,2} (?:November|December|January|February)', t, re.M)) for t in text]
    with_rows = [i for i, r in enumerate(rows) if r]
    check('report: all 58 rows, on more than one page, each once', sum(rows, []) == list(range(1, 59)) and len(with_rows) >= 2, rows)
    check('report: the table heading is repeated on its pages', all('Wind, m/s' in text[i] for i in with_rows))
    titles = [r'^(1 )?Departures on time$', r'^(2 )?North Quay$', r'^What it cost$', r'^What we propose$', r'^(3 )?Closed days one by one$']
    last = [[ln for ln in t.splitlines() if ln.strip() and FOOTER not in ln and not re.fullmatch(r'\s*\d+\s*/\s*\d+\s*', ln)][-1] for t in text]
    check('report: no heading stands alone at the foot of a page', not [ln for ln in last if any(re.match(t, ln.strip()) for t in titles)], last)
    marks = bookmarks(readers['report'].outline)
    check('report: bookmarks from the headings', any('Closed days one by one' in m for m in marks) and any('What we propose' in m for m in marks), marks)
    check('title and tags', readers['report'].metadata.title == 'Winter season 2026/27' and all('/StructTreeRoot' in r.trailer['/Root'] for r in readers.values()), readers['report'].metadata.title)
    fonts = {str(f.get_object()['/BaseFont']) for r in readers.values() for p in r.pages for f in p['/Resources']['/Font'].values()}
    check('only the embedded Inter is used', fonts and all('Inter' in f for f in fonts), fonts)
    check('letter: text can be copied', 'Dear neighbours,' in pages['letter'][0] and 'Hammering, 9:00 to 16:00' in pages['letter'][0])

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base_url = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width in (1200, 390, 320):
            page = browser.new_page(viewport={'width': width, 'height': 900})
            trouble = []
            page.on('pageerror', lambda e: trouble.append(str(e)))
            page.on('request', lambda r: trouble.append(r.url) if not r.url.startswith((base_url, 'data:')) else None)
            page.goto(f'{base_url}/components/kit/print/examples/documents.html', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'", timeout=5000)
            over = page.evaluate("""() => { const w = document.documentElement.clientWidth; const out = [...document.querySelectorAll('.kp *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > w + 0.5 || r.left < -0.5; }).map((e) => `${e.tagName} ${e.textContent.slice(0, 30)}`); return [document.documentElement.scrollWidth - w, out.slice(0, 4)]; }""")
            check(f'screen {width}: nothing outside the sheet', over == [0, []] and not trouble, (over, trouble[:3]))
            page.screenshot(path=str(OUT / f'screen-{width}.png'))
            page.close()
        page = browser.new_page()
        asked = []
        page.on('request', lambda r: asked.append(r.url) if not r.url.startswith(('file:', 'data:')) else None)
        page.goto((OUT / 'report.html').as_uri(), wait_until='load')
        check('single HTML file: asks for nothing and draws in Inter', not asked and page.evaluate("document.fonts.ready.then(() => [...document.fonts].some((f) => f.status === 'loaded'))"), asked)
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report-checks.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 24 else 0)


if __name__ == '__main__':
    main()
