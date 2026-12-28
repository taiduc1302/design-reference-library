#!/usr/bin/env python3
"""Check of gallery/workbench.html in headless Chromium without a network: every item and every example draws; the copied page code and the
copied HTML have the size, the elements and the words of the preview, in a page beside a real export; own data, wrong data, hostile text and messages;
what is copied while something is wrong; search, widths, links, the way back; keyboard; the page on a phone.

Usage: python scripts/qa_workbench.py [--only id,id]     (pictures and report: .qa-output/workbench/)
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import traceback
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import TimeoutError as PlaywrightTimeout, sync_playwright

from qa_local_pages import FIELDS_JS

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'workbench'
DRAWN = "document.querySelector('#main').getAttribute('aria-busy') === 'false'"
WORKERS = 2


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            pass  # a page was left while a file was on its way


def new_page(browser, base, width=1440, height=900):
    context = browser.new_context(viewport={'width': width, 'height': height}, permissions=['clipboard-read', 'clipboard-write'])
    page = context.new_page()
    page.set_default_timeout(30000)  # a busy computer is not a fault of the page
    page.trouble = []
    page.on('pageerror', lambda e: page.trouble.append(str(e)))
    page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' and not any(s in m.text for s in ('Content-Security-Policy: The page', 'Refused to execute a script for an inline event handler')) else None)  # Firefox and Safari say that they blocked the script of a pasted text, as they should
    page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:', 'blob:', 'about:')) else None)
    return page


# Size of the host, elements, words, and where the first element lies in the host: one that is laid over a page must stay in its box, unless it is fixed to the window by design.
PICTURE = """(h) => { const r = h.getBoundingClientRect(); const e = h.firstElementChild; const f = e && getComputedStyle(e).position !== 'fixed' ? e.getBoundingClientRect() : r;
  return [Math.round(r.width), Math.round(r.height), h.querySelectorAll('*').length, h.innerText.replace(/\\s+/g, ' ').trim(), [f.x - r.x, f.y - r.y, f.width, f.height].map(Math.round)]; }"""


def copied(page, what):
    page.evaluate("document.querySelector('#copied').textContent = ''; navigator.clipboard.writeText('nothing')")
    page.locator(f'[data-copy={what}]').click()
    said = page.wait_for_function("document.querySelector('#copied').textContent").json_value()  # kept as it is seen: the word goes away after four seconds
    return page.evaluate('navigator.clipboard.readText()').replace('\r\n', '\n'), said


def paste(copy, project, *texts, motion='no-preference'):
    """A plain page of the project, beside the folder that the export wrote, with the copied text in it. Margin and font are those of the preview."""
    # A new name each time: a file changed twice within a second would come from the browser's cache.
    copy.pasted = getattr(copy, 'pasted', 0) + 1
    name = f'pasted-{id(copy)}-{copy.pasted}.html'
    copy.emulate_media(reduced_motion=motion)
    (Path(copy.folder) / name).write_text('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><body style="margin:16px;font:14px/1.5 system-ui,sans-serif">' + ''.join(texts), encoding='utf-8')
    copy.trouble.clear()
    copy.goto(f'{project}/{name}')
    copy.evaluate('document.fonts.ready.then(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(null)))))')
    return copy.locator('body > div').evaluate_all('(l) => l.map(' + PICTURE + ')')


class Results(list):
    """The checks of one part, printed as they come: a run that is stopped has said what it saw."""
    def append(self, row):
        super().append(row)
        name, ok, detail = row
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}", flush=True)


def near(a, b):
    return all(abs(x - y) <= 1 for x, y in zip(a[:2] + a[4], b[:2] + b[4])) and a[2:4] == b[2:4]


def items_part(base, project, folder, ids):
    """Every example of the given items: drawn without an error, and the copied code and HTML give the same picture."""
    results = Results()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        copy = new_page(browser, project, 768)
        copy.folder = folder
        for item in ids:
            page = new_page(browser, base)
            try:
                page.goto(f'{base}/gallery/workbench.html?id={item}&width=768')
                page.wait_for_function(DRAWN)
                names = page.locator('#example option').evaluate_all('(l) => l.map((o) => o.value)')
                bad = []
                for name in names:
                    page.select_option('#example', name)
                    page.wait_for_function(DRAWN)
                    page.wait_for_function('(want) => document.querySelector("#main").dataset.drawn?.startsWith(want) || !document.querySelector("#error").hidden', arg=f'{item}/{name}/')
                    error = page.locator('#error').inner_text() if page.locator('#error').is_visible() else ''
                    size = page.frame_locator('#preview').locator('#host').evaluate('(h) => [h.scrollWidth, h.scrollHeight, h.childNodes.length]')
                    if error or not size[2] or size[1] < 8:
                        bad.append((name, error, size))
                    if name in (names[0], names[-1]):
                        whole = page.evaluate("document.querySelector('#preview').contentDocument.body.dataset.host") == 'page'
                        # Copied at once, while a number may still count up. Compared with the same item drawn without motion.
                        text, _ = copied(page, 'code')
                        html, said = copied(page, 'html')
                        page.emulate_media(reduced_motion='reduce')
                        page.select_option('#example', name)
                        page.wait_for_function(DRAWN)
                        want = page.frame_locator('#preview').locator('#host').evaluate(PICTURE)
                        page.emulate_media(reduced_motion='no-preference')
                        got = paste(copy, project, text, motion='reduce')
                        # A page that fills the window is 32 px narrower here (the margin) and draws its parts while it is scrolled: compared by its opening.
                        if len(got) != 1 or copy.trouble or not (got[0][2] > min(100, want[2] * 0.9) if whole else near(got[0], want)):
                            bad.append((name, 'page code', want, got, copy.trouble[:2]))
                        got = paste(copy, project, html)
                        if said != 'Copied' or len(got) != 1 or copy.trouble or '<script' in html or base in html or not (len(got[0][3]) >= len(want[3]) if whole else near(got[0], want)):
                            bad.append((name, 'drawn HTML', said, want, got, copy.trouble[:2]))
                        hidden = copy.evaluate("[...document.querySelectorAll('h1, h2, h3, p')].filter((e) => e.innerText.trim() && !e.checkVisibility({ opacityProperty: true })).length") if whole else 0
                        if hidden:
                            bad.append((name, 'drawn HTML: texts that cannot be seen', hidden))
                            copy.screenshot(path=str(OUT / f'{item}-pasted.png'))
                results.append((f'{item}: {len(names)} example(s) draw, the copied code and HTML draw the same', not bad and not page.trouble and names, (bad[:3], page.trouble[:3])))
            except Exception as error:  # noqa: BLE001 - one item must not hide the others
                results.append((f'{item}: opens', False, str(error)[:300]))
            page.context.close()
        browser.close()
    return results


def page_part(base, project, folder):
    results = Results()

    def check(name, ok, detail=''):
        results.append((name, ok, detail))

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = new_page(browser, base)
        page.goto(f'{base}/gallery/workbench.html?id=kit-diagram')
        page.wait_for_function(DRAWN)
        pale = [f for f in page.evaluate(FIELDS_JS) if (f['words'] or 99) < 4.5 or f['edge'] < 3]
        check('the words of an empty field have a contrast of 4.5, the edge of a field 3', not pale, pale)
        host = page.frame_locator('#preview').locator('#host')
        flow = json.dumps({'type': 'flow', 'title': 'Mine', 'nodes': [{'id': 'a', 'label': 'First <img src=x onerror="top.hit=1">'}, {'id': 'b', 'label': 'Second'}], 'edges': [{'from': 'a', 'to': 'b'}]})

        def redraw(field, text):
            page.fill(field, text)
            page.wait_for_function(DRAWN)
            if page.locator('#error').is_visible():
                raise AssertionError(f'{field}: ' + page.inner_text('#error'))

        redraw('#input', flow)
        check('own data is drawn, its markup is text', 'Second' in host.inner_text() and '<img' in host.inner_text() and page.evaluate('window.hit === undefined'), host.inner_text()[:200])
        light = host.evaluate("(h) => getComputedStyle(h.querySelector('[class^=kg]') ?? h.firstElementChild).backgroundColor")
        code_text, _ = copied(page, 'code')
        shown = page.evaluate("document.querySelector('#code').textContent")
        check('the copied code holds the data on the screen', '"Second"' in code_text and code_text == shown, (len(code_text), len(shown), code_text[-300:], shown[-300:]))
        redraw('#options', '{"theme": "dark"}')
        dark = host.evaluate("(h) => getComputedStyle(h.querySelector('[class^=kg]') ?? h.firstElementChild).backgroundColor")
        check('options are used', light != dark or host.locator('[data-theme=dark]').count() == 1, (light, dark))
        ground = lambda: host.evaluate('(h) => { const s = getComputedStyle(h.ownerDocument.body); return [s.backgroundColor, s.color]; }')
        night, day = ['rgb(26, 32, 41)', 'rgb(232, 236, 242)'], ['rgb(255, 255, 255)', 'rgb(26, 26, 26)']
        note = lambda: page.evaluate("document.querySelector('#code').textContent").split('\n')[0]
        check('a dark drawing stands on a dark ground, and the code says that it needs one', ground() == night and note().startswith('<!-- theme "dark": the page around it needs a dark ground'), (ground(), note()))
        redraw('#options', '{"theme": "auto"}')
        turned = []
        for scheme in ('dark', 'light', 'dark', 'light'):
            page.emulate_media(color_scheme=scheme)
            page.wait_for_timeout(200)
            turned.append(ground())
        check('with theme "auto" the ground turns with the system, without another drawing', turned == [night, day, night, day], turned)
        redraw('#options', '{"theme": "dark"}')
        before = host.inner_html()
        page.fill('#input', '{"type": "flow",')
        page.wait_for_function("document.querySelector('#error').textContent.startsWith('Data is not valid JSON')")
        check('broken JSON: a sentence, the picture stays', host.inner_html() == before)
        turn = page.evaluate("Number(document.querySelector('#main').dataset.drawn.split('/').pop())")
        page.frames[1].evaluate("(turn) => { for (let n = turn - 3; n <= turn; n += 1) parent.postMessage({ from: 'workbench-frame', id: 'kit-diagram', turn: n, ok: true, unread: [] }, location.origin); }", turn)
        page.wait_for_timeout(150)
        check('a late answer does not take the message away; it is an alert, the field is marked', page.get_by_role('alert').count() == 1 and page.inner_text('#error').startswith('Data is not valid JSON') and page.get_attribute('#input', 'aria-invalid') == 'true')
        both = [copied(page, what) for what in ('code', 'html')]
        check('broken JSON: nothing is copied, and that is said', all(t == 'nothing' and said.startswith('Not copied') for t, said in both), both)
        page.fill('#input', '{"type": "flow", "title": "x", "nodes": [], "edges": []}')
        page.wait_for_function("!document.querySelector('#error').hidden && document.querySelector('#error').textContent.includes('nodes')")
        check("wrong data: the component's own words, the picture stays", host.inner_html() == before, page.inner_text('#error'))
        both = [copied(page, what) for what in ('code', 'html')]
        check('refused data: nothing is copied, and that is said', all(t == 'nothing' and said.startswith('Not copied') for t, said in both), both)
        page.click('#reset')
        page.wait_for_function("document.querySelector('#error').hidden")
        check('back to the example', 'Mine' not in page.input_value('#input') and page.input_value('#options') == '')
        page.click('[data-copy=command]')
        page.wait_for_function("document.querySelector('#copied').textContent === 'Copied'")
        check('the command is copied', page.evaluate('navigator.clipboard.readText()') == 'python scripts/export_component.py --id kit-diagram --out <your project>')
        page.click('[data-copy=html]')
        page.wait_for_function("navigator.clipboard.readText().then((t) => t.includes('<svg'))")
        check('the drawn HTML is copied', True)
        page.wait_for_function(DRAWN)
        # From this window a function that is not in the catalogue; from a neighbour frame and from a page of another origin anything at all. What the preview answers is
        # written down: its mark data-turn would not do, because the page draws its own example again after "Copy drawn HTML".
        page.evaluate("() => { window.answers = []; addEventListener('message', (e) => { if (e.source === document.querySelector('#preview').contentWindow && 'turn' in e.data) answers.push(e.data); }, true); }")
        page.evaluate("document.querySelector('#preview').contentWindow.postMessage({ to: 'workbench-frame', turn: 999, render: 'constructor', input: {} }, location.origin)")
        page.wait_for_function('answers.some((a) => a.turn === 999)', timeout=8000)
        answer = page.evaluate('answers.find((a) => a.turn === 999)')
        page.wait_for_function(DRAWN)
        check('a function outside the catalogue is refused', answer['ok'] is False and 'not in the catalogue' in answer['error'] and host.locator('svg').count() == 1, (answer, host.locator('svg').count()))

        page.evaluate("""() => { const f = document.createElement('iframe'); f.srcdoc = `<script>const to = parent.document.querySelector('#preview').contentWindow;
          to.postMessage({ to: 'workbench-frame', turn: 555, render: 'renderDiagram', input: { type: 'flow', title: 'Forged', nodes: [{ id: 'a', label: 'Forged' }], edges: [] } }, '*');
          for (let turn = 0; turn < 200; turn += 1) parent.postMessage({ from: 'workbench-frame', id: 'kit-diagram', turn, ok: false, error: 'Forged' }, '*'); parent.sent = 1;<\\/script>`; document.body.append(f); }""")
        page.wait_for_function('window.sent === 1')
        page.wait_for_timeout(300)
        check('a neighbour frame draws nothing and answers nothing', 'Forged' not in host.inner_text() and not page.evaluate('answers.some((a) => a.turn === 555)') and page.locator('#error').is_hidden(),
              (page.evaluate('answers.map((a) => a.turn)'), page.inner_text('#error'), host.inner_text()[:80]))
        far = new_page(browser, 'http://127.0.0.1')
        far_file = f"far-{base.rsplit(':', 1)[1]}.html"
        (Path(folder) / far_file).write_text(f'<!doctype html><iframe src="{base}/gallery/workbench-frame.html?id=kit-diagram"></iframe>', encoding='utf-8')
        far.goto(f'{project}/{far_file}')
        far.frame_locator('iframe').locator('body[data-host]').wait_for(state='attached')
        far.wait_for_timeout(300)
        far.evaluate("frames[0].postMessage({ to: 'workbench-frame', turn: 555, render: 'renderDiagram', input: { type: 'flow', title: 'Forged', nodes: [{ id: 'a', label: 'Forged' }], edges: [] } }, '*')")
        far.wait_for_timeout(300)
        check('a page of another origin draws nothing', far.frame_locator('iframe').locator('html').get_attribute('data-turn') is None and far.frame_locator('iframe').locator('#host > *').count() == 0)
        far.context.close()

        sizes = {}
        for name in ('1440', '768', '390', '320', 'Full'):
            page.get_by_text(name, exact=True).click()
            page.wait_for_timeout(150)
            sizes[name] = page.evaluate("(() => { const f = document.querySelector('#preview'); return [f.offsetWidth, Math.round(f.getBoundingClientRect().width), document.querySelector('#stage').clientWidth]; })()")
        check('widths: the page inside has that width and fits', all((k == 'Full' or v[0] == int(k)) and v[1] <= v[2] + 1 for k, v in sizes.items()), sizes)
        other = new_page(browser, base)
        other.goto(f'{base}/gallery/workbench.html?id=kit-print')
        other.wait_for_function(DRAWN)
        other.fill('#options', '{"theme": "dark"}')
        other.wait_for_function("document.querySelector('#hint').textContent !== '' && document.querySelector('#code').textContent.includes('\"dark\"')")
        got = [other.inner_text('#hint'), other.evaluate("document.querySelector('#code').textContent").split('\n')[0], other.frame_locator('#preview').locator('body').evaluate('(b) => getComputedStyle(b).backgroundColor')]
        check('a theme that the drawing does not read: said, no dark ground, and none asked for in the code', '“theme”' in got[0] and got[1].startswith('<link ') and got[2] == day[0], got)
        other.context.close()
        page.fill('#find', 'gantt')
        check('search', page.locator('#list a').count() == 1 and page.inner_text('#count').startswith('1 of'), page.inner_text('#count'))
        page.locator('#list a').click()
        page.wait_for_function("document.querySelector('#main').dataset.drawn?.startsWith('kit-schedule/')")
        opened = page.url
        page.go_back(wait_until='commit')
        page.wait_for_function("document.querySelector('#main').dataset.drawn?.startsWith('kit-diagram/')")
        check('address and the way back', 'id=kit-schedule' in opened and 'id=kit-diagram' in page.url and page.title().startswith('Diagram kit'), (opened, page.url, page.title()))
        page.goto(f'{base}/gallery/workbench.html?id=kit-diagram&example=sequence&width=390')
        page.wait_for_function("document.querySelector('#main').dataset.drawn?.startsWith('kit-diagram/sequence/')")
        check('a link opens an example at a width', page.evaluate("document.querySelector('#preview').offsetWidth") == 390 and page.is_checked("input[value='390']"))
        page.locator('#list a[data-id=kit-diagram]').click()
        page.wait_for_function("document.querySelector('#main').dataset.drawn?.startsWith('kit-diagram/default/')")
        check('the open item again: its default, and the address says so', 'example' not in page.url and page.input_value('#example') == 'default', page.url)
        page.locator('#list a[data-id=kit-map]').click()
        page.wait_for_function("document.querySelector('#main').dataset.drawn?.startsWith('kit-map/')")
        page.get_by_text('Full', exact=True).click()
        page.go_back(wait_until='commit')
        page.wait_for_function("document.querySelector('#main').dataset.drawn?.startsWith('kit-diagram/')")
        check('the way back sets the width of the address', page.is_checked("input[value='390']") and page.evaluate("document.querySelector('#preview').offsetWidth") == 390 and 'width=390' in page.url, page.url)
        page.goto(f'{base}/gallery/workbench.html?id=nothing')
        page.wait_for_function(DRAWN)
        check('an unknown item is named, nothing else opens', 'nothing' in page.inner_text('#title') and page.locator('#list a[aria-current]').count() == 0 and page.locator('#stage').is_hidden(), page.inner_text('#title'))
        page.goto(f'{base}/gallery/workbench.html?id=KIT-CHARTS&example=nothing&width=7')
        page.wait_for_function(DRAWN)
        check('address: capitals, wrong example, wrong width', page.url.endswith('?id=kit-charts') and page.is_checked("input[value='full']"), page.url)

        mine = '{"categories": ["2025", "2026"], "series": [{"name": "MINE", "values": [1, 2]}]}'
        page.fill('#input', mine)
        text, said = copied(page, 'code')
        check('copied at once after typing: with the change', 'MINE' in text and said == 'Copied', (said, text[:300]))
        kept = {}
        page.select_option('#example', 'bar')
        page.select_option('#example', 'default')
        kept['example'] = page.input_value('#input')
        page.locator('#list a[data-id=kit-map]').click()
        page.wait_for_function("document.querySelector('#main').dataset.drawn?.startsWith('kit-map/')")
        page.go_back(wait_until='commit')
        page.wait_for_function("document.querySelector('#main').dataset.drawn?.startsWith('kit-charts/')")
        kept['back'] = page.input_value('#input')
        page.reload()
        page.wait_for_function("document.querySelector('#main').dataset.drawn?.startsWith('kit-charts/')")
        kept['reload'] = page.input_value('#input')
        page.click('#reset')
        example = page.input_value('#input')
        page.click('#reset')
        kept['reset and back'] = page.input_value('#input')
        check('own data stays: other example, other item, reload, reset', all(v == mine for v in kept.values()) and example != mine, kept)
        page.click('#reset')
        page.wait_for_function(DRAWN)

        copy = new_page(browser, project, 768)
        copy.folder = folder
        line, _ = copied(page, 'code')
        page.select_option('#example', 'bar')
        bar, _ = copied(page, 'code')
        two = paste(copy, project, line, bar)
        check('two parts of one kit on one page', len(two) == 2 and all(t[2] > 5 for t in two) and two[0][3] != two[1][3] and not copy.trouble, (two, copy.trouble[:2]))
        copy.screenshot(path=str(OUT / 'two-parts-pasted.png'))
        page.fill('#base', '../vendor/lib')
        check('the path to the folder goes into the code', "from '../vendor/lib/components/kit/charts/index.mjs'" in copied(page, 'code')[0])

        def opened_item(item):
            page.goto(f'{base}/gallery/workbench.html?id={item}')
            page.wait_for_function(DRAWN)

        opened_item('kit-charts')
        page.fill('#options', '{"stile": "peaches"}')
        page.wait_for_function("document.querySelector('#hint').textContent !== ''")
        check('an option that nobody reads is named', '“stile”' in page.inner_text('#hint'), page.inner_text('#hint'))
        words = {}
        for item, field, text in (('city-radar', '#options', 'null'), ('kit-dashboard', '#options', '[]'), ('city-executive-summary', '#input', '{}')):
            opened_item(item)
            page.fill(field, text)
            page.wait_for_function("!document.querySelector('#error').hidden")
            words[item] = page.inner_text('#error')
        check('wrong kinds of options and data: a sentence', all(w.startswith(('Options must be an object', 'The component cannot read', 'data must have')) for w in words.values()), words)

        opened_item('kit-overlays')
        tabs = json.loads(page.input_value('#input'))
        del tabs['tabs'][0]['text']
        tabs['tabs'][0]['html'] = '<b>Bold</b><img src="data:," onerror="top.ran=1"><svg onload="top.ran=2"></svg>'
        page.fill('#input', json.dumps(tabs))
        page.wait_for_function("document.querySelector('#preview').contentDocument.querySelector('#host b')?.textContent === 'Bold'")
        page.wait_for_timeout(300)
        check('markup in data is drawn, its handlers do not run, and the page warns', page.evaluate('window.ran === undefined') and 'people you trust' in page.inner_text('#note'), page.evaluate('window.ran'))
        second = page.frame_locator('#preview').get_by_role('tab').nth(1)
        second.click()
        check('the preview behaves: a tab opens', second.get_attribute('aria-selected') == 'true')
        html, _ = copied(page, 'html')
        check('the drawn HTML has the tab that the reader opened', html.count('aria-selected="true"') == 1 and page.frame_locator('#preview').get_by_role('tab').nth(1).get_attribute('aria-selected') == 'true' and re.search(r'<button[^>]*aria-selected="true"[^>]*>' + re.escape(second.inner_text()), html), html[:600])

        page.context.route('https://elsewhere.example/**', lambda route: route.fulfill(content_type='text/html', body='elsewhere'))
        opened_item('kit-print')
        page.frames[1].evaluate("document.querySelector('#host').insertAdjacentHTML('afterbegin', '<p><a id=\"out\" href=\"https://elsewhere.example/\">out</a></p>')")
        with page.context.expect_page() as popup:
            page.frame_locator('#preview').locator('#out').click()
        check('a link in a drawing opens beside the workbench', popup.value.url.startswith('https://elsewhere.example') and host.locator('*').count() > 5)
        popup.value.close()

        opened_item('kit-diagram')
        for lost in ('reject', 'missing'):
            page.evaluate("(how) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: how === 'missing' ? undefined : { writeText: () => Promise.reject(new Error('no')) } })", lost)
            shown = {}
            for what in ('command', 'html', 'code'):
                page.click(f'[data-copy={what}]')
                page.wait_for_function("(w) => document.querySelector('#codename').textContent === w && getSelection().toString().length > 20", arg={'command': 'Command', 'html': 'Drawn HTML', 'code': 'Page code'}[what])
                shown[what] = page.evaluate('getSelection().toString()').strip()[:7]
            check(f'clipboard {lost}: the right text is shown and selected', shown == {'command': 'python ', 'html': '<link r', 'code': '<link r'} and 'refused' in page.inner_text('#copied'), shown)

        # With a clock of its own, stopped: 15 seconds of silence and the 4 seconds that "Copied" stays take no time here.
        slow = new_page(browser, base)
        slow.clock.install(time=0)
        slow.route('**/workbench-frame.mjs', lambda route: route.abort())
        slow.goto(f'{base}/gallery/workbench.html?id=kit-icons')
        slow.wait_for_function("document.querySelector('#example').options.length > 0")
        now = slow.evaluate('Date.now()') / 1000 + 2
        slow.clock.pause_at(now)
        slow.clock.fast_forward(int(max(0, 14 - now) * 1000))
        early = slow.locator('#error').is_visible()
        slow.clock.fast_forward(max(14, int(now) + 1) * 1000)
        check('a preview that never answers: said after 15 seconds', (not early or now > 14) and 'does not answer' in slow.inner_text('#error') and slow.evaluate(DRAWN), (now, early, slow.inner_text('#error')))
        said = []
        for click, seconds in ((True, 3), (True, 2), (False, 3)):  # copied at 0 and at 3: still said at 5, gone at 8
            if click:
                slow.evaluate("document.querySelector('#copied').textContent = ''")
                slow.click('[data-copy=command]')
                slow.wait_for_function("document.querySelector('#copied').textContent === 'Copied'")
            slow.clock.fast_forward(seconds * 1000)
            said.append(slow.inner_text('#copied'))
        check('"Copied" stays 4 seconds after the last copy', said == ['Copied', 'Copied', ''], said)
        slow.context.close()

        trouble = list(page.trouble)
        page.route('**/kit/map/index.mjs', lambda route: route.abort())
        page.locator('#list a[data-id=kit-map]').click()
        page.wait_for_function("!document.querySelector('#error').hidden && document.querySelector('#main').getAttribute('aria-busy') === 'false'")
        page.click('[data-copy=html]')
        page.wait_for_function("document.querySelector('#copied').textContent.startsWith('Not copied')")
        check('an item that does not load: nothing of the last one stays', page.input_value('#input') == '' and page.evaluate("document.querySelector('#code').textContent") == '')
        page.route('**/kit-schedule.css', lambda route: route.abort())
        page.goto(f'{base}/gallery/workbench.html?id=kit-schedule')
        page.wait_for_function(DRAWN)
        check('a stylesheet that does not load is named', 'kit-schedule.css' in page.inner_text('#error'), page.inner_text('#error'))
        page.route('**/library-index.json', lambda route: route.abort() if route.request.frame.parent_frame else route.continue_())
        page.goto(f'{base}/gallery/workbench.html?id=kit-icons')
        page.wait_for_function(DRAWN)
        check('a preview without the catalogue says so', page.locator('#error').is_visible(), page.inner_text('#error'))
        page.unroute_all()
        page.trouble[:] = trouble

        page.goto(f'{base}/gallery/workbench.html')
        page.wait_for_function(DRAWN)
        total = len(json.loads((ROOT / 'catalog/library-index.json').read_text(encoding='utf-8'))['items'])
        check('every item of the library is in the list', page.locator('#list a').count() == total, page.inner_text('#count'))
        page.keyboard.press('Tab')
        page.keyboard.press('Enter')
        for _ in range(12):
            page.keyboard.press('Tab')
            if page.evaluate("document.activeElement.id === 'example'"):
                break
        check('keyboard: a link leads past the list', page.evaluate("document.activeElement.id === 'example'"))
        page.locator('#list a[data-id=kit-motion]').focus()
        page.keyboard.press('Enter')
        check('an item without a picture: said, its pages and its command stay, the title has the focus', page.locator('#stage').is_hidden() and 'Nothing to draw' in page.inner_text('#more') and page.locator('#links a').count() > 1 and page.evaluate("document.activeElement.id === 'title'") and 'kit-motion' in copied(page, 'command')[0])
        page.goto(f'{base}/gallery/workbench.html?id=kit-overlays')
        page.wait_for_function(DRAWN)
        links = page.evaluate("Promise.all([...document.querySelectorAll('#links a')].map((a) => fetch(a.href).then((r) => r.status)))")
        check('the links of an item lead somewhere', links and set(links) == {200}, links)
        check('no error and no request to elsewhere', not [t for t in page.trouble if '404' not in t and 'Executing inline event handler' not in t], page.trouble[:3])
        # A new reader, without the data typed above.
        look = new_page(browser, base, 1440, 1400)
        for item in ('kit-charts', 'city-dimension-card', 'kit-dashboard'):
            look.goto(f'{base}/gallery/workbench.html?id={item}')
            look.wait_for_function(DRAWN)
            look.screenshot(path=str(OUT / f'{item}-1440.png'))
        for width in (390, 320):
            look.set_viewport_size({'width': width, 'height': 844})
            look.goto(f'{base}/gallery/workbench.html?id=kit-charts')
            look.wait_for_function(DRAWN)
            over = look.evaluate('document.documentElement.scrollWidth - innerWidth')
            small = look.evaluate("[...document.querySelectorAll('button, select, input[type=search], #widths label, #list a, #links a, summary')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 40).length")
            check(f'{width}px: nothing wider than the screen, targets 40 px', over <= 0 and small == 0, (over, small))
            look.screenshot(path=str(OUT / f'kit-charts-{width}.png'), full_page=True)
        check('a new reader: no error', not [t for t in look.trouble if '404' not in t], look.trouble[:3])
        names = page.evaluate("[...document.querySelectorAll('input, select, textarea, button, iframe')].filter((e) => !(e.labels?.length || e.textContent.trim() || e.title)).map((e) => e.outerHTML.slice(0, 80))")
        check('every control has a name', not names, names)
        browser.close()
    return results


def main() -> None:
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description='Browser check of the workbench.')
    parser.add_argument('--only', help='item ids, separated by commas; without the checks of the page itself')
    only = parser.parse_args().only
    OUT.mkdir(parents=True, exist_ok=True)
    index = json.loads((ROOT / 'catalog/library-index.json').read_text(encoding='utf-8'))
    ids = [i['id'] for i in index['items'] if (i.get('primary') or {}).get('render') and i['primary'].get('fixture')]
    if only:
        ids = [i for i in ids if i in only.split(',')]
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    out = tempfile.mkdtemp(prefix='drl-workbench-')
    subprocess.run([sys.executable, str(ROOT / 'scripts/export_component.py'), '--id', ','.join(ids), '--out', out], check=True, stdout=subprocess.DEVNULL)
    other = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=out))
    Thread(target=other.serve_forever, daemon=True).start()
    project = f'http://127.0.0.1:{other.server_port}'
    with ThreadPoolExecutor(WORKERS + 1) as pool:
        parts = [pool.submit(items_part, base, project, out, ids[n::WORKERS]) for n in range(WORKERS)] + ([] if only else [pool.submit(page_part, base, project, out)])
        results = Results()
        for part in parts:
            try:
                results.extend(part.result())
            except Exception as error:  # noqa: BLE001 - the other parts are still reported
                results.append(('a part of the check broke off', False, traceback.format_exc()[-1500:] + str(error)[:300]))
    server.shutdown()
    other.shutdown()
    shutil.rmtree(out, ignore_errors=True)
    failed = sum(not ok for _, ok, _ in results)
    (OUT / 'report.json').write_text(json.dumps([{'check': n, 'pass': bool(o), 'detail': str(d)} for n, o, d in results], indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or (not only and len(results) < len(ids) + 40) else 0)


if __name__ == '__main__':
    main()
