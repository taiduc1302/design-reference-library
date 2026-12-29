#!/usr/bin/env python3
"""Browser check of the icon kit and the type kit (headless Chromium, no network).

- Both example pages at 1440, 390 and 320 px: no page overflow, nothing outside its box, no console error, no request
  to another origin.
- Icons: all are drawn (ink inside the box at 16 px, nothing cut at 24 px) and follow the text colour, forced colours too.
- Type: both font files are loaded and used, every digit has one width with .kt-num and not without it, the slashed
  zero differs from the plain one, and the optical size axis is live.
- Legacy tokens: a page that links tokens/design-tokens.css is drawn in the vendored face.

Usage: python scripts/qa_kit_foundations.py     (report and pictures: .qa-output/kit-foundations/)
"""
import io
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-foundations'
ICONS, TYPE = 'components/kit/icons/examples/gallery.html', 'components/kit/type/examples/specimen.html'
OVERFLOW = """() => { const w = document.documentElement.clientWidth; const out = [];
  if (document.documentElement.scrollWidth > w) out.push(`page ${document.documentElement.scrollWidth} of ${w}`);
  for (const e of document.querySelectorAll('body *')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -0.5 || r.right > w + 0.5)) out.push(`${e.tagName} ${Math.round(r.left)}..${Math.round(r.right)}`); }
  return out.slice(0, 5); }"""
