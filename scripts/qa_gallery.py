#!/usr/bin/env python3
"""Browser smoke test for gallery/fidelity.html.

Checks at 1440 and 390 px that the catalog loads, every source-based entry renders an article,
every entry with a LIVE factory mounts, the page makes no request outside the local server and
logs no errors, and nothing overflows horizontally.

Usage: python scripts/qa_gallery.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import serve, ROOT  # noqa: E402


def main():
    from playwright.sync_api import sync_playwright
    catalog = json.loads((ROOT / 'catalog/visual-fidelity/patterns.json').read_text(encoding='utf-8'))
    source = [e for e in catalog['entries'] if e['fidelity_status'] != 'LEGACY_GENERIC']
    live_ids = [line.split("'")[1] for line in (ROOT / 'gallery/fidelity.mjs').read_text(encoding='utf-8').splitlines()
                if line.strip().startswith("async '")]
    failures = []
    server, base = serve()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for width in (1440, 390):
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
                over = page.evaluate('document.scrollingElement.scrollWidth - innerWidth')
                ok = ('unavailable' not in status and articles == len(source) and live_errors == 0 and not errors and not foreign and over <= 0)
                print(f'{width}px: {"PASS" if ok else "FAIL"} status="{status}" articles={articles}/{len(source)} '
                      f'live={len(live_ids)} live_errors={live_errors} overflow={over} errors={errors[:2]} external={foreign[:2]}')
                if not ok:
                    failures.append(width)
                page.close()
            browser.close()
    finally:
        server.shutdown()
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
