#!/usr/bin/env python3
"""Check of the deck kit: the player by keyboard, pointer and touch, the single HTML file and the PDF (headless Chromium, no network).

Every slide fits its canvas and looks the same at every size, a slide that does not fit is noticed, keys, overview, notes,
address, a real swipe and a tap, full screen, reading mode at 390 and 320 px, contrast in both themes, print, no script.
A deck in a column of a larger page: its height, where the focus goes, a new input. Pictures and charts in the builder's file.

Requires pypdf besides Playwright. Usage: python scripts/qa_kit_deck.py     (files: .qa-output/kit-deck/)
"""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

import numpy as np
from playwright.sync_api import TimeoutError as Late, sync_playwright
from pypdf import PdfReader

from qa_kit_print import LONG, PIXEL, STYLED, bookmarks, charts

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-deck'
PAGE = 'components/kit/deck/examples/deck.html'
CONTRAST = """() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const lum = (p) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); };
  const back = (e) => { for (let n = e; n; n = n.parentElement) { const p = rgb(getComputedStyle(n).backgroundColor); if (p[3] === 255) return p; } return [255, 255, 255, 255]; };
  const out = []; let seen = 0;
  for (const e of document.querySelectorAll('.kk *')) { if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !e.checkVisibility()) continue; seen += 1; const s = getComputedStyle(e);
    const [a, b] = [lum(rgb(e.tagName === 'text' ? s.fill : s.color)), lum(back(e))].sort((x, y) => y - x); const r = (a + 0.05) / (b + 0.05); if (r < 4.5) out.push(`${e.className.baseVal ?? e.className ?? e.tagName} "${e.textContent.trim().slice(0, 20)}" ${r.toFixed(2)}`); }
  return [seen, [...new Set(out)].slice(0, 5)]; }"""