WIDTH = """([text, cls, features]) => { const s = document.createElement('span'); s.className = cls; s.style.cssText = 'position:absolute;white-space:pre;font-size:32px;' + (features || ''); s.textContent = text; document.body.append(s); const w = s.getBoundingClientRect().width; s.remove(); return w; }"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def ink(page, locator):
    """Dark pixels of an element's picture: (count, touches the edge)."""
    grey = np.asarray(Image.open(io.BytesIO(locator.screenshot())).convert('L')).astype(int)
    marks = np.abs(grey - int(np.median(grey))) > 60
    return int(marks.sum()), bool(marks[0].any() or marks[-1].any() or marks[:, 0].any() or marks[:, -1].any())


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    results = []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    with sync_playwright() as p:
        browser = p.chromium.launch()

        def open_page(path, width, **options):
            page = browser.new_page(viewport={'width': width, 'height': 900}, **options)
            page.trouble = []
            page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' and 'favicon' not in (m.location or {}).get('url', '') else None)
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('request', lambda r: page.trouble.append(f'request {r.url}') if not r.url.startswith((base, 'data:', 'blob:')) else None)
            page.goto(f'{base}/{path}', wait_until='networkidle')
            page.evaluate('document.fonts.ready')
            return page

        for width in (1440, 390, 320):
            for name, path in (('icons', ICONS), ('type', TYPE)):
                page = open_page(path, width)
                over = page.evaluate(OVERFLOW)
                check(f'{name} {width}: nothing outside the page', not over, over)
                check(f'{name} {width}: no errors, no other origin', not page.trouble, page.trouble[:3])
                page.screenshot(path=str(OUT / f'{name}-{width}.png'), full_page=True)
                page.close()

        page = open_page(ICONS, 1440)
        count = page.locator('li[data-icon]').count()
        names = page.evaluate("import('/components/kit/icons/index.mjs').then((m) => m.ICON_NAMES.length)")
        check('icons: the gallery shows every icon', count == names and count > 0, f'{count} of {names}')
        spin = [page.evaluate("getComputedStyle(document.querySelector('.ki--spin')).animationName")]
        page.emulate_media(reduced_motion='reduce')
        spin.append(page.evaluate("getComputedStyle(document.querySelector('.ki--spin')).animationName"))
        check('icons: the loader turns, and stands still under reduced motion', spin == ['ki-spin', 'none'], spin)
        # One strip instead of 82 pictures: each icon in its own white cell with a 4 px margin.
        page.evaluate("""() => import('/components/kit/icons/index.mjs').then((m) => { document.body.innerHTML = '<div id="strip" style="display:grid;grid-template-columns:repeat(12,32px);width:384px;background:#fff;color:#000">'
            + m.ICON_NAMES.map((n) => `<div style="width:32px;height:32px;display:grid;place-items:center">${m.renderIcon(n)}</div>`).join('') + '</div>'; })""")
        strip = np.asarray(Image.open(io.BytesIO(page.locator('#strip').screenshot())).convert('L')).astype(int)
        order = page.evaluate("import('/components/kit/icons/index.mjs').then((m) => m.ICON_NAMES)")
        empty, cut = [], []
        for i, name in enumerate(order):
            cell = strip[i // 12 * 32:i // 12 * 32 + 32, i % 12 * 32:i % 12 * 32 + 32] < 128
            if cell.sum() < 8:
                empty.append(name)
            if cell[:4].any() or cell[-4:].any() or cell[:, :4].any() or cell[:, -4:].any():
                cut.append(name)
        check('icons: every drawing has ink', not empty, empty)
        check('icons: every drawing stays inside its box', not cut, cut)
        page.close()

        page = open_page(ICONS, 1440, forced_colors='active')
        same = page.evaluate("(() => { const s = document.querySelector('li svg'); return [getComputedStyle(s).stroke, getComputedStyle(s.parentElement).color]; })()")
        check('icons: forced colours give the text colour', same[0] == same[1], same)
        check('icons: visible in forced colours', ink(page, page.locator('li[data-icon="ship"] svg').last)[0] > 20)
        page.close()

        page = open_page(TYPE, 1440)
        page.wait_for_function("document.documentElement.dataset.font !== undefined")
        check('type: whenFontReady reports the font', page.evaluate('document.documentElement.dataset.font') == 'ready')
        faces = page.evaluate("[...document.fonts].filter((f) => f.status === 'loaded' && f.family.replaceAll('\"', '') === 'Inter').map((f) => f.unicodeRange.slice(0, 6))")
        check('type: Latin and Cyrillic files are loaded', len(faces) == 2, faces)
        digits = {d: page.evaluate(WIDTH, [d * 10, 'kt kt-num', '']) for d in '0123456789'}
        check('type: every digit has one width with kt-num', max(digits.values()) - min(digits.values()) < 0.05, digits)
        loose = [page.evaluate(WIDTH, [d * 10, 'kt', '']) for d in '18']
        check('type: digits differ in width without it (the check can fail)', abs(loose[0] - loose[1]) > 5, loose)
        optical = [page.evaluate(WIDTH, ['Harbourline', 'kt', f'font-variation-settings:"opsz" {n};']) for n in (14, 32)]
        check('type: the optical size axis is live', abs(optical[0] - optical[1]) > 1, optical)
        page.evaluate("document.body.insertAdjacentHTML('beforeend', '<p style=\"font-size:48px;margin:0\"><span class=\"kt kt-num\" id=\"z1\">A100</span> <span class=\"kt kt-code\" id=\"z2\">A100</span></p>')")
        plain, slashed = ink(page, page.locator('#z1'))[0], ink(page, page.locator('#z2'))[0]
        check('type: kt-code draws a slashed zero', slashed > plain * 1.05, (plain, slashed))
        page.close()

        page = open_page('patterns/dashboard/index.html', 1440)
        used = page.evaluate("[document.fonts.check('400 16px Inter'), [...document.fonts].some((f) => f.family.replace(/\"/g, '') === 'Inter' && f.status === 'loaded'), getComputedStyle(document.body).fontFamily]")
        check('legacy tokens: the page is drawn in the vendored face', used[0] and used[1] and used[2].startswith('Inter'), used)
        check('legacy tokens: no errors, no other origin', not page.trouble, page.trouble[:3])
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 20 else 0)


if __name__ == '__main__':
    main()
