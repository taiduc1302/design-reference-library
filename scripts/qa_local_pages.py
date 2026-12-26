#!/usr/bin/env python3
"""Browser checks of the local viewer pages over real HTTP: Knowledge Explorer, research leads, component demo.

    python scripts/qa_local_pages.py            # all pages
    python scripts/qa_local_pages.py --only knowledge

Serves this checkout on 127.0.0.1 with a free port and opens it in Chromium (Python Playwright). Each page is checked
at 1440, 1024, 768, 390 and 320 px, and with dark colours, forced colours and reduced motion:
no page errors, no failed or foreign request, no horizontal page overflow, a visible focus mark on every control that
Tab reaches, a new control with each of the first 12 presses of Tab, a live region where results change, no running
animation under reduced motion.
The Knowledge Explorer is also checked for search, filters, empty state, paging, source links, a catalogue that fails
to load, and retry. HTTP is part of the check: there is no fallback to an inlined page.
Screenshots and report.json go to .qa-output/local-pages/. They do not replace a review with a screen reader.
"""
import argparse
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'local-pages'
PAGES = {
    'knowledge': ('/gallery/knowledge.html', "document.querySelector('#cards').getAttribute('aria-busy') === 'false' && document.querySelectorAll('#cards article').length > 0", '#result-status'),
    'opportunities': ('/gallery/opportunities.html', "document.querySelectorAll('#rows tr').length > 0", '[aria-live], [role=status]'),
    'components': ('/components/demo/', "document.querySelectorAll('.dr-table tbody tr').length > 0", '[aria-live], [role=status]'),
}
MODES = [(f'{w}', {'viewport': {'width': w, 'height': h}}) for w, h in ((1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 740))] + [
    ('dark', {'viewport': {'width': 1024, 'height': 768}, 'color_scheme': 'dark'}),
    ('forced-colors', {'viewport': {'width': 1024, 'height': 768}, 'forced_colors': 'active'}),
    ('reduced-motion', {'viewport': {'width': 390, 'height': 844}, 'reduced_motion': 'reduce'}),
]
FOCUS_JS = """() => {
    const e = document.activeElement; if (!e || e === document.body) return null;
    const s = getComputedStyle(e);
    const known = window.__reached ??= new Set(); const again = known.has(e); known.add(e);
    const marked = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
    return { what: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ' ' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30), marked, again };
}"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


# Controls Tab can stop at (one per radio group); the browser is the judge of the order, this is only their number.
TABBABLE_JS = """() => {
    const groups = new Set();
    return [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')].filter((e) => {
        if (e.disabled || e.tabIndex < 0 || !e.checkVisibility({ visibilityProperty: true }) || e.closest('[inert]')) return false;
        if (e.type !== 'radio') return true;
        const key = e.name; if (groups.has(key)) return false; groups.add(key); return true;
    }).length;
}"""


def open_page(context, base, path, ready, log):
    page = context.new_page()
    page.on('pageerror', lambda e: log['errors'].append(str(e)))
    page.on('response', lambda r: log['failed'].append(f'{r.status} {r.url}') if r.status >= 400 and not r.url.endswith('/favicon.ico') else None)
    page.on('requestfailed', lambda r: log['failed'].append(f'failed {r.url}'))
    page.on('request', lambda r: log['foreign'].append(r.url) if not r.url.startswith((base, 'data:', 'blob:')) else None)
    page.goto(base + path, wait_until='load')
    page.wait_for_function(ready)
    return page


def check_modes(browser, base, name, check):
    path, ready, live = PAGES[name]
    for mode, settings in MODES:
        log = {'errors': [], 'failed': [], 'foreign': []}
        context = browser.new_context(**settings)
        page = open_page(context, base, path, ready, log)
        over = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        check(f'{name} {mode}: no horizontal overflow', over <= 0, f'{over} px')
        check(f'{name} {mode}: live region present', page.locator(live).count() > 0)
        if mode == 'reduced-motion':
            running = page.evaluate("document.getAnimations().filter((a) => a.playState === 'running').length")
            check(f'{name} {mode}: nothing animates', running == 0, f'{running} running')
        page.screenshot(path=str(OUT / f'{name}-{mode}.png'))
        reached, unmarked, again = 0, [], []
        expected = min(12, page.evaluate(TABBABLE_JS))
        for _ in range(12):
            page.keyboard.press('Tab')
            state = page.evaluate(FOCUS_JS)
            if state is None:
                break
            reached += 1
            if not state['marked']:
                unmarked.append(state['what'])
            if state['again']:
                again.append(state['what'])
        check(f'{name} {mode}: Tab reaches controls and each shows its focus', reached >= 3 and not unmarked, f'{reached} reached {unmarked[:3]}')
        check(f'{name} {mode}: Tab goes on to a new control each time', reached == expected and not again, f'{reached} of {expected} {again[:2] or ""}')
        check(f'{name} {mode}: no errors, failed or foreign requests', not any(log.values()), {k: v[:2] for k, v in log.items() if v} or '')
        context.close()


def check_knowledge(browser, base, check):
    path, ready, _ = PAGES['knowledge']
    log = {'errors': [], 'failed': [], 'foreign': []}
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    page = open_page(context, base, path, ready, log)
    cards = page.locator('#cards article')
    status = page.locator('#result-status')
    first = status.inner_text()
    check('knowledge: status names shown, matching and loaded records', 'Showing' in first and 'loaded' in first, first)
    page.keyboard.press('Tab')
    page.keyboard.press('Enter')
    check('knowledge: the skip link moves focus to the results', page.evaluate("document.activeElement.id") == 'results')
    page.fill('#query', 'ENG-006')
    check('knowledge: search by id', cards.count() >= 1 and 'ENG-006' in cards.first.inner_text(), f'{cards.count()} cards')
    page.fill('#query', 'no-such-record-7f3a')
    check('knowledge: empty state', cards.count() == 0 and 'No records match' in page.locator('#cards').inner_text())
    page.fill('#query', '')
    page.select_option('#scope', 'all')
    total = status.inner_text()
    check('knowledge: scope changes the result', total != first, total)
    before, offered = cards.count(), page.locator('#more').is_visible()
    if offered:
        page.click('#more')
    check('knowledge: more results', offered and cards.count() > before, f'{before} -> {cards.count()}' if offered else 'no button for more')
    for key in ('collection', 'target', 'category', 'status', 'priority'):
        values = page.eval_on_selector_all(f'#{key} option', 'options => options.map((o) => o.value)')
        page.select_option(f'#{key}', values[-1])
        check(f'knowledge: filter {key}', len(values) > 1 and status.inner_text() != total, f'{len(values) - 1} values')
        page.select_option(f'#{key}', 'all')
    page.locator('#cards details summary').first.click()
    links = page.eval_on_selector_all('#cards details a', 'links => links.map((a) => a.href)')
    check('knowledge: source links are https or local', len(links) > 0 and all(u.startswith(('https://', base)) for u in links), f'{len(links)} links')
    # every collection once: each card links its own canonical catalogue
    local = set()
    for value in page.eval_on_selector_all('#collection option', 'options => options.map((o) => o.value)')[1:]:
        page.select_option('#collection', value)
        local |= {u.split('#')[0] for u in page.eval_on_selector_all('#cards a', 'links => links.map((a) => a.href)') if u.startswith(base)}
    page.select_option('#collection', 'all')
    broken = [u for u in sorted(local) if context.request.get(u).status >= 400]
    check('knowledge: local links open', local and not broken, broken[:3] or f'{len(local)} checked')
    check('knowledge: no errors, failed or foreign requests', not any(log.values()), {k: v[:2] for k, v in log.items() if v} or '')
    context.close()

    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    page = context.new_page()
    page.route('**/engineering/catalog.json', lambda route: route.fulfill(status=500, body='broken'))
    page.goto(base + path, wait_until='load')
    page.wait_for_function("document.querySelector('#cards').getAttribute('aria-busy') === 'false'")
    check('knowledge: a catalogue that fails is reported', page.locator('#errors').is_visible() and page.locator('#retry').is_visible()
          and 'unavailable' in status_text(page), status_text(page))
    page.screenshot(path=str(OUT / 'knowledge-error.png'))
    page.unroute('**/engineering/catalog.json')
    page.click('#retry')
    page.wait_for_function("document.querySelector('#cards').getAttribute('aria-busy') === 'false' && document.querySelector('#errors').hidden")
    check('knowledge: retry recovers', 'unavailable' not in status_text(page) and not page.locator('#retry').is_visible(), status_text(page))
    context.close()


def status_text(page):
    return page.locator('#result-status').inner_text()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--only', choices=list(PAGES), help='check one page')
    args = parser.parse_args()
    from playwright.sync_api import sync_playwright
    OUT.mkdir(parents=True, exist_ok=True)
    results = []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name} {detail}", flush=True)

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            version = browser.version
            for name in ([args.only] if args.only else PAGES):
                check_modes(browser, base, name, check)
            if args.only in (None, 'knowledge'):
                check_knowledge(browser, base, check)
            browser.close()
    finally:
        server.shutdown()
    failed = [r for r in results if not r['pass']]
    (OUT / 'report.json').write_text(json.dumps({'browser': f'Chromium {version}', 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results) - len(failed)} of {len(results)} checks passed (Chromium {version}); screenshots in {OUT.relative_to(ROOT)}')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
