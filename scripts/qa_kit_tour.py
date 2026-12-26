#!/usr/bin/env python3
"""Check of the tour kit in headless Chromium without a network: at five window sizes the card stands inside the window and beside the
lit part, the hole lies on the target, the page behind is out of reach, keys, focus, ends, a missing target, a page that changes.

Usage: python scripts/qa_kit_tour.py     (pictures and report: .qa-output/kit-tour/)
"""
import json
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-tour'
PAGE = 'components/kit/tour/examples/tour.html'
TARGETS = ['#cards', '#closed', '#season', None]
STATE = "(q) => { const b = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }; return { card: b(document.querySelector('.kt-card')), target: q && b(document.querySelector(q)), hole: document.querySelector('.kt-shade path').getAttribute('d'), view: [innerWidth, innerHeight], focus: document.activeElement.className, title: document.querySelector('.kt-title').textContent }; }"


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

        def open_page(width=1200, height=800, query='', **options):
            page = browser.new_page(viewport={'width': width, 'height': height}, **options)
            page.set_default_timeout(4000)
            page.trouble = []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:')) else None)
            page.goto(f'{base}/{PAGE}{query}', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            return page

        for width, height in ((1200, 800), (900, 500), (390, 844), (320, 568), (700, 360)):
            page = open_page(width, height)
            page.locator('.help').click()
            bad = []
            for i, target in enumerate(TARGETS):
                s = page.evaluate(STATE, target)
                c, (vw, vh) = s['card'], s['view']
                if c[0] < 0 or c[1] < 0 or c[2] > vw + 0.5 or c[3] > vh + 0.5:
                    bad.append((i, 'card leaves the window', c))
                if 'kt-card' not in s['focus']:
                    bad.append((i, 'focus is not on the card', s['focus']))
                if target:
                    t = s['target']
                    covers = c[0] < t[2] and t[0] < c[2] and c[1] < t[3] and t[1] < c[3]
                    seen = max(0, min(t[3], vh) - max(t[1], 0)) / (t[3] - t[1])
                    # The card may cover the target only where the window leaves no side with enough room.
                    room = max(t[1], vh - t[3]) >= (c[3] - c[1]) + 26 or max(t[0], vw - t[2]) >= (c[2] - c[0]) + 26
                    if covers and room:
                        bad.append((i, 'card covers the target', c, t))
                    if seen < 0.5 and t[3] - t[1] < vh * 0.6:
                        bad.append((i, 'target is out of view', t))
                    corner = re.search(r'Q([\d.]+) ([\d.]+) [\d.]+ [\d.]+Z$', s['hole'])
                    hole = [float(v) for v in corner.groups()] if corner else None
                    if not hole or abs(hole[0] - max(2, t[0] - 6)) > 1 or abs(hole[1] - max(2, t[1] - 6)) > 1:
                        bad.append((i, 'hole is not on the target', hole, t))
                page.screenshot(path=str(OUT / f'{width}x{height}-{i + 1}.png'))
                page.keyboard.press('ArrowRight')
            check(f'{width}x{height}: four steps: card inside, beside the target, focus, hole', not bad and page.evaluate('window.ends') == [['done', 3]], (bad, page.evaluate('window.ends')))
            check(f'{width}x{height}: no errors, nothing left, focus is back', not page.trouble and page.locator('.kt').count() == 0 and page.evaluate('document.activeElement.className') == 'help', page.trouble[:3])
            page.close()

        page = open_page()
        page.locator('.help').focus()
        page.keyboard.press('Enter')
        hit = page.evaluate("(() => { const r = document.querySelector('#season').getBoundingClientRect(); return document.elementFromPoint(r.left + 5, r.top + 5).closest('dialog') !== null; })()")
        check('the page behind cannot be pressed', hit)
        stops = []
        for _ in range(6):
            page.keyboard.press('Tab')
            stops.append(page.evaluate("document.activeElement.closest('.kt') ? document.activeElement.dataset.do ?? 'card' : document.activeElement === document.body ? 'browser' : 'outside'"))
        check('Tab stays in the card', 'outside' not in stops and 'next' in stops and 'skip' in stops, stops)
        page.keyboard.press('ArrowRight')
        page.keyboard.press('ArrowLeft')
        page.keyboard.press('ArrowLeft')
        check('left arrow goes back, not past the first', page.evaluate('window.tour.index') == 0)
        page.get_by_role('button', name='Next').click()
        page.get_by_role('button', name='Back').click()
        check('buttons go on and back', page.evaluate('window.tour.index') == 0)
        page.keyboard.press('Escape')
        check('Escape skips', page.evaluate('window.ends') == [['skipped', 0]] and page.locator('.kt').count() == 0, page.evaluate('window.ends'))
        page.evaluate("document.querySelector('#closed').style.display = 'none'; window.start({ start: 1 })")
        s = page.evaluate(STATE, None)
        check('a target that cannot be seen: the step stands in the middle', s['title'] == 'Closed days' and abs((s['card'][0] + s['card'][2]) / 2 - 600) < 1 and abs((s['card'][1] + s['card'][3]) / 2 - 400) < 1, s)
        twice = page.evaluate("(() => { try { window.start(); return 'taken'; } catch (e) { return e.message; } })()")
        check('a second tour at the same time is refused', twice == 'a tour is running already', twice)
        page.evaluate("window.tour.go(0); document.querySelector('header').style.paddingTop = '120px'")
        page.wait_for_timeout(150)
        s = page.evaluate(STATE, '#cards')
        check('the light follows a page that changes', abs(min(float(v) for v in re.findall(r'M[\d.]+ ([\d.]+)H', s['hole'])[1:]) - (s['target'][1] - 6)) < 1, (s['hole'][:90], s['target']))
        page.evaluate('window.tour.end(); window.tour.end()')
        check('end from the page, once', page.evaluate('window.ends').count(['ended', 0]) == 1, page.evaluate('window.ends'))
        wrong = page.evaluate("import('/components/kit/tour/index.mjs').then((m) => { try { m.startTour([{ title: 'A', text: 'B', target: '##' }]); return 'taken'; } catch (e) { return [e.name, document.querySelectorAll('.kt').length]; } })")
        check('a wrong selector is refused before anything is shown', wrong == ['OverlayError', 0], wrong)
        page.close()
        for name, query in (('light', ''), ('dark', '?theme=dark')):
            page = open_page(query=query)
            page.locator('.help').click()
            low = page.evaluate("""() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
              const lum = (p) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); }; const v = (k) => getComputedStyle(document.querySelector('.kt-card')).getPropertyValue(k).trim(); const out = [];
              for (const [a, b, least] of [['--kt-text', '--kt-surface', 4.5], ['--kt-muted', '--kt-surface', 4.5], ['--kt-on-accent', '--kt-accent', 4.5], ['--kt-edge', '--kt-surface', 3], ['--kt-accent', '--kt-surface', 3]]) { const [x, y] = [lum(rgb(v(a))), lum(rgb(v(b)))].sort((p, q) => q - p); if ((x + 0.05) / (y + 0.05) < least) out.push([a, b, ((x + 0.05) / (y + 0.05)).toFixed(2)]); } return out; }""")
            check(f'contrast {name}', not low, low)
            page.screenshot(path=str(OUT / f'{name}.png'))
            page.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 21 else 0)


if __name__ == '__main__':
    main()
