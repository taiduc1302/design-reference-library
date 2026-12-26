#!/usr/bin/env python3
"""Check of the diagram kit in headless Chromium without a network: the drawing against its own numbers.

The unit tests prove the layout on numbers. This proves that the browser draws the same: every text stays in its box and no wider
than computed, nothing is cut, a wide drawing scrolls inside its frame, the layout follows the width, contrast, forced colours, print.

Usage: python scripts/qa_kit_diagram.py     (pictures and report: .qa-output/kit-diagram/)
"""
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-diagram'
PAGE = 'components/kit/diagram/examples/gallery.html'
# Every text against the numbers of its scene (width) and against the box, label or drawing it belongs to.
TEXTS = """() => { const wide = [], out = []; let n = 0; document.querySelectorAll('.kd').forEach((kd, i) => {
  const s = window.diagrams[i].scene; const all = [...s.boxes, ...s.labels, ...s.bands].flatMap((b) => b.lines).concat(s.texts ?? []); const svg = kd.querySelector('svg').getBoundingClientRect();
  for (const t of kd.querySelectorAll('svg text:not(.kd-no)')) { n += 1; const r = t.getBoundingClientRect(); const w = t.getComputedTextLength(); const known = all.filter((a) => a.text === t.textContent).map((a) => a.w);
    if (!known.length || w > Math.max(...known) + 0.5) wide.push([t.textContent, w, known]);
    const box = (t.parentNode.tagName === 'g' ? t.parentNode.querySelector('.kd-box') : null)?.getBoundingClientRect() ?? svg; if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 1 || r.bottom > box.bottom + 1) out.push(t.textContent); } });
  return [n, wide.slice(0, 4), out.slice(0, 4)]; }"""
WIDE = "() => { const w = document.documentElement.clientWidth; return [document.documentElement.scrollWidth - w, [...document.querySelectorAll('.kd, .kd > *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > w + 0.5 || r.left < -0.5); }).map((e) => e.className).slice(0, 4)]; }"
CONTRAST = """() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const lum = (p) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); }; const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const low = []; let n = 0; for (const kd of document.querySelectorAll('.kd')) { const v = (k) => getComputedStyle(kd).getPropertyValue(k).trim(); const grounds = ['--kd-surface', '--kd-lane', '--kd-lane-odd', '--kd-box', '--kd-accent-box'];
    for (const g of grounds) { for (const ink of ['--kd-text', '--kd-muted']) { n += 1; if (ratio(v(ink), v(g)) < 4.5) low.push([ink, g, ratio(v(ink), v(g)).toFixed(2)]); } for (const ink of ['--kd-line', '--kd-accent']) { n += 1; if (ratio(v(ink), v(g)) < 3) low.push([ink, g, ratio(v(ink), v(g)).toFixed(2)]); } } }
  return [n, low.slice(0, 5)]; }"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    results = []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def open_page(width, query='', **options):
            page = browser.new_page(viewport={'width': width, 'height': 900}, **options)
            page.set_default_timeout(4000)
            page.trouble = []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' and 'favicon' not in (m.location or {}).get('url', '') else None)
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:')) else None)
            page.goto(f'{base}/{PAGE}{query}', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            return page

        for width in (1440, 1000, 700, 390, 320):
            page = open_page(width)
            n, wide, out = page.evaluate(TEXTS)
            check(f'{width}: {n} texts are as wide as computed and stay in their boxes', n > 60 and not wide and not out, (n, wide, out))
            spill = page.evaluate(WIDE)
            check(f'{width}: the page does not scroll sideways', spill == [0, []], spill)
            frames = page.evaluate("[...document.querySelectorAll('.kd-view')].map((e) => [e.scrollWidth > e.clientWidth + 1, e.hasAttribute('tabindex')])")
            check(f'{width}: a frame that scrolls can be reached by keyboard, the others are no stops', all(a == b for a, b in frames), frames)
            check(f'{width}: no errors', not page.trouble, page.trouble[:3])
            page.screenshot(path=str(OUT / f'gallery-{width}.png'), full_page=True)
            page.close()

        page = open_page(1440)
        ways = [page.evaluate('window.diagrams[0].scene.direction')]
        page.locator('.kd-text summary').first.click()
        page.set_viewport_size({'width': 600, 'height': 900})
        page.wait_for_timeout(200)
        ways.append(page.evaluate('window.diagrams[0].scene.direction'))
        check('the flow turns downwards in a narrow place', ways == ['right', 'down'], ways)
        check('the text version stays open over a new layout', page.locator('.kd-text').first.evaluate('(e) => e.open'))
        page.evaluate("window.diagrams[0].update({ type: 'flow', nodes: [{ id: 'a', label: 'Only one' }] })")
        check('update draws the new input', page.locator('.kd').first.locator('.kd-box').count() == 1)
        refused = page.evaluate("(() => { try { window.diagrams[0].update({ type: 'flow', nodes: [] }); return 'taken'; } catch (e) { return e.name; } })()")
        check('a refused update leaves the drawing', refused == 'DiagramError' and page.locator('.kd').first.locator('.kd-box').count() == 1, refused)
        page.evaluate('window.diagrams[0].destroy()')
        page.set_viewport_size({'width': 1200, 'height': 900})
        page.wait_for_timeout(100)
        check('destroy leaves nothing behind', page.locator('.kd').count() == 4 and not page.trouble, page.trouble[:3])
        page.close()

        for name, query in (('light', ''), ('dark', '?theme=dark')):
            page = open_page(1440, query)
            n, low = page.evaluate(CONTRAST)
            check(f'contrast {name}: text 4.5, lines 3 on every ground', n == 100 and not low, (n, low))
            if query:
                page.screenshot(path=str(OUT / 'dark.png'), full_page=True)
            page.close()
        page = open_page(1440, forced_colors='active')
        same = page.evaluate("(() => { const s = (q) => getComputedStyle(document.querySelector(q)); return [s('.kd-box').stroke !== s('.kd-box').fill, s('.kd-head').fill !== s('.kd').backgroundColor]; })()")
        check('forced colours: boxes keep an edge, heads are seen', same == [True, True], same)
        page.screenshot(path=str(OUT / 'forced-colours.png'), full_page=True)
        page.emulate_media(media='print', forced_colors='none')
        check('print leaves out the text version and cuts nothing', not page.locator('.kd-text').first.is_visible() and page.evaluate("getComputedStyle(document.querySelector('.kd-view')).overflowX") == 'visible')
        page.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 28 else 0)


if __name__ == '__main__':
    main()