FRAMES = 'new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); })'
FADED = "getComputedStyle(document.querySelector('.kk-bar')).opacity"
WIDE = """() => { const w = document.documentElement.clientWidth; return [document.documentElement.scrollWidth - w, [...document.querySelectorAll('.kk *')].filter((e) => e.checkVisibility() && !(e.closest('svg') && e.tagName !== 'svg')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > w + 0.5 || r.left < -0.5); }).map((e) => `${e.tagName}.${e.className}`).slice(0, 4)]; }"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def build(name, *args):
    run = subprocess.run([sys.executable, str(ROOT / 'scripts' / 'build_deck.py'), '--out', str(OUT / name), *args], capture_output=True, encoding='utf-8', errors='replace')
    return run.returncode, run.stdout + run.stderr


def comes(page, state):
    """Whether a state is reached within 15 seconds."""
    try:
        page.wait_for_function(state, timeout=15000)
    except Late:
        return False
    return True


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    results, skipped = [], []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    def not_run(name, why):  # only Chromium can be asked: said and counted, never as passed
        skipped.append(name)
        print(f'NOT_RUN {name}: {why}')

    first = {'layout': 'title', 'title': 'A'}
    inputs = {
        'full': {'title': 'T', 'slides': [first, {'layout': 'points', 'id': 'crowded', 'title': 'Too much', 'points': ['A point that needs a whole line of the slide to be said in full'] * 14}]},
        'wide': {'title': 'T', 'slides': [first, {'layout': 'number', 'id': 'big', 'title': 'Wide', 'value': '1,204,870,000,000,000,000,000', 'label': 'x'}]},
        'missing': {'title': 'T', 'slides': [{'layout': 'figure', 'title': 'F', 'figure': {'src': 'no-such.png', 'alt': 'x'}}]},
        'refused': {'title': 'T', 'slides': [{'layout': 'hero', 'title': 'F'}]},
        'markup': {'title': 'T', 'slides': [{'layout': 'figure', 'title': 'F', 'figure': {'html': f'<{tag} src="no-{i}.png" href="no-{i}.png">'}} for i, tag in enumerate(('img alt="x > y"', 'svg><image'))]},
        'squeezed': {'title': 'T', 'slides': [first, {'layout': 'figure', 'id': 'stamp', 'title': 'A picture under a long text', 'text': 'A sentence that takes its room above the picture on this slide, and one more. ' * 9, 'figure': {'src': 'pics/R&D\'s.png', 'alt': 'x'}}]},
        'charts': {'title': '**Charts**', 'slides': [*({'layout': 'figure', 'title': 'On time by quay', 'figure': {'html': c, 'caption': 'Fictional'}, 'source': 'gate counts'} for c in charts()), {'layout': 'figure', 'title': LONG, 'figure': {'html': '<img alt="x" src="pics/R&amp;D\'s.png">'}}]},
    }
    (OUT / 'pics').mkdir(exist_ok=True)
    (OUT / 'pics' / "R&D's.png").write_bytes(PIXEL)
    (OUT / 'folder.pdf').mkdir(exist_ok=True)
    (OUT / 'comma.json').write_text('{"title": "T",}', encoding='utf-8')
    for name, value in inputs.items():
        (OUT / f'{name}.json').write_text(json.dumps(value), encoding='utf-8')
    jobs = {'html': ('deck.html', '--example'), 'pdf': ('deck.pdf', '--example'), 'charts pdf': ('charts.pdf', '--input', str(OUT / 'charts.json')), **{k: (f'{k}.html', '--input', str(OUT / f'{k}.json')) for k in (*inputs, 'comma', 'no-input')}, 'locked': ('folder.pdf', '--example')}
    with ThreadPoolExecutor(3) as pool:
        done = dict(zip(jobs, pool.map(lambda a: build(*a), jobs.values())))
    for name in ('html', 'pdf', 'charts', 'charts pdf'):
        check(f'{name}: made, every slide fits', done[name][0] == 0, done[name][1][-300:])
    for name, words in {'full': 'slide crowded does not fit', 'wide': 'slide big does not fit', 'missing': 'no-such.png', 'refused': 'slides[0].layout must be one of', 'markup': 'no-1.png', 'squeezed': 'slide stamp does not fit', 'comma': 'comma.json is not JSON', 'no-input': 'no-input.json cannot be read', 'locked': 'folder.pdf cannot be written'}.items():
        check(f'{name}: noticed and the command fails', done[name][0] == 1 and words in done[name][1] and 'Traceback' not in done[name][1], (done[name][0], done[name][1][-200:]))
    pdf = PdfReader(OUT / 'deck.pdf')
    sizes = {tuple(round(float(v)) for v in p.mediabox[2:]) for p in pdf.pages}
    texts = [p.extract_text() for p in pdf.pages]
    check('PDF: one 16:9 page per slide, in order, without notes or bar', len(texts) == 8 and sizes == {(960, 540)} and '23 days' in texts[2] and 'Load test' in texts[4] and not any('Say so' in t for t in texts), (len(texts), sizes))
    long = PdfReader(OUT / 'charts.pdf')
    check('PDF: a title of two lines keeps its spaces in the bookmarks, the title of the file has no marks', bookmarks(long.outline)[-1] == LONG and long.metadata.title == 'Charts', (bookmarks(long.outline), long.metadata.title))

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def open_page(width=1280, height=720, query='', **options):
            page = browser.new_page(viewport={'width': width, 'height': height}, **options)
            page.set_default_timeout(30000)  # only a failure waits that long; on a busy machine a page takes more than 4 s to open
            page.trouble = []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' and 'favicon' not in (m.location or {}).get('url', '') else None)
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:', 'blob:')) else None)
            page.goto(f'{base}/{PAGE}{query}', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            page.evaluate('document.fonts.ready')
            return page

        shown = "[...document.querySelectorAll('.kk-slide')].filter((s) => s.checkVisibility()).map((s) => s.id).join()"
        page = open_page()
        check('one slide is shown, as large as the window', page.evaluate(shown) == 'slide-1' and page.locator('.kk-canvas').first.bounding_box() == {'x': 0, 'y': 0, 'width': 1280, 'height': 720}, (page.evaluate(shown), page.locator('.kk-canvas').first.bounding_box()))
        walk = []
        for key in ('ArrowRight', 'Space', 'PageDown', 'ArrowDown', 'ArrowLeft', 'Shift+Space', 'End', 'ArrowRight', 'Home', 'ArrowUp'):
            page.keyboard.press(key)
            walk.append(page.evaluate('window.deck.player.index'))
        check('keys go forward, back and to the ends, never past them', walk == [1, 2, 3, 4, 3, 2, 7, 7, 0, 0], walk)
        page.keyboard.press('End')
        check('the address follows the slide', page.url.endswith('#end') and page.locator('.kk-count').inner_text() == 'Slide 8 of 8', page.url)
        page.evaluate("new Promise((done) => { addEventListener('hashchange', () => setTimeout(done), { once: true }); location.hash = '#risks'; })")
        check('the slide follows the address', page.evaluate(shown) == 'risks')
        page.keyboard.press('Home')
        page.keyboard.press('n')
        check('N shows the notes', page.get_by_text('Say the decision first').is_visible())
        page.screenshot(path=str(OUT / 'notes.png'))
        page.keyboard.press('n')
        page.keyboard.press('o')
        check('O shows all slides', page.evaluate(shown).count(',') == 7 and page.evaluate("document.activeElement.id") == 'slide-1', page.evaluate(shown))
        page.screenshot(path=str(OUT / 'overview.png'), full_page=True)
        page.keyboard.press('ArrowRight')
        page.keyboard.press('ArrowRight')
        page.keyboard.press('Enter')
        check('Enter opens the chosen one', page.evaluate(shown) == 'closed', page.evaluate(shown))
        page.keyboard.press('o')
        page.locator('#plan').click()
        check('a press on a slide opens it', page.evaluate(shown) == 'plan', page.evaluate(shown))
        page.mouse.move(300, 300)
        page.get_by_role('button', name='Next slide').click()
        check('the bar goes on', page.evaluate(shown) == 'risks')
        page.evaluate(FRAMES)
        page.keyboard.press('Space')
        check('Space on a button presses the button only once', page.evaluate(shown) == 'ask', page.evaluate(shown))
        page.evaluate('document.activeElement.blur()')
        page.mouse.move(300, 320)
        check('the bar fades while nobody moves', comes(page, f"{FADED} === '0'"))
        page.evaluate("void (document.querySelector('.kk').requestFullscreen = async () => { window.asked = (window.asked ?? 0) + 1; })")
        page.keyboard.press('f')
        page.get_by_role('button', name='Full screen').click()
        check('F and the button ask for the full screen', page.evaluate('window.asked') == 2, page.evaluate('window.asked'))
        page.keyboard.press('n')
        page.evaluate("window.deck.update(window.deck && { title: 'New', slides: [{ layout: 'title', title: 'One' }, { layout: 'section', title: 'Two', text: 'Text' }] })")
        check('update keeps the place as far as there are slides, open notes and the address', page.evaluate(shown) == 'slide-2' and page.evaluate("document.querySelector('.kk').hasAttribute('data-notes')") and page.url.endswith('#slide-2'), (page.evaluate(shown), page.url))
        page.evaluate('document.activeElement.blur()')
        page.keyboard.press('ArrowLeft')
        check('after update the keys still count anywhere and move the address', page.evaluate(shown) == 'slide-1' and page.url.endswith('#slide-1'), page.url)
        said = page.evaluate("[null, { title: 'x' }, { title: 'x', slides: [{ layout: 'nope', title: 'a' }] }].map((v) => { try { window.deck.update(v); return 'taken'; } catch (e) { return `${e.name}: ${e.message}`; } })")
        page.keyboard.press('ArrowRight')
        check('update with a wrong input names the field and leaves the deck working', all(w in s for w, s in zip(('input must', 'slides must', 'slides[0].layout must'), said)) and page.evaluate(shown) == 'slide-2', (said, page.evaluate(shown)))
        page.set_viewport_size({'width': 390, 'height': 700})
        narrow = comes(page, "document.querySelector('.kk').dataset.mode === 'read'")
        page.set_viewport_size({'width': 1280, 'height': 720})
        check('after update the width still decides between slides and reading', narrow and comes(page, "document.querySelector('.kk').dataset.mode === 'present'"), narrow)
        page.screenshot(path=str(OUT / 'section.png'))
        page.evaluate('window.deck.destroy()')
        page.keyboard.press('Home')
        check('destroy leaves nothing behind', page.evaluate("document.querySelector('#deck').childNodes.length") == 0 and not page.trouble, page.trouble[:3])
        page.close()

        # The same slide at another size is the same slide: as many text lines, each at the same place in parts of the width (0.003: two pixels at 700).
        lines = """() => { const out = []; for (const c of document.querySelectorAll('.kk-canvas')) { const b = c.getBoundingClientRect(); const w = document.createTreeWalker(c, 4); while (w.nextNode()) { if (!w.currentNode.data.trim()) continue; const r = document.createRange(); r.selectNodeContents(w.currentNode); for (const q of r.getClientRects()) out.push([(q.left - b.left) / b.width, (q.top - b.top) / b.width, q.width / b.width]); } } return out; }"""
        places = {}
        for width in (700, 1280, 2560):
            page = open_page(width, round(width * 0.5625))
            page.evaluate("document.querySelector('.kk').dataset.mode = 'measure'; document.querySelectorAll('.kk-slide').forEach((s) => { s.style.width = innerWidth + 'px'; })")
            places[width] = np.asarray(page.evaluate(lines))
            page.close()
        # Safari rounds the width of small letters: there one line in fifty may break a word earlier or later.
        spare = 0 if browser.browser_type.name == 'chromium' else 0.05
        same = all(places[w].shape == places[1280].shape and (np.abs(places[w] - places[1280]).max(axis=1) >= 0.003).mean() <= spare for w in (700, 2560))
        check('slides break their lines at the same places at 700, 1280 and 2560', same and len(places[1280]) > 60, [(p.shape, float(np.abs(p - places[1280]).max()) if p.shape == places[1280].shape else None) for p in places.values()])
        page = open_page(1000, 1000)
        box = page.locator('.kk-canvas').first.bounding_box()
        check('a square window shows the whole slide in the middle', abs(box['width'] / box['height'] - 16 / 9) < 0.01 and abs(box['y'] * 2 + box['height'] - 1000) < 2, box)
        page.close()

        for width in (390, 320):
            page = open_page(width, 760)
            wide = page.evaluate(WIDE)
            small = page.evaluate("Math.min(...[...document.querySelectorAll('.kk-in *')].filter((e) => e.tagName !== 'text' && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize)))")
            check(f'{width}: all slides as a page to read, nothing cut, text at least 12 px', page.evaluate(shown).count(',') == 7 and wide == [0, []] and small >= 12, (page.evaluate(shown), wide, small))
            step, gap = page.evaluate("(() => { const s = getComputedStyle(document.querySelector('.kk-steps li'), '::before'); const n = document.querySelector('.kk-number'); return [parseFloat(s.left) + parseFloat(s.width) / 2, n.nextElementSibling.getBoundingClientRect().top - n.getBoundingClientRect().bottom]; })()")
            check(f'{width}: the number of a step lies in the middle of its line, the text under a figure keeps its distance', abs(step + 1.5) < 0.5 and gap >= 12, (step, gap))
            page.screenshot(path=str(OUT / f'read-{width}.png'), full_page=True)
            page.close()
        swipes, tap = 'a swipe to the left goes on, to the right back, up and down nothing', 'a tap brings the bar back'
        real = browser.browser_type.name == 'chromium'
        page = open_page(1024, 700, has_touch=True)
        finger = page.context.new_cdp_session(page) if real else None

        def swipe(x, y, to_x, to_y, steps=10):  # through the browser's own input, which may take the gesture away for scrolling
            finger.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
            for i in range(1, steps + 1):
                finger.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + (to_x - x) * i / steps, 'y': y + (to_y - y) * i / steps}]})
            finger.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            page.evaluate(FRAMES)
            return page.evaluate('window.deck.player.index')
        if real:
            went = [swipe(800, 300, 300, 310), swipe(800, 300, 300, 290), swipe(300, 300, 800, 300), swipe(500, 200, 520, 600)]
            check(swipes, went == [1, 2, 1, 1], went)
            faded = comes(page, f"{FADED} === '0'")
            swipe(500, 300, 500, 300, 0)
            check(tap, faded and comes(page, f"{FADED} === '1'") and page.evaluate('window.deck.player.index') == 1, faded)
        else:
            for name in (swipes, tap):
                not_run(name, 'only Chromium takes touches as a screen sends them')
        page.close()

        # A number stands at the right end of its cell and a text at the left of the next one: without a gap the two read as one word.
        page = open_page()
        page.evaluate("""() => window.deck.update({ title: 'T', slides: [{ layout: 'table', title: 'The northern line loses most', table: { columns: ['Quay', { label: 'Trips 2025', align: 'right' }, { label: 'Trips 2026', align: 'right' }, 'What changes', { label: 'Boats', align: 'right' }, 'Crew'],
            rows: [['North Quay', '12,480', '11,204', 'One boat fewer from November', '2', 'Day and night'], ['Lighthouse', '9,310', '9,122', 'The last boat at nine', '1', 'Day']] } }] })""")
        gaps = page.evaluate("""() => { const words = (c) => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect(); };
            return [...document.querySelectorAll('.kp-table tr')].flatMap((tr) => [...tr.children].slice(1).map((c, i) => Math.round(words(c).left - words(tr.children[i]).right))); }""")
        check('two cells of a table never touch, whatever stands in them', len(gaps) == 15 and min(gaps) >= 16, gaps)
        page.screenshot(path=str(OUT / 'table.png'))
        starts = []
        for width in (1280, 390):
            page.set_viewport_size({'width': width, 'height': 720})
            page.wait_for_function(f"document.querySelector('.kk').dataset.mode === '{'read' if width < 640 else 'present'}'")
            starts += page.evaluate("""() => { const left = (c) => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect().left; }; const rows = [...document.querySelectorAll('.kp-table tr')]; return [0, 3, 5].map((i) => Math.max(...rows.map((r) => left(r.children[i]))) - Math.min(...rows.map((r) => left(r.children[i])))); }""")
        check('the head of a column of words begins where its words begin, as a slide and as a page', max(starts) < 1, starts)
        page.close()

        for query in ('', '?theme=dark'):
            page = open_page(query=query)
            page.evaluate("window.deck.player.setMode('read')")
            seen, low = page.evaluate(CONTRAST)
            check(f'contrast {"dark" if query else "light"}: 4.5 for every text', seen > 50 and not low, (seen, low))
            page.screenshot(path=str(OUT / f'all-{"dark" if query else "light"}.png'), full_page=True)
            page.close()

        page = browser.new_page(viewport={'width': 1280, 'height': 720})
        asked, trouble = [], []
        page.on('request', lambda r: asked.append(r.url) if not r.url.startswith(('file:', 'data:')) else None)
        page.on('pageerror', lambda e: trouble.append(str(e)))
        page.goto((OUT / 'deck.html').as_uri() + '#choice', wait_until='load')
        page.keyboard.press('ArrowRight')
        check('single file from the disk: opens at the address, keys work, asks for nothing', page.evaluate(shown) == 'plan' and not asked and not trouble and page.evaluate("[...document.fonts].some((f) => f.status === 'loaded')"), (page.evaluate(shown), asked, trouble))
        page.close()
        page = browser.new_page(viewport={'width': 1280, 'height': 720}, java_script_enabled=False)
        page.goto((OUT / 'deck.html').as_uri(), wait_until='load')
        check('without a script all slides can be read', page.locator('.kk-slide >> visible=true').count() == 8 and not page.locator('.kk-bar').is_visible())
        page.close()

        page = open_page()
        page.evaluate("""() => import('/components/kit/deck/index.mjs').then((m) => { window.deck.destroy(); document.body.innerHTML = '<input id="field"><div id="a" style="width:700px"></div><div id="b" style="width:700px"></div>'; window.a = m.mountDeck(document.querySelector('#a'), m.EXAMPLE_DECK); const other = { title: 'B', slides: [{ layout: 'title', title: 'B1', id: 'b1' }, { layout: 'title', title: 'B2', id: 'b2' }] }; window.b = m.mountDeck(document.querySelector('#b'), other); })""")
        page.wait_for_function('window.b')
        page.locator('#field').focus()
        page.keyboard.press('End')
        page.locator('#b button[data-do=next]').focus()
        page.keyboard.press('ArrowRight')
        check('two decks in a page: keys reach only the one with the focus', page.evaluate('[window.a.player.index, window.b.player.index]') == [0, 1], page.evaluate('[window.a.player.index, window.b.player.index]'))
        page.evaluate("document.body.classList.remove('kk-stage')")
        state = '[window.a.player.index, window.a.player.mode, document.activeElement === document.querySelector("#a .kk"), document.querySelector("#a .kk").contains(document.activeElement)]'
        boxes = page.evaluate("['#a .kk', '#a [data-current] .kk-canvas', '#a .kk-bar'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.top, r.bottom]; })")
        check('in a column a deck is as tall as its slide, the bar lies on it', abs(boxes[0][1] - boxes[0][0] - 700 * 9 / 16) < 1 and boxes[0] == boxes[1] and boxes[2][1] < boxes[0][1], boxes)
        ways = {}
        page.locator('#a button[data-do=next]').focus()
        for name, keys in {'end': ['End', 'ArrowLeft'], 'overview': ['Home', 'o', 'ArrowRight', 'ArrowRight', 'Enter', 'ArrowRight'], 'escape': ['Home', 'o', 'Escape', 'ArrowRight'], 'button': ['End', 'ArrowLeft', 'Tab', 'Tab', 'Enter', 'ArrowLeft']}.items():
            for key in keys:
                page.keyboard.press(key)
                page.evaluate(FRAMES)  # a browser takes the focus from a disabled button with the next frame
            ways[name] = page.evaluate(state)
        page.evaluate("document.activeElement.blur(); document.querySelector('#a [data-current] .kk-title').innerHTML += ' <a id=\"link\" href=\"#x\">x</a>'; document.querySelector('#link').focus()")
        page.keyboard.press('ArrowLeft')
        page.evaluate(FRAMES)
        page.keyboard.press('ArrowLeft')
        ways['link'] = page.evaluate(state)
        page.evaluate("window.a.player.go(0); document.activeElement.blur()")
        page.locator('#a [data-current] .kk-canvas').click(position={'x': 20, 'y': 20})
        page.keyboard.press('ArrowRight')
        ways['click'] = page.evaluate(state)
        check('the focus stays in the deck, whatever goes away under it', [w[0] for w in ways.values()] == [6, 3, 1, 6, 4, 1] and all(w[3] and w[1] == 'present' for w in ways.values()), ways)
        page.evaluate("window.a.update({ title: 'L', slides: [{ layout: 'title', title: 'Long notes', notes: 'Say this. '.repeat(900) }, { layout: 'title', title: 'Two' }] }); window.a.player.go(0)")
        page.keyboard.press('n')
        page.locator('#a .kk-notes').first.focus()
        page.keyboard.press('PageDown')
        check('long notes are scrolled with the keys', comes(page, "document.querySelector('#a .kk-notes').scrollTop > 20") and page.evaluate('window.a.player.index') == 0)
        wrong = page.evaluate("import('/components/kit/deck/player.mjs').then((m) => [{ start: 'x' }, { start: 2.5 }, { mode: 'foo' }, { keys: 'Page' }].map((o) => { try { m.startPlayer(document.querySelector('#b .kk'), o); return 'taken'; } catch (e) { return e.message; } }))")
        check('wrong options are refused by name', all(f'options.{n} must be' in w for n, w in zip(('start', 'start', 'mode', 'keys'), wrong)), wrong)
        page.close()
        for width in (1280, 2560):
            page = browser.new_page(viewport={'width': width, 'height': width * 9 // 16})
            page.goto((OUT / 'charts.html').as_uri(), wait_until='load')
            seen, styled = [], []
            for i in range(4):
                page.evaluate('document.fonts.ready')
                seen.append(page.evaluate("""() => { const c = document.querySelector('[data-current] .kk-canvas').getBoundingClientRect(); const e = document.querySelector('[data-current] .kc svg, [data-current] .cty-bc, [data-current] img'); const r = e.getBoundingClientRect(); const t = e.querySelector('text, .cty-bc__cat'); return [r.width / c.width, r.height / c.height, r.bottom < c.bottom, t ? t.getBoundingClientRect().height / c.height : 1].map((v) => (v === true ? v : Math.round(v * 100) / 100)); }"""))
                page.screenshot(path=str(OUT / f'chart-{i + 1}-{width}.png'))
                styled.append(page.evaluate(STYLED))  # on every slide: Safari's engine lets go of a typeface that is on no slide in view
                page.keyboard.press('ArrowRight')
            check(f'{width}: charts of the chart kit are drawn with their styles', all(s[:2] == ['none', 'flex'] for s in styled) and any(s[2] for s in styled), styled)
            page.evaluate("location.hash = '#slide-2'")
            page.wait_for_function("document.querySelector('[data-current] .cty-bc__cat')")
            cut = page.evaluate("[...document.querySelectorAll('.cty-bc__cat')].map((e) => [e.textContent, e.scrollHeight, e.clientHeight]).filter((e) => e[1] > e[2])")
            check(f'{width}: the words beside the bars are not cut off below', not cut, cut)
            check(f'{width}: charts fill their slide and grow with it, letters at least 2 % of its height', all(w > 0.8 and s and t >= 0.02 for w, h, s, t in seen), seen)
            page.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({browser.browser_type.name: version, 'checks': results, 'not_run': skipped}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s), {len(skipped)} not run in this browser')
    sys.exit(1 if failed or len(results) + len(skipped) < 55 else 0)


if __name__ == '__main__':
    main()
