#!/usr/bin/env python3
"""Open every usage example of the consumer docs in headless Chromium.

For each `examples[]` file of components/fidelity/usage-manifest.json, at 1440 and 390 px wide:
  - the page loads and the component's root selector is present, has a size and contains text or graphics;
  - no console error, no uncaught exception, no failed request;
  - no request leaves the local server (data: and blob: URLs are local);
  - no horizontal overflow: the document is not wider than the viewport and the root stays inside it;
  - optional `themeProbes` of the manifest entry: a rule is injected and a computed style is compared, so the
    "where to set this custom property" statements of the USAGE files are measured, not assumed.

Report: docs/evidence/usage-docs/report.json (overwritten). Exit code 1 when any check fails.

  python scripts/qa_usage_examples.py
  python scripts/qa_usage_examples.py --only city-radar --screenshots <dir outside the repository>

Needs Python Playwright with its Chromium build; installs nothing and makes no network request.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import ROOT, known_names, serve  # noqa: E402  (same static server as the fidelity QA)

MANIFEST = ROOT / 'components' / 'fidelity' / 'usage-manifest.json'
REPORT = ROOT / 'docs' / 'evidence' / 'usage-docs' / 'report.json'
WIDTHS = [(1440, 900), (390, 844)]

MEASURE = """(selector) => {
  const root = document.querySelector(selector);
  const doc = document.documentElement;
  if (!root) return { found: false, scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth };
  const r = root.getBoundingClientRect();
  return {
    found: true,
    width: Math.round(r.width * 100) / 100, height: Math.round(r.height * 100) / 100,
    left: Math.round(r.left * 100) / 100, right: Math.round(r.right * 100) / 100,
    text: root.textContent.trim().length,
    graphics: root.querySelectorAll('svg, img, canvas').length + (root.matches('svg, img, canvas') ? 1 : 0),
    brokenImages: [...document.images].filter((img) => img.complete && img.naturalWidth === 0).length,
    scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth,
    fontsFailed: [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family),
  };
}"""


def plain(value: str) -> str:
    """A computed value without the quotes of a font name, and color(srgb 0.004 …) of Safari as rgba(1, …)."""
    def colour(m):
        *rgb, alpha = [float(v) for v in re.findall(r'[\d.]+', m.group(1))]
        return f"rgba({', '.join(str(round(v * 255)) for v in rgb)}, {alpha:g})"
    return re.sub(r'color\(srgb ([\d. ]+/[\d. ]+)\)', colour, value).replace('"', '')


def check_example(page, base: str, entry: dict, example: dict, width: int, height: int, shots: Path | None) -> dict:
    url = f"{base}/components/fidelity/{entry['folder']}/{example['file']}"
    console_errors: list[str] = []
    page_errors: list[str] = []
    failed: list[str] = []
    external: list[str] = []

    def on_request(request):
        if not request.url.startswith((base, 'data:', 'blob:')):
            external.append(request.url)

    listeners = {
        'console': lambda m: console_errors.append(m.text) if m.type == 'error' else None,
        'pageerror': lambda e: page_errors.append(str(e)),
        'requestfailed': lambda r: failed.append(r.url),
        'request': on_request,
    }
    for name, fn in listeners.items():
        page.on(name, fn)
    failures: list[str] = []
    measured: dict = {}
    probes: list[dict] = []
    try:
        page.set_viewport_size({'width': width, 'height': height})
        response = page.goto(url, wait_until='load')
        if response is None or response.status != 200:
            failures.append(f'HTTP {response.status if response else "none"}')
        page.evaluate('document.fonts.ready.then(() => true)')
        try:
            page.wait_for_selector(example['rootSelector'], state='attached', timeout=5000)
        except Exception:  # noqa: BLE001 - reported below as "root selector not found"
            pass
        page.wait_for_timeout(example.get('settleMs', 300))
        measured = page.evaluate(MEASURE, example['rootSelector'])
        if not measured.get('found'):
            failures.append(f"root selector {example['rootSelector']} not found")
        else:
            if measured['width'] <= 0 or measured['height'] <= 0:
                failures.append(f"root has no size ({measured['width']} x {measured['height']})")
            if measured['text'] == 0 and measured['graphics'] == 0:
                failures.append('root is empty')
            if measured['right'] > measured['innerWidth'] + 0.5 or measured['left'] < -0.5:
                failures.append(f"root leaves the viewport (left {measured['left']}, right {measured['right']}, viewport {measured['innerWidth']})")
            if measured['brokenImages']:
                failures.append(f"{measured['brokenImages']} image(s) failed to decode")
            if measured['fontsFailed']:
                failures.append(f"fonts failed to load: {measured['fontsFailed']}")
        if measured.get('scrollWidth', 0) > measured.get('innerWidth', 0):
            failures.append(f"horizontal overflow: document {measured['scrollWidth']} px in a {measured['innerWidth']} px viewport")
        if width == WIDTHS[0][0]:
            for probe in entry.get('themeProbes', []):
                if probe.get('example', entry['examples'][0]['file']) != example['file']:
                    continue
                got = page.evaluate(
                    """([css, selector, property]) => {
                      const style = document.createElement('style');
                      style.textContent = css; document.head.append(style);
                      const el = document.querySelector(selector);
                      const value = el ? getComputedStyle(el).getPropertyValue(property).trim() : null;
                      style.remove();
                      return value;
                    }""", [probe['css'], probe['selector'], probe['property']])
                if got and 'expect' in probe and plain(got) == plain(probe['expect']):  # the same value in the words of another browser
                    got = probe['expect']
                ok = got is not None and ((got == probe['expect']) if 'expect' in probe else (got != probe['expectNot']))
                probes.append({**probe, 'got': got, 'ok': ok})
                if not ok:
                    failures.append(f"theme probe {probe['css']} → {probe['selector']} {probe['property']} = {got}")
        if shots:
            shots.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(shots / f"{entry['id']}--{Path(example['file']).stem}--{width}.png"), full_page=True)
    finally:
        for name, fn in listeners.items():
            page.remove_listener(name, fn)
    if console_errors:
        failures.append(f'console errors: {console_errors[:3]}')
    if page_errors:
        failures.append(f'uncaught: {page_errors[:3]}')
    if failed:
        failures.append(f'failed requests: {failed[:3]}')
    if external:
        failures.append(f'non-local requests: {external[:3]}')
    return {'width': width, 'ok': not failures, 'failures': failures, 'measured': measured, **({'themeProbes': probes} if probes else {})}


def main() -> int:
    for stream in (sys.stdout, sys.stderr):  # Windows consoles default to a legacy code page
        stream.reconfigure(encoding='utf-8', errors='replace')
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--only', help='manifest entry id')
    parser.add_argument('--screenshots', type=Path, help='also write full-page PNGs to this directory (not kept in the repository)')
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    known_names(parser, '--only', args.only, [e['id'] for e in manifest['entries'] if e.get('examples')])
    from playwright.sync_api import sync_playwright

    server, base = serve()
    results = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            version = browser.version
            for entry in manifest['entries']:
                if args.only and entry['id'] != args.only:
                    continue
                for example in entry.get('examples', []):
                    runs = []
                    for width, height in WIDTHS:
                        context = browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=1)
                        page = context.new_page()
                        runs.append(check_example(page, base, entry, example, width, height, args.screenshots))
                        context.close()
                    results.append({'id': entry['id'], 'file': f"components/fidelity/{entry['folder']}/{example['file']}",
                                    'rootSelector': example['rootSelector'], 'ok': all(r['ok'] for r in runs), 'runs': runs})
            browser.close()
    finally:
        server.shutdown()
    failures = [f"{r['file']} @{run['width']}: {f}" for r in results for run in r['runs'] for f in run['failures']]
    report = {
        'generated_by': 'python scripts/qa_usage_examples.py' + (f' --only {args.only}' if args.only else ''),
        'date': date.today().isoformat(),
        'browser': f'Chromium {version} (Playwright, headless)',
        'platform': sys.platform,
        'viewports': [f'{w}x{h}' for w, h in WIDTHS],
        'checks': ['page loads', 'root selector present with size and content', 'no console error or uncaught exception',
                   'no failed request', 'no request outside the local server', 'no horizontal overflow', 'theme probes (1440 only)'],
        'examples': len(results),
        'failures': len(failures),
        'results': results,
    }
    if not args.only:
        REPORT.parent.mkdir(parents=True, exist_ok=True)
        REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    for line in failures:
        print('FAIL', line)
    print(f"{len(results)} examples x {len(WIDTHS)} widths, {len(failures)} failures" + ('' if args.only else f' -> {REPORT.relative_to(ROOT).as_posix()}'))
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
