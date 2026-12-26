#!/usr/bin/env python3
"""Browser check of the City report + tutorial wiring (components/fidelity/city-dashboard/city-report-tutorial.mjs).

For each report page with a Tutorial button: the button opens that page's walkthrough as a modal dialog over
the canvas, ArrowRight advances, the step's target visual exists on the page, Esc closes and focus returns to
the Tutorial button; below 1000 px the tutorial opens as a sheet. No console errors, no non-local requests.

Usage: python scripts/qa_fidelity_city_report_tutorial.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import serve  # noqa: E402

DEMO = '/components/fidelity/city-dashboard/report-demo.html'
STATES = {'executive': 'executive-summary', 'performance': 'performance', 'ranking': 'ranking', 'temporal': 'temporal-analysis'}


def main():
    from playwright.sync_api import sync_playwright
    failures = []
    server, base = serve()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for width in (1440, 768):
                for state, key in STATES.items():
                    page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
                    errors, foreign = [], []
                    page.on('pageerror', lambda e: errors.append(str(e)))
                    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
                    page.on('request', lambda r: foreign.append(r.url) if not r.url.startswith(base) and not r.url.startswith('data:') else None)
                    page.goto(f'{base}{DEMO}?state={state}', wait_until='networkidle')
                    page.wait_for_selector('body[data-ready="1"]')
                    page.click("#report [data-action='tutorial']")
                    page.wait_for_selector('#tutorial-host .ctu-dialog', timeout=5000)
                    title1 = page.inner_text("#tutorial-host .ctu-dialog [id$='-title']")
                    inside = page.evaluate("document.querySelector('#tutorial-host').contains(document.activeElement)")
                    page.keyboard.press('ArrowRight')
                    page.wait_for_timeout(250)
                    title2 = page.inner_text("#tutorial-host .ctu-dialog [id$='-title']")
                    targets = page.evaluate("""async (key) => {
                        const m = await import('/components/fidelity/city-dashboard/city-report-tutorial.mjs');
                        return Object.values(m.TUTORIAL_TARGETS[key]).filter((v) => !document.querySelector(`#report [data-visual='${v}']`));
                    }""", key)
                    box = page.evaluate("(() => { const r = document.querySelector('#tutorial-host .ctu-dialog').getBoundingClientRect(); return [r.left, r.right, innerWidth]; })()")
                    page.keyboard.press('Escape')
                    page.wait_for_timeout(250)
                    closed = page.locator('#tutorial-host .ctu-dialog').count() == 0
                    back = page.evaluate("document.activeElement?.dataset?.action === 'tutorial'")
                    over = page.evaluate('document.scrollingElement.scrollWidth - innerWidth')
                    ok = (title1 and title2 and title1 != title2 and inside and not targets and closed and back and not errors and not foreign
                          and over <= 0 and box[0] >= -1 and box[1] <= box[2] + 1)
                    print(f'{width}px {state}: {"PASS" if ok else "FAIL"} step1="{title1}" step2="{title2}" focus_in={inside} missing_targets={targets} '
                          f'closed={closed} focus_back={back} overflow={over} errors={errors[:2]} external={foreign[:2]}')
                    if not ok:
                        failures.append(f'{width} {state}')
                    page.close()
            browser.close()
    finally:
        server.shutdown()
    print(f'{len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
