#!/usr/bin/env python3
"""Check of the diagram kit in headless Chromium without a network: the drawing against its own numbers.

The unit tests prove the layout on numbers. This proves that the browser draws the same: every text stays in its box and no wider
than computed, every line, head and point is drawn where the scene has it, no line runs through words, a wide drawing scrolls
inside its frame, the layout follows the width and keeps focus and scroll, contrast, forced colours, pages read from the right, print.

Usage: python scripts/qa_kit_diagram.py     (pictures and report: .qa-output/kit-diagram/)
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
OUT = ROOT / '.qa-output' / 'kit-diagram'
PAGE = 'components/kit/diagram/examples/gallery.html'
# Every text against the numbers of its scene (width) and against the box, label or drawing it belongs to.
TEXTS = """() => { const wide = [], out = []; let n = 0; document.querySelectorAll('.kw').forEach((kw, i) => {
  const s = window.diagrams[i].scene; const all = [...s.boxes, ...s.labels, ...s.bands].flatMap((b) => b.lines).concat(s.texts ?? []); const svg = kw.querySelector('svg').getBoundingClientRect();
  for (const t of kw.querySelectorAll('svg text:not(.kw-no)')) { n += 1; const r = t.getBoundingClientRect(); const w = t.getComputedTextLength(); const known = all.filter((a) => a.text === t.textContent).map((a) => a.w);
    if (!known.length || w > Math.max(...known) + 0.5) wide.push([t.textContent, w, known]);
    const box = (t.parentNode.tagName === 'g' ? t.parentNode.querySelector('.kw-box') : null)?.getBoundingClientRect() ?? svg; if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 1 || r.bottom > box.bottom + 1) out.push(t.textContent); } });
  return [n, wide.slice(0, 4), out.slice(0, 4)]; }"""
# Lines, heads and points as drawn, on the screen, against the numbers of the scene.
DRAWN = """() => { const bad = []; let n = 0; document.querySelectorAll('.kw').forEach((kw, i) => { const s = window.diagrams[i].scene; const svg = kw.querySelector('svg'); const o = svg.getBoundingClientRect(); const k = o.width / s.width;
  const at = (e, l) => { const m = e.getScreenCTM(); const p = e.getPointAtLength(l); return [(p.x * m.a + m.e - o.left) / k, (p.y * m.d + m.f - o.top) / k]; }; const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.6;
  const lines = svg.querySelectorAll('.kw-line'); if (lines.length !== s.lines.length) bad.push('count of lines');
  s.lines.forEach((l, j) => { n += 1; const [path, head] = lines[j].children; const [first, last, before] = [l.points[0], l.points.at(-1), l.points.at(-2)]; if (far(at(path, 0), first) || far(at(path, path.getTotalLength()), last)) bad.push(['line', l.from, l.to]);
    const tip = head && at(head, 0); const r = head?.getBBox(); const mid = r && [r.x + r.width / 2, r.y + r.height / 2]; const d = Math.hypot(last[0] - before[0], last[1] - before[1]); if (!head || far(tip, last) || Math.hypot(mid[0] - last[0] + (last[0] - before[0]) / d * 4.5, mid[1] - last[1] + (last[1] - before[1]) / d * 4.5) > 0.6) bad.push(['head', l.from, l.to]); });
  const dots = svg.querySelectorAll('.kw-dot'); if (dots.length !== (s.dots ?? []).length) bad.push('count of points'); (s.dots ?? []).forEach((d, j) => { n += 1; const r = dots[j].getBoundingClientRect(); if (far([(r.left + r.width / 2 - o.left) / k, (r.top + r.height / 2 - o.top) / k], [d.x, d.y])) bad.push(['point', d.label]); }); });
  return [n, bad.slice(0, 4)]; }"""
WORDS = "() => [...document.querySelectorAll('.kw svg text:not(.kw-no)')].map((e) => { const r = e.getBoundingClientRect(); const v = e.closest('.kw-view').getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY, e.textContent, r.left >= v.left && r.right <= v.right]; }).filter((r) => r[5])"
WIDE = "() => { const w = document.documentElement.clientWidth; return [document.documentElement.scrollWidth - w, [...document.querySelectorAll('.kw, .kw > *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > w + 0.5 || r.left < -0.5); }).map((e) => e.className).slice(0, 4)]; }"
CONTRAST = """() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const lum = (p) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); }; const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const low = []; let n = 0; for (const kw of document.querySelectorAll('.kw')) { const v = (k) => getComputedStyle(kw).getPropertyValue(k).trim(); const grounds = ['--kw-surface', '--kw-lane', '--kw-lane-odd', '--kw-box', '--kw-accent-box'];
    for (const g of grounds) { for (const ink of ['--kw-text', '--kw-muted']) { n += 1; if (ratio(v(ink), v(g)) < 4.5) low.push([ink, g, ratio(v(ink), v(g)).toFixed(2)]); } for (const ink of ['--kw-line', '--kw-accent']) { n += 1; if (ratio(v(ink), v(g)) < 3) low.push([ink, g, ratio(v(ink), v(g)).toFixed(2)]); } } }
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
            page.set_default_timeout(15000)
            page.trouble = []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' and 'favicon' not in (m.location or {}).get('url', '') else None)
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:')) else None)
            page.goto(f'{base}/{PAGE}{query}', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            return page

        def behind_words(page):
            """With the words hidden, the ground under each of them must be one plain colour: a line there would strike them out."""
            words = page.evaluate(WORDS)
            page.add_style_tag(content='.kw svg text { visibility: hidden; }')
            shot = np.asarray(Image.open(io.BytesIO(page.screenshot(full_page=True))).convert('RGB')).astype(int)
            return len(words), [name for l, t, r, b, name, _ in words if np.ptp(shot[round(t) + 2:round(b) - 1, round(l) + 2:round(r) - 2].reshape(-1, 3), axis=0).max() > 8]

        for width in (1440, 1000, 700, 390, 320):
            page = open_page(width)
            n, wide, out = page.evaluate(TEXTS)
            check(f'{width}: {n} texts are as wide as computed and stay in their boxes', n > 60 and not wide and not out, (n, wide, out))
            spill = page.evaluate(WIDE)
            n, bad = page.evaluate(DRAWN)
            check(f'{width}: {n} lines, heads and points are drawn where the scene has them', n > 25 and not bad, (n, bad))
            check(f'{width}: the page does not scroll sideways', spill == [0, []], spill)
            frames = page.evaluate("[...document.querySelectorAll('.kw-view')].map((e) => [e.scrollWidth > e.clientWidth + 1, e.hasAttribute('tabindex')])")
            check(f'{width}: a frame that scrolls can be reached by keyboard, the others are no stops', all(a == b for a, b in frames), frames)
            check(f'{width}: no errors', not page.trouble, page.trouble[:3])
            page.screenshot(path=str(OUT / f'gallery-{width}.png'), full_page=True)
            if width in (1440, 390):
                n, struck = behind_words(page)
                check(f'{width}: nothing runs through {n} texts', n > 40 and not struck, (n, struck))
            page.close()

        page = open_page(320)
        view = page.locator('.kw-view').nth(2)
        for _ in range(12):
            page.keyboard.press('Tab')
            if view.evaluate('(e) => e === document.activeElement'):
                break
        ring = view.evaluate("(e) => { const s = getComputedStyle(e); return [e === document.activeElement, s.outlineStyle, parseFloat(s.outlineWidth), s.outlineColor !== getComputedStyle(e.parentElement).backgroundColor]; }")
        check('a frame reached by keyboard shows its outline', ring == [True, 'solid', 2, True], ring)
        view.evaluate("(e) => { e.scrollLeft = 60; window.before = e.firstChild; }")
        page.set_viewport_size({'width': 330, 'height': 900})
        page.wait_for_timeout(200)
        kept = view.evaluate('(e) => [e.firstChild !== window.before, e === document.activeElement, e.scrollLeft]')
        check('a new layout keeps the focus and the scroll position', kept == [True, True, 60], kept)
        page.close()

        page = open_page(1440)
        ways = [page.evaluate('window.diagrams[0].scene.direction')]
        page.locator('.kw-text summary').first.click()
        page.set_viewport_size({'width': 600, 'height': 900})
        page.wait_for_timeout(200)
        ways.append(page.evaluate('window.diagrams[0].scene.direction'))
        check('the flow turns downwards in a narrow place', ways == ['right', 'down'], ways)
        check('the text version stays open over a new layout', page.locator('.kw-text').first.evaluate('(e) => e.open'))
        page.evaluate("window.diagrams[0].update({ type: 'flow', nodes: [{ id: 'a', label: 'Only one' }] })")
        check('update draws the new input', page.locator('.kw').first.locator('.kw-box').count() == 1)
        refused = page.evaluate("(() => { try { window.diagrams[0].update({ type: 'flow', nodes: [] }); return 'taken'; } catch (e) { return e.name; } })()")
        check('a refused update leaves the drawing', refused == 'DiagramError' and page.locator('.kw').first.locator('.kw-box').count() == 1, refused)
        page.set_viewport_size({'width': 1440, 'height': 900})
        widths = page.evaluate("[undefined, 300, undefined].map((width) => { window.diagrams[2].update(undefined, { width }); return window.diagrams[2].scene.width; })")
        check('update takes a width and gives it back', widths[1] < widths[0] == widths[2], widths)
        page.evaluate("window.diagrams[0].update(undefined, { theme: 'dark' })")
        page.evaluate("(() => { try { window.diagrams[0].update({ type: 'flow', nodes: [] }, { headingLevel: 5 }); } catch { /* refused */ } })()")
        page.evaluate("window.diagrams[0].update({ type: 'flow', title: 'Next', nodes: [{ id: 'a', label: 'Only one' }] }, { width: 300 })")
        kept = page.evaluate("[document.querySelector('.kw').dataset.theme, document.querySelector('.kw-title').tagName]")
        check('update keeps earlier options, not those of a refused call', kept == ['dark', 'H3'], kept)
        page.evaluate('window.diagrams[0].destroy()')
        page.evaluate("window.diagrams[0].update({ type: 'flow', nodes: [{ id: 'a', label: 'Back' }] })")
        page.set_viewport_size({'width': 1200, 'height': 900})
        page.wait_for_timeout(100)
        check('destroy leaves nothing behind', page.locator('.kw').count() == 4 and not page.trouble, page.trouble[:3])
        page.close()

        for name, query in (('light', ''), ('dark', '?theme=dark')):
            page = open_page(1440, query)
            n, low = page.evaluate(CONTRAST)
            check(f'contrast {name}: text 4.5, lines 3 on every ground', n == 100 and not low, (n, low))
            if query:
                page.screenshot(path=str(OUT / 'dark.png'), full_page=True)
            page.close()
        page = open_page(1440, forced_colors='active')
        same = page.evaluate("(() => { const s = (q) => getComputedStyle(document.querySelector(q)); return [s('.kw-box').stroke !== s('.kw-box').fill, s('.kw-head').fill !== s('.kw').backgroundColor]; })()")
        check('forced colours: boxes keep an edge, heads are seen', same == [True, True], same)
        page.screenshot(path=str(OUT / 'forced-colours.png'), full_page=True)
        n, struck = behind_words(page)
        check(f'forced colours: nothing runs through {n} texts', n > 40 and not struck, (n, struck))
        page.close()

        page = open_page(1440)
        page.evaluate("document.documentElement.dir = 'rtl'")
        page.wait_for_timeout(100)
        n, wide, out = page.evaluate(TEXTS)
        _, bad = page.evaluate(DRAWN)
        side = page.evaluate("[...document.querySelectorAll('.kw-svg')].map((e) => Math.round(e.parentElement.getBoundingClientRect().right - e.getBoundingClientRect().right))")
        check('a page read from the right: texts stay where they belong, the drawing begins at the right', n > 60 and not wide and not out and not bad and side == [0] * 5, (wide, out, bad, side))
        page.screenshot(path=str(OUT / 'rtl.png'), full_page=True)
        page.close()

        # Paper: A4 without margins is 794 px wide. Light also for a dark theme, whole also with ten people in a row, and really there.
        ten = "window.diagrams[2].update({ type: 'sequence', title: 'Ten desks', participants: Array.from({ length: 10 }, (_, i) => ({ id: 'd' + i, label: 'Department ' + (i + 1) })), messages: Array.from({ length: 9 }, (_, i) => ({ from: 'd' + i, to: 'd' + (i + 1), label: 'passes the signed form on' })) })"
        for name, query, options in (('light', '', {}), ('dark', '?theme=dark', {}), ('auto in a dark system', '?theme=auto', {'color_scheme': 'dark'})):
            page = open_page(794, query, **options)
            page.evaluate(ten)
            wide = page.evaluate('window.diagrams[2].scene.width')
            page.emulate_media(media='print')
            page.wait_for_timeout(100)
            _, low = page.evaluate(CONTRAST)
            white = page.evaluate("getComputedStyle(document.querySelector('.kw')).getPropertyValue('--kw-surface').trim()")
            cut = page.evaluate("[...document.querySelectorAll('.kw-svg')].filter((e) => { const r = e.getBoundingClientRect(); return r.width < 100 || r.right > innerWidth || getComputedStyle(e.parentElement).overflowX !== 'visible'; }).length")
            blank = [i for i in range(5) if cut or np.asarray(Image.open(io.BytesIO(page.locator('.kw-view').nth(i).screenshot())).convert('L')).min() > 120]
            check(f'print, {name}: light, whole and not empty, without the text version', wide > 1000 and not low and white == '#FFFFFF' and not cut and not blank and not page.locator('.kw-text').first.is_visible(), (wide, low, white, cut, blank))
            page.pdf(path=str(OUT / f'print-{name.split()[0]}.pdf'), format='A4')
            page.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 44 else 0)


if __name__ == '__main__':
    main()
