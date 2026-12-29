#!/usr/bin/env python3
"""Check of the site kit in headless Chromium without a network and without script on the page: five widths, contrast of every text as it is
drawn, names and landmarks, the way by keyboard, questions, print, the pictures' place, the whole file, the sample of the README.

Requires pypdf besides Playwright. Usage: python scripts/qa_kit_site.py     (pictures and report: .qa-output/kit-site/)
"""
import json
import re
import shutil
import subprocess
import sys
from collections import Counter
from functools import partial
from io import BytesIO
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from PIL import Image
from playwright.sync_api import sync_playwright

from qa_local_pages import tab_takes_links
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-site'
MAKE = """import { renderSiteFile, EXAMPLE_ARTICLE, EXAMPLE_FERRY } from './components/kit/site/index.mjs';
const styles = ['/components/kit/type/type.css', '/components/kit/site/kit-site.css']; const f = (t, page = EXAMPLE_FERRY) => renderSiteFile({ ...page, theme: t }, { styles });
const long = 'Donaudampfschifffahrtsgesellschaftskapitaen'; const word = (s) => `${s} ${long}`; const pic = { src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300"><path d="M0 0h900v300H0z"/></svg>'), alt: 'x', width: 900, height: 300, caption: word('Caption') };
const odd = renderSiteFile({ name: word('Name'), description: 'd', logo: { ...pic, caption: undefined }, nav: Array.from({ length: 7 }, (_, i) => ({ label: `Longer entry ${i}`, href: '/' })), hero: { title: word('Title'), text: word('Text'), actions: [{ label: word('Go'), href: '/' }, { label: word('Or'), href: '/' }], picture: pic }, footer: { text: word('Foot'), links: [{ label: long, href: '/' }] }, sections: ['plain', 'tint', 'strong'].flatMap((tone) => [
  { type: 'text', tone, title: word('Text'), body: [word('Body **bold**'), 'See [' + long + '](https://example.com/' + long + ').', { heading: word('Heading') }, { code: long + long + long }, { note: word('Note') }, { list: [long, word('b')] }, { quote: word('Quote'), by: long }, { table: { caption: word('Table'), columns: [long, long], rows: [[long, 1]] } }] }, { type: 'pictures', tone, items: [pic] }, { type: 'rows', tone, title: 'Rows', items: [{ title: word('Row'), text: long, picture: pic, link: { label: long, href: '/' } }] }, { type: 'compare', tone, title: 'C', columns: [long, 'b', 'c', 'd'], rows: [[long, true, false, long, 'x']] }, { type: 'questions', tone, title: 'Q', items: [{ question: word('Why'), answer: word('So') }] }, { type: 'figures', tone, items: [{ value: '1,234,567,890', label: long, note: long }] }]) }, { styles });
const shot = (i, w, h) => ({ src: `shot-${i}-${w}x${h}.svg`, alt: `Picture ${i}`, width: w, height: h, caption: `Number **${i}**` });
const gallery = renderSiteFile({ name: 'G', description: 'd', hero: { title: 'Pictures' }, sections: [{ type: 'pictures', title: 'All', ratio: '4/3', enlarge: true, items: [shot(1, 900, 300), shot(2, 300, 900), shot(3, 600, 600), shot(4, 800, 500), { video: 'none.mp4', title: 'Tour', width: 1600, height: 900 }] }, { type: 'pictures', title: 'Others', enlarge: true, items: [shot(5, 400, 300)] }, { type: 'compare', title: 'Six', pick: 'F', columns: ['A', 'B', 'C', 'D', 'E', 'F'], rows: [['Price', '1', '2', '3', '4', { value: '0.9', best: true }, '6']] }] }, { styles, scripts: ['/gallery-app.mjs'] });
const words = 'A departure is late when the boat leaves more than five minutes after the time in the timetable, and the moment is taken when the ramp goes up. '; const rest = { name: 'N', description: 'd', footer: { text: 'Foot', links: [{ label: 'Privacy', href: '/p' }, { label: 'Imprint', href: '/i' }] } };
const lengthy = renderSiteFile({ ...rest, hero: { title: 'A long article' }, sections: [{ type: 'contents' }, ...Array.from({ length: 19 }, (_, i) => ({ type: 'text', title: `Part ${i + 1} with a title that takes two lines beside the text`, tone: i === 2 ? 'strong' : 'plain', body: [words.repeat(3), words.repeat(3)] }))] }, { styles });
const offers = renderSiteFile({ ...rest, theme: 'dark', hero: { title: 'Three offers' }, sections: [{ type: 'compare', title: 'Offers', columns: ['Ardent', 'Kestrel', 'Norden'], rows: [['Price', '11,900', '12,400', '13,100'], ['Delivery to the site, unloading by crane included', true, false, true], ['Weeks from the order to the site', '12', '10', '16']] }, { type: 'compare', title: 'Six', columns: ['Alder', 'Birch', 'Cedar', 'Douglas', 'Elder', 'Fir'], rows: [['Price', '1', '2', '3', '4', '5', '6']] }, { type: 'text', title: 'By month', body: [{ table: { columns: ['Quay', ...'January February March April May June July August September October November December'.split(' ')], rows: [['North Quay', ...Array.from({ length: 12 }, (_, i) => `${i + 1},234`)]] } }] }] }, { styles });
const mixed = renderSiteFile({ ...rest, hero: { title: 'Mixed' }, sections: [{ type: 'pictures', items: [[2000, 900], [1067, 1600], [1600, 1067], [1200, 1200], [2000, 900], [1067, 1600], [900, 1600], [1600, 1200], [1067, 1600], [1600, 1067], [2000, 900], [1200, 1600]].map(([w, h], i) => ({ ...shot(i, w, h), caption: undefined })) }] }, { styles });
const short = (theme, css) => renderSiteFile({ ...rest, theme, hero: { title: 'Short', actions: [{ label: 'Go', href: '/' }] }, sections: [{ type: 'text', title: 'A', body: 'See [the terms](/terms.html) and [part A](#a).', id: 'a' }] }, { styles, css });
process.stdout.write(JSON.stringify({ light: f('light'), dark: f('dark'), auto: f('auto'), article: f('light', EXAMPLE_ARTICLE), 'article-dark': f('dark', EXAMPLE_ARTICLE), odd, gallery, long: lengthy, offers, mixed, short: short('dark', '.ku{--ku-accent:#C2410C}'), pair: short('dark', '.ku{--ku-accent:light-dark(#9A3412,#F6B594)}') }));"""
# The contrast of every text against the colour that is really under it (the nearest ground that is not transparent).
CONTRAST = """() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const lum = (p) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); }; const out = []; let n = 0; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const e = walk.currentNode.parentElement; if (!walk.currentNode.textContent.trim() || !e.getClientRects().length) continue; n += 1; let g = e; while (g && rgb(getComputedStyle(g).backgroundColor)[3] < 255) g = g.parentElement; const s = getComputedStyle(e); const [x, y] = [lum(rgb(s.color)), lum(g ? rgb(getComputedStyle(g).backgroundColor) : [255, 255, 255])].sort((p, q) => q - p); const r = (x + 0.05) / (y + 0.05); if (r < 4.5) out.push([e.textContent.slice(0, 40), r.toFixed(2)]); }
  return { n, out }; }"""


