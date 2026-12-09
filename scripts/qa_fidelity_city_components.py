#!/usr/bin/env python3
"""VF-04 browser QA for the City Sustainability Scorecard adaptations.

Same method as scripts/qa_fidelity_peaches_kpi.py and qa_fidelity_peaches_tower.py:
for every component and state, the pinned DAX measure is evaluated with the
display values the adaptation's compute*Model returns (DaxStrings with
exact-expression substitutions, listed per component below), the upstream
markup and the adaptation are rendered at the reference size of the report's
visual container in the same Chromium, and the screenshots are pixel-diffed.
Hover states (upstream hover vs adaptation hover and keyboard focus), a host
page with hostile CSS, and each demo page at 1440/1024/768/390/320 px with and
without reduced motion are checked as well.

Reconstruction substitutions are explicit and the same for every component:
  * the RETURN string is placed in <!DOCTYPE html><html><body> with
    html,body{margin:0;height:100%;background:#FFFFFF} (the HTML Content
    visual gives the measure a full-size, unpadded viewport; the containers
    have padding 0 and a white background);
  * per component, any extra substitution is documented next to its spec.
Nothing from the upstream checkout is executed.

Usage
    python scripts/qa_fidelity_city_components.py --upstream PATH/to/city-sustainability-scorecard [--only peak-card,...] [--evidence]
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import DaxStrings, compare, serve, ROOT  # noqa: E402

PIN = '87020be37c73b8b5e34c91407919987e55e75780'
OUT = ROOT / '.qa-output' / 'vf-04-city'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-04-city'
FIX = '/components/fidelity'

UPSTREAM_PAGE = ("<!DOCTYPE html><html><head><meta charset='utf-8'><title>upstream</title>"
                 "<style>html,body{{margin:0;height:100%;background:#FFFFFF}}</style></head><body>{body}</body></html>")

HOSTILE_CSS = ("body{font-family:Georgia,serif;line-height:2;letter-spacing:2px;text-transform:uppercase;color:#f0f;font-size:21px}"
               " div div,div span,div p{padding:3px;margin:4px;line-height:2.2;font-size:20px;font-weight:900;background:yellow}"
               " p{margin:1em 0;line-height:1.8;font-size:18px} h3,h4{font-size:24px;font-weight:800;margin:1em 0}"
               " article,section{padding:20px;background:pink;border:3px solid red} strong{font-weight:300;color:red}"
               " svg{width:100%;height:auto;display:block} img{display:block;width:100%;max-width:100%;height:auto}"
               " ul,ol{padding-left:40px;list-style:decimal} li{margin:6px 0} button{padding:12px;font-size:20px}"
               " *{box-sizing:content-box}")

HARNESS = """<!DOCTYPE html><html><head><meta charset='utf-8'><title>adaptation</title>
{links}
<style>html,body{{margin:0;height:100%;background:#FFFFFF;overflow:hidden}} #t{{width:100vw;height:100vh;padding:0!important;margin:0!important;border:0!important;background:transparent!important}}</style></head><body><div id='t'></div>
<script type='module'>
const q = new URLSearchParams(location.search);
const specs = {specs};
const spec = specs[q.get('c')];
const mod = await import(spec.module);
const fx = await import(spec.fixtures);
const value = q.get('set').split('.').reduce((o, k) => (o == null ? o : o[k]), fx);
const input = Array.isArray(value) ? value[Number(q.get('i'))] : value;
if (q.get('hostile')) {{ const css = document.createElement('style'); css.textContent = {hostile}; document.head.append(css); }}
if (input !== undefined) mod[spec.mount](document.querySelector('#t'), input, {{ idPrefix: 'qa' }});
await document.fonts.ready; document.body.dataset.ready = '1';
</script></body></html>"""


# ------------------------------------------------------------------ per-component specs
def peak_values(m: dict):
    """Page-4 Peak Card: every VAR the HTMLCard string reads, by its exact expression text."""
    return {
        'NOT(ISBLANK(CurrentCity))': m['visible'], 'BLANK()': '',
        'PeakYear': str(m['PeakYear']), 'LowYear': str(m['LowYear']),
        'FORMAT(PeakValue, "0.0")': m['peakText'].split(': ')[1].rstrip('%'),
        'FORMAT(LowValue, "0.0")': m['lowText'].split(': ')[1].rstrip('%'),
        'FORMAT(Range, "0.0")': m['rangeText'].rstrip('%'),
        'ActionPlan': m['ActionPlan'], 'IsImproving': m['IsImproving'],
        'Range > 3': m['Range'] > 3, 'Range > 5': m['Range'] > 5, 'Range > 10': m['Range'] > 10,
    }


PEAK_DAX = {'livability': 'Livability', 'affordability': 'Affordability', 'transit': 'Transit', 'emissions': 'Emissions', 'greenSpace': 'Green-Space'}
PEAK_SUFFIX = {'livability': 'liv', 'affordability': 'aff', 'transit': 'tra', 'emissions': 'emi', 'greenSpace': 'grn'}

SPECS = {
    'peak-card': {
        'module': f'{FIX}/city-peak-card/city-peak-card.mjs', 'fixtures': f'{FIX}/city-peak-card/fixtures.mjs',
        'css': [f'{FIX}/city-peak-card/city-peak-card.css'], 'mount': 'mountPeakCard', 'model': 'computePeakCardModel', 'pick': 'list',
        'size': (184, 213), 'demo': f'{FIX}/city-peak-card/demo.html',
        'dax': lambda inp: f"dax/14-helpers/Page-4---{PEAK_DAX[inp['dimension']]}-Peak-Card.dax",
        'values': peak_values,
        'states': [('BASE_PEAK_CARDS', i, None) for i in range(5)] + [('PEAK_CARD_STATES.declining', i, None) for i in range(5)] + [
            ('PEAK_CARD_STATES.ties', 0, None), ('PEAK_CARD_STATES.wideValues', 0, None), ('PEAK_CARD_STATES.wideValues', 1, None),
            ('PEAK_CARD_STATES.missingCurrentYear', 0, None), ('BASE_PEAK_CARDS', 0, 'hover'), ('BASE_PEAK_CARDS', 3, 'hover'),
            ('BASE_PEAK_CARDS', 4, 'focus'), ('BASE_PEAK_CARDS', 0, 'hostile'), ('BASE_PEAK_CARDS', 4, 'hostile-hover')],
        'hover': ('.cpk', lambda inp: f".card-container-p4-{PEAK_SUFFIX[inp['dimension']]}"),
        'focus_check': ("document.querySelector('.cpk')", "getComputedStyle(document.activeElement.querySelector('.cpk-tip')).transform !== 'none'"),
        'demo_inner': '.cpk-content *, .cpk-tip *',
        'demo_box': '.cpk',
        'evidence': ['base-0', 'base-3', 'base-4', 'declining-1', 'ties-0', 'wideValues-1', 'base-0-hover', 'base-4-focus', 'base-4-hostile-hover'],
    },
}


# ------------------------------------------------------------------ runner
def state_name(set_name: str, i, mode):
    short = set_name.split('.')[-1].replace('BASE_PEAK_CARDS', 'base')
    return f"{short}-{i}" + (f'-{mode}' if mode else '')


def run_component(key, spec, browser, base, up: Path, report):
    out = OUT / key
    out.mkdir(parents=True, exist_ok=True)
    specs_js = json.dumps({key: {k: spec[k] for k in ('module', 'fixtures', 'mount', 'pick')}})
    links = ''.join(f"<link rel='stylesheet' href='{c}'>" for c in spec['css'])
    (out / 'harness.html').write_text(HARNESS.format(links=links, specs=specs_js, hostile=json.dumps(HOSTILE_CSS)), encoding='utf-8')
    w, h = spec['size']
    pg = browser.new_page()
    pg.goto(f'{base}/.qa-output/vf-04-city/{key}/harness.html?c={key}&set=__none__&i=0')
    inputs = pg.evaluate(f"""async () => {{
        const f = await import('{spec['fixtures']}'); const m = await import('{spec['module']}');
        const get = (path) => path.split('.').reduce((o, k) => o[k], f);
        const sets = {json.dumps(sorted({s for s, _, _ in spec['states']}))};
        const out = {{}};
        for (const s of sets) {{ const v = get(s); out[s] = (Array.isArray(v) ? v : [v]).map((inp) => ({{ input: inp, model: m['{spec['model']}'](inp) }})); }}
        return out;
    }}""")
    pg.close()
    comp = {'component': key, 'reference_size': [w, h], 'pairs': []}
    for set_name, i, mode in spec['states']:
        name = state_name(set_name, i, mode)
        entry = inputs[set_name][i]
        dax_path = spec['dax'](entry['input'])
        dax_text = (up / dax_path).read_text(encoding='utf-8')
        body = spec.get('reconstruct', lambda d, m, inp: DaxStrings(d, spec['values'](m)).render())(dax_text, entry['model'], entry['input'])
        assert 'https://' not in body.replace('http://www.w3.org', ''), f'{key}/{name}: reconstruction references an external URL'
        src = out / f'upstream-{name}.html'
        src.write_text(UPSTREAM_PAGE.format(body=body), encoding='utf-8')
        query = f"c={key}&set={quote(set_name)}&i={i}" + ('&hostile=1' if mode and mode.startswith('hostile') else '')
        shots = {}
        for side, url in (('upstream', f'{base}/.qa-output/vf-04-city/{key}/{src.name}'),
                          ('adaptation', f'{base}/.qa-output/vf-04-city/{key}/harness.html?{query}')):
            page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2)
            page.goto(url, wait_until='networkidle')
            if side == 'adaptation':
                page.wait_for_selector('body[data-ready="1"]')
            page.wait_for_timeout(spec.get('settle', 300))
            if mode and mode.endswith('hover'):
                sel = spec['hover'][0] if side == 'adaptation' else spec['hover'][1](entry['input'])
                page.hover(sel)
                page.wait_for_timeout(700)
            elif mode == 'focus':
                if side == 'adaptation':
                    page.keyboard.press('Tab')
                else:
                    page.hover(spec['hover'][1](entry['input']))
                page.wait_for_timeout(700)
            shots[side] = out / f'{side}-{name}.png'
            page.screenshot(path=str(shots[side]))
            page.close()
        stats = compare(shots['upstream'], shots['adaptation'], out / f'compare-{name}.png')
        limit = spec.get('limits', {}).get(mode or 'base', 0.05 if mode == 'focus' else 0.01)
        comp['pairs'].append({'state': name, 'dax': dax_path, 'limit': limit, **stats})
        if stats['changed_pixel_ratio'] > limit:
            report['failures'].append(f'{key}/{name}: {stats["changed_pixel_ratio"]:.2%} of pixels differ (limit {limit:.0%})')
        print(f'{key:16s} {name:34s} changed={stats["changed_pixel_ratio"]:.4f} mean={stats["mean_abs_diff"]}')
    report['components'].append(comp)


def run_demo(key, spec, browser, base, report):
    out = OUT / key
    results = []
    for width, height in [(1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 740)]:
        for scheme in ('no-preference', 'reduce'):
            page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion=scheme)
            requests, errors = [], []
            page.on('request', lambda r: requests.append(r.url))
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.goto(f"{base}{spec['demo']}", wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]')
            page.wait_for_timeout(spec.get('settle', 300))
            result = {'component': key, 'width': width, 'reduced_motion': scheme,
                      'page_overflow_x': page.evaluate('document.documentElement.scrollWidth - innerWidth'),
                      'external_requests': [u for u in requests if not u.startswith(base) and not u.startswith('data:')],
                      'errors': errors}
            result['content_overflow'] = page.evaluate("""([boxSel, innerSel]) => {
                const out = [];
                for (const box of document.querySelectorAll(boxSel)) {
                  const b = box.getBoundingClientRect();
                  for (const el of box.querySelectorAll(innerSel)) {
                    const r = el.getBoundingClientRect();
                    if (r.width && (r.right > b.right + 0.5 || r.left < b.left - 0.5)) out.push((el.className.baseVal ?? el.className) + ' ' + (el.textContent || '').slice(0, 30));
                  }
                }
                return [...new Set(out)].slice(0, 5);
            }""", [spec['demo_box'], spec['demo_inner']])
            if spec.get('focus_check'):
                page.evaluate(f"{spec['focus_check'][0]}.focus()")
                page.wait_for_timeout(600)
                result['focus_reveals'] = page.evaluate(spec['focus_check'][1])
                result['focus_outline'] = page.evaluate('getComputedStyle(document.activeElement).outlineStyle')
                page.keyboard.press('Escape')
                page.wait_for_timeout(600)
                result['escape_dismisses'] = not page.evaluate(spec['focus_check'][1])
            result['transitions'] = page.evaluate("""(sel) => [...document.querySelectorAll(sel + ', ' + sel + ' *')]
                .map((el) => getComputedStyle(el)).filter((s) => parseFloat(s.transitionDuration) > 0 || (s.animationName !== 'none' && parseFloat(s.animationDuration) > 0)).length""", spec['demo_box'])
            problems = []
            if result['page_overflow_x'] > 0:
                problems.append('horizontal page overflow')
            if result['content_overflow']:
                problems.append(f'content outside its box: {result["content_overflow"][:3]}')
            if result['external_requests'] or errors:
                problems.append(f'requests/errors {result["external_requests"][:2]} {errors[:2]}')
            if spec.get('focus_check'):
                if not result['focus_reveals']:
                    problems.append('focus does not reveal the disclosure')
                if result['focus_outline'] in ('none', ''):
                    problems.append('no visible focus outline')
                if not result['escape_dismisses']:
                    problems.append('Esc does not dismiss')
            if scheme == 'reduce' and result['transitions']:
                problems.append(f'{result["transitions"]} element(s) still animate under reduced motion')
            if scheme == 'no-preference':
                page.evaluate('document.activeElement && document.activeElement.blur()')
                page.mouse.move(0, 0)
                page.wait_for_timeout(600)
                page.screenshot(path=str(out / f'demo-{width}.png'), full_page=True)
            for problem in problems:
                report['failures'].append(f'{key} demo {width}px/{scheme}: {problem}')
            results.append(result)
            print(f'{key:16s} demo {width}px {scheme}: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)))
            page.close()
    report['viewports'].extend(results)


def quantize(src: Path, dst: Path):
    from PIL import Image
    Image.open(src).convert('RGB').quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(dst, optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--upstream', type=Path, required=True, help='checkout of gusbavia/city-sustainability-scorecard at the pin')
    parser.add_argument('--only', help='comma-separated component keys')
    parser.add_argument('--evidence', action='store_true', help='copy small evidence images to docs/evidence/vf-04-city')
    args = parser.parse_args()
    up = args.upstream.resolve()
    head = subprocess.run(['git', '-C', str(up), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    if head != PIN:
        sys.exit(f'upstream HEAD {head} != pin {PIN}')
    dirty = subprocess.run(['git', '-C', str(up), 'status', '--porcelain'], capture_output=True, text=True, check=True).stdout.strip()
    if dirty:
        sys.exit('upstream checkout has local changes')
    keys = args.only.split(',') if args.only else list(SPECS)
    OUT.mkdir(parents=True, exist_ok=True)
    for key in keys:
        if (OUT / key).exists():
            shutil.rmtree(OUT / key)

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'upstream': {'repository': 'gusbavia/city-sustainability-scorecard', 'commit': PIN},
              'method': 'DAX RETURN string evaluated with the adaptation model values; both rendered at the visual container size, DPR 2; changed = share of pixels whose max channel difference > 24.',
              'components': [], 'viewports': [], 'failures': []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            for key in keys:
                run_component(key, SPECS[key], browser, base, up, report)
                if SPECS[key].get('demo'):
                    run_demo(key, SPECS[key], browser, base, report)
                for extra in SPECS[key].get('extra', []):
                    extra(browser, base, up, report)
            browser.close()
    finally:
        server.shutdown()
    name = 'report.json' if not args.only else f"report-{args.only.replace(',', '+')}.json"
    (OUT / name).write_text(json.dumps(report, indent=2), encoding='utf-8')
    if args.evidence:
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        for key in keys:
            for old in EVIDENCE.glob(f'{key}--*.png'):
                old.unlink()
            for state in SPECS[key]['evidence']:
                quantize(OUT / key / f'compare-{state}.png', EVIDENCE / f'{key}--compare-{state}.png')
            for width in (1440, 390, 320):
                if (OUT / key / f'demo-{width}.png').is_file():
                    quantize(OUT / key / f'demo-{width}.png', EVIDENCE / f'{key}--demo-{width}.png')
        (EVIDENCE / name).write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(f'evidence copied to {EVIDENCE.relative_to(ROOT)}')
    print(f"{len(report['failures'])} failure(s)")
    return 1 if report['failures'] else 0


if __name__ == '__main__':
    sys.exit(main())
