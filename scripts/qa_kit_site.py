#!/usr/bin/env python3
"""Check of the site kit in headless Chromium without a network and without script on the page: five widths, contrast of every text as it is
drawn, names and landmarks, the way by keyboard, questions, print, the pictures' place, the whole file.

Usage: python scripts/qa_kit_site.py     (pictures and report: .qa-output/kit-site/)
"""
import json
import subprocess
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-site'
MAKE = """import { renderSiteFile, EXAMPLE_ARTICLE, EXAMPLE_FERRY } from './components/kit/site/index.mjs';
const styles = ['/components/kit/type/type.css', '/components/kit/site/kit-site.css']; const f = (t, page = EXAMPLE_FERRY) => renderSiteFile({ ...page, theme: t }, { styles });
const long = 'Donaudampfschifffahrtsgesellschaftskapitaen'; const word = (s) => `${s} ${long}`; const pic = { src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300"><path d="M0 0h900v300H0z"/></svg>'), alt: 'x', width: 900, height: 300, caption: word('Caption') };
const odd = renderSiteFile({ name: word('Name'), description: 'd', logo: { ...pic, caption: undefined }, nav: Array.from({ length: 7 }, (_, i) => ({ label: `Longer entry ${i}`, href: '/' })), hero: { title: word('Title'), text: word('Text'), actions: [{ label: word('Go'), href: '/' }, { label: word('Or'), href: '/' }], picture: pic }, footer: { text: word('Foot'), links: [{ label: long, href: '/' }] }, sections: ['plain', 'tint', 'strong'].flatMap((tone) => [
  { type: 'text', tone, title: word('Text'), body: [word('Body **bold**'), 'See [' + long + '](https://example.com/' + long + ').', { heading: word('Heading') }, { code: long + long + long }, { note: word('Note') }, { list: [long, word('b')] }, { quote: word('Quote'), by: long }, { table: { caption: word('Table'), columns: [long, long], rows: [[long, 1]] } }] }, { type: 'pictures', tone, items: [pic] }, { type: 'rows', tone, title: 'Rows', items: [{ title: word('Row'), text: long, picture: pic, link: { label: long, href: '/' } }] }, { type: 'compare', tone, title: 'C', columns: [long, 'b', 'c', 'd'], rows: [[long, true, false, long, 'x']] }, { type: 'questions', tone, title: 'Q', items: [{ question: word('Why'), answer: word('So') }] }, { type: 'figures', tone, items: [{ value: '1,234,567,890', label: long, note: long }] }]) }, { styles });
const shot = (i, w, h) => ({ src: `shot-${i}.svg`, alt: `Picture ${i}`, width: w, height: h, caption: `Number **${i}**` });
const gallery = renderSiteFile({ name: 'G', description: 'd', hero: { title: 'Pictures' }, sections: [{ type: 'pictures', title: 'All', ratio: '4/3', enlarge: true, items: [shot(1, 900, 300), shot(2, 300, 900), shot(3, 600, 600), shot(4, 800, 500), { video: 'none.mp4', title: 'Tour', width: 1600, height: 900 }] }, { type: 'pictures', title: 'Others', enlarge: true, items: [shot(5, 400, 300)] }, { type: 'compare', title: 'Six', pick: 'F', columns: ['A', 'B', 'C', 'D', 'E', 'F'], rows: [['Price', '1', '2', '3', '4', { value: '0.9', best: true }, '6']] }] }, { styles, scripts: ['/gallery-app.mjs'] });
process.stdout.write(JSON.stringify({ light: f('light'), dark: f('dark'), article: f('light', EXAMPLE_ARTICLE), 'article-dark': f('dark', EXAMPLE_ARTICLE), odd, gallery }));"""
# The contrast of every text against the colour that is really under it (the nearest ground that is not transparent).
CONTRAST = """() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const lum = (p) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); }; const out = []; let n = 0; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const e = walk.currentNode.parentElement; if (!walk.currentNode.textContent.trim() || !e.getClientRects().length) continue; n += 1; let g = e; while (g && rgb(getComputedStyle(g).backgroundColor)[3] < 255) g = g.parentElement; const s = getComputedStyle(e); const [x, y] = [lum(rgb(s.color)), lum(g ? rgb(getComputedStyle(g).backgroundColor) : [255, 255, 255])].sort((p, q) => q - p); const r = (x + 0.05) / (y + 0.05); if (r < 4.5) out.push([e.textContent.slice(0, 40), r.toFixed(2)]); }
  return { n, out }; }"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    results = []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    made = subprocess.run(['node', '--input-type=module', '-e', MAKE], cwd=ROOT, capture_output=True, text=True, encoding='utf-8')
    if made.returncode:
        sys.exit(made.stderr)
    files = json.loads(made.stdout)
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def open_page(which, width=1440, height=900, **options):
            page = browser.new_page(viewport={'width': width, 'height': height}, **options)
            page.set_default_timeout(12000)
            page.trouble = []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' else None)
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:')) else None)
            page.route('**/gallery-app.mjs', lambda r: r.fulfill(content_type='text/javascript', body="import { enlargePictures } from '/components/kit/site/index.mjs'; enlargePictures(document.body); document.documentElement.dataset.ready = '1';"))
            page.route('**/shot-*.svg', lambda r: r.fulfill(content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path fill="#446" d="M0 0h9v9H0z"/><circle cx="4" cy="4" r="3" fill="#fc8"/></svg>'))
            page.route('**/none.mp4', lambda r: r.fulfill(content_type='video/mp4', body=b''))
            page.route('**/index.html', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=files[which]))
            page.goto(f'{base}/index.html', wait_until='networkidle')
            page.evaluate('document.fonts.ready')
            return page

        for which in ('light', 'article', 'odd', 'gallery'):
            for width in (1440, 1000, 768, 390, 320):
                page = open_page(which, width)
                bad = page.evaluate("""() => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push(['page', document.documentElement.scrollWidth]); for (const e of document.querySelectorAll('.ku *')) { const r = e.getBoundingClientRect(); if (r.width && r.height && !e.closest('.ku-table table, .kp-code code, .ku-skip') && (r.right > innerWidth + 1 || r.left < -1)) out.push([e.className || e.tagName, Math.round(r.right)]); }
                  for (const e of document.querySelectorAll('header nav a, footer nav a, .ku-actions a, .ku-name, summary')) if (e.getClientRects().length && e.getBoundingClientRect().height < 44) out.push(['low', e.textContent.slice(0, 20), e.getBoundingClientRect().height]); return out; }""")
                check(f'{which} {width} px: nothing wider than the window, targets 44 px', not bad and not page.trouble, (bad[:4], page.trouble[:2]))
                page.screenshot(path=str(OUT / f'{which}-{width}.png'), full_page=True)
                page.close()
        for which in ('light', 'dark', 'article', 'article-dark', 'odd'):
            page = open_page(which)
            page.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
            low = page.evaluate(CONTRAST)
            check(f'{which}: contrast of all {low["n"]} texts is 4.5 or more', not low['out'] and low['n'] > 40, low['out'][:5])
            if 'dark' in which:
                page.screenshot(path=str(OUT / f'{which}.png'), full_page=True)
            page.close()

        page = open_page('light')
        marks = page.evaluate("[...document.querySelectorAll('header, main, footer, nav')].map((e) => e.tagName + (e.getAttribute('aria-label') ?? ''))")
        check('landmarks', page.get_by_role('banner').count() == 1 and page.get_by_role('main').count() == 1 and page.get_by_role('contentinfo').count() == 1 and page.get_by_role('navigation', name='Main').count() == 1 and page.get_by_role('navigation', name='Footer').count() == 1, marks)
        page.keyboard.press('Tab')
        first = page.evaluate("[document.activeElement.className, document.activeElement.getBoundingClientRect().top >= 0]")
        page.keyboard.press('Enter')
        page.keyboard.press('Tab')
        after = page.evaluate('document.activeElement.textContent')
        check('the first Tab offers the way past the head', first == ['ku-skip', True] and after == 'See the lines', (first, after))
        shift = page.evaluate("new Promise((ok) => { let s = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) s += e.value; }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => ok(s), 300); })")
        check('pictures keep their place while they load', shift < 0.01, shift)
        summary = page.get_by_text('Can I take my dog?')
        summary.focus()
        page.keyboard.press('Enter')
        check('a question opens by keyboard', page.get_by_text('Yes, on a lead').is_visible())
        page.get_by_role('navigation', name='Main').get_by_role('link', name='Weather').click()
        top = page.evaluate("document.querySelector('#weather').getBoundingClientRect().top")
        check('a link of the head goes to its section', page.url.endswith('#weather') and abs(top) < 60, top)
        page.emulate_media(media='print')
        page.wait_for_timeout(100)
        seen = page.evaluate("[...document.querySelectorAll('details > div')].every((d) => d.checkVisibility({ contentVisibilityAuto: true })) && getComputedStyle(document.querySelector('nav')).display === 'none'")
        check('on paper: all answers, no navigation', seen)
        page.close()
        page = open_page('gallery')
        page.wait_for_function("document.documentElement.dataset.ready === '1'")
        shapes = page.evaluate("[...document.querySelectorAll('.ku-pictures[style] img')].map((e) => +(e.clientWidth / e.clientHeight).toFixed(2))")
        check('pictures of three shapes make an even grid', len(shapes) == 4 and set(shapes) == {1.33}, shapes)
        page.get_by_role('link', name='Picture 2').click()
        box = page.get_by_role('dialog', name='Picture')
        said = lambda: (box.locator('img').get_attribute('alt'), box.locator('figcaption').inner_text(), box.locator('span').inner_text())  # noqa: E731
        first = said()
        page.wait_for_function("document.querySelector('.ku-look img').complete")
        whole = page.evaluate("(() => { const r = document.querySelector('.ku-look').getBoundingClientRect(); const i = document.querySelector('.ku-look img').getBoundingClientRect(); return r.width === innerWidth && i.bottom < r.bottom && i.height > 500; })()")
        page.screenshot(path=str(OUT / 'enlarged.png'))
        page.keyboard.press('ArrowRight')
        second = said()
        box.get_by_role('button', name='Next picture').click()
        box.get_by_role('button', name='Next picture').click()
        round_trip = said()
        page.keyboard.press('Escape')
        back = page.evaluate("[document.activeElement.querySelector('img')?.alt, document.querySelector('dialog').open]")
        check('a picture opens large, keys and buttons go on, Escape leads back', first == ('Picture 2', 'Number 2', '2 of 4') and whole and second[0] == 'Picture 3' and round_trip[2] == '1 of 4' and back == ['Picture 1', False], (first, whole, second, round_trip, back))
        page.get_by_role('link', name='Picture 5').click()
        check('a picture alone has no way on', box.get_by_role('button').count() == 1 and said()[2] == '1 of 1')
        box.get_by_role('button', name='Close').click()
        check('nothing went wrong on the gallery page', not [t for t in page.trouble if 'mp4' not in t], page.trouble[:3])
        page.close()
        page = open_page('gallery', 390)
        still = page.evaluate("(() => { const t = document.querySelector('[aria-label=\"Six\"]'); t.scrollLeft = 300; const r = t.getBoundingClientRect(); return [t.scrollLeft, Math.round(t.querySelector('tbody th').getBoundingClientRect().left - r.left)]; })()")
        check('six columns scroll, the names of the rows stay', still == [300, 0], still)
        page.close()

        page = open_page('article')
        page.get_by_role('link', name='Note 2').click()
        there = page.url.endswith('#note-2')
        page.get_by_role('link', name='Back to the text').nth(1).click()
        check('a note and back', there and page.url.endswith('#note-2-from'), page.url)
        page.get_by_role('navigation', name='Contents').get_by_role('link', name='Why five minutes').click()
        check('the list of contents leads to its section', abs(page.evaluate("document.querySelector('#part-3').getBoundingClientRect().top")) < 4, page.evaluate("[location.hash, scrollY, document.querySelector('#part-3').getBoundingClientRect().top]"))
        page.close()

        page = open_page('light', java_script_enabled=False)
        check('without script the page is whole', page.locator('section').count() == 8 and page.locator('h1').inner_text() == 'Across the bay in 25 minutes' and page.title() == 'Harbourline: ferries between five quays', page.locator('section').count())
        page.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 37 else 0)


if __name__ == '__main__':
    main()
