#!/usr/bin/env python3
"""Check of the print kit: the sheets on the screen and the PDF files read back (headless Chromium, no network).

Screen: example page at 1200, 390 and 320 px without overflow, the styles of a table. PDF: page size, page count, text,
table heading on every page, page numbers and footer, bookmarks, title, tags, embedded Inter; every kind of block at 24
heights near the foot of a page: a heading stays with what follows it, rows, figures and notes are not cut.
Pictures and charts inside a single HTML file, and its page size when a browser prints it.
Drawings of the other kits: the bars of a schedule stand under its axis on every paper, and nothing looks other than alone.
A stylesheet of your own with a typeface, a picture and another stylesheet beside it; the page number has its typeface.
Failures that must be noticed, for a PDF and an HTML file: a one-pager on two pages, a missing picture, a table wider and
a figure taller than the page; a missing typeface, a stylesheet from the web, a refused document, an input that is no
JSON, a file that cannot be written.

Requires pypdf besides Playwright. Usage: python scripts/qa_kit_print.py     (files: .qa-output/kit-print/)
"""
import base64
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

from qa_kit_site import edges

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-print'
FOOTER = 'Harbourline "works" office'
NAMES = ['one.png', "R&D's chart.png", 'chart #3 100%.png']


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


PAPERS = [('A4', 'across'), ('Letter', 'across'), ('A3', 'upright'), ('A3', 'across'), ('Tabloid', 'upright'), ('Tabloid', 'across')]
MM = {'A4': (210, 297), 'Letter': (215.9, 279.4), 'A3': (297, 420), 'Tabloid': (279.4, 431.8)}
WORDS = 'A sentence that is long enough to show where a line of text ends on a wide sheet of paper. ' * 4

def build(name, *args):
    run = subprocess.run([sys.executable, str(ROOT / 'scripts' / 'build_document_pdf.py'), '--out', str(OUT / name), *args], capture_output=True, encoding='utf-8', errors='replace')
    return run.returncode, run.stdout + run.stderr


CHARTS = """import { renderBarChart, renderLineChart } from %s; const data = { categories: ['North Quay', 'Tidewater', 'Lighthouse'], series: [{ name: 'On time', values: [88.1, 95.9, 97.9] }] };
process.stdout.write(JSON.stringify([renderLineChart(data, { title: 'Line' }), renderBarChart(data, { title: 'Bar', orientation: 'horizontal' }), renderLineChart(data, { title: 'Area', style: 'assisted', area: true })]));"""
# What only the chart kit's stylesheets give: a line that is not a filled shape, a row of a bar chart, the typeface of the third chart.
STYLED = """(() => { const s = (q) => getComputedStyle(document.querySelector(q)); return [s('.cty-line__city').fill, s('.cty-bc__row').display, [...document.fonts].some((f) => f.family.includes('Instrument Sans') && f.status === 'loaded')]; })()"""
PIXEL = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
LONG = 'The pier needs 40 new boards before spring, and the berth beside it a new fender before the next winter season'


def charts():
    """Three charts of the chart kit as markup: SVG, boxes, and one with a typeface of its own."""
    run = subprocess.run(['node', '--input-type=module', '-e', CHARTS % json.dumps((ROOT / 'components/kit/charts/index.mjs').as_uri())], capture_output=True, encoding='utf-8', check=True)
    return json.loads(run.stdout)


DRAWN = """import { renderSchedule } from %s; import { renderDiagram } from %s; import { renderMap } from %s; process.stdout.write(JSON.stringify([
renderSchedule({ title: 'Berth', tasks: [{ id: 'a', name: 'Set-up', start: '2027-03-01', days: 5 }, { name: 'Dredging', after: 'a', days: 8 }] }), renderDiagram('flowchart LR\\n a[Ask] --> b[Answer]'),
renderMap({ title: 'Quays', features: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'North Quay' }, geometry: { type: 'Point', coordinates: [-30, 45] } }] } })]));"""


def other_kits():
    """A schedule, a diagram and a map as strings."""
    run = subprocess.run(['node', '--input-type=module', '-e', DRAWN % tuple(json.dumps((ROOT / f'components/kit/{k}/index.mjs').as_uri()) for k in ('schedule', 'diagram', 'map'))], capture_output=True, encoding='utf-8', check=True)
    return json.loads(run.stdout)


