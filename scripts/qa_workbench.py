#!/usr/bin/env python3
"""Check of gallery/workbench.html in headless Chromium without a network: every item and every example draws; the copied page code draws
the same thing in a page of its own; own data, wrong data, hostile text; search, widths, links, the way back; the page on a phone.

Usage: python scripts/qa_workbench.py [--only id,id]     (pictures and report: .qa-output/workbench/)
"""
import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import TimeoutError as PlaywrightTimeout, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'workbench'
DRAWN = "document.querySelector('#main').getAttribute('aria-busy') === 'false'"
WORKERS = 3


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def new_page(browser, base, width=1440, height=900):
    context = browser.new_context(viewport={'width': width, 'height': height}, permissions=['clipboard-read', 'clipboard-write'])
    page = context.new_page()
    page.set_default_timeout(20000)
    page.trouble = []
    page.on('pageerror', lambda e: page.trouble.append(str(e)))
    page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' else None)
    page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:', 'blob:', 'about:')) else None)
    return page


def items_part(base, ids):
    """Every example of the given items: drawn without an error, and the copied code draws the same."""
    results = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = new_page(browser, base)
        copy = new_page(browser, base)
        code = {}
        copy.route('**/__copied.html', lambda route: route.fulfill(content_type='text/html; charset=utf-8', body='<!doctype html><meta charset="utf-8"><body>' + code['text']))
        for item in ids:
            try:
                page.trouble.clear()
                page.goto(f'{base}/gallery/workbench.html?id={item}')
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
                        page.locator('[data-copy=code]').click()
                        page.wait_for_function("document.querySelector('#copied').textContent === 'Copied'")
                        code['text'] = page.evaluate('navigator.clipboard.readText()').replace('"./components', '"/components').replace("'./components", "'/components")
                        copy.trouble.clear()
                        copy.goto(f'{base}/__copied.html', wait_until='networkidle')
                        try:  # on a busy machine the network can be quiet before the module has run
                            copy.wait_for_function('(id) => document.getElementById(id).childElementCount', arg=item, timeout=12000)
                        except PlaywrightTimeout:
                            pass
                        same = copy.evaluate("(id) => document.getElementById(id).childElementCount", item)
                        if not same or copy.trouble:
                            bad.append((name, 'copied code', same, copy.trouble[:2]))
                results.append((f'{item}: {len(names)} example(s) draw, the copied code draws', not bad and not page.trouble and names, (bad[:3], page.trouble[:3])))
            except Exception as error:  # noqa: BLE001 - one item must not hide the others
                results.append((f'{item}: opens', False, str(error)[:300]))
        browser.close()
    return results


