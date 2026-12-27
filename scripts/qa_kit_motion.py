#!/usr/bin/env python3
"""Check of the motion kit and the skeleton kit in headless Chromium without a network.

Motion: what has been seen stands still, frame by frame; later parts move once; print, the end and a jump show everything; a
sorted list travels, also from the middle of a movement; the focus stays; less motion means none; nothing is hidden without a
script. Skeleton: each block stands on what it stands for, no jump in any kind of target, overlapping and failing loads, large
tables, the README's own lines, the old content and the focus return, still with less motion, forced colours.

Usage: python scripts/qa_kit_motion.py     (pictures and report: .qa-output/kit-motion/)
"""
import json
import re
import sys
from contextlib import contextmanager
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
    results, unasked = [], []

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
            # Every animation that has run, by element: read later, so a check does not depend on its moment. One that waits is paused.
            page.add_init_script("window.runs = []; Object.defineProperty(window, 'moves', { get: () => window.runs.filter(([, a]) => a.playState !== 'paused').map(([words]) => words) }); const run = Element.prototype.animate; Element.prototype.animate = function (...a) { const moving = run.apply(this, a); window.runs.push([this.textContent.trim().slice(0, 12), moving]); return moving; };")
            page.goto(f'{base}/{path}', timeout=30000)
            if wait:
                page.wait_for_function("document.documentElement.dataset.ready === '1' && document.fonts.status === 'loaded'", timeout=30000)
            return page

        @contextmanager
        def part(name, path=MOTION, **options):
            # A group that stops half-way is a failure, and the groups after it still run.
            page = open_page(path, **options)
            page.evaluate("import('/components/kit/motion/index.mjs').then((m) => { window.km = m; return import('/components/kit/skeleton/index.mjs'); }).then((m) => { window.ks = m; window.$ = (q) => document.querySelector(q); window.frame = () => new Promise(requestAnimationFrame); })")
            try:
                yield page
                if page.trouble:
                    check(f'{name}: no errors on the page', False, page.trouble[:3])
            except Exception as error:
                if 'not in this browser' in str(error):  # said by qa_in_browser.py: only Chromium can be asked
                    unasked.append(name)
                    print(f'NOT_RUN {name}: {error}')
                else:
                    check(f'{name}: runs to its end', False, str(error).splitlines()[0])
            finally:
                page.close()

        # --- motion
        page = open_page(MOTION)
        page.wait_for_timeout(150)
        check('reveal: what is in view at the start stands still', page.evaluate('window.moves') == [], page.evaluate('window.moves'))
        hidden = page.evaluate("[...document.querySelectorAll('section')].map((s) => [s.getBoundingClientRect().top / innerHeight, getComputedStyle(s).opacity])")
        check('reveal: nothing is hidden but what comes next, less than half a window below', all(o == '1' or 1 <= top <= 1.5 for top, o in hidden) and any(o == '0' for _, o in hidden) and any(top > 1.5 for top, _ in hidden), hidden)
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
        page.evaluate('window.runs.length = 0')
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

        parts = "[...document.querySelectorAll('section')]"
        sections = """(n) => { document.body.innerHTML = Array.from({ length: n }, (_, i) => `<section style="height:300px;min-height:0;padding:0;border:0;margin:20px 0;background:#cde">Part ${i}</section>`).join(''); scrollTo(0, 0); }"""
        with part('frame by frame', height=700) as page:
            page.evaluate(sections, 9)
            # What each frame is going to paint: a part must never be fainter than it was when the reader saw it last.
            seen = page.evaluate("""async () => { const s = [...document.querySelectorAll('section')]; window.r = km.reveal(s); await frame(); await frame(); const log = s.map(() => []);
              for (let f = 0; f < 260; f += 1) { scrollBy(0, 6); s.forEach((e, i) => { const r = e.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) log[i].push(Number(getComputedStyle(e).opacity)); }); await frame(); } return log.map((k) => [k[0], Math.max(0, ...k.slice(1).map((v, i) => k[i] - v)), k.at(-1)]); }""")
            check('reveal: what has been seen never vanishes', all(back == 0 for _, back, _ in seen), seen)
            check('reveal: the parts in view stood still, the later ones came in', [first for first, _, _ in seen][:3] == [1, 1, 1] and all(first is not None and first < 0.2 and last == 1 for first, _, last in seen[3:7]), seen)
        with part('jump and way back', height=700) as page:
            page.evaluate(sections, 20)
            jump = page.evaluate("""async () => { const s = [...document.querySelectorAll('section')]; km.reveal(s); await frame(); await frame(); scrollTo(0, 99999); const least = {}; for (let f = 0; f < 30; f += 1) { s.forEach((e, i) => { const r = e.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) least[i] = Math.min(least[i] ?? 1, Number(getComputedStyle(e).opacity)); }); await frame(); } return Object.values(least); }""")
            check('reveal: what the reader jumps to is simply there', len(jump) >= 2 and set(jump) == {1}, jump)
            page.evaluate("(async () => { for (let y = scrollY; y > 0; y -= 60) { scrollTo(0, y); await frame(); } })()")
            page.wait_for_timeout(600)
            check('reveal: on the way back up nothing is left out', page.evaluate(f"{parts}.every((e) => getComputedStyle(e).opacity === '1')"))
        with part('last part', height=700) as page:
            page.evaluate(sections, 5)
            page.evaluate("document.body.style.cssText = 'margin:0;padding:0'; document.body.insertAdjacentHTML('beforeend', '<section style=\"height:16px;min-height:0;padding:0\">End</section>'); void km.reveal(document.querySelectorAll('section'))")
            for _ in range(20):
                page.mouse.wheel(0, 100)
                page.wait_for_timeout(30)
            page.wait_for_timeout(500)
            check('reveal: a low part at the end of the page comes in too', page.evaluate("[scrollY > 500, getComputedStyle($('section:last-child')).opacity]") == [True, '1'])
        with part('paper and end', height=700) as page:
            page.evaluate(sections, 9)
            opacity = f"{parts}.map((e) => getComputedStyle(e).opacity).join('')"
            page.evaluate("window.r = km.reveal(document.querySelectorAll('section')); frame().then(frame)")
            page.wait_for_timeout(100)
            waits = page.evaluate(opacity)
            page.evaluate("window.on = []; addEventListener('beforeprint', () => window.on.push([...document.querySelectorAll('section')].map((e) => getComputedStyle(e).opacity).join('')))")
            page.pdf()
            check('reveal: print shows everything', '0' in waits and page.evaluate('window.on') == ['1' * 9], (waits, page.evaluate('window.on')))
            page.evaluate("window.r.destroy(); window.r = km.reveal(document.querySelectorAll('section')); frame().then(frame)")
            page.wait_for_timeout(100)
            waits = page.evaluate(opacity)
            page.emulate_media(media='print')
            page.wait_for_timeout(100)
            check('reveal: the look of paper on the screen shows everything', '0' in waits and page.evaluate(opacity) == '1' * 9, (waits, page.evaluate(opacity)))
            page.emulate_media(media='screen')
            page.evaluate("window.r.destroy(); window.r = km.reveal(document.querySelectorAll('section')); frame().then(frame)")
            page.wait_for_timeout(100)
            waits = page.evaluate(opacity)
            page.evaluate("window.r.destroy(); window.runs.length = 0")
            after = page.evaluate(opacity)
            for _ in range(15):
                page.mouse.wheel(0, 150)
                page.wait_for_timeout(20)
            check('reveal: destroy shows everything and ends it', '0' in waits and after == '1' * 9 and page.evaluate('window.runs.length') == 0, (waits, after, page.evaluate('window.moves')))
        with part('box that scrolls', height=700) as page:
            page.evaluate("document.body.innerHTML = `<main style=\"height:400px;overflow:auto\">${Array.from({ length: 6 }, (_, i) => `<section style=\"height:300px;min-height:0;padding:0;border:0\">Part ${i}</section>`).join('')}</main>`; void km.reveal(document.querySelectorAll('section'))")
            page.wait_for_timeout(100)
            least = page.evaluate("""async () => { const m = $('main'); const s = [...m.children]; const log = s.map(() => []); for (let f = 0; f < 200; f += 1) { m.scrollTop += 6; const b = m.getBoundingClientRect(); s.forEach((e, i) => { const r = e.getBoundingClientRect(); if (r.top < b.bottom && r.bottom > b.top) log[i].push(Number(getComputedStyle(e).opacity)); }); await frame(); } return log.map((k) => [k[0], Math.max(0, ...k.slice(1).map((v, i) => k[i] - v))]); }""")
            check('reveal: the same in a box that scrolls', [k[0] for k in least[:2]] == [1, 1] and all(k[0] is not None and k[0] < 0.2 for k in least[2:]) and all(k[1] == 0 for k in least), least)
        with part('a look of its own', height=700) as page:
            page.evaluate("document.body.innerHTML = '<div style=\"height:1000px\"></div><section id=\"s\" style=\"height:200px;min-height:0;transform:rotate(-3deg) scale(0.9);translate:30px 0;opacity:0.8\">x</section><div style=\"height:1000px\"></div>'; void km.reveal($('#s'), { duration: 300 })")
            look = page.evaluate("""async () => { await frame(); scrollTo(0, 120); await frame(); await frame(); scrollTo(0, 500); const out = []; for (let i = 0; i < 40; i += 1) { await frame(); const c = getComputedStyle($('#s')); out.push([c.transform, c.translate, Number(c.opacity)]); } return out; }""")
            across = {t.split()[0] for _, t, _ in look}
            check('reveal: a part keeps the turn, the place and the opacity it has of its own', len({t for t, _, _ in look}) == 1 and across == {'30px'} and look[0][1] != '30px' and look[0][2] < 0.5 and look[-1][1:] == ['30px', 0.8], (look[0], look[-1]))
        with part('second change') as page:
            rows = "document.body.innerHTML = `<input id=\"field\"><ul id=\"l\">${[0, 1, 2, 3, 4, 5].map((i) => `<li id=\"i${i}\" data-v=\"${i}\" style=\"height:40px\"><button>row ${i}</button></li>`).join('')}</ul>`; let way = 1; window.sort = () => { way = -way; return km.moveList($('#l'), () => $('#l').append(...[...$('#l').children].sort((a, b) => way * (a.dataset.v - b.dataset.v))), { duration: 400 }); }; window.y = (q) => $(q).getBoundingClientRect().top; void 0"
            page.evaluate(rows)
            cuts = page.evaluate("""async () => { const out = []; const all = () => [0, 1, 2, 3, 4, 5].map((i) => y(`#i${i}`)); const start = all(); sort(); for (let i = 0; i < 7; i += 1) await frame(); const seen = all(); const end = sort(); await 0; await 0; await 0; const then = all(); out.push(Math.max(...seen.map((v, i) => Math.abs(v - then[i])))); for (let i = 0; i < 4; i += 1) await frame(); const a = all(); km.moveList($('#l'), () => {}); await 0; await 0; await 0; const b = all(); out.push(Math.max(...a.map((v, i) => Math.abs(v - b[i])))); await end; await frame(); await frame(); out.push(Math.max(...start.map((v, i) => Math.abs(v - all()[i])))); out.push(Math.abs(seen[0] - start[0])); return out; }""")
            check('moveList: a second change goes on from where the items are', cuts[0] < 1 and cuts[1] < 1 and cuts[2] < 1 and cuts[3] > 20, cuts)
            late = page.evaluate("""async () => { let gap; sort(); await frame(); await frame(); await km.moveList($('#l'), () => new Promise((r) => { setTimeout(async () => { const was = y('#i0'); $('#l').append($('#i5')); r(); for (let i = 0; i < 6; i += 1) await 0; gap = Math.abs(y('#i0') - was); }, 120); }), { duration: 400 }); return gap; }""")
            check('moveList: so it does when the change takes a while', late < 1, late)
        with part('focus') as page:
            page.evaluate(rows)
            page.locator('#i2 button').focus()
            page.evaluate("void (window.m = km.moveList($('#l'), () => new Promise((r) => setTimeout(() => { $('#l').append($('#i0')); r(); }, 300))))")
            page.click('#field')
            page.keyboard.type('abc')
            page.evaluate('window.m')
            page.keyboard.type('def')
            check('moveList: the reader who has moved on keeps the focus', page.input_value('#field') == 'abcdef' and page.evaluate('document.activeElement.id') == 'field', (page.input_value('#field'), page.evaluate('document.activeElement.textContent')))
            own = page.evaluate("""async () => { const e = $('#i1'); e.style.transform = 'scale(0.5)'; const m = km.moveList($('#l'), () => { $('#l').append(e); }, { duration: 200 }); const out = []; for (let i = 0; i < 20; i += 1) { await frame(); out.push(Math.round(e.getBoundingClientRect().height)); } await m; return [...new Set(out)]; }""")
            check('moveList: an item keeps the size it has of its own', len(own) == 1, own)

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
        back = page.evaluate("""async () => { const m = await import('/components/kit/skeleton/index.mjs'); const d = document.createElement('div'); d.innerHTML = '<p>Old <input value="typed"></p>'; document.body.append(d); const input = d.querySelector('input'); input.value = 'mine'; const done = m.showSkeleton(d); const covered = !d.contains(input) && d.getAttribute('aria-busy') === 'true'; done(); done('<b>late</b>'); return [covered, d.querySelector('input') === input, input.value, d.textContent.trim(), d.hasAttribute('aria-busy')]; }""")
        check('reload that fails: the same elements return, nothing is busy, a second end does nothing', back == [True, True, 'mine', 'Old', False], back)
        flash = page.evaluate("""async () => { const m = await import('/components/kit/skeleton/index.mjs'); const d = document.createElement('div'); document.body.append(d); try { m.showSkeleton(d, { like: '' }); return 'taken'; } catch (e) { return [e.name, d.hasAttribute('aria-busy')]; } }""")
        check('an example without a size is refused and leaves the target', flash == ['SkeletonError', False], flash)
        page.close()
        # Every kind of target: what stands around it keeps its place, the skeleton fills it, table columns keep their widths.
        card = '<h3>North Quay</h3><p>Closed when the wind from the east is over 14 m/s; the berth is renewed in April.</p>'
        row = '<tr><td>North Quay of the network</td><td>23</td><td>88.1 %</td></tr>'
        head = '<thead><tr><th>Quay</th><th>Days</th><th>Rate</th></tr></thead>'
        kinds = {
            'block with margins in it': ('<div id="t"></div>', card), 'figure': ('<div id="t"></div>', '<figure><div data-skeleton="block" style="height:200px"></div><figcaption>Departures by week</figcaption></figure>'),
            'block with padding': ('<div id="t" style="padding:16px"></div>', card), 'text between blocks': ('<section><p>Before</p><div id="t"></div><p>After</p></section>', card),
            'grid': ('<main id="t" style="display:grid;max-width:none;grid-template-columns:repeat(3,1fr);gap:16px"></main>', f'<article>{card}</article>' * 5), 'grid without columns': ('<main id="t" style="display:grid;grid-auto-flow:column;gap:16px"></main>', f'<article>{card}</article>' * 3),
            'flex row': ('<main id="t" style="display:flex;gap:16px"></main>', f'<article style="flex:1">{card}</article>' * 3), 'flex column': ('<main id="t" style="display:flex;flex-direction:column;align-items:center;gap:8px"></main>', card),
            'a card in a flex row': ('<div style="display:flex"><div id="t"></div><p>beside it</p></div>', '<p style="width:240px">As wide as its content</p>'), 'columns': ('<div id="t" style="columns:3"></div>', card * 3),
            'list': ('<ul id="t"></ul>', '<li>One</li><li>Two</li>'), 'body of a table': (f'<table border="1" style="width:600px">{head}<tbody id="t"></tbody></table>', row * 6), 'body of a table with joined borders': (f'<table style="width:600px;border-collapse:collapse">{head}<tbody id="t"></tbody></table>', row * 6),
            'table': ('<table id="t" border="1" style="width:600px"></table>', f'{head}<tbody>{row * 6}</tbody>'), 'row of a table': (f'<table border="1">{head}<tbody>{row}<tr id="t"></tr></tbody></table>', '<td>Old Harbour</td><td>4</td><td>88.1 %</td>'),
            'word in a line': ('<p>There are <span id="t"></span> quays</p>', '23'),
        }
        with part('kinds of target', SKELETON) as page:
            page.add_style_tag(content='article { padding: 0; }')
            page.add_style_tag(content='article :is(h3, p) { margin: 1em 0; }')
            moved = []
            for name, (body, like) in kinds.items():
                got = page.evaluate("""([body, like]) => { document.body.innerHTML = `<div style="width:900px">${body}<div id="after">after</div></div>`; const t = $('#t'); const sides = () => { const r = t.getBoundingClientRect(); return [r.left, r.top, r.width, r.height, $('#after').getBoundingClientRect().top, ...[...document.querySelectorAll('#after, p:not(#t p), thead:not(#t thead) th')].map((e) => e.getBoundingClientRect().left + e.getBoundingClientRect().width)]; };
                  const done = ks.showSkeleton(t, { like }); const a = sides(); const k = t.querySelector('.kl').getBoundingClientRect(); const cells = [...t.querySelectorAll('.kl > i')].map((e) => Math.round(e.getBoundingClientRect().left)); const c = getComputedStyle(t); done(like); const b = sides();
                  const inside = t.getBoundingClientRect().width - ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((n, q) => n + (parseFloat(c[q]) || 0), 0); const texts = [...t.querySelectorAll('td, th')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().left); });
                  return { jump: Math.max(...a.map((v, i) => Math.abs(v - b[i]))), narrow: inside - k.width, blocks: cells.length, columns: Math.max(0, ...texts.map((v, i) => Math.abs(v - (cells[i] ?? -99)))) }; }""", [body, like])
                if got['jump'] > 0.6 or got['narrow'] > 6 or not got['blocks'] or got['columns'] > 4:
                    moved.append((name, got))
            check(f'{len(kinds)} kinds of target: nothing jumps, the skeleton fills them, blocks stand under their columns', not moved, moved)
        with part('pictures of the kinds', SKELETON) as page:
            page.evaluate("""(kinds) => { document.body.innerHTML = kinds.map(([name, body], i) => `<div style="width:900px;margin-bottom:24px"><b>${name}</b>${body.replaceAll('"t"', `"t${i}"`)}</div>`).join(''); kinds.forEach(([, , like], i) => ks.showSkeleton($(`#t${i}`), { like })); }""", [[name, body, like] for name, (body, like) in kinds.items()])
            page.screenshot(path=str(OUT / 'skeleton-kinds.png'), full_page=True, animations='disabled')
        with part('large tables', SKELETON) as page:
            large = page.evaluate("""() => { document.body.innerHTML = '<div id="t"><b>old</b></div>'; const rows = (n, style = '') => `<table>${`<tr>${`<td${style}>cell</td>`.repeat(6)}</tr>`.repeat(n)}</table>`; const out = []; const old = $('#t b');
              for (const n of [60, 100, 1500]) { const done = ks.showSkeleton($('#t'), { like: rows(n) }); const blocks = [...document.querySelectorAll('.kl > i')].map((e) => e.getBoundingClientRect()); const k = $('.kl').getBoundingClientRect(); out.push([blocks.length, Math.round(k.bottom - Math.max(...blocks.map((r) => r.bottom))), Math.round(k.height / n)]); done(); }
              try { ks.showSkeleton($('#t'), { like: '<div style="height:150000px">x</div>' }); out.push('taken'); } catch (e) { out.push([e.name, e.message.startsWith('element is '), $('#t').firstChild === old && $('#t').childNodes.length === 1, $('#t').hasAttribute('aria-busy')]); } return out; }""")
            check('large tables: at most 400 blocks and none of the height empty', large[0][0] == 360 and all(100 <= blocks <= 400 and rest < 60 and high > 15 for blocks, rest, high in large[:3]), large)
            check('an example that is too high is refused by its size, the old content stays', large[3] == ['SkeletonError', True, True, False], large[3])
        with part('loads that overlap', SKELETON) as page:
            runs = page.evaluate("""() => { const out = {}; const state = (t) => [t.innerHTML.includes('class="kl"') ? 'skeleton' : t.innerHTML, t.getAttribute('aria-busy')]; const runs = { 'older, newer': ['a+', 'b+'], 'newer, older': ['b+', 'a+'], 'older, newer fails': ['a+', 'b'], 'newer fails, older': ['b', 'a+'], 'both fail': ['a', 'b'] };
              for (const [name, order] of Object.entries(runs)) { const t = document.createElement('div'); t.innerHTML = '<p>old</p>'; document.body.append(t); const ends = { a: ks.showSkeleton(t), b: ks.showSkeleton(t) }; const blocks = t.querySelectorAll('i').length; const log = [blocks > 0 ? 'covered' : 'empty']; for (const k of order) { ends[k[0]](k[1] ? `<p>${k[0]}</p>` : undefined); log.push(state(t).join(' ')); } out[name] = log; } return out; }""")
            wanted = {'older, newer': ['covered', 'skeleton true', '<p>b</p> '], 'newer, older': ['covered', '<p>b</p> ', '<p>b</p> '], 'older, newer fails': ['covered', 'skeleton true', '<p>a</p> '], 'newer fails, older': ['covered', 'skeleton true', '<p>a</p> '], 'both fail': ['covered', 'skeleton true', '<p>old</p> ']}
            check('loads that overlap: the newest counts, nothing stays busy', runs == wanted, {k: v for k, v in runs.items() if v != wanted[k]})
        with part('the button of the example', SKELETON) as page:
            page.click('#reload')
            page.wait_for_timeout(200)
            page.click('#reload')
            page.wait_for_timeout(1300)
            check('the example: loading again twice ends', page.locator('[aria-busy], .kl').count() == 0 and page.locator('article h2').count() == 3, page.locator('[aria-busy]').count())
        with part('lines of the README', SKELETON) as page:
            text = (ROOT / 'components/kit/skeleton/README.md').read_text(encoding='utf-8')
            lines = re.search(r'```js\n(.*?)```', text, re.S).group(1)
            lines = re.sub(r'^import .*$', '', lines, flags=re.M).replace('const back', 'await gone; const back')
            left = page.evaluate("""async (lines) => { const out = []; for (const how of ['fails', 'comes']) { document.body.innerHTML = '<div id="t"></div>'; const card = $('#t'); const load = async () => { if (how === 'fails') throw new Error('offline'); return 'new'; };
              const run = new (Object.getPrototypeOf(async () => {}).constructor)('showSkeleton', 'card', 'renderStatCard', 'exampleData', 'load', 'reload', 'gone', lines); try { await run(ks.showSkeleton, card, (d) => `<p>${d}</p>`, 'example', load, load, null); } catch (e) { out.push(String(e)); } out.push([card.querySelectorAll('.kl').length, card.hasAttribute('aria-busy'), card.textContent !== 'example' && card.textContent.length > 2]); } return out; }""", lines)
            check('the lines of the README leave no skeleton, whether the load fails or not', left == [[0, False, True]] * 2, left)
        with part('focus in the card', SKELETON) as page:
            spots = page.evaluate("""() => { document.body.innerHTML = '<div id="t"><button id="re">Reload</button><p>old</p></div><input id="field">'; const t = $('#t'); const out = []; const now = () => document.activeElement.id || document.activeElement.tagName;
              const run = (end, between) => { t.innerHTML = '<button id="re">Reload</button><p>old</p>'; $('#re').focus(); const done = ks.showSkeleton(t); out.push(now()); between?.(); done(end); out.push(now()); }; run(); run('<button id="re">Reload</button><p>new</p>'); run('<p>new</p>'); run(undefined, () => $('#field').focus()); return out; }""")
            check('the focus returns to its control, or to the new one with its id, but not from where the reader has moved it', spots == ['BODY', 're', 'BODY', 're', 'BODY', 'BODY', 'BODY', 'field'], spots)
        with part('what done takes', SKELETON) as page:
            took = page.evaluate("""() => { document.body.innerHTML = '<div id="t"><p>old</p></div>'; const t = $('#t'); const node = Object.assign(document.createElement('p'), { textContent: 'new' }); return [node, document.createTextNode('words'), null, 5].map((v) => { t.innerHTML = '<p>old</p>'; const done = ks.showSkeleton(t); try { done(v); return [t.textContent, t.hasAttribute('aria-busy')]; } catch (e) { return [e.name, e.message.startsWith('done takes'), t.textContent, t.hasAttribute('aria-busy')]; } }); }""")
            check('done takes a node; anything else is refused by name and leaves no skeleton', took == [['new', False], ['words', False]] + [['SkeletonError', True, 'old', False]] * 2, took)
        with part('shape as a string', SKELETON, color_scheme='dark') as page:
            page.evaluate("document.body.innerHTML = '<div id=\"t\" data-theme=\"auto\"><article style=\"padding:16px;width:300px\"><h3>North</h3><p>Text</p></article></div>'")
            high = page.evaluate("(() => { const a = $('article'); const h = a.offsetHeight; $('#t').innerHTML = ks.renderSkeleton(ks.measureShape(a)); return [h, $('.kl').offsetHeight, getComputedStyle($('.kl > i')).backgroundColor]; })()")
            check('renderSkeleton in the place of the measured element is as high; theme auto is dark in the dark', high[0] == high[1] and high[2] == 'rgb(42, 50, 62)', high)
        page = open_page(f'{SKELETON}?hold', reduced_motion='reduce', forced_colors='active')
        look = page.evaluate("(() => { const s = getComputedStyle(document.querySelector('.kl > i')); return [s.animationName, s.borderTopStyle]; })()")
        check('less motion: still; forced colours: an outline', look == ['none', 'solid'], look)
        page.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f"{len(results)} checks, {failed} failure(s){f', {len(unasked)} group(s) not run in this browser' if unasked else ''}")
    sys.exit(1 if failed or len(results) < 49 and not unasked else 0)


if __name__ == '__main__':
    main()