# The sheet of the open page on another paper; then where the axis and the rows of a schedule begin and end, in px.
ON_PAPER = "([size, across]) => { const sheet = document.querySelector('.kp'); sheet.dataset.size = size; sheet.toggleAttribute('data-landscape', across); }"
ROWS = "['.ks-back', '.ks-track'].map((q) => [...new Set([...document.querySelectorAll(`.ks ${q}`)].map((e) => { const r = e.getBoundingClientRect(); return `${r.left.toFixed(1)} to ${r.right.toFixed(1)}`; }))])"
# What looks other in the sheet than in a box beside it that is as wide and has the same letters. Every element of a drawing is asked, but not the drawing itself.
OTHER = """() => { const kits = '.kc, .ks, .kw, .kx'; const about = ['marginTop', 'marginBottom', 'paddingLeft', 'maxWidth', 'fontSize', 'fontWeight', 'lineHeight', 'color', 'textDecorationLine', 'textWrap', 'boxSizing']; const out = [];
  document.querySelectorAll('details').forEach((d) => { d.open = true; });
  for (const kit of [...document.querySelectorAll(kits)].filter((e) => !e.parentElement.closest(kits))) {
    const parts = [...kit.querySelectorAll('*')]; const place = document.createComment(''); const beside = document.createElement('div'); const around = getComputedStyle(kit.parentElement);
    const look = (e) => { const s = getComputedStyle(e); const [r, o] = [e.getBoundingClientRect(), kit.getBoundingClientRect()]; return r.width || r.height ? [...about.map((k) => `${k} ${s[k]}`), r.left - o.left, r.top - o.top, r.width, r.height] : []; };
    const was = parts.map(look); Object.assign(beside.style, { width: `${kit.getBoundingClientRect().width}px`, font: around.font, color: around.color, overflowWrap: around.overflowWrap }); kit.replaceWith(place); document.body.append(beside); beside.append(kit);
    parts.forEach((e, i) => { const now = look(e); const changed = was[i].filter((v, k) => (typeof v === 'number' ? Math.abs(v - now[k]) > 0.3 : v !== now[k])); if (changed.length) out.push([`${kit.classList[0]} ${e.tagName.toLowerCase()}.${e.getAttribute('class') ?? ''}`, changed]); });
    place.replaceWith(kit); beside.remove();
  }
  return out; }"""


