#!/usr/bin/env python3
"""VF-07 browser QA for the design-system specimen (components/fidelity/design-systems/).

What it does
1. Token render check: a harness page paints every colour token twice - once through the
   generated CSS custom property (var(--city-...), var(--peach-...), var(--pbi-...)) and once
   with the literal value from catalog/visual-fidelity/design-systems.json - and the two
   screenshots are diffed with compare() from qa_fidelity_peaches_kpi.py. Expected: 0 % change.
   The pbi-theme tokens are painted in both modes.
2. Specimen page at 1440, 1024, 768, 390 and 320 px in four conditions (light, dark,
   forced-colors, reduced-motion): no horizontal overflow, no element wider than the viewport
   outside scroll regions, no console/page errors, no request outside the local server,
   vendored fonts loaded, keyboard-operable toggles with a visible focus ring, engine form
   regenerates the palette, opt-in AA variant switches only the documented tokens.
3. Writes report.json and screenshots to .qa-output/vf-07; --evidence copies a small
   quantized set to docs/evidence/vf-07/.

Usage
    python scripts/qa_fidelity_design_systems.py [--evidence]
Requires Python Playwright with its bundled Chromium, Pillow and numpy. Reads no upstream files.
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import ROOT, compare, serve  # noqa: E402

OUT = ROOT / '.qa-output' / 'vf-07'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-07'
SPECIMEN = '/components/fidelity/design-systems/specimen.html'
WIDTHS = [(1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 740)]
CONDITIONS = ['light', 'dark', 'forced-colors', 'reduced-motion']
SWATCHES = 127  # colours the specimen shows


def token_harness(data: dict, literal: bool) -> str:
    cells = []
    for key, sys_ in data['systems'].items():
        for mode in (sys_['modes_tokens'] if key == 'pbi-theme' else [None]):
            for t in sys_['modes_tokens'][mode]['tokens'] if mode else sys_['tokens']:
                if isinstance(t['value'], str) and t['value'].startswith('#') and t.get('css'):
                    fill = t['value'] if literal else f"var({t['css']})"
                    scope = f" class='pbi-theme' data-mode='{mode}'" if mode else ''
                    cells.append(f"<i{scope} style='background:{fill}' title='{t['css']}'></i>")
    return ("<!DOCTYPE html><html><head><meta charset='utf-8'>"
            "<link rel='stylesheet' href='/components/fidelity/design-systems/city.css'>"
            "<link rel='stylesheet' href='/components/fidelity/design-systems/peaches.css'>"
            "<link rel='stylesheet' href='/components/fidelity/design-systems/pbi-theme.css'>"
            "<style>html,body{margin:0;background:#808080}main{display:grid;grid-template-columns:repeat(16,40px);gap:0}"
            "i{display:block;width:40px;height:40px}</style></head><body><main>" + ''.join(cells) + '</main></body></html>'), len(cells)


OVERFLOW_JS = """() => {
  const vw = document.documentElement.clientWidth;
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('.table-wrap')) continue;           // labelled, keyboard-focusable scroll region
    const r = el.getBoundingClientRect();
    if (r.width && (r.right > vw + 0.5 || r.left < -0.5)) {
      const cls = typeof el.className === 'string' ? el.className : (el.className && el.className.baseVal) || '';
      out.push(el.tagName.toLowerCase() + (cls ? '.' + cls.split(' ').join('.') : ''));
    }
  }
  return [...new Set(out)].slice(0, 8);
}"""


def check_page(browser, base, width, height, condition, shots):
    opts = {'viewport': {'width': width, 'height': height}}
    if condition == 'reduced-motion':
        opts['reduced_motion'] = 'reduce'
    if condition == 'forced-colors':
        opts['forced_colors'] = 'active'
    ctx = browser.new_context(**opts)
    pg = ctx.new_page()
    requests, errors = [], []
    pg.on('request', lambda r: requests.append(r.url))
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type in ('error', 'warning') else None)
    pg.goto(base + SPECIMEN, wait_until='networkidle')
    pg.wait_for_selector('body[data-ready="1"]')
    pg.evaluate('document.fonts.ready')
    res = {'width': width, 'condition': condition}
    # keyboard: Tab from the top reaches the skip link, then the toolbar; focus ring visible
    order = []
    for _ in range(4):
        pg.keyboard.press('Tab')
        order.append(pg.evaluate("document.activeElement.id || document.activeElement.className || document.activeElement.tagName"))
    res['tab_order_start'] = order
    if condition == 'dark':
        pg.focus('#mode-toggle')
        pg.keyboard.press('Enter')
        pg.wait_for_timeout(50)
        res['mode_pressed'] = pg.get_attribute('#mode-toggle', 'aria-pressed')
        res['pbi_mode'] = pg.get_attribute('#pbi', 'data-mode')
        res['pbi_bg1'] = pg.evaluate("getComputedStyle(document.querySelector('#pbi')).getPropertyValue('--pbi-bg1').trim()")
        res['page_theme'] = pg.get_attribute('html', 'data-theme')
    res['overflow_x'] = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    res['wide_elements'] = pg.evaluate(OVERFLOW_JS)
    res['fonts_loaded'] = sorted(set(pg.evaluate("[...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/\"/g, ''))")))
    res['swatches'] = pg.evaluate("""() => { const probe = document.body.appendChild(document.createElement('i'));
        const rgb = (hex) => { probe.style.background = hex; return getComputedStyle(probe).backgroundColor; };
        const all = [...document.querySelectorAll('.swatch')], out = { shown: all.length, lists: document.querySelectorAll('.swatches').length, wrong: [] };
        for (const s of all) { const chip = s.querySelector('.chip'), r = chip.getBoundingClientRect();
            if (!s.dataset.hex || !(r.width > 0 && r.height > 0) || (!matchMedia('(forced-colors: active)').matches && getComputedStyle(chip).backgroundColor !== rgb(s.dataset.hex))) out.wrong.push(s.dataset.hex); }
        out.empty = [...document.querySelectorAll('.swatches')].filter((l) => !l.childElementCount).length; probe.remove(); return out; }""")
    res['shapes'] = pg.locator('.preset').count()
    res['buttons'] = pg.locator('.buttons button').count()
    res['layout_svgs'] = pg.locator('.layout-frame svg rect').count()
    pg.focus('#aa-toggle')
    res['focus_outline'] = pg.evaluate("(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle + ' ' + s.outlineWidth; })()")
    pg.focus('.pbi-btn--brand')
    res['button_focus_outline'] = pg.evaluate("(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle + ' ' + s.outlineWidth; })()")
    res['button_transition'] = pg.evaluate("getComputedStyle(document.querySelector('.pbi-btn--brand')).transitionDuration")
    shot = OUT / f'specimen-{width}-{condition}.png'
    pg.evaluate('document.activeElement.blur()')
    pg.screenshot(path=str(shot), full_page=True)
    shots.append(shot)
    # AA toggle (keyboard)
    pg.focus('#aa-toggle')
    pg.keyboard.press('Space')
    pg.wait_for_timeout(50)
    res['aa_pressed'] = pg.get_attribute('#aa-toggle', 'aria-pressed')
    res['aa_city_text_muted'] = pg.evaluate("getComputedStyle(document.querySelector('#city')).getPropertyValue('--city-text-muted').trim()")
    res['aa_city_accent'] = pg.evaluate("getComputedStyle(document.querySelector('#city')).getPropertyValue('--city-accent').trim()")
    res['overflow_x_aa'] = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    # engine form: a new secondary colour regenerates the palette
    pg.evaluate("""() => { const i = document.querySelector('input[name="secondary"]'); i.value = '#0066cc'; i.dispatchEvent(new Event('input', { bubbles: true })); }""")
    pg.wait_for_timeout(50)
    res['engine_accent_after_input'] = pg.evaluate("getComputedStyle(document.querySelector('#pbi')).getPropertyValue('--pbi-accent-500').trim()")
    res['engine_data1_after_input'] = pg.evaluate("getComputedStyle(document.querySelector('#pbi')).getPropertyValue('--pbi-data-1').trim()")
    pg.select_option('select[name="mood"]', 'minimal')
    res['minimal_radius'] = pg.evaluate("getComputedStyle(document.querySelector('.pbi-card')).borderTopLeftRadius")
    res['overflow_x_after_engine'] = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    res['external_requests'] = [u for u in requests if not u.startswith(base) and not u.startswith('data:')]
    res['errors'] = errors
    ctx.close()
    return res


def problems_for(res, data):
    p = []
    if res['overflow_x'] > 0 or res['overflow_x_aa'] > 0 or res['overflow_x_after_engine'] > 0:
        p.append(f"horizontal overflow {res['overflow_x']}/{res['overflow_x_aa']}/{res['overflow_x_after_engine']} px")
    if res['wide_elements']:
        p.append(f"elements outside the viewport: {res['wide_elements'][:3]}")
    if res['external_requests']:
        p.append(f"external requests: {res['external_requests'][:3]}")
    if res['errors']:
        p.append(f"console/page errors: {res['errors'][:3]}")
    if not {'Jost', 'Cormorant Garamond'} <= set(res['fonts_loaded']):
        p.append(f"vendored fonts not loaded: {res['fonts_loaded']}")
    if res['swatches']['shown'] != SWATCHES or res['swatches']['empty'] or res['swatches']['wrong']:
        p.append(f"colour swatches: {res['swatches']} (expected {SWATCHES} shown)")
    if res['shapes'] != 21 or res['buttons'] != 10:
        p.append(f"presets rendered: {res['shapes']} shapes, {res['buttons']} buttons")
    if res['layout_svgs'] < 20:
        p.append(f"layout templates not rendered ({res['layout_svgs']} rects)")
    for key in ('focus_outline', 'button_focus_outline'):
        style, width = res[key].split(' ')
        if style == 'none' or float(width.rstrip('px')) < 2:
            p.append(f'{key} not visible: {res[key]}')
    if res['tab_order_start'][:3] != ['skip-link', 'mode-toggle', 'aa-toggle']:
        p.append(f"tab order {res['tab_order_start']}")
    if res['condition'] == 'reduced-motion' and res['button_transition'] != '0s':
        p.append(f"transition under reduced motion: {res['button_transition']}")
    if res['condition'] == 'dark':
        dark_bg1 = next(t['value'] for t in data['systems']['pbi-theme']['modes_tokens']['dark']['tokens'] if t['name'] == 'bg1')
        if res['mode_pressed'] != 'true' or res['pbi_mode'] != 'dark' or res['pbi_bg1'] != dark_bg1 or res['page_theme'] != 'dark':
            p.append(f"dark toggle: pressed={res['mode_pressed']} mode={res['pbi_mode']} bg1={res['pbi_bg1']} (expected {dark_bg1})")
    city_aa = {a['name']: a['accessible_value'] for a in data['systems']['city']['accessible_variant']}
    if res['aa_pressed'] != 'true' or res['aa_city_text_muted'].upper() != city_aa['text-muted'] or res['aa_city_accent'].upper() != '#0066CC':
        p.append(f"AA toggle: {res['aa_pressed']} {res['aa_city_text_muted']} {res['aa_city_accent']}")
    if res['engine_accent_after_input'] != '#0066cc' or res['engine_data1_after_input'] != '#0066cc':
        p.append(f"engine did not regenerate: {res['engine_accent_after_input']} {res['engine_data1_after_input']}")
    if res['minimal_radius'] != '10px':
        p.append(f"minimal mood radius {res['minimal_radius']}")
    return p


# Points in docs/screenshots/executive-summary.png (1277 x 717) inside flat areas, measured 2026-12-09.
CITY_SAMPLES = [('canvas', (1250, 300)), ('canvas', (640, 300)), ('surface', (300, 250)), ('surface', (700, 30)), ('chart-line', (860, 497))]


def sample_city_screenshot(up: Path, data, failures):
    import subprocess
    from PIL import Image
    pin = data['systems']['city']['commit']
    head = subprocess.run(['git', '-C', str(up), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    if head != pin:
        sys.exit(f'city upstream HEAD {head} != pin {pin}')
    im = Image.open(up / 'docs/screenshots/executive-summary.png').convert('RGB')
    tokens = {t['name']: t['value'] for t in data['systems']['city']['tokens']}
    out = []
    for name, xy in CITY_SAMPLES:
        got = '#%02X%02X%02X' % im.getpixel(xy)
        out.append({'token': name, 'xy': xy, 'pixel': got, 'token_value': tokens[name], 'match': got == tokens[name]})
        print(f"author screenshot {xy}: {got} vs --city-{name} {tokens[name]} {'MATCH' if got == tokens[name] else 'DIFFERENT'}")
        if got != tokens[name]:
            failures.append(f'author screenshot pixel {xy} {got} != {name} {tokens[name]}')
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--evidence', action='store_true', help='copy a quantized evidence set to docs/evidence/vf-07')
    ap.add_argument('--city-upstream', type=Path, help='optional checkout of city-sustainability-scorecard at the pin: sample the author screenshot')
    args = ap.parse_args()
    data = json.loads((ROOT / 'catalog/visual-fidelity/design-systems.json').read_text(encoding='utf-8'))
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    for literal in (False, True):
        html, n_cells = token_harness(data, literal)
        (OUT / f"tokens-{'literal' if literal else 'css'}.html").write_text(html, encoding='utf-8')

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'page': SPECIMEN, 'token_render': {}, 'runs': [], 'failures': [],
              'upstreams': [{'repository': v['repository'], 'commit': v['commit']} for v in data['systems'].values()]}
    if args.city_upstream:
        report['author_screenshot_samples'] = sample_city_screenshot(args.city_upstream.resolve(), data, report['failures'])
    shots = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            # 1. CSS custom properties render the catalogued values exactly
            paths = {}
            for side in ('css', 'literal'):
                pg = browser.new_page(viewport={'width': 640, 'height': 40 * ((n_cells + 15) // 16)})
                pg.goto(f'{base}/.qa-output/vf-07/tokens-{side}.html', wait_until='networkidle')
                paths[side] = OUT / f'tokens-{side}.png'
                pg.screenshot(path=str(paths[side]))
                pg.close()
            stats = compare(paths['literal'], paths['css'], OUT / 'compare-tokens.png')
            report['token_render'] = {'cells': n_cells, **stats}
            if stats['changed_pixel_ratio'] > 0 or stats['max_diff'] > 0:
                report['failures'].append(f"token render differs from catalogue values: {stats}")
            print(f"token render: {n_cells} colour tokens, changed={stats['changed_pixel_ratio']:.4f} max_diff={stats['max_diff']}")
            # 2. specimen
            for width, height in WIDTHS:
                for cond in CONDITIONS:
                    res = check_page(browser, base, width, height, cond, shots)
                    probs = problems_for(res, data)
                    res['problems'] = probs
                    report['runs'].append(res)
                    report['failures'] += [f'{width}px/{cond}: {x}' for x in probs]
                    print(f"specimen {width:4d}px {cond:15s} " + ('PASS' if not probs else 'FAIL ' + '; '.join(probs)))
            browser.close()
    finally:
        server.shutdown()
    (OUT / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    if args.evidence:
        from PIL import Image
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        for old in EVIDENCE.glob('*.png'):
            old.unlink()
        keep = [OUT / 'compare-tokens.png'] + [OUT / f'specimen-{w}-{c}.png' for w, c in
                                               [(1440, 'light'), (1440, 'dark'), (1024, 'light'), (768, 'light'), (390, 'light'),
                                                (390, 'dark'), (390, 'forced-colors'), (320, 'light')]]
        for src in keep:
            im = Image.open(src).convert('RGB')
            scale = min(1.0, 720 / im.width)
            if scale < 1:
                im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
            if im.height > 4000:
                im = im.crop((0, 0, im.width, 4000))
            im.quantize(64, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(EVIDENCE / src.name, optimize=True)
        (EVIDENCE / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(f'evidence copied to {EVIDENCE.relative_to(ROOT)}')
    print(f"{len(report['failures'])} failure(s)")
    return 1 if report['failures'] else 0


if __name__ == '__main__':
    sys.exit(main())
