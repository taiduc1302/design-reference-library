#!/usr/bin/env python3
"""VF-03 / VF-08 browser QA for the Peaches KPI Row adaptation.

What it does
1. Reconstructs the upstream component from the pinned DAX measure
   (dax/Page-1---001---KPI-Row.dax): the RETURN string is evaluated with a tiny
   DAX string evaluator, fed with the *same* synthetic values the adaptation
   computes. Only two substitutions are made in the upstream markup: the Google
   Fonts <link> becomes the vendored OFL fonts, and the CDN photo/flag URLs
   become the original placeholder art. Nothing from the upstream checkout is
   executed.
2. Renders upstream reconstruction and adaptation at the source container size
   (982 x 210 CSS px) in the same Chromium, for several states, and writes
   side-by-side and difference images plus pixel statistics.
3. Optionally crops the author's published screenshot for a human side-by-side
   (written to .qa-output only, never committed: it contains third-party
   photography).
4. Runs responsive / keyboard / reduced-motion / overflow / request checks on
   the demo page at 1440, 1024, 768, 390 and 320 px.

Usage
    python scripts/qa_fidelity_peaches_kpi.py --upstream PATH/to/the-world-of-peaches [--evidence]

--evidence copies the committed evidence set to docs/evidence/vf-03/.
Requires Python Playwright with its bundled Chromium, Pillow and numpy.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from dax_eval import strip_comments

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'vf-03'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-03'
PIN = '0692068e53acf75550c0290824f0fc0aa6090a8a'
DAX_PATH = 'dax/Page-1---001---KPI-Row.dax'
REF_W, REF_H = 982, 210
# KPI row box in docs/screenshots/overview.png (5104 x 2872, ~3.9875 px per canvas px), measured 2026-12-09.
SCREENSHOT_BOX = (1073, 562, 4988, 1398)
MODULE = '/components/fidelity/peaches-kpi-row/peaches-kpi-row.mjs'
FIXTURES = '/components/fidelity/peaches-kpi-row/fixtures.mjs'


# ---------------------------------------------------------------- DAX evaluator
def split_top(text: str, sep: str):
    parts, depth, quote, start, i = [], 0, False, 0, 0
    while i < len(text):
        ch = text[i]
        if quote:
            if ch == '"':
                if i + 1 < len(text) and text[i + 1] == '"':
                    i += 2
                    continue
                quote = False
        elif ch == '"':
            quote = True
        elif ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        elif ch == sep and depth == 0:
            parts.append(text[start:i])
            start = i + 1
        i += 1
    parts.append(text[start:])
    return parts


class DaxStrings:
    def __init__(self, source: str, values: dict):
        source = strip_comments(source)
        split = re.split(r'^\s*RETURN\b', source, maxsplit=1, flags=re.MULTILINE)
        body, ret = split if len(split) == 2 else ('', source)  # City measures are often one bare expression
        pieces = re.split(r'\bVAR\s+(\w+)\s*=\s*', body)
        self.defs = {pieces[i]: pieces[i + 1].strip() for i in range(1, len(pieces), 2)}
        self.ret = ret.strip()
        self.values = values  # exact identifiers or exact expression text -> value
        self.cache = {}

    def eval(self, expr: str):
        expr = expr.strip()
        if expr in self.values:
            return self.values[expr]
        parts = split_top(expr, '&')
        if len(parts) > 1:
            return ''.join(str(self.eval(p)) for p in parts)
        if expr.startswith('"') and expr.endswith('"'):
            return expr[1:-1].replace('""', '"')
        if re.fullmatch(r'\w+', expr) and expr in self.defs:
            if expr not in self.cache:
                if expr not in self.defs:
                    raise KeyError(f'no value or definition for {expr}')
                self.cache[expr] = self.eval(self.defs[expr])
            return self.cache[expr]
        match = re.fullmatch(r'IF\s*\((.*)\)', expr, re.DOTALL)
        if match:
            cond, yes, no = split_top(match.group(1), ',')
            return self.eval(yes) if self.condition(cond) else self.eval(no)
        raise ValueError(f'unsupported DAX expression: {expr[:80]}')

    def condition(self, cond: str):
        cond = cond.strip()
        if cond in self.values:
            return bool(self.values[cond])
        match = re.fullmatch(r'(_\w+)\s*>=\s*0', cond)
        if match:
            return self.values[match.group(1)] >= 0
        return bool(self.eval(cond))

    def render(self):
        return self.eval(self.ret)


def dax_values(model: dict, active: str):
    return {
        '_ProdFmt': model['_ProdFmt'], '_PDF': model['_PDF'], 'FORMAT(_PrevPY,"0")': model['_PrevPY'],
        '_TopC': model['_TopC'], '_TopVF': model['_TopVF'], '_TopSh': model['_TopSh'],
        'FORMAT(_ProdCnt,"0")': model['_ProdCnt'], 'FORMAT(_ProdYear,"0")': model['_ProdYear'],
        '_ExpFmt': model['_ExpFmt'], '_ExpD': model['_ExpD'], '_EDF': model['_EDF'], 'FORMAT(_PrevTY,"0")': model['_PrevTY'],
        '_TE1N': model['_TE1N'], '_TE1F': model['_TE1F'], '_TE1S': model['_TE1S'], '_TE1Fl': model['_TE1Fl'] or '',
        'NOT(ISBLANK(_TE1Fl))': bool(model['_TE1Fl']), 'FORMAT(ABS(_ExpD),"0.0%")': model['_ExpAbs'],
        '_ImpFmt': model['_ImpFmt'], '_ImpD': model['_ImpD'], '_IDF': model['_IDF'],
        '_TI1N': model['_TI1N'], '_TI1F': model['_TI1F'], '_TI1S': model['_TI1S'], '_TI1Fl': model['_TI1Fl'] or '',
        'NOT(ISBLANK(_TI1Fl))': bool(model['_TI1Fl']), 'FORMAT(ABS(_ImpD),"0.0%")': model['_ImpAbs'],
        '_BalFmt': model['_BalFmt'], '_BalD': model['_BalD'], '_BDF': model['_BDF'], '_IsDef': model['_IsDef'],
        '_Vol': model['_Vol'], '_Rat': model['_Rat'],
        '_IsProd': active == 'Production', '_IsExp': active == 'Export Value',
        '_IsImp': active == 'Import Value', '_IsBal': active == 'Trade Balance',
        '_BgI': model['heroImageUrl'] or '',
    }


def reconstruct_upstream(dax_text: str, model: dict, active: str, fonts_href: str):
    html = DaxStrings(dax_text, dax_values(model, active)).render()
    html, n = re.subn(r"<link href='https://fonts\.googleapis\.com[^']*' rel='stylesheet'>",
                      f"<link rel='stylesheet' href='{fonts_href}'>", html)
    assert n == 1, 'expected exactly one Google Fonts link in the upstream measure'
    if not model['heroImageUrl']:
        html = html.replace("<img class='hero-bg' src='' alt=''/>", '')
    assert 'https://' not in html.replace('http://www.w3.org', ''), 'reconstruction still references an external URL'
    return html.replace('</style>', 'html,body{background:#F5F5F4!important}</style>', 1)


# ---------------------------------------------------------------- image helpers
def compare(a_path: Path, b_path: Path, out_path: Path):
    """Share of pixels whose largest channel difference is over 24, and `changed_blocks`: the 40 px blocks in which more
    than 5 % of the pixels changed. The share alone misses a small part: a missing number is 0.2 % of a card.
    Pictures of different sizes count as wholly different."""
    from PIL import Image, ImageChops
    import numpy as np
    a = Image.open(a_path).convert('RGB')
    b = Image.open(b_path).convert('RGB')
    sizes = [list(a.size), list(b.size)]
    if a.size != b.size:
        b = b.resize(a.size)
    diff = np.asarray(ImageChops.difference(a, b)).max(axis=2)
    over = diff > 24
    changed = float(over.mean())
    padded = np.pad(over, [(0, -n % 40) for n in over.shape]).astype(float)
    blocks = int((padded.reshape(padded.shape[0] // 40, 40, -1, 40).mean(axis=(1, 3)) > 0.05).sum())
    heat = Image.fromarray(np.where(diff > 24, 255, (diff * 4).clip(0, 160)).astype('uint8'))
    w, h = a.size
    sheet = Image.new('RGB', (w, h * 3 + 16), '#ffffff')
    sheet.paste(a, (0, 0))
    sheet.paste(b, (0, h + 8))
    sheet.paste(Image.merge('RGB', (heat, heat.point(lambda v: v // 3), heat.point(lambda v: v // 3))), (0, 2 * h + 16))
    sheet.save(out_path)
    if sizes[0] != sizes[1]:
        return {'changed_pixel_ratio': 1.0, 'mean_abs_diff': round(float(diff.mean()), 3), 'max_diff': 255, 'changed_blocks': padded.size // 1600, 'sizes': sizes}
    return {'changed_pixel_ratio': round(changed, 5), 'mean_abs_diff': round(float(diff.mean()), 3), 'max_diff': int(diff.max()), 'changed_blocks': blocks}


# ---------------------------------------------------------------- main
def known_names(parser, option: str, given: str | None, known) -> list[str]:
    """The names of a comma-separated option. A name that does not exist ends the run: it would test nothing and pass."""
    names = [n for n in (given or '').split(',') if n]
    wrong = [n for n in names if n not in known]
    if wrong:
        parser.error(f"{option}: unknown {', '.join(wrong)}; use {', '.join(known)}")
    return names


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = partial(QuietHandler, directory=str(ROOT))
    server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    Thread(target=server.serve_forever, daemon=True).start()
    return server, f'http://127.0.0.1:{server.server_port}'


HARNESS = """<!DOCTYPE html><html><head><meta charset='utf-8'>
<link rel='stylesheet' href='/components/fidelity/fonts/fonts.css'>
<link rel='stylesheet' href='/components/fidelity/peaches-kpi-row/peaches-kpi-row.css'>
<style>html,body{{margin:0;background:#F5F5F4;overflow:hidden}}</style></head><body><div id='t'></div>
<script type='module'>
import {{ mountPeachesKpiRow }} from '{module}';
import {{ BASE_INPUT, STRESS_INPUTS }} from '{fixtures}';
const all = {{ base: BASE_INPUT, ...STRESS_INPUTS }};
const q = new URLSearchParams(location.search);
if (q.get('hostile')) {{
  // Typical host-page resets and content styles; the component must render identically under them.
  const css = document.createElement('style');
  css.textContent = 'img{{display:block;width:100%;max-width:100%;height:auto}} .host img{{width:100%}} p{{margin:1em 0;line-height:1.8;font-size:18px}} h3{{font-size:24px;font-weight:800;margin:1em 0}} article{{padding:20px;background:pink}} svg{{width:100%;height:auto;display:block}} section{{padding:30px;text-align:center}} *{{box-sizing:content-box}}';
  document.head.append(css);
  document.querySelector('#t').className = 'host';
}}
mountPeachesKpiRow(document.querySelector('#t'), {{ ...all[q.get('state')], activeMetric: q.get('active') }}, {{ idPrefix: 'qa' }});
await document.fonts.ready; document.body.dataset.ready = '1';
</script></body></html>"""

STATES = [
    ('base', 'Production', None), ('base', 'Export Value', None), ('base', 'Import Value', None), ('base', 'Trade Balance', None),
    ('base', 'Production', 'hero'), ('base', 'Production', 'exp'), ('base', 'Production', 'bal'),
    ('longLabels', 'Production', None), ('surplusAndDecline', 'Trade Balance', None), ('noMedia', 'Export Value', None),
    ('base', 'Production', 'hostile-css'),
]
HOVER = {'hero': ('.wop-hero', '.hero'), 'exp': ('.wop-card[data-metric="Export Value"]', '.card:nth-of-type(2)'),
         'bal': ('.wop-card[data-metric="Trade Balance"]', '.card:nth-of-type(4)')}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--upstream', type=Path, required=True, help='checkout of gusbavia/the-world-of-peaches at the pin')
    parser.add_argument('--evidence', action='store_true', help='copy the evidence set to docs/evidence/vf-03')
    args = parser.parse_args()
    up = args.upstream.resolve()
    head = subprocess.run(['git', '-C', str(up), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    if head != PIN:
        sys.exit(f'upstream HEAD {head} != pin {PIN}')
    dax_text = (up / DAX_PATH).read_text(encoding='utf-8')
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    (OUT / 'harness.html').write_text(HARNESS.format(module=MODULE, fixtures=FIXTURES), encoding='utf-8')

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'upstream': {'repository': 'gusbavia/the-world-of-peaches', 'commit': PIN, 'path': DAX_PATH},
              'reference_size': [REF_W, REF_H], 'pairs': [], 'viewports': [], 'failures': []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            # ---- models for every state from the adaptation itself
            page = browser.new_page()
            page.goto(f'{base}/.qa-output/vf-03/harness.html?state=base&active=Production')
            models = page.evaluate(f"""async () => {{
                const m = await import('{MODULE}'); const f = await import('{FIXTURES}');
                const all = {{ base: f.BASE_INPUT, ...f.STRESS_INPUTS }};
                return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, m.computeKpiRowModel(v)]));
            }}""")
            page.close()

            for state, active, hover in STATES:
                name = f'{state}-{active.lower().replace(" ", "-")}' + (f'-hover-{hover}' if hover else '')
                src = OUT / f'upstream-{name}.html'
                src.write_text(reconstruct_upstream(dax_text, models[state], active, '/components/fidelity/fonts/fonts.css'), encoding='utf-8')
                shots = {}
                for side, url in (('upstream', f'{base}/.qa-output/vf-03/{src.name}'),
                                  ('adaptation', f'{base}/.qa-output/vf-03/harness.html?state={state}&active={active.replace(" ", "+")}' + ('&hostile=1' if hover == 'hostile-css' else ''))):
                    pg = browser.new_page(viewport={'width': REF_W, 'height': REF_H}, device_scale_factor=2, reduced_motion='reduce')
                    pg.goto(url, wait_until='networkidle')
                    pg.evaluate('document.fonts.ready')
                    if side == 'adaptation':
                        pg.wait_for_selector('body[data-ready="1"]')
                    if hover and hover.startswith('hostile'):
                        pass
                    elif hover:
                        pg.hover(HOVER[hover][0 if side == 'adaptation' else 1])
                        pg.wait_for_timeout(450)
                    shots[side] = OUT / f'{side}-{name}.png'
                    pg.screenshot(path=str(shots[side]))
                    pg.close()
                stats = compare(shots['upstream'], shots['adaptation'], OUT / f'compare-{name}.png')
                report['pairs'].append({'state': state, 'active': active, 'hover': hover, **stats})
                if stats['changed_pixel_ratio'] > (0.05 if state == 'longLabels' else 0.01):
                    report['failures'].append(f'{name}: {stats["changed_pixel_ratio"]:.2%} of pixels differ from the upstream reconstruction')
                elif state != 'longLabels' and stats['changed_blocks'] > 4:  # 4: the name of the data source in the hero card
                    report['failures'].append(f'{name}: {stats["changed_blocks"]} blocks differ from the upstream reconstruction (4 are known)')
                print(f'{name:48s} changed={stats["changed_pixel_ratio"]:.4f} mean={stats["mean_abs_diff"]}')

            # ---- published screenshot side-by-side (local only)
            shot = up / 'docs/screenshots/overview.png'
            if shot.is_file():
                from PIL import Image
                crop = Image.open(shot).convert('RGB').crop(SCREENSHOT_BOX).resize((REF_W * 2, REF_H * 2), Image.LANCZOS)
                ours = Image.open(OUT / 'adaptation-base-production.png').convert('RGB')
                sheet = Image.new('RGB', (REF_W * 2, REF_H * 4 + 16), '#ffffff')
                sheet.paste(crop, (0, 0))
                sheet.paste(ours, (0, REF_H * 2 + 16))
                sheet.save(OUT / 'LOCAL-ONLY-published-vs-adaptation.png')

            # ---- responsive / interaction checks on the demo page
            for width, height in [(1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 740)]:
                for scheme in ('no-preference', 'reduce'):
                    pg = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion=scheme)
                    requests, errors = [], []
                    pg.on('request', lambda r: requests.append(r.url))
                    pg.on('pageerror', lambda e: errors.append(str(e)))
                    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
                    pg.goto(f'{base}/components/fidelity/peaches-kpi-row/demo.html', wait_until='networkidle')
                    pg.evaluate('document.fonts.ready')
                    result = {'width': width, 'reduced_motion': scheme}
                    result['page_overflow_x'] = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
                    result['tile_overflow'] = pg.evaluate("""() => {
                        const out = [];
                        for (const tile of document.querySelectorAll('.wop-hero, .wop-card')) {
                          const box = tile.getBoundingClientRect();
                          for (const el of tile.querySelectorAll('.wop-kpi-body *, .wop-btm *, .wop-hero-c *, .wop-bot *')) {
                            const r = el.getBoundingClientRect();
                            if (r.width && (r.right > box.right + 0.5 || r.left < box.left - 0.5 || r.bottom > box.bottom + 0.5))
                              out.push((tile.dataset.metric || 'hero') + ': ' + (typeof el.className === 'string' ? el.className : el.className.baseVal));
                          }
                        }
                        return [...new Set(out)];
                    }""")
                    result['fonts'] = pg.evaluate("[...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.weight)")
                    result['external_requests'] = [u for u in requests if not u.startswith(base) and not u.startswith('data:')]
                    # keyboard order and focus reveal
                    pg.focus('body')
                    order = []
                    for _ in range(12):
                        pg.keyboard.press('Tab')
                        order.append(pg.evaluate("document.activeElement.dataset.metric || document.activeElement.value || document.activeElement.tagName"))
                    result['tab_order'] = order
                    pg.focus('.wop-card[data-metric="Import Value"]')
                    pg.wait_for_timeout(450)
                    result['focus_reveals_overlay'] = pg.evaluate("getComputedStyle(document.querySelector('.wop-card[data-metric=\"Import Value\"] .wop-ov')).opacity") == '1'
                    result['focus_outline'] = pg.evaluate("getComputedStyle(document.activeElement).outlineStyle")
                    result['overlay_transition'] = pg.evaluate("getComputedStyle(document.querySelector('.wop-ov')).transitionDuration")
                    result['errors'] = errors
                    if scheme == 'no-preference':
                        pg.evaluate('document.activeElement.blur()')
                        pg.wait_for_timeout(450)
                        pg.screenshot(path=str(OUT / f'demo-{width}.png'), full_page=True)
                        # problem state screenshot
                        pg.check('input[value="Long labels"]')
                        pg.wait_for_timeout(100)
                        result['long_label_overflow_x'] = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
                        pg.screenshot(path=str(OUT / f'demo-{width}-long-labels.png'), full_page=True)
                    report['viewports'].append(result)
                    problems = []
                    if result['page_overflow_x'] > 0 or result.get('long_label_overflow_x', 0) > 0:
                        problems.append('horizontal page overflow')
                    if result['tile_overflow']:
                        problems.append(f'content outside tile: {result["tile_overflow"][:3]}')
                    if result['external_requests']:
                        problems.append(f'external requests: {result["external_requests"][:3]}')
                    if errors:
                        problems.append(f'console/page errors: {errors[:3]}')
                    if not result['focus_reveals_overlay']:
                        problems.append('focus does not reveal explanation')
                    if result['focus_outline'] in ('none', ''):
                        problems.append('no visible focus outline')
                    if scheme == 'reduce' and result['overlay_transition'] != '0s':
                        problems.append('transition not removed under reduced motion')
                    for problem in problems:
                        report['failures'].append(f'{width}px/{scheme}: {problem}')
                    print(f'demo {width}px {scheme}: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)))
                    pg.close()
            # ---- source-first gallery (VF-02)
            report['gallery'] = []
            for width, height in [(1440, 900), (390, 844)]:
                pg = browser.new_page(viewport={'width': width, 'height': height})
                requests, errors = [], []
                pg.on('request', lambda r: requests.append(r.url))
                pg.on('pageerror', lambda e: errors.append(str(e)))
                pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
                pg.goto(f'{base}/gallery/fidelity.html', wait_until='networkidle')
                pg.wait_for_selector('.port .wop-kpi')
                result = {
                    'width': width,
                    'status_text': pg.text_content('#status'),
                    'catalog_errors_visible': pg.is_visible('#errors'),
                    'ports': pg.locator('.port').count(),
                    'legacy_items': pg.locator('#legacy li').count(),
                    'page_overflow_x': pg.evaluate('document.documentElement.scrollWidth - innerWidth'),
                    'external_requests_before_click': [u for u in requests if not u.startswith(base) and not u.startswith('data:')],
                    'errors': errors,
                }
                pg.screenshot(path=str(OUT / f'gallery-{width}.png'), full_page=True)
                report['gallery'].append(result)
                problems = []
                if result['catalog_errors_visible'] or errors:
                    problems.append(f'errors: {errors[:2]}')
                if result['external_requests_before_click']:
                    problems.append('external request before consent')
                if result['page_overflow_x'] > 0:
                    problems.append('horizontal overflow')
                if result['ports'] < 1 or result['legacy_items'] < 8:
                    problems.append('missing entries')
                for problem in problems:
                    report['failures'].append(f'gallery {width}px: {problem}')
                print(f'gallery {width}px: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)))
                pg.close()

            # ---- touch: the first tap opens the explanation, the second closes it although :hover and the focus stay on the tile
            touch = browser.new_context(viewport={'width': 1280, 'height': 900}, has_touch=True).new_page()
            touch.goto(f'{base}/components/fidelity/peaches-kpi-row/demo.html', wait_until='networkidle')
            touch.wait_for_timeout(1200)
            shown = """getComputedStyle(document.querySelector(".wop-card[data-metric='Export Value'] .wop-ov")).opacity === '1'"""
            seen = []
            for _ in range(3):
                touch.tap('.wop-card[data-metric="Export Value"]')
                touch.wait_for_timeout(700)
                seen.append(touch.evaluate(shown))
            report['touch'] = {'tile': '.wop-card[data-metric="Export Value"]', 'explanation_shown_after_tap_1_2_3': seen}
            if seen != [True, False, True]:
                report['failures'].append(f'touch: explanation after tap 1, 2, 3 is {seen}, expected [True, False, True]')
            print('touch taps: ' + ('PASS' if seen == [True, False, True] else f'FAIL {seen}'))
            touch.context.close()
            browser.close()
    finally:
        server.shutdown()

    (OUT / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    if args.evidence:
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        for old in EVIDENCE.glob('*.png'):
            old.unlink()
        keep = ['upstream-base-production.png', 'adaptation-base-production.png', 'compare-base-production.png', 'compare-base-export-value.png', 'compare-base-production-hover-hero.png',
                'compare-base-production-hover-exp.png', 'compare-longLabels-production.png', 'compare-surplusAndDecline-trade-balance.png', 'compare-base-production-hover-hostile-css.png',
                'gallery-1440.png', 'gallery-390.png', 'demo-1440.png', 'demo-1024.png', 'demo-768.png', 'demo-390.png', 'demo-320.png', 'demo-320-long-labels.png']
        from PIL import Image
        for name in keep:
            if name.startswith(('upstream-', 'adaptation-')):
                shutil.copy2(OUT / name, EVIDENCE / name)  # lossless: pixel statistics are computed from these
            else:  # illustrative sheets: 256-colour PNG to keep the repository small
                Image.open(OUT / name).convert('RGB').quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(EVIDENCE / name, optimize=True)
        (EVIDENCE / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(f'evidence copied to {EVIDENCE.relative_to(ROOT)}')
    print(f"{len(report['failures'])} failure(s)")
    return 1 if report['failures'] else 0


if __name__ == '__main__':
    sys.exit(main())