def near_the_foot():
    """A report whose sections each start on a new page, with a block pushed 1 mm further towards its foot each time. b: first, e: last word."""
    def blocks(n):
        line = 'words that fill a line of the page ' * 9
        yield {'table': {'caption': f'c{n}', 'columns': ['A', 'B'], 'rows': [[f'b{n}', 'x'], ['r', 'x'], ['r', 'x']]}}
        yield {'table': {'columns': ['A', 'B'], 'rows': [[f'b{n}', line + f'e{n}'], ['r', 'x']]}}
        yield {'table': {'caption': f'c{n}', 'columns': ['A', 'B'], 'rows': [[f'b{n}', line + f'e{n}'], ['r', 'x']]}}
        yield {'figure': {'html': f'<div style="height:35mm">b{n}</div>', 'caption': f'e{n}'}}
        yield {'note': f'b{n} {line} e{n}'}
        yield f'b{n} {line * 2}'
    sections = []
    for kind in range(6):
        for step in range(24):
            n = kind * 100 + step
            sections.append({'title': f'S{n}', 'newPage': True, 'body': [{'html': f'<div style="height:{(213 if kind in (0, 5) else 193) + 2 * step}mm"></div>'}, {'heading': f'h{n}'}, list(blocks(n))[kind]]})
    return {'kind': 'report', 'title': 'Near the foot', 'sections': sections}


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
        'tall': {'kind': 'report', 'title': 'T', 'sections': [{'title': 'S', 'body': [{'figure': {'html': '<div style="height:300mm">x</div>', 'caption': 'Too tall'}}]}]},
        'foot': near_the_foot(),
        'phone': {'kind': 'report', 'title': f'**{LONG}**', 'sections': [{'title': LONG, 'body': [{'figure': {'src': 'pics/phone.svg', 'alt': 'A phone', 'caption': 'Under the phone'}}]}]},
        'names': {'kind': 'report', 'title': 'T', 'sections': [{'title': 'S', 'body': [{'figure': {'src': f'pics/{n}', 'alt': n}} for n in NAMES] + [{'figure': {'html': '<img alt="a > b" src="pics/one.png"><svg viewBox="0 0 9 9"><image href=\'pics/one.png\' width="9" height="9"/></svg>'}}]}]},
        'charts': {'kind': 'report', 'title': 'T', 'sections': [{'title': 'S', 'body': [{'figure': {'html': c}} for c in charts()]}]},
        'drawn': {'kind': 'report', 'title': 'T', 'sections': [{'title': 'S', 'body': [{'figure': {'html': c}} for c in other_kits()]}]},
        'own': {'kind': 'report', 'title': 'A look of its own', 'sections': [{'title': 'S', 'body': ['Handgloves and 0123456789.', {'html': '<ul class="mine"><li>One</li><li>Two</li></ul>'}]}]},
        **{f'{size}-{way}'.lower(): {'kind': 'report', 'size': size, 'landscape': way == 'across', 'title': 'Photos and a wide table', 'sections': [
            {'title': 'Pictures', 'body': [WORDS, {'photos': {'columns': 3, 'items': [{'src': 'pics/phone.svg', 'alt': 'A phone', 'caption': f'Photo {i + 1}. What it shows, in words that take two lines under it'} for i in range(5)]}}, 'After the photos.']},
            {'title': 'Alone', 'body': [{'photos': {'columns': 1, 'items': [{'src': 'pics/one.png', 'alt': 'One'}]}}]},
            {'title': 'Table', 'body': [{'table': {'columns': [f'Column {i}' for i in range(9)], 'rows': [[f'Value {i}.{j}' for i in range(9)] for j in range(6)]}}]}]} for size, way in PAPERS},
        'wide': {'kind': 'report', 'title': 'T', 'sections': [{'title': 'S', 'body': [{'table': {'columns': [f'Column number {i}' for i in range(14)], 'rows': [[f'unbreakable{i}' for i in range(14)]]}}]}]},
    }
    (OUT / 'pics').mkdir(exist_ok=True)
    (OUT / 'folder.pdf').mkdir(exist_ok=True)
    for name in NAMES:
        (OUT / 'pics' / name).write_bytes(PIXEL)
    (OUT / 'pics' / 'phone.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="2340"><rect width="1080" height="2340" fill="#1D4ED8"/></svg>', encoding='utf-8')
    (OUT / 'own.css').write_text(':root { --look-accent: #0B6B53; --look-font: Georgia, serif; } /* </style> */', encoding='utf-8')
    (OUT / 'own' / 'parts').mkdir(parents=True, exist_ok=True)
    (OUT / 'own' / 'face.woff2').write_bytes((ROOT / 'components/fidelity/fonts/cormorant-garamond-latin-700.woff2').read_bytes())
    for name, css in {'look.css': '@import url("parts/face.css") all; @import \'./parts/colour.css\';\n:root { --look-font: "Own Face", serif; }', 'parts/colour.css': '@import "../look.css"; :root { --look-accent: #0B6B53; }',
                      'parts/face.css': '/* url(nothing.png) */ @font-face { font-family: "Own Face"; font-weight: 100 900; src: url(../face.woff2?v=1) format("woff2"); }\n.kp h1 { background: url("leaf.svg") no-repeat; } .kp h2 { background: url(pics/one.png); }',
                      'gone.css': '@font-face { font-family: "Own Face"; src: url(gone.woff2); } :root { --look-font: "Own Face", serif; }', 'broken.css': '@font-face { font-family: "Own Face"; src: url(parts/broken.woff2); } :root { --look-font: "Own Face", serif; }',
                      'web.css': '@import "https://example.org/look.css";', 'parts/broken.woff2': 'not a typeface', 'parts/leaf.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#0B6B53"/></svg>'}.items():
        (OUT / 'own' / name).write_text(css, encoding='utf-8')
    (OUT / 'comma.json').write_text('{"kind": "letter",}', encoding='utf-8')
    for name, value in inputs.items():
        (OUT / f'{name}.json').write_text(json.dumps(value), encoding='utf-8')
    jobs = {**{k: (f'{k}.pdf', '--example', k, '--footer', FOOTER) for k in ('letter', 'report', 'one-pager')}, **{k: (f'{k}.pdf', '--input', str(OUT / f'{k}.json')) for k in inputs}, 'html': ('report.html', '--example', 'report'),
            **{f'{k} as HTML': (f'{k}.html', '--input', str(OUT / f'{k}.json')) for k in ('long', 'missing', 'outside', 'wide', 'tall', 'names', 'charts', 'drawn')}, 'own colours': ('own.html', '--input', str(OUT / 'drawn.json'), '--css', str(OUT / 'own.css')), 'no css': ('x.pdf', '--example', 'letter', '--css', str(OUT / 'no-such.css')),
            **{name: (file, '--input', str(OUT / 'own.json'), '--css', str(OUT / css)) for name, file, css in (('own typeface', 'own-face.pdf', 'own/look.css'), ('own typeface as HTML', 'own-face.html', 'own/look.css'), ('typeface of the system', 'own-system.pdf', 'own.css'),
               ('typeface missing', 'x1.pdf', 'own/gone.css'), ('typeface missing as HTML', 'x1.html', 'own/gone.css'), ('typeface broken', 'x2.pdf', 'own/broken.css'), ('stylesheet from the web', 'x3.pdf', 'own/web.css'))},
            'comma': ('x.pdf', '--input', str(OUT / 'comma.json')), 'no input': ('x.pdf', '--input', str(OUT / 'no-such.json')), 'locked': ('folder.pdf', '--example', 'letter')}
    with ThreadPoolExecutor(3) as pool:
        done = dict(zip(jobs, pool.map(lambda a: build(*a), jobs.values())))

    for name in (*(f'{size}-{way}'.lower() for size, way in PAPERS), 'letter', 'report', 'one-pager', 'us', 'html', 'foot', 'phone', 'names', 'charts', 'names as HTML', 'charts as HTML', 'drawn', 'drawn as HTML', 'own colours', 'own', 'own typeface', 'own typeface as HTML', 'typeface of the system'):
        check(f'{name}: made without a problem', done[name][0] == 0, done[name][1][-300:])
    noticed = {'long': r'takes \d+ pages', 'missing': r'local: no-such\.png', 'outside': r'https://example\.org/x\.png', 'wide': 'wider than the page', 'tall': 'taller than the page.*Too tall'}
    for name, words in {**noticed, **{f'{k} as HTML': v for k, v in noticed.items()}, 'refused': 'colour is not a field here', 'comma': r'comma\.json is not JSON', 'no input': r'no-such\.json cannot be read', 'no css': r'no-such\.css cannot be read', 'typeface missing': r'typeface not found or not local: gone\.woff2 in gone\.css', 'typeface missing as HTML': r'typeface not found or not local: gone\.woff2 in gone\.css',
                        'typeface broken': 'typeface that the browser cannot read: "?Own Face', 'stylesheet from the web': r'stylesheet not found or not local: https://example\.org/look\.css', 'locked': r'folder\.pdf cannot be written'}.items():
        code, said = done[name]
        check(f'{name}: noticed and the command fails', code == 1 and re.search(words, said) and 'Traceback' not in said and said.count('PROBLEM') <= 5, (code, said[-200:]))

    readers = {k: PdfReader(OUT / f'{k}.pdf') for k in ('letter', 'report', 'one-pager', 'us')}
    pages = {k: [p.extract_text() for p in r.pages] for k, r in readers.items()}
    check('one page each: letter and one-pager', len(pages['letter']) == 1 and len(pages['one-pager']) == 1, {k: len(v) for k, v in pages.items()})
    sizes = {k: tuple(round(float(v)) for v in r.pages[0].mediabox[2:]) for k, r in readers.items()}
    lie = {(s, w): [round(float(v)) for v in PdfReader(OUT / f'{s}-{w}.pdf'.lower()).pages[0].mediabox[2:]] for s, w in PAPERS}; want = {'A4': (595, 842), 'Letter': (612, 792), 'A3': (842, 1191), 'Tabloid': (792, 1224)}
    check('page sizes: every paper upright and across', all(abs(a - b) <= 1 for (s, w), got in lie.items() for a, b in zip(got, want[s][::-1 if w == 'across' else 1])), lie)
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
    check('report: the total row, and the address of the letter', re.search(r'All quays 9,559 94\.2\s%\s\+1\.8', text[0]) and 'Quay Street 1 to 48' in pages['letter'][0], text[0][-300:])
    where = {}
    for i, sheet in enumerate(PdfReader(OUT / 'foot.pdf').pages):
        for word in re.findall(r'\b[hcbe]\d+\b', sheet.extract_text()):
            where.setdefault(word, i)
    apart = [n for n in range(600) if f'h{n}' in where and len({where[k] for k in (f'h{n}', f'c{n}', f'b{n}', f'e{n}') if k in where}) > 1]
    check('near the foot: a heading stays with its table, figure, note or text; rows, figures and notes are not cut', len(where) >= 6 * 24 * 2 + 5 * 24 and not apart, (len(where), apart))
    phone = PdfReader(OUT / 'phone.pdf')
    check('a tall picture is made smaller: one page with its heading and caption', len(phone.pages) == 1 and 'Under the phone' in phone.pages[0].extract_text(), len(phone.pages))
    check('a heading of two lines keeps its spaces in the bookmarks, the title of the file has no marks', bookmarks(phone.outline) == [LONG, LONG] and phone.metadata.title == LONG, (bookmarks(phone.outline), phone.metadata.title))
    single = (OUT / 'names.html').read_text(encoding='utf-8')
    check('single HTML file: pictures of every name and way are inside', single.count('data:image/png') == len(NAMES) + 2 and 'pics/' not in re.sub(r'alt="[^"]*"', '', single), re.findall(r'.{30}pics/.{20}', single)[:3])
    marks = bookmarks(readers['report'].outline)
    check('report: bookmarks from the headings', any('Closed days one by one' in m for m in marks) and any('What we propose' in m for m in marks), marks)
    check('title and tags', readers['report'].metadata.title == 'Winter season 2026/27' and all('/StructTreeRoot' in r.trailer['/Root'] for r in readers.values()), readers['report'].metadata.title)
    fonts = {str(f.get_object()['/BaseFont']) for r in readers.values() for p in r.pages for f in p['/Resources']['/Font'].values()}
    check('only the embedded Inter is used', fonts and all('Inter' in f for f in fonts), fonts)
    faces = {k: {str(f.get_object()['/BaseFont']).split('+')[-1].split('-')[0].split(',')[0] for p in PdfReader(OUT / f'{k}.pdf').pages for f in p['/Resources']['/Font'].values()} for k in ('own-face', 'own-system')}
    check('--css: a typeface from a file beside the stylesheet, and one typeface for the text and the page number', faces['own-face'] == {'CormorantGaramond'} and len(faces['own-system']) == 1, faces)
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
            page.wait_for_function("document.documentElement.dataset.ready === '1'", timeout=30000)
            over = page.evaluate("""() => { const w = document.documentElement.clientWidth; const out = [...document.querySelectorAll('.kp *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > w + 0.5 || r.left < -0.5; }).map((e) => `${e.tagName} ${e.textContent.slice(0, 30)}`); return [document.documentElement.scrollWidth - w, out.slice(0, 4)]; }""")
            check(f'screen {width}: nothing outside the sheet', over == [0, []] and not trouble, (over, trouble[:3]))
            if width == 1200:
                look = page.evaluate("""() => { const s = (q) => getComputedStyle(document.querySelector(`.kp--report ${q}`)); const total = s('.kp-total td'); const head = s('thead th.kp-right'); return [s('td.kp-right').textAlign, head.textAlign, head.fontWeight, head.verticalAlign, total.fontWeight, total.borderBottomStyle, s('thead th').textAlign]; }""")
                even = page.evaluate("['.kp--one-pager .kp-columns p', '.kp-table td:not(.kp-right)', '.kp-table td.kp-right'].map((q) => getComputedStyle(document.querySelector(q)).fontVariantNumeric)")
                check('figures under each other share one width, and a hyphen in a sentence keeps its own', even == ['normal', 'normal', 'tabular-nums'], even)
                check('table: figures at the right, the heading and the total stand out', look == ['right', 'right', '600', 'bottom', '650', 'none', 'left'], look)
            page.screenshot(path=str(OUT / f'screen-{width}.png'))
            page.close()
        page = browser.new_page()
        asked = []
        page.on('request', lambda r: asked.append(r.url) if not r.url.startswith(('file:', 'data:')) else None)
        page.goto((OUT / 'report.html').as_uri(), wait_until='load')
        check('single HTML file: asks for nothing and draws in Inter', not asked and page.evaluate("document.fonts.ready.then(() => [...document.fonts].some((f) => f.status === 'loaded'))"), asked)
        size = page.pdf(prefer_css_page_size=True)
        (OUT / 'printed.pdf').write_bytes(size)
        check('single HTML file: printed on its own paper size', [round(float(v)) for v in PdfReader(OUT / 'printed.pdf').pages[0].mediabox[2:]] in ([595, 842], [596, 842]), PdfReader(OUT / 'printed.pdf').pages[0].mediabox)
        page.emulate_media(media='print')
        check('a section on a new page starts at the top of it', page.evaluate("getComputedStyle(document.querySelector('.kp-newpage > h2')).marginTop") == '0px')
        page.emulate_media(media='null')
        page.goto((OUT / 'charts.html').as_uri(), wait_until='load')
        page.evaluate('document.fonts.ready')
        drawn = page.evaluate(STYLED) + page.evaluate("[[...document.querySelectorAll('.kc')].every((e) => e.getBoundingClientRect().height > 80)]")
        check('charts of the chart kit are drawn with their styles', drawn == ['none', 'flex', True, True], drawn)
        page.screenshot(path=str(OUT / 'charts.png'), full_page=True)
        page.goto((OUT / 'drawn.html').as_uri(), wait_until='load')
        looks = page.evaluate("""[...document.querySelectorAll('.ks-bar')].map((e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 8 && getComputedStyle(e).backgroundColor; }).concat([getComputedStyle(document.querySelector('.ks .ks-title')).marginTop, getComputedStyle(document.querySelectorAll('.ks .ks-row')[1]).marginTop,
          getComputedStyle(document.querySelector('.kw-line path')).fill, getComputedStyle(document.querySelector('.kx')).display !== 'inline' && document.querySelector('.kx-draw').getBoundingClientRect().height > 80])""")
        check('a schedule, a diagram and a map are drawn with their styles', looks == ['rgb(199, 215, 242)'] * 2 + ['0px', '0px', 'none', True], looks)
        page.screenshot(path=str(OUT / 'drawn.png'), full_page=True)
        page.emulate_media(media='print')
        rows, other = {}, []
        for size, way in (('A4', 'upright'), ('Letter', 'upright'), *PAPERS):
            page.evaluate(ON_PAPER, [size, way == 'across'])
            page.set_viewport_size({'width': round((MM[size][way == 'across'] - 36) / 25.4 * 96), 'height': 900})
            rows[f'{size} {way}'] = page.evaluate(ROWS)
            other += [(size, way, *o) for o in page.evaluate(OTHER)]
        check('a schedule on every paper: the rows of its bars are as wide as its axis', all(len(axis) == 1 and axis == tracks for axis, tracks in rows.values()), rows)
        page.goto((OUT / 'charts.html').as_uri(), wait_until='load')
        page.evaluate('document.fonts.ready')
        other += [('charts', *o) for o in page.evaluate(OTHER)]
        check('charts, a schedule, a diagram and a map look in the sheet as they do alone', not other, (len(other), other[:4]))
        page.emulate_media(media='null')
        page.set_viewport_size({'width': 390, 'height': 900})
        shades = {}
        for name, box in (('wide', '.kp-scroll'), ('charts', '.kp-figure')):
            page.goto((OUT / f'{name}.html').as_uri(), wait_until='load')
            shades[name] = edges(page, box)
        check('390 px: a table and a chart show at the edge that they go on, and that they end', all(s[1] > 15 and s[3] < 3 and s[2] > 15 and s[0] < 3 for s in shades.values()), shades)
        page.goto((OUT / 'own.html').as_uri(), wait_until='load')
        own = page.evaluate("[getComputedStyle(document.querySelector('.kp')).fontFamily, getComputedStyle(document.querySelector('.kp')).getPropertyValue('--kp-accent'), getComputedStyle(document.querySelector('.ks-bar')).borderTopColor]")
        check('--css: the page and the kits in it take the colours and the typeface', own == ['Georgia, serif', '#0B6B53', 'rgb(11, 107, 83)'], own)
        page.goto((OUT / 'own-face.html').as_uri(), wait_until='load')
        face = page.evaluate("document.fonts.ready.then(() => [[...document.fonts].some((f) => f.family.includes('Own Face') && f.status === 'loaded'), ...['h1', 'h2'].map((q) => getComputedStyle(document.querySelector(q)).backgroundImage.slice(0, 21)), getComputedStyle(document.querySelector('.kp')).getPropertyValue('--kp-accent')])")
        check('--css: what the stylesheet names is inside the HTML file, typeface, picture and stylesheets', face == [True, 'url("data:image/svg+x', 'url("data:image/png;b', '#0B6B53'], face)
        gap = page.evaluate("getComputedStyle(document.querySelectorAll('.mine li')[1]).marginTop")
        check('a list with a class of its own keeps the space between its entries', gap.startswith('3.77'), gap)
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report-checks.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 76 else 0)


if __name__ == '__main__':
    main()