def page_part(base):
    results = []

    def check(name, ok, detail=''):
        results.append((name, ok, detail))

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = new_page(browser, base)
        page.goto(f'{base}/gallery/workbench.html?id=kit-diagram')
        page.wait_for_function(DRAWN)
        host = page.frame_locator('#preview').locator('#host')
        flow = json.dumps({'type': 'flow', 'title': 'Mine', 'nodes': [{'id': 'a', 'label': 'First <img src=x onerror="top.hit=1">'}, {'id': 'b', 'label': 'Second'}], 'edges': [{'from': 'a', 'to': 'b'}]})

        def redraw(field, text, want_error=False):
            page.fill(field, text)
            page.wait_for_function("(e) => document.querySelector('#error').hidden !== e", arg=want_error)
            page.wait_for_timeout(450)
            page.wait_for_function(DRAWN)

        redraw('#input', flow)
        check('own data is drawn, its markup is text', 'Second' in host.inner_text() and '<img' in host.inner_text() and page.evaluate('window.hit === undefined'), host.inner_text()[:200])
        light = host.evaluate("(h) => getComputedStyle(h.querySelector('[class^=kg]') ?? h.firstElementChild).backgroundColor")
        redraw('#options', '{"theme": "dark"}')
        dark = host.evaluate("(h) => getComputedStyle(h.querySelector('[class^=kg]') ?? h.firstElementChild).backgroundColor")
        check('options are used', light != dark or host.locator('[data-theme=dark]').count() == 1, (light, dark))
        before = host.inner_html()
        page.fill('#input', '{"type": "flow",')
        page.wait_for_function("document.querySelector('#error').textContent.startsWith('Data is not valid JSON')")
        check('broken JSON: a sentence, the picture stays', host.inner_html() == before)
        page.fill('#input', '{"type": "flow", "title": "x", "nodes": [], "edges": []}')
        page.wait_for_function("!document.querySelector('#error').hidden && document.querySelector('#error').textContent.includes('nodes')")
        check("wrong data: the component's own words, the picture stays", host.inner_html() == before, page.inner_text('#error'))
        page.click('#reset')
        page.wait_for_function("document.querySelector('#error').hidden")
        check('back to the example', 'Mine' not in page.input_value('#input') and page.input_value('#options') == '')
        page.click('[data-copy=command]')
        page.wait_for_function("document.querySelector('#copied').textContent === 'Copied'")
        check('the command is copied', page.evaluate('navigator.clipboard.readText()') == 'python scripts/export_component.py --id kit-diagram --out <your project>')
        page.click('[data-copy=html]')
        page.wait_for_function("navigator.clipboard.readText().then((t) => t.includes('<svg'))")
        check('the drawn HTML is copied', True)
        # A message from another window, or with a function that is not in the catalogue, draws nothing.
        page.evaluate("document.querySelector('#preview').contentWindow.postMessage({ to: 'workbench-frame', turn: 999, render: 'constructor', input: {} }, location.origin)")
        page.wait_for_timeout(200)
        check('a function outside the catalogue is refused', page.frame_locator('#preview').locator('html').get_attribute('data-turn') == '999' and host.locator('svg').count() == 1)

        sizes = {}
        for name in ('1440', '768', '390', '320', 'Full'):
            page.get_by_text(name, exact=True).click()
            page.wait_for_timeout(150)
            sizes[name] = page.evaluate("(() => { const f = document.querySelector('#preview'); return [f.offsetWidth, Math.round(f.getBoundingClientRect().width), document.querySelector('#stage').clientWidth]; })()")
        check('widths: the page inside has that width and fits', all((k == 'Full' or v[0] == int(k)) and v[1] <= v[2] + 1 for k, v in sizes.items()), sizes)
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
        page.goto(f'{base}/gallery/workbench.html?id=nothing&example=nothing&width=7')
        page.wait_for_function(DRAWN)
        check('an unknown address opens the first item', page.locator('#list a[aria-current]').count() == 1 and page.locator('#error').is_hidden())
        links = page.evaluate("Promise.all([...document.querySelectorAll('#links a')].map((a) => fetch(a.href).then((r) => r.status)))")
        check('the links of an item lead somewhere', links and set(links) == {200}, links)
        check('no error and no request to elsewhere', not [t for t in page.trouble if '404' not in t], page.trouble[:3])
        page.set_viewport_size({'width': 1440, 'height': 1400})
        for item in ('kit-charts', 'city-dimension-card', 'kit-dashboard'):
            page.goto(f'{base}/gallery/workbench.html?id={item}')
            page.wait_for_function(DRAWN)
            page.screenshot(path=str(OUT / f'{item}-1440.png'))
        for width in (390, 320):
            page.set_viewport_size({'width': width, 'height': 844})
            page.goto(f'{base}/gallery/workbench.html?id=kit-charts')
            page.wait_for_function(DRAWN)
            over = page.evaluate('document.documentElement.scrollWidth - innerWidth')
            small = page.evaluate("[...document.querySelectorAll('button, select, input[type=search], #widths label')].filter((e) => e.getBoundingClientRect().height < 40).length")
            check(f'{width}px: nothing wider than the screen, targets 40 px', over <= 0 and small == 0, (over, small))
            page.screenshot(path=str(OUT / f'kit-charts-{width}.png'), full_page=True)
        names = page.evaluate("[...document.querySelectorAll('input, select, textarea, button, iframe')].filter((e) => !(e.labels?.length || e.textContent.trim() || e.title)).map((e) => e.outerHTML.slice(0, 80))")
        check('every control has a name', not names, names)
        browser.close()
    return results


def main() -> None:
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
    with ThreadPoolExecutor(WORKERS + 1) as pool:
        parts = [pool.submit(items_part, base, ids[n::WORKERS]) for n in range(WORKERS)] + ([] if only else [pool.submit(page_part, base)])
        results = [r for part in parts for r in part.result()]
    server.shutdown()
    for name, ok, detail in results:
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")
    failed = sum(not ok for _, ok, _ in results)
    (OUT / 'report.json').write_text(json.dumps([{'check': n, 'pass': bool(o), 'detail': str(d)} for n, o, d in results], indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or (not only and len(results) < len(ids) + 18) else 0)


if __name__ == '__main__':
    main()
