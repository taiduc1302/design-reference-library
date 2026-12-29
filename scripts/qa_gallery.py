#!/usr/bin/env python3
"""Browser smoke test for gallery/fidelity.html.

Checks at 1440, 1024 and 390 px that the catalog loads without a reported problem, every source-based entry
renders an article, every entry has a LIVE factory (or stands in NO_LIVE) and mounts something, every LIVE
factory belongs to an entry, the page makes no request outside the local server and logs no errors,
nothing overflows horizontally, and nothing lies over the window before the reader opened it.

Usage: python scripts/qa_gallery.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import serve, ROOT  # noqa: E402


# Entries without a live panel on purpose: colour and type tokens (their demo is the specimen page) and a selection rule that draws nothing.
NO_LIVE = ('design-system-city', 'design-system-pbi-theme', 'design-system-peaches', 'city-metric-image')


def main():
    from playwright.sync_api import sync_playwright
    catalog = json.loads((ROOT / 'catalog/visual-fidelity/patterns.json').read_text(encoding='utf-8'))
    source = [e for e in catalog['entries'] if e['fidelity_status'] != 'LEGACY_GENERIC']
    live_ids = [line.split("'")[1] for line in (ROOT / 'gallery/fidelity.mjs').read_text(encoding='utf-8').splitlines()
                if line.strip().startswith("async '")]
    failures = []
    ids = {e['id'] for e in source}
    unused, without = sorted(set(live_ids) - ids), sorted(ids - set(live_ids) - set(NO_LIVE))
    print(f'live factories: {"PASS" if not unused and not without else "FAIL"} {len(live_ids)} factories, {len(ids)} entries, '
          f'factories without an entry={unused} entries without a factory={without}')
    if unused or without:
        failures.append('live factories')
    server, base = serve()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for width in (1440, 1024, 390):
                page = browser.new_page(viewport={'width': width, 'height': 900})
                errors, foreign = [], []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
                page.on('request', lambda r: foreign.append(r.url) if not r.url.startswith(base) else None)
                page.goto(f'{base}/gallery/fidelity.html', wait_until='networkidle')
                page.wait_for_function("document.getElementById('status').textContent.length > 0 && !document.getElementById('status').textContent.startsWith('Loading')", timeout=30000)
                page.wait_for_timeout(1500)
                status = page.inner_text('#status')
                articles = page.locator('article.port').count()
                live_errors = page.locator('.panel .error').count()
                reported = page.inner_text('#errors') if page.locator('#errors').is_visible() else ''
                empty = page.evaluate('''() => [...document.querySelectorAll('article.port')].filter((a) => {
                    const live = [...a.querySelectorAll('figure.panel')].find((f) => f.querySelector('.panel-title').textContent.endsWith('(live)'))?.children[1];
                    return !live || live.getBoundingClientRect().height < 20 || !(live.childElementCount || live.matches('iframe'));
                }).map((a) => a.getAttribute('aria-labelledby').replace('port-', ''))''')
                over = page.evaluate('document.scrollingElement.scrollWidth - innerWidth')
                # Below 1000 px the tutorial port is a sheet over the whole window: here it has to stay in its frame.
                lies_over = page.evaluate("(() => { let n = document.elementFromPoint(innerWidth / 2, innerHeight / 2); while (n && getComputedStyle(n).position !== 'fixed') n = n.parentElement; return n ? n.className || n.tagName : ''; })()")
                dead = page.evaluate("[...document.querySelectorAll('.actions')].filter((p) => [...p.children].some((x) => x.tagName !== 'A')).map((p) => p.textContent)")
                ok = (status.startswith(f'{len(source)} source-based') and not dead and articles == len(source) and live_errors == 0 and not reported and not set(empty) - set(NO_LIVE)
                      and not errors and not foreign and over <= 0 and not lies_over)
                print(f'{width}px: {"PASS" if ok else "FAIL"} status="{status}" articles={articles}/{len(source)} '
                      f'live_errors={live_errors} without_live_content={empty} reported="{reported[:160]}" actions_without_link={dead} overflow={over} over_the_window="{lies_over}" errors={errors[:2]} external={foreign[:2]}')
                if not ok:
                    failures.append(width)
                page.close()
            browser.close()
    finally:
        server.shutdown()
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
