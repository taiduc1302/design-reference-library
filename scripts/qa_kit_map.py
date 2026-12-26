#!/usr/bin/env python3
"""Check of the map kit in headless Chromium without a network: a local server draws the tiles, each with its own numbers.

Pointer, wheel, keys, buttons, list, resizing, tiles against places, scale bar against the drawing, names over each other,
contrast, forced colours, print, clean end.

Usage: python scripts/qa_kit_map.py     (pictures and report: .qa-output/kit-map/)
"""
import json
import math
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-map'
PAGE = 'components/kit/map/examples/map.html'
VIEW = '(() => { const v = window.map.view; return [...v.center, v.zoom]; })()'
DOTS = "[...document.querySelectorAll('.kx-point')].map((c) => [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))])"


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

        def open_page(width=1000, query='', **options):
            page = browser.new_page(viewport={'width': width, 'height': 800}, **options)
            page.set_default_timeout(4000)
            page.trouble, page.tiles = [], []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:')) and 'tiles.test' not in r.url else None)

            def tile(route):
                z, x, y = route.request.url.split('/')[-3:]
                page.tiles.append((int(z), int(x), int(y.split('.')[0])))
                route.fulfill(content_type='image/svg+xml', body=f'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect x="0.5" y="0.5" width="255" height="255" fill="#eef" stroke="#889"/><text x="8" y="20" font-size="14">{z}/{x}/{y}</text></svg>')
            page.route('**/tiles.test/**', tile)
            page.goto(f'{base}/{PAGE}{query}', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            return page

        def settle(page):
            page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))')

        for width in (1000, 390, 320):
            page = open_page(width)
            page.screenshot(path=str(OUT / f'map-{width}.png'), full_page=True)
            dots = page.evaluate(DOTS)
            size = page.evaluate("[document.querySelector('.kx-frame').clientWidth, document.querySelector('.kx-frame').clientHeight]")
            check(f'{width}: every quay is in the frame at the start', len(dots) == 5 and all(0 < x < size[0] and 0 < y < size[1] for x, y in dots), (dots, size))
            names = page.evaluate("[...document.querySelectorAll('.kx-name')].map((t) => { const r = t.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, t.textContent]; })")
            touch = [(a[4], b[4]) for i, a in enumerate(names) for b in names[i + 1:] if a[0] < b[2] - 1 and b[0] < a[2] - 1 and a[1] < b[3] - 2 and b[1] < a[3] - 2]
            check(f'{width}: names do not lie on each other, the strong one is there', not touch and any(n[4] == 'North Quay' for n in names), (touch, [n[4] for n in names]))
            check(f'{width}: no sideways scroll, no request, no error', page.evaluate('document.documentElement.scrollWidth <= innerWidth') and not page.trouble, page.trouble[:3])
            page.close()

        page = open_page()
        first, dots = page.evaluate(VIEW), page.evaluate(DOTS)
        page.mouse.move(400, 250)
        page.mouse.down()
        page.mouse.move(460, 290, steps=4)
        page.mouse.up()
        settle(page)
        moved = page.evaluate(DOTS)
        check('drag: the map follows the pointer by the same pixels', all(abs(b[0] - a[0] - 60) < 0.3 and abs(b[1] - a[1] - 40) < 0.3 for a, b in zip(dots, moved)), (dots[0], moved[0]))
        page.mouse.move(500, 300)
        page.mouse.wheel(0, 200)
        page.wait_for_timeout(100)
        check('wheel alone: the map stays, a hint says how', page.evaluate(DOTS) == moved and page.locator('.kx-hint').is_visible())
        frame = page.locator('.kx-place').bounding_box()
        target = moved[0]
        page.mouse.move(frame['x'] + target[0], frame['y'] + target[1])
        page.keyboard.down('Control')
        page.mouse.wheel(0, -200)
        page.keyboard.up('Control')
        settle(page)
        after = page.evaluate(DOTS)
        check('Ctrl and wheel: zooms around the pointer', page.evaluate(VIEW)[2] > first[2] and min(math.hypot(x - target[0], y - target[1]) for x, y in after) < 1, (target, after))
        page.locator('.kx-place').focus()
        before = page.evaluate(VIEW)
        for key in ('ArrowRight', 'ArrowDown', '+'):
            page.keyboard.press(key)
        settle(page)
        now = page.evaluate(VIEW)
        check('keys: right, down and plus', now[0] > before[0] and now[1] < before[1] and now[2] == before[2] + 0.5, (before, now))
        page.keyboard.press('0')
        settle(page)
        check('0 shows everything again', all(abs(a - b) < 1e-6 for a, b in zip(page.evaluate(VIEW), first)), (page.evaluate(VIEW), first))
        page.get_by_role('button', name='Zoom in').click()
        page.get_by_role('button', name='Zoom in').click()
        page.get_by_role('button', name='Zoom out').click()
        settle(page)
        check('buttons zoom', page.evaluate(VIEW)[2] == first[2] + 1)
        page.locator('.kx-list summary').click()
        page.get_by_role('button', name='Café Pier').click()
        settle(page)
        dots, size = page.evaluate(DOTS), page.evaluate("[document.querySelector('.kx-frame').clientWidth, document.querySelector('.kx-frame').clientHeight]")
        check('a name in the list brings its place to the middle', min(math.hypot(x - size[0] / 2, y - size[1] / 2) for x, y in dots) < 1, (dots, size))
        # The bar's pixels times the metres it names against the distance of two quays, worked out on the sphere.
        page.get_by_role('button', name='Show everything').click()
        settle(page)
        dots = page.evaluate(DOTS)
        bar = page.evaluate("(() => { const b = document.querySelector('.kx-scale'); return [b.getBoundingClientRect().width, b.textContent]; })()")
        a, b = (-30.05, 45.044), (-29.988, 45.041)
        r = 40075016.686 / (2 * math.pi)
        true = math.hypot(math.radians(b[0] - a[0]) * r * math.cos(math.radians(45.0425)), math.radians(b[1] - a[1]) * r)
        named = float(bar[1].split()[0]) * (1000 if bar[1].endswith('km') else 1)
        drawn = math.hypot(dots[0][0] - dots[3][0], dots[0][1] - dots[3][1]) * named / bar[0]
        check('scale bar: a distance measured with it is right within 2 %', abs(drawn / true - 1) < 0.02, (drawn, true, bar))
        page.keyboard.press('Home')
        page.set_viewport_size({'width': 600, 'height': 800})
        page.wait_for_timeout(150)
        dots, size = page.evaluate(DOTS), page.evaluate("document.querySelector('.kx-frame').clientWidth")
        check('a narrower place: untouched view fits again', len(dots) == 5 and all(0 < x < size for x, _ in dots), (dots, size))
        page.evaluate("window.map.goTo([-30.0, 45.03], 15)")
        settle(page)
        page.evaluate("window.map.update({ title: 'New', features: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'One' }, geometry: { type: 'Point', coordinates: [-30, 45.03] } }] } })")
        check('update: new content, the chosen view stays', page.evaluate(VIEW)[2] == 15 and page.locator('.kx-point').count() == 1, page.evaluate(VIEW))
        refused = page.evaluate("(() => { try { window.map.update({ title: 'x', features: 5 }); return 'taken'; } catch (e) { return e.name; } })()")
        check('update: a wrong input is refused and the map stays', refused == 'MapError' and page.locator('.kx-point').count() == 1, refused)
        page.evaluate('window.map.destroy()')
        check('destroy leaves nothing behind', page.locator('#map > *').count() == 0 and not page.trouble, page.trouble[:3])
        page.close()

        # Kinds: each is seen by its shape too, and its button in the key takes it away and brings it back.
        for width in (1000, 320):
            page = open_page(width, '?show=kinds')
            page.screenshot(path=str(OUT / f'kinds-{width}.png'), full_page=True)
            count = "[document.querySelectorAll('.kx-place .kx-point').length, document.querySelectorAll('.kx-list li').length]"
            shapes = page.evaluate("[...document.querySelectorAll('.kx-key svg > *')].map((e) => e.tagName + (e.getAttribute('d') ?? '').replace(/[^MLZ]/g, ''))")
            page.locator('.kx-list summary').click()
            whole = page.evaluate(count)
            button = page.get_by_role('button', name='Bicycle parking')
            small = page.evaluate("[...document.querySelectorAll('.kx-key button')].map((b) => b.getBoundingClientRect()).filter((r) => r.height < 32 || r.width < 32 || r.right > innerWidth).length")
            button.click()
            settle(page)
            less, off = page.evaluate(count), button.get_attribute('aria-pressed')
            still_open = page.locator('.kx-list').evaluate('(e) => e.open')
            button.press('Enter')
            settle(page)
            check(f'kinds {width}: four shapes in the key, a press takes a kind from map and list and brings it back', len(shapes) == 4 and shapes[0] == 'circle' and whole == [10, 12] and less == [8, 10] and off == 'false' and still_open and page.evaluate(count) == whole and button.get_attribute('aria-pressed') == 'true' and not small and not page.trouble, (shapes, whole, less, off, still_open, small, page.trouble[:2]))
            page.close()
        for name, query in (('light', ''), ('dark', '&theme=dark')):
            page = open_page(query='?show=kinds' + query)
            lum = '''(() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); return (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); const f = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; const p = c.getImageData(0, 0, 1, 1).data; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); }; })()'''
            low = page.evaluate("() => { const lum = " + lum + "; const root = getComputedStyle(document.querySelector('.kx')); const out = []; for (const k of [1, 2, 3, 4]) for (const g of ['--kx-water', '--kx-land', '--kx-surface']) { const [a, b] = [lum(getComputedStyle(document.querySelector('.kx-key .kx-kind-' + k)).fill), lum(root.getPropertyValue(g))].sort((x, y) => y - x); if ((a + 0.05) / (b + 0.05) < 3) out.push([k, g, (a + 0.05) / (b + 0.05)]); } return out; }")
            page.screenshot(path=str(OUT / f'kinds-{name}.png'), full_page=True)
            page.close()
            page = open_page(query='?show=steps' + query)
            tones = page.evaluate("() => { const lum = " + lum + "; const ground = lum(getComputedStyle(document.querySelector('.kx')).getPropertyValue('--kx-water')); return [...document.querySelectorAll('.kx-key .kx-area')].map((e) => { const [a, b] = [lum(getComputedStyle(e).fill), ground].sort((x, y) => y - x); return Math.round((a + 0.05) / (b + 0.05) * 100) / 100; }); }")
            check(f'kinds {name}: colours 3:1 on water, land and surface; the steps of an order go one way', not low and len(tones) == 4 and tones == sorted(tones) and tones[-1] > 3, (low, tones))
            page.screenshot(path=str(OUT / f'steps-{name}.png'), full_page=True)
            page.close()

        # Tiles: the place of a quay inside the tile that covers it must be the place the formula gives.
        page = open_page()
        page.evaluate("""() => import('/components/kit/map/index.mjs').then((m) => { window.map.destroy(); window.map = m.mountMap(document.querySelector('#map'), { ...m.EXAMPLE_MAP, tiles: { url: 'https://tiles.test/{z}/{x}/{y}.png', maxZoom: 15 }, attribution: [{ text: 'Test tiles', href: 'https://tiles.test/about' }] }); })""")
        page.wait_for_function("document.querySelectorAll('.kx-tiles img').length > 0 && [...document.querySelectorAll('.kx-tiles img')].every((i) => i.complete)")
        page.screenshot(path=str(OUT / 'tiles.png'))
        z = page.tiles[0][0]
        n = 2 ** z
        lon, lat = a
        tx, ty = (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
        img = page.evaluate("""([url]) => { const i = [...document.querySelectorAll('.kx-tiles img')].find((e) => e.src.endsWith(url)); const f = document.querySelector('.kx-frame').getBoundingClientRect(); const r = i?.getBoundingClientRect(); return r && [r.left - f.left, r.top - f.top, r.width]; }""", [f'/{z}/{int(tx)}/{int(ty)}.png'])
        dot = page.evaluate(DOTS)[0]
        place = img and (img[0] + (tx % 1) * (img[2] - 0.5), img[1] + (ty % 1) * (img[2] - 0.5))
        check('tiles: a quay stands where it lies on its tile', bool(place) and math.hypot(place[0] - dot[0], place[1] - dot[1]) < 1, (place, dot))
        cover = page.evaluate("(() => { const f = document.querySelector('.kx-frame').getBoundingClientRect(); const r = [...document.querySelectorAll('.kx-tiles img')].map((i) => i.getBoundingClientRect()); return [Math.min(...r.map((q) => q.left)) <= f.left, Math.max(...r.map((q) => q.right)) >= f.right, Math.min(...r.map((q) => q.top)) <= f.top, Math.max(...r.map((q) => q.bottom)) >= f.bottom]; })()")
        check('tiles cover the frame, attribution is shown', cover == [True] * 4 and page.locator('.kx-thanks a').inner_text() == 'Test tiles', cover)
        for _ in range(12):
            page.get_by_role('button', name='Zoom in').click(force=True)
        settle(page)
        check('no closer than the tiles go, old ones are taken away', page.evaluate(VIEW)[2] == 15 and page.locator('.kx-tiles img').count() < 40 and page.get_by_role('button', name='Zoom in').is_disabled(), (page.evaluate(VIEW), page.locator('.kx-tiles img').count()))
        page.close()

        for name, query in (('light', ''), ('dark', '?theme=dark')):
            page = open_page(query=query)
            low = page.evaluate("""() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
              const lum = (p) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); }; const v = (k) => getComputedStyle(document.querySelector('.kx')).getPropertyValue(k).trim(); const out = [];
              for (const [ink, least] of [['--kx-text', 4.5], ['--kx-line', 3], ['--kx-accent', 3], ['--kx-focus', 3]]) for (const g of ['--kx-water', '--kx-land', '--kx-surface']) { const [a, b] = [lum(rgb(v(ink))), lum(rgb(v(g)))].sort((x, y) => y - x); if ((a + 0.05) / (b + 0.05) < least) out.push([ink, g, ((a + 0.05) / (b + 0.05)).toFixed(2)]); } return out; }""")
            check(f'contrast {name}: names 4.5, lines and points 3 on water, land and surface', not low, low)
            if query:
                page.screenshot(path=str(OUT / 'dark.png'))
            page.close()
        page = open_page(forced_colors='active')
        check('forced colours: points and lines are seen', page.evaluate("(() => { const s = (q) => getComputedStyle(document.querySelector(q)); return s('.kx-point').fill !== s('.kx-area').fill && s('.kx-line').stroke !== s('.kx-area').fill; })()"))
        page.screenshot(path=str(OUT / 'forced-colours.png'))
        page.emulate_media(media='print', forced_colors='none')
        check('print: no buttons, the attribution stays', not page.locator('.kx-buttons').is_visible() and page.locator('.kx-thanks').is_visible())
        page.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 32 else 0)


if __name__ == '__main__':
    main()
