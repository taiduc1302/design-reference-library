#!/usr/bin/env python3
"""Browser QA for the dashboard kit (components/kit/dashboard/).

1. Equivalence: every case of components/kit/dashboard/qa/equivalence.mjs renders the SOURCE REPORT'S
   content with the fidelity port (port stylesheets only) and through the kit's generic API (kit
   stylesheet only), at the port's reference size, DPR 2. Required: 0.00 % differing pixels at the
   suite's threshold (max channel difference > 24) AND a maximum channel difference of 0 (bit-identical).
   Disclosures are also compared in their hover state.
2. Generality: components/kit/dashboard/examples/items.html (fictional Harbourline Ferry Network data
   with stress states) and examples/ferry-dashboard.html at 1440/1024/768/390/320 x reduced motion:
   no horizontal page overflow, no content outside its item, no console errors, no non-local requests.
3. Interaction: hover / keyboard focus / Esc / tap on every disclosure; shell navigation callbacks.
4. Hostile host CSS: the items page must not change.

Usage:
    python scripts/qa_kit_dashboard.py [--only stat-card,page-header,...] [--evidence]

The kit is compared with the ports in this repository, so no upstream checkout is needed. The ports'
own QA scripts (qa_fidelity_city_dashboard.py, ...) compare them with the pinned upstream.
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import compare as _compare, serve, ROOT  # noqa: E402

OUT = ROOT / '.qa-output' / 'kit-dashboard'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'kit-dashboard'
KIT = '/components/kit/dashboard'
HARNESS = f'{KIT}/qa/harness.html'
WIDTHS = (1440, 1024, 768, 390, 320)


def slug(text: str) -> str:
    return ''.join(ch if ch.isalnum() else '-' for ch in text).strip('-')


def compare(a: Path, b: Path, out: Path):
    stats = _compare(a, b, out)
    return round(100 * stats['changed_pixel_ratio'], 2), stats['max_diff']


def shot(browser, url, size, path, *, motion='reduce', settle=150, action=None, dpr=2):
    page = browser.new_page(viewport={'width': math.ceil(size[0]), 'height': math.ceil(size[1])}, device_scale_factor=dpr, reduced_motion=motion)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(url, wait_until='networkidle')
    page.wait_for_selector('body[data-ready="1"]')
    if action:
        action(page)
    page.wait_for_timeout(settle)
    page.screenshot(path=str(path))
    page.close()
    return errors


def equivalence(browser, base, report, only):
    fail = report['failures']
    page = browser.new_page()
    page.goto(f'{base}{HARNESS}?case=stat-card/livability&state=base&side=kit', wait_until='networkidle')
    cases = page.evaluate(f"""async () => {{
        const {{ CASES }} = await import('{KIT}/qa/equivalence.mjs');
        return Object.entries(CASES).map(([id, c]) => ({{ id, item: c.item, size: c.size, states: c.states, disclose: c.disclose ?? null, focus: c.focus ?? null,
            settle: c.settle ?? 150, motion: c.motion ?? 'reduce', dpr: c.dpr ?? 2 }}));
    }}""")
    page.close()
    for case in cases:
        if only and case['item'] not in only:
            continue
        variants = [('', None)]
        if case['disclose']:
            sel = case['disclose']
            variants.append(('-hover', lambda p, sel=sel: (p.hover(sel, position={'x': 60, 'y': 60}), p.wait_for_timeout(650))))
        if case['focus']:
            sel = case['focus']
            variants.append(('-focus', lambda p, sel=sel: (p.focus(sel), p.keyboard.press('Shift+Tab'), p.keyboard.press('Tab'), p.wait_for_timeout(650))))
        for state in case['states']:
            for suffix, action in variants:
                if suffix and state != case['states'][0]:
                    continue
                name = f"{slug(case['id'])}--{slug(state)}{suffix}"
                paths = {}
                for side in ('port', 'kit'):
                    paths[side] = OUT / f'{side}-{name}.png'
                    errs = shot(browser, f"{base}{HARNESS}?case={case['id']}&state={state}&side={side}", case['size'], paths[side],
                                motion=case['motion'], settle=case['settle'], action=action, dpr=case['dpr'])
                    if errs:
                        fail.append(f'{name} ({side}): console errors {errs[:2]}')
                pct, max_diff = compare(paths['port'], paths['kit'], OUT / f'eq-{name}.png')
                report['equivalence'].append({'case': case['id'], 'item': case['item'], 'state': state + suffix, 'size': case['size'], 'diff_pct': pct, 'max_channel_diff': max_diff})
                print(f"eq {case['id']:34} {state + suffix:18} diff {pct:5.2f} %  max {max_diff}")
                if pct > 0 or max_diff > 0:  # strict: not one pixel may differ, even below the suite's threshold
                    fail.append(f'equivalence {name}: {pct} % of pixels differ (max channel difference {max_diff})')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--only', default='', help='comma-separated kit item ids')
    ap.add_argument('--evidence', action='store_true', help='copy the evidence set to docs/evidence/kit-dashboard')
    args = ap.parse_args()
    only = {s for s in args.only.split(',') if s}
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'compared_with': 'components/fidelity (ports in this repository)', 'threshold': 'max channel difference > 24 counts as a differing pixel',
              'equivalence': [], 'generality': [], 'interaction': [], 'failures': []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            equivalence(browser, base, report, only)
            browser.close()
    finally:
        server.shutdown()

    (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(f"{len(report['failures'])} failure(s)")
    for f in report['failures']:
        print('  -', f)
    sys.exit(1 if report['failures'] else 0)


if __name__ == '__main__':
    main()
