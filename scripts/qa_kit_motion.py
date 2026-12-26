#!/usr/bin/env python3
"""Check of the motion kit and the skeleton kit in headless Chromium without a network.

Motion: parts in view stand still, later ones move once, a sorted list travels, the focus stays, less motion means none,
nothing is hidden without a script. Skeleton: each block stands on what it stands for, no jump when the content comes,
the old content returns, screen reader label, still with less motion, forced colours.

Usage: python scripts/qa_kit_motion.py     (pictures and report: .qa-output/kit-motion/)
"""
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-motion'
MOTION = 'components/kit/motion/examples/motion.html'
SKELETON = 'components/kit/skeleton/examples/skeleton.html'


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

        def open_page(path, width=1000, height=600, wait=True, **options):
            page = browser.new_page(viewport={'width': width, 'height': height}, **options)
            page.set_default_timeout(4000)
            page.trouble = []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:')) else None)
            # Every animation the page starts, by element: read later, so a check does not depend on its moment.
            page.add_init_script("window.moves = []; const run = Element.prototype.animate; Element.prototype.animate = function (...a) { window.moves.push(this.textContent.trim().slice(0, 12)); return run.apply(this, a); };")
            page.goto(f'{base}/{path}', wait_until='networkidle')
            if wait:
                page.wait_for_function("document.documentElement.dataset.ready === '1'")
            return page

        # --- motion
        page = open_page(MOTION)
        page.wait_for_timeout(150)
        check('reveal: what is in view at the start stands still', page.evaluate('window.moves') == [], page.evaluate('window.moves'))
        check('reveal: nothing below is hidden while it waits', page.evaluate("[...document.querySelectorAll('section')].every((s) => getComputedStyle(s).opacity === '1')"))
        for _ in range(12):
            page.mouse.wheel(0, 150)
            page.wait_for_timeout(40)
        page.wait_for_timeout(500)
        moved = page.evaluate('window.moves')
        page.evaluate('scrollTo(0, 0)')
        page.wait_for_timeout(100)
        for _ in range(12):
            page.mouse.wheel(0, 150)
            page.wait_for_timeout(20)
        check('reveal: later parts move once and only once', len(moved) >= 3 and len(set(moved)) == len(moved) and page.evaluate('window.moves') == moved, (moved, page.evaluate('window.moves')))
        page.evaluate('scrollTo(0, 0)')
        page.evaluate('window.moves.length = 0')
        page.locator('#sort').focus()
        page.keyboard.press('Enter')
        start = page.evaluate("document.querySelector('#list li').getAnimations().length")
        page.evaluate('window.moved')
        check('moveList: items travel to the new order, the focus stays', start == 1 and len(page.evaluate('window.moves')) >= 4 and page.locator('#list li').first.inner_text().startswith('North Quay') and page.evaluate('document.activeElement.id') == 'sort', (start, page.evaluate('window.moves')))
        check('moveList: nothing is left on the items', page.evaluate("[...document.querySelectorAll('#list li')].every((e) => !e.getAttribute('style') && !e.getAnimations().length)"))
        kept = page.evaluate("""async () => { const m = await import('/components/kit/motion/index.mjs'); const u = document.createElement('ul'); u.innerHTML = '<li><button>a</button></li><li><button>b</button></li>'; document.body.append(u); u.querySelector('button').focus(); await m.moveList(u, () => u.append(u.firstElementChild), { duration: 1 }); return document.activeElement.textContent; }""")
        check('moveList: a focused item keeps the focus when it moves', kept == 'a', kept)
        page.close()
        page = open_page(MOTION, reduced_motion='reduce')
        for _ in range(10):
            page.mouse.wheel(0, 200)
        page.evaluate('scrollTo(0, 0)')
        page.locator('#sort').click()
        page.evaluate('window.moved')
        check('less motion: no movement at all, the list is sorted, times are zero', page.evaluate('window.moves') == [] and page.locator('#list li').first.inner_text().startswith('North Quay') and page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--km-base').trim()") in ('0ms', '0s'), page.evaluate('window.moves'))
        page.close()
        page = browser.new_page(java_script_enabled=False)
        page.goto(f'{base}/{MOTION}')
        check('without a script every part is there', page.locator('section >> visible=true').count() == 5)
        page.close()

        # --- skeleton
        for width in (1000, 390, 320):
            page = open_page(f'{SKELETON}?hold', width)
            page.screenshot(path=str(OUT / f'skeleton-{width}.png'), full_page=True)
            before = page.evaluate("[...document.querySelectorAll('article')].map((a) => a.getBoundingClientRect().height)")
            state = page.evaluate("[...document.querySelectorAll('article')].map((a) => [a.getAttribute('aria-busy'), a.querySelectorAll('i').length, a.querySelector('[role=status]').textContent])")
            check(f'{width}: every card is busy, says so, and holds blocks', all(s[0] == 'true' and s[1] >= 4 and s[2] == 'Loading' for s in state), state)
            page.evaluate('window.finish()')
            after = page.evaluate("[...document.querySelectorAll('article')].map((a) => a.getBoundingClientRect().height)")
            check(f'{width}: the content comes, nothing is left of the skeleton', page.locator('.kl').count() == 0 and page.locator('article h2').count() == 3 and page.locator('[aria-busy]').count() == 0)
            # The example has two lines of text; a card with another number of lines may differ by one line (24 px).
            check(f'{width}: the page jumps by no more than a line', all(abs(a - b) <= 25 for a, b in zip(before, after)), (before, after))
            # A reload is measured from the content itself: each block must lie on it.
            text = page.evaluate("""() => { const a = document.querySelector('article'); const r = document.createRange(); r.selectNodeContents(a.querySelector('.big')); const q = r.getBoundingClientRect(); const s = a.querySelector('svg').getBoundingClientRect(); return [a.getBoundingClientRect().height, q.left, q.right, q.top, q.bottom, s.left, s.right, s.top, s.bottom]; }""")
            page.evaluate('void (window.end = window.load(false))')  # "void": evaluate would call the function it gets back
            blocks = page.evaluate("[...document.querySelector('article').querySelectorAll('i')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; })")
            height = page.evaluate("document.querySelector('article').getBoundingClientRect().height")
            number = [b for b in blocks if abs(b[0] - text[1]) < 1.5 and abs(b[1] - text[2]) < 1.5 and b[2] >= text[3] - 1 and b[3] <= text[4] + 1]
            chart = [b for b in blocks if all(abs(x - y) < 1.5 for x, y in zip(b, text[5:]))]
            check(f'{width}: a reload keeps the height, the blocks lie on the number and the chart', abs(height - text[0]) < 1 and len(number) == 1 and len(chart) == 1, (height, text, blocks))
            check(f'{width}: no errors, no sideways scroll', not page.trouble and page.evaluate('document.documentElement.scrollWidth <= innerWidth'), page.trouble[:3])
            page.close()
        page = open_page(f'{SKELETON}?hold')
        back = page.evaluate("""async () => { const m = await import('/components/kit/skeleton/index.mjs'); const d = document.createElement('div'); d.innerHTML = '<p>Old <input value="typed"></p>'; document.body.append(d); const input = d.querySelector('input'); input.value = 'mine'; const done = m.showSkeleton(d); const covered = !d.contains(input); done(); done('<b>late</b>'); return [covered, d.querySelector('input') === input, input.value, d.textContent.trim()]; }""")
        check('reload that fails: the same elements return, a second end does nothing', back == [True, True, 'mine', 'Old'], back)
        flash = page.evaluate("""async () => { const m = await import('/components/kit/skeleton/index.mjs'); const d = document.createElement('div'); document.body.append(d); try { m.showSkeleton(d, { like: '' }); return 'taken'; } catch (e) { return [e.name, d.hasAttribute('aria-busy')]; } }""")
        check('an example without a size is refused and leaves the target', flash == ['SkeletonError', False], flash)
        page.close()
        page = open_page(f'{SKELETON}?hold', reduced_motion='reduce', forced_colors='active')
        look = page.evaluate("(() => { const s = getComputedStyle(document.querySelector('.kl > i')); return [s.animationName, s.borderTopStyle]; })()")
        check('less motion: still; forced colours: an outline', look == ['none', 'solid'], look)
        page.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 25 else 0)


if __name__ == '__main__':
    main()