def edges(page, selector):
    """How far from the ground in the middle the left and right edge of a box that scrolls is (0 to 255), at the start and at the end of its way."""
    box = page.locator(selector).first
    out = []
    for at in (0, 99999):
        box.evaluate('(e, x) => { e.scrollLeft = x; }', at)
        shot = Image.open(BytesIO(box.screenshot(animations='disabled'))).convert('L')
        ground = [Counter(shot.getpixel((x, y)) for y in range(shot.height)).most_common(1)[0][0] for x in (1, shot.width // 2, shot.width - 2)]
        out += [abs(ground[1] - ground[0]), abs(ground[1] - ground[2])]
    return out


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def readme_sample() -> None:
    """The first code of the README, run in a folder that holds only the exported kit, as a reader would."""
    folder = OUT / 'sample'
    shutil.rmtree(folder, ignore_errors=True)
    code = re.search(r'```js\n(.*?)```', (ROOT / 'components/kit/site/README.md').read_text(encoding='utf-8'), re.S).group(1)
    subprocess.run([sys.executable, str(ROOT / 'scripts/export_component.py'), '--id', 'kit-site', '--out', str(folder)], check=True, capture_output=True)
    (folder / 'make.mjs').write_text(code, encoding='utf-8')
    subprocess.run(['node', 'make.mjs'], cwd=folder, capture_output=True)


def drawing(address: str) -> str:
    """A picture of the size that stands in its name: shot-3-1600x900.svg."""
    w, h = re.search(r'-(\d+)x(\d+)\.svg', address).groups()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}"><path fill="#446" d="M0 0h{w}v{h}H0z"/><circle cx="{int(w) // 2}" cy="{int(h) // 2}" r="{min(int(w), int(h)) // 3}" fill="#fc8"/></svg>'


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    results, skipped = [], []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    def not_run(name, why):  # only Chromium can be asked: said and counted, never as passed
        skipped.append(name)
        print(f'NOT_RUN {name}: {why}')

    made = subprocess.run(['node', '--input-type=module', '-e', MAKE], cwd=ROOT, capture_output=True, text=True, encoding='utf-8')
    if made.returncode:
        sys.exit(made.stderr)
    files = json.loads(made.stdout)
    readme_sample()
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def open_page(which, width=1440, height=900, **options):
            page = browser.new_page(viewport={'width': width, 'height': height}, **options)
            page.set_default_timeout(30000)
            page.trouble = []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' else None)
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:', 'blob:')) else None)
            page.route('**/gallery-app.mjs', lambda r: r.fulfill(content_type='text/javascript', body="import { enlargePictures } from '/components/kit/site/index.mjs'; enlargePictures(document.body); enlargePictures(document.body); document.documentElement.dataset.ready = '1';"))
            page.route('**/shot-*.svg', lambda r: r.fulfill(content_type='image/svg+xml', body=drawing(r.request.url)))
            page.route('**/none.mp4', lambda r: r.fulfill(content_type='video/mp4', body=b''))
            page.route('**/index.html', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=files[which]))
            if which == 'gallery' and browser.browser_type.name == 'firefox':  # it never ends asking for the empty film
                page.goto(f'{base}/index.html', wait_until='domcontentloaded')
                page.wait_for_timeout(800)
            else:
                page.goto(f'{base}/index.html', wait_until='networkidle')
            if options.get('java_script_enabled', True):  # without script Firefox never answers a question that waits
                page.evaluate('document.fonts.ready')
            return page

        for which in ('light', 'article', 'odd', 'gallery', 'offers', 'mixed'):
            for width in (1440, 1000, 768, 390, 320):
                page = open_page(which, width)
                bad = page.evaluate("""() => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push(['page', document.documentElement.scrollWidth]); for (const e of document.querySelectorAll('.ku *')) { const r = e.getBoundingClientRect(); if (r.width && r.height && !e.closest('.ku-table table, .kp-code code, .ku-skip') && (r.right > innerWidth + 1 || r.left < -1)) out.push([e.className || e.tagName, Math.round(r.right)]); }
                  for (const e of document.querySelectorAll('header nav a, footer nav a, .ku-actions a, .ku-name, summary')) if (e.getClientRects().length && e.getBoundingClientRect().height < 44) out.push(['low', e.textContent.slice(0, 20), e.getBoundingClientRect().height]); return out; }""")
                check(f'{which} {width} px: nothing wider than the window, targets 44 px', not bad and not page.trouble, (bad[:4], page.trouble[:2]))
                page.screenshot(path=str(OUT / f'{which}-{width}.png'), full_page=True)
                page.close()
        for which in ('light', 'dark', 'auto', 'article', 'article-dark', 'odd'):
            page = open_page(which, color_scheme='dark' if which == 'auto' else 'light')
            page.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
            low = page.evaluate(CONTRAST)
            check(f'{which}: contrast of all {low["n"]} texts is 4.5 or more', not low['out'] and low['n'] > 40, low['out'][:5])
            if which in ('dark', 'auto'):
                bands = page.evaluate("['.ku', '[data-tone=tint]', '[data-tone=strong]'].map((s) => getComputedStyle(document.querySelector(s)).backgroundColor)")
                check(f'{which}: the page is dark, tint and strong are other grounds', bands == ['rgb(18, 22, 29)', 'rgb(26, 32, 41)', 'rgb(34, 58, 99)'], bands)
            if 'dark' in which:
                page.screenshot(path=str(OUT / f'{which}.png'), full_page=True)
            page.close()

        page = open_page('light')
        marks = page.evaluate("[...document.querySelectorAll('header, main, footer, nav')].map((e) => e.tagName + (e.getAttribute('aria-label') ?? ''))")
        check('landmarks', page.get_by_role('banner').count() == 1 and page.get_by_role('main').count() == 1 and page.get_by_role('contentinfo').count() == 1 and page.get_by_role('navigation', name='Main').count() == 1 and page.get_by_role('navigation', name='Footer').count() == 1, marks)
        links = tab_takes_links(browser)
        if links:
            page.keyboard.press('Tab')
            first = page.evaluate("[document.activeElement.className, document.activeElement.getBoundingClientRect().top >= 0]")
            page.keyboard.press('Enter')
            page.keyboard.press('Tab')
            after = page.evaluate('document.activeElement.textContent')
            check('the first Tab offers the way past the head', first == ['ku-skip', True] and after == 'See the lines', (first, after))
        else:
            not_run('the first Tab offers the way past the head', 'Tab leaves out links in this browser')
        shift = page.evaluate("new Promise((ok) => { let s = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) s += e.value; }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => ok(s), 300); })")
        check('pictures keep their place while they load', shift < 0.01, shift)
        summary = page.get_by_text('Can I take my dog?')
        summary.focus()
        page.keyboard.press('Enter')
        check('a question opens by keyboard', page.get_by_text('Yes, on a lead').is_visible())
        page.get_by_role('navigation', name='Main').get_by_role('link', name='Weather').click()
        top = page.evaluate("document.querySelector('#weather').getBoundingClientRect().top")
        check('a link of the head goes to its section', page.url.endswith('#weather') and abs(top) < 60, top)
        shares = page.evaluate("[...document.querySelectorAll('.ku-row')].map((r) => +(r.querySelector('img').clientWidth / r.clientWidth).toFixed(2))")
        check('pictures of rows take nearly half of the row', len(shares) == 2 and min(shares) > 0.4, shares)
        page.evaluate('document.activeElement.blur()')
        if browser.browser_type.name == 'firefox':
            page.locator('.ku-skip').focus()  # Firefox starts every round of Tab at the section the address names, not at the top
        rings = {}
        for _ in range(40):
            page.keyboard.press('Tab')
            kind, ring = page.evaluate("(() => { const e = document.activeElement; const s = getComputedStyle(e); return [e.className || e.tagName, s.outlineStyle === 'solid' && parseFloat(s.outlineWidth) >= 2]; })()")
            rings[kind] = rings.get(kind, True) and ring
        check('whatever the Tab reaches has a ring', all(rings.get(k) for k in ('SUMMARY', 'ku-table', *(('A', 'ku-first') if links else ()))) and all(v for k, v in rings.items() if k != 'BODY'), rings)
        page.emulate_media(media='print')
        page.wait_for_timeout(100)
        there = page.evaluate("[...document.querySelectorAll('.ku img, .ku-table')].map((e) => e.checkVisibility() && e.getBoundingClientRect().height > 20)")
        check('on paper: all pictures and tables', len(there) == 4 and all(there), there)
        seen = page.evaluate("[...document.querySelectorAll('details > div')].every((d) => d.checkVisibility({ contentVisibilityAuto: true })) && getComputedStyle(document.querySelector('nav')).display === 'none'")
        check('on paper: all answers, no navigation', seen)
        page.close()
        page = open_page('gallery')
        page.wait_for_function("document.documentElement.dataset.ready === '1'")
        shapes = page.evaluate("[...document.querySelectorAll('.ku-pictures[style] img')].map((e) => +(e.clientWidth / e.clientHeight).toFixed(2))")
        check('pictures of three shapes make an even grid', len(shapes) == 4 and set(shapes) == {1.33}, shapes)
        film = page.evaluate("(() => { const e = document.querySelector('.ku-pictures[style] video'); return +(e.clientWidth / e.clientHeight).toFixed(2); })()")
        check('a film stands in the grid like the pictures', film == 1.33, film)
        page.get_by_role('link', name='Picture 2').click()
        box = page.get_by_role('dialog', name='Picture')
        said = lambda: (box.locator('img').get_attribute('alt'), box.locator('figcaption').inner_text(), box.locator('span').inner_text())  # noqa: E731
        first = said()
        page.wait_for_function("document.querySelector('.ku-look img').complete")
        whole = page.evaluate("(() => { const r = document.querySelector('.ku-look').getBoundingClientRect(); const i = document.querySelector('.ku-look img').getBoundingClientRect(); return r.width === innerWidth && i.bottom < r.bottom && i.height > 500; })()")
        page.screenshot(path=str(OUT / 'enlarged.png'))
        was = page.evaluate('scrollY')
        page.mouse.move(700, 400)
        page.mouse.wheel(0, 900)
        page.wait_for_timeout(300)
        only = page.evaluate("[document.querySelectorAll('dialog[open]').length, scrollY]")
        check('asked for twice it opens once, and the page behind stays', only == [1, was], (only, was))
        page.keyboard.press('ArrowRight')
        second = said()
        box.get_by_role('button', name='Next picture').click()
        box.get_by_role('button', name='Next picture').click()
        round_trip = said()
        page.keyboard.press('Escape')
        page.wait_for_function("!document.querySelector('.ku-look img').hasAttribute('src')")  # the browser tells of the closing a moment after it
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

        page = open_page('offers', 390)
        room = page.evaluate("""(() => { const t = document.querySelector('.ku-table'); const names = t.querySelector('tbody th'); const cells = [...t.querySelectorAll('tbody tr:first-child td')]; const seen = cells.map(() => 0); for (let x = 0; x <= t.scrollWidth; x += 5) { t.scrollLeft = x; const left = names.getBoundingClientRect().right; const right = t.getBoundingClientRect().right; cells.forEach((c, i) => { const r = c.getBoundingClientRect(); seen[i] = Math.max(seen[i], (Math.min(r.right, right) - Math.max(r.left, left)) / r.width); }); } return [+(names.offsetWidth / t.clientWidth).toFixed(2), ...seen.map((v) => +v.toFixed(2))]; })()""")
        check('390 px: beside the names of the rows each column can be seen whole', room[0] <= 0.42 and min(room[1:]) >= 0.99, room)
        page.close()

        page = open_page('offers', 390)
        shade = edges(page, '.ku-table')
        check('390 px: a table shows at its edge that it goes on, and that it ends', shade[1] > 15 and shade[3] < 3, shade)
        page.set_viewport_size({'width': 1440, 'height': 900})
        shade = edges(page, '.ku-table')
        check('1440 px: a table that has room casts no shadow', max(shade) < 3, shade)
        page.close()

        page = open_page('mixed')
        shapes = page.evaluate("[...document.querySelectorAll('.ku-pictures img')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), Math.abs(r.width / r.height - e.getAttribute('width') / e.getAttribute('height')) < 0.02]; })")
        rows = {}
        for top, height, whole_picture in shapes:
            rows.setdefault(top, set()).add(height)
        check('pictures of twelve shapes: whole, and in even rows', len(shapes) == 12 and all(s[2] for s in shapes) and len(rows) < 6 and all(max(h) - min(h) <= 1 for h in rows.values()), (rows, shapes))
        page.close()

        for which in ('short', 'pair'):
            page = open_page(which)
            foot = page.evaluate("[document.querySelector('.ku').getBoundingClientRect().bottom >= innerHeight, getComputedStyle(document.documentElement).colorScheme, getComputedStyle(document.querySelector('.ku-first')).backgroundColor]")
            check(f'{which}: a short dark page is dark to the foot, in the colour that was asked for', foot == [True, 'dark', {'short': 'rgb(194, 65, 12)', 'pair': 'rgb(246, 181, 148)'}[which]], foot)
            page.close()

        for height in (900, 640):
            page = open_page('long', 1440, height)
            beside = page.evaluate("(() => { const n = document.querySelector('.ku-contents').getBoundingClientRect(); const p = document.querySelector('.ku-prose p').getBoundingClientRect(); return n.left > p.right && Math.abs(n.top - document.querySelector('#part-2').getBoundingClientRect().top) < 40; })()")
            # What lies under a word of the list while the strong section passes: the first ground from above that is not transparent.
            under = page.evaluate("""(() => { const s = document.querySelector('[data-tone=strong]'); window.scrollTo(0, s.offsetTop + (s.offsetParent.tagName === 'BODY' ? 0 : s.offsetParent.offsetTop)); const n = document.querySelector('.ku-contents h2'); const r = n.getBoundingClientRect(); const found = document.elementsFromPoint(r.left + 5, r.top + r.height / 2).map((e) => getComputedStyle(e).backgroundColor).find((c) => c !== 'rgba(0, 0, 0, 0)'); return [r.top >= 0 && r.top < 80, found, getComputedStyle(n).color]; })()""")
            check(f'{height} px high: the contents stand beside the text, stay, and keep a ground of their own', beside and under == [True, 'rgb(255, 255, 255)', 'rgb(27, 36, 48)'], (beside, under))
            page.evaluate('window.scrollTo(0, 1e6)')
            free = page.evaluate("[...document.querySelectorAll('.ku-foot a')].map((a) => { const r = a.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === a; })")
            check(f'{height} px high: a long list of contents leaves the footer free', free == [True, True], free)
            if height == 900:
                signs = page.evaluate("(() => { const p = document.querySelector('.ku-prose p'); const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(p).font; return Math.round(p.clientWidth * p.textContent.length / c.measureText(p.textContent).width); })()")
                check('a line of running text holds 55 to 80 signs', 55 <= signs <= 80, signs)
            page.close()

        # Paper: nothing is cut off at the edge, no heading stands alone at the foot of a sheet, a dark page prints dark on white.
        real = browser.browser_type.name == 'chromium'

        def sheets(which):
            page = open_page(which)
            if real:
                page.pdf(path=str(OUT / f'{which}.pdf'), format='A4', margin={k: '15mm' for k in ('top', 'right', 'bottom', 'left')})
            heads = page.evaluate("[...document.querySelectorAll('h2, h3')].map((e) => e.textContent.trim())")
            page.emulate_media(media='print')
            ink = page.evaluate("[getComputedStyle(document.querySelector('.ku')).backgroundColor, getComputedStyle(document.querySelector('h1')).color]")
            page.close()
            return [' '.join(s.extract_text().split()) for s in PdfReader(OUT / f'{which}.pdf').pages] if real else [], heads, ink
        text, _, ink = sheets('offers')
        lost = [w for w in 'Ardent Kestrel Norden 13,100 Alder Fir January September December 12,234'.split() if w not in ' '.join(text)]
        if real:
            check('on paper: every column of every table', not lost, lost)
        else:
            not_run('on paper: every column of every table', 'only Chromium makes a PDF here')
        check('a dark page prints dark on white', ink == ['rgb(255, 255, 255)', 'rgb(27, 36, 48)'], ink)
        for which in ('light', 'article'):
            if not real:
                not_run(f'{which} on its sheets: no heading alone at the foot, no figure without its note', 'only Chromium makes a PDF here')
                continue
            text, heads, _ = sheets(which)
            alone = [h for s in text[:-1] for h in heads if s.endswith(h)]  # the last sheet ends with the foot of the page, whose links have the same names
            split = [v for v, note in (('94.0 %', 'within five minutes'), ('412,000', 'more than the winter')) if which == 'light' and not any(v in s.replace('\u00a0', ' ') and note in s for s in text)]
            check(f'{which} on {len(text)} sheets: no heading alone at the foot, no figure without its note', len(text) > 1 and not alone and not split, (alone, split))

        page = browser.new_page()
        lost = []
        page.on('response', lambda r: lost.append(r.url) if r.status >= 400 and 'favicon' not in r.url else None)
        page.goto(f'{base}/.qa-output/kit-site/sample/index.html', wait_until='networkidle')
        drawn = page.evaluate("[document.fonts.size > 0 && document.fonts.check('16px Inter'), document.querySelector('.ku-first') && getComputedStyle(document.querySelector('.ku-first')).backgroundColor]")
        check('the sample of the README gives a finished page beside the exported kit', not lost and drawn == [True, 'rgb(29, 78, 216)'], (lost, drawn))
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
    (OUT / 'report.json').write_text(json.dumps({browser.browser_type.name: version, 'checks': results, 'not_run': skipped}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s), {len(skipped)} not run in this browser')
    sys.exit(1 if failed or len(results) + len(skipped) < 67 else 0)


if __name__ == '__main__':
    main()
