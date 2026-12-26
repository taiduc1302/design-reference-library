#!/usr/bin/env python3
"""Check of the deck kit: the player by keyboard, pointer and touch, the single HTML file and the PDF (headless Chromium, no network).

Every slide fits its canvas and looks the same at every size, a slide that does not fit is noticed, keys, overview, notes,
address, reading mode at 390 and 320 px, contrast in both themes, print, a page with two decks, no script.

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
from playwright.sync_api import sync_playwright
from pypdf import PdfReader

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
WIDE = """() => { const w = document.documentElement.clientWidth; return [document.documentElement.scrollWidth - w, [...document.querySelectorAll('.kk *')].filter((e) => e.checkVisibility() && !(e.closest('svg') && e.tagName !== 'svg')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > w + 0.5 || r.left < -0.5); }).map((e) => `${e.tagName}.${e.className}`).slice(0, 4)]; }"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def build(name, *args):
    run = subprocess.run([sys.executable, str(ROOT / 'scripts' / 'build_deck.py'), '--out', str(OUT / name), *args], capture_output=True, encoding='utf-8', errors='replace')
    return run.returncode, run.stdout + run.stderr


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    results = []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    first = {'layout': 'title', 'title': 'A'}
    inputs = {
        'full': {'title': 'T', 'slides': [first, {'layout': 'points', 'id': 'crowded', 'title': 'Too much', 'points': ['A point that needs a whole line of the slide to be said in full'] * 14}]},
        'wide': {'title': 'T', 'slides': [first, {'layout': 'number', 'id': 'big', 'title': 'Wide', 'value': '1,204,870,000,000,000,000,000', 'label': 'x'}]},
        'missing': {'title': 'T', 'slides': [{'layout': 'figure', 'title': 'F', 'figure': {'src': 'no-such.png', 'alt': 'x'}}]},
        'refused': {'title': 'T', 'slides': [{'layout': 'hero', 'title': 'F'}]},
    }
    for name, value in inputs.items():
        (OUT / f'{name}.json').write_text(json.dumps(value), encoding='utf-8')
    jobs = {'html': ('deck.html', '--example'), 'pdf': ('deck.pdf', '--example'), **{k: (f'{k}.html', '--input', str(OUT / f'{k}.json')) for k in inputs}}
    with ThreadPoolExecutor(3) as pool:
        done = dict(zip(jobs, pool.map(lambda a: build(*a), jobs.values())))
    for name in ('html', 'pdf'):
        check(f'{name}: made, every slide of the example fits', done[name][0] == 0, done[name][1][-300:])
    for name, words in {'full': 'slide crowded does not fit', 'wide': 'slide big does not fit', 'missing': 'no-such.png', 'refused': 'slides[0].layout must be one of'}.items():
        check(f'{name}: noticed and the command fails', done[name][0] == 1 and words in done[name][1], (done[name][0], done[name][1][-200:]))
    pdf = PdfReader(OUT / 'deck.pdf')
    sizes = {tuple(round(float(v)) for v in p.mediabox[2:]) for p in pdf.pages}
    texts = [p.extract_text() for p in pdf.pages]
    check('PDF: one 16:9 page per slide, in order, without notes or bar', len(texts) == 8 and sizes == {(960, 540)} and '23 days' in texts[2] and 'Load test' in texts[4] and not any('Say so' in t for t in texts), (len(texts), sizes))

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def open_page(width=1280, height=720, query='', **options):
            page = browser.new_page(viewport={'width': width, 'height': height}, **options)
            page.set_default_timeout(4000)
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
        page.evaluate("location.hash = '#risks'")
        page.wait_for_timeout(100)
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
        page.wait_for_timeout(100)
        page.keyboard.press('Space')
        check('Space on a button presses the button only once', page.evaluate(shown) == 'ask', page.evaluate(shown))
        page.evaluate('document.activeElement.blur()')
        page.mouse.move(300, 320)
        page.wait_for_timeout(2900)
        check('the bar fades while nobody moves', page.evaluate("getComputedStyle(document.querySelector('.kk-bar')).opacity") == '0')
        page.evaluate("window.deck.update(window.deck && { title: 'New', slides: [{ layout: 'title', title: 'One' }, { layout: 'section', title: 'Two', text: 'Text' }] })")
        check('update keeps the place as far as there are slides', page.evaluate(shown) == 'slide-2')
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
        same = all(places[w].shape == places[1280].shape and np.abs(places[w] - places[1280]).max() < 0.003 for w in (700, 2560))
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
            page.screenshot(path=str(OUT / f'read-{width}.png'), full_page=True)
            page.close()
        page = open_page(900, 600, has_touch=True)
        page.evaluate("""() => { const e = document.querySelector('.kk'); const at = (type, x) => e.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: x, clientY: 200 })); at('pointerdown', 600); at('pointerup', 300); }""")
        check('a swipe to the left goes on', page.evaluate(shown) == 'on-time')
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
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 30 else 0)


if __name__ == '__main__':
    main()
