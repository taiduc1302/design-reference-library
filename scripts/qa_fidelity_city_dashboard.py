#!/usr/bin/env python3
"""VF-05 browser QA for the City Sustainability Scorecard Executive Summary page.

Three kinds of evidence:
1. Measure-level: each HTML Content measure on the page (header, four cards, the three
   "HTML Header V2" chart headers) is rebuilt from the pinned DAX with scripts/dax_eval.py,
   fed with the base measure values the adaptation's model computes, rendered at the visual's
   size from report-layouts/city.json and pixel-diffed against the adaptation (DPR 2).
2. Page-level: the replica fixture (figures read from the author's screenshot) is rendered at
   1280 x 720, DPR 1, and diffed against docs/screenshots/executive-summary.png with the
   placeholder-art regions masked. Text that comes from different data (city name, one count)
   and the benchmark line (inconsistent in the screenshot, SOURCE.md N2) stay in the score.
3. Behaviour: hover/focus/tap/Esc on cards, metric tiles (click + arrows), view toggle, widths
   1440/1024/768/390/320 x reduced motion (no horizontal overflow, no console errors, no
   non-local requests), hostile host CSS, forced colours.

Usage:
    python scripts/qa_fidelity_city_dashboard.py --upstream PATH/to/city-sustainability-scorecard [--evidence]
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import compare as _compare, serve, ROOT  # noqa: E402
from dax_eval import DaxEval  # noqa: E402

def compare(a, b, out):
    """Changed-pixel percentage (max channel difference > 24) and changed blocks, with the comparison sheet written to `out`."""
    stats = _compare(a, b, out)
    return round(100 * stats['changed_pixel_ratio'], 2), stats['changed_blocks']


PIN = '87020be37c73b8b5e34c91407919987e55e75780'
OUT = ROOT / '.qa-output' / 'vf-05-city'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-05-city-exec'
DIR = '/components/fidelity/city-dashboard'
SCREENSHOT = 'docs/screenshots/executive-summary.png'
# Placeholder-art regions (canvas px): emblem, sidebar art below/above the navigation, metric tile images.
MASKS = [(0, 0, 197, 128), (0, 296, 197, 560), (0, 585, 28, 720), (130, 585, 197, 720), (0, 640, 197, 720), (278, 395, 598, 663)]

MEASURES = {
    'header': ('dax/12-titles-and-text/Page-1---Header---Title-and-Context.dax', 817, 63.33),
    'livability': ('dax/05-html-cards/Page-1---Card---Livability-HTML.dax', 222, 173),
    'rank': ('dax/05-html-cards/Page-1---Card---Rank-HTML.dax', 222, 173),
    'strongest': ('dax/05-html-cards/Page-1---Card---Strongest-Dimension-HTML.dax', 222, 173),
    'weakest': ('dax/05-html-cards/Page-1---Card---Weakest-Dimension-HTML.dax', 222, 173),
    'lineHeader': ('dax/06-html-visuals/Page-1---Line-Chart---HTML-Header-V2.dax', 560, 158.75),
    'barHeader': ('dax/06-html-visuals/Page-1---Bar-Chart---HTML-Header-V2.dax', 541.43, 128.57),
    'tableHeader': ('dax/06-html-visuals/Page-1---Table---HTML-Header-V2.dax', 567.25, 161.25),
}
STATES = ['base', 'housing', 'emissions', 'allCities', 'longLabels', 'sparse']

HARNESS = """<!DOCTYPE html><html><head><meta charset='utf-8'>
<link rel='stylesheet' href='{dir}/city-dashboard.css'>
<style>html,body{{margin:0;background:#fff;overflow:hidden}} body{{width:1280px}}</style></head><body>
<main id='t'></main>
<script type='module'>
import * as H from '{dir}/city-page-html.mjs';
import {{ computeExecutiveModel, mountExecutiveSummary }} from '{dir}/city-dashboard.mjs';
import {{ BASE, REPLICA, STATES }} from '{dir}/fixtures.mjs';
const all = {{ base: BASE, replica: REPLICA, ...STATES }};
const q = new URLSearchParams(location.search);
const input = all[q.get('state')];
if (q.get('hostile')) {{
  const css = document.createElement('style');
  css.textContent = 'div{{padding:3px;line-height:2}} span{{letter-spacing:1px}} p{{margin:1em 0;font-size:18px}} button{{background:pink;border:2px solid red;padding:6px 10px;font:16px serif}} svg{{width:100%;height:auto}} img{{display:block;width:100%;max-width:100%}} ul{{padding-left:40px;list-style:disc}} li{{margin:6px 0}} nav{{padding:20px}} table{{border:3px double;}} td,th{{padding:10px}} *{{box-sizing:border-box}}';
  document.head.append(css);
}}
const visual = q.get('visual');
if (visual) {{
  const m = computeExecutiveModel(input.data, input);
  const [w, h] = [Number(q.get('w')), Number(q.get('h'))];
  const html = {{
    header: () => H.renderPageHeader({{ title: 'Executive Summary', city: m.ctx.city, metricOrder: m.ctx.metricOrder, year: m.ctx.year }}),
    livability: () => H.renderLivabilityCard(m.summary), rank: () => H.renderRankCard(m.summary),
    strongest: () => H.renderDimensionCard(m.summary.strongest, 'strongest'), weakest: () => H.renderDimensionCard(m.summary.weakest, 'weakest'),
    lineHeader: () => H.renderLineHeader(m.trend, m.ctx), barHeader: () => H.renderBarHeader(m.compare, m.ctx), tableHeader: () => H.renderTableHeader(m.ranking, m.ctx),
  }}[visual]();
  const isCard = ['livability', 'rank', 'strongest', 'weakest'].includes(visual);
  document.querySelector('#t').outerHTML = `<div class='cty' style='position:relative;width:1280px;height:720px'><div class='cty-v' data-visual='${{visual}}' style='--x:0;--y:0;--w:${{w}};--h:${{h}}'>${{isCard ? `<div class='cty-card' tabindex='0'>${{html}}</div>` : html}}</div></div>`;
}} else {{
  window.__handle = mountExecutiveSummary(document.querySelector('#t'), input);
}}
document.body.dataset.ready = '1';
</script></body></html>"""


def dax_values(visual: str, m: dict):
    s, tr, cm, rk, ctx = m['summary'], m['trend'], m['compare'], m['ranking'], m['ctx']
    order = ctx['metricOrder']
    if visual == 'header':
        return {'SelectedCity': ctx['city'] or 'All Cities', 'SelectedMetricOrder': order, 'SelectedYear': ctx['year']}
    if visual == 'livability':
        return {k: s[k] for k in ('[Avg Livability Score]', '[All Cities Avg Livability]', '[Gap Absolute]', '[Gap with Sign]')}
    if visual == 'rank':
        return {'[Rank Display]': s['Rank Display'], '[Rank Context]': s['Rank Context'], '[Performance Tier]': s['Performance Tier']}
    if visual in ('strongest', 'weakest'):
        d = s[visual]
        cap = 'Strongest' if visual == 'strongest' else 'Weakest'
        return {f'[{cap} Dimension Gap]': d['gapText'], f'[{cap} Dimension Name]': d['name'], f'[{cap} Dimension Value]': d['value']}
    if visual == 'lineHeader':
        return {'CityName': ctx['city'] or 'All Cities', 'MetricOrder': order, 'TrendValue': tr['Analysis - Trend Direction'],
                'PctChange': tr['Analysis - Period Change %'], 'YoYChange': tr['Analysis - YoY Change'], 'CurrentYear': tr['currentYear'],
                '[Analysis - Years Above Average]': tr['Analysis - Years Above Average']}
    if visual == 'barHeader':
        return {'MetricOrder': order, 'CurrentYear': cm['currentYear'], 'TopCityName': cm['topCityName'], 'TopValue': cm['topValue'],
                'SelectedCityName': cm['selectedCityName'], 'SelectedValue': cm['selectedValue'], 'BenchmarkValue': cm['benchmark'],
                'CitiesAbove': cm['citiesAbove']}
    if visual == 'tableHeader':
        return {'MetricOrder': order, 'CurrentYear': rk['currentYear'], 'SelectedCityName': rk['selectedCityName'], 'SelectedValue': rk['selectedValue'],
                'CityRank': rk['cityRank'], 'TopImproverName': rk['topImproverName'], 'TopImprovementValue': rk['topImprovementValue']}
    raise KeyError(visual)


def summary_keys(m):
    # The DAX references the measures by bracketed name; the model uses plain keys.
    s = m['summary']
    for k in list(s):
        if not k.startswith('['):
            s[f'[{k}]'] = s[k]
    return m


def upstream_page(html: str, visual: str, w: float, h: float) -> str:
    # Power BI's visual container: card visuals have a 12px radius (vcObjects.border.radius), the header 9px top padding.
    # Same container on both sides: HTML Content defaults (16px, line-height 1.5), padding and border from vcObjects.
    pad = 'padding:9px 5px 5px;box-sizing:border-box;' if visual == 'header' else ''
    radius = 'border:1px solid #fff;border-top-width:0;box-sizing:border-box;border-radius:12px;' if visual in ('livability', 'rank', 'strongest', 'weakest') else ''
    return (f"<!DOCTYPE html><html><head><meta charset='utf-8'><style>html,body{{margin:0;background:#fff;overflow:hidden}}</style></head>"
            f"<body><div style='position:relative;width:{w}px;height:{h}px;overflow:hidden;font-size:16px;line-height:1.5;{pad}{radius}'>{html}</div></body></html>")


def masked_diff(a_path: Path, b_path: Path, out: Path, offset=(1, 1)):
    from PIL import Image, ImageChops, ImageDraw
    shot = Image.open(a_path).convert('RGB')
    port = Image.open(b_path).convert('RGB')
    w, h = shot.size
    port = port.crop((offset[0], offset[1], offset[0] + w, offset[1] + h))
    mask = Image.new('L', (w, h), 255)
    draw = ImageDraw.Draw(mask)
    for x0, y0, x1, y1 in MASKS:
        draw.rectangle((x0 - offset[0], y0 - offset[1], x1 - offset[0], y1 - offset[1]), fill=0)
    diff = ImageChops.difference(shot, port).convert('L').point(lambda v: 255 if v > 40 else 0)
    diff = ImageChops.multiply(diff, mask)
    hist = diff.histogram()
    changed, total = hist[255], sum(mask.histogram()[255:])
    # Heat map drawn on the adaptation (the author's screenshot is referenced, never re-published).
    heat = Image.blend(port, Image.new('RGB', (w, h), (255, 255, 255)), 0.6)
    heat.paste((220, 0, 80), mask=diff)
    shade = Image.new('RGB', (w, h), (40, 40, 40))
    heat.paste(shade, mask=ImageChops.invert(mask).point(lambda v: 90 if v else 0))
    heat.save(out)
    return round(100 * changed / total, 2)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--upstream', type=Path, required=True)
    ap.add_argument('--evidence', action='store_true')
    args = ap.parse_args()
    up = args.upstream.resolve()
    head = subprocess.run(['git', '-C', str(up), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    if head != PIN:
        sys.exit(f'upstream HEAD {head} != pin {PIN}')
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    (OUT / 'harness.html').write_text(HARNESS.format(dir=DIR), encoding='utf-8')
    harness = '/.qa-output/vf-05-city/harness.html'

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'upstream': {'repository': 'gusbavia/city-sustainability-scorecard', 'commit': PIN, 'path': 'src/Report/sections/001_Executive Summary',
                           'measures': [m[0] for m in MEASURES.values()]}, 'measures': [], 'page': {}, 'behaviour': [], 'viewports': [], 'failures': []}
    fail = report['failures']
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            pg = browser.new_page()
            pg.goto(f'{base}{harness}?state=base&visual=header&w=10&h=10')
            models = pg.evaluate(f"""async () => {{
                const d = await import('{DIR}/city-dashboard.mjs'); const f = await import('{DIR}/fixtures.mjs');
                const all = {{ base: f.BASE, replica: f.REPLICA, ...f.STATES }};
                return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, d.computeExecutiveModel(v.data, v)]));
            }}""")
            pg.close()

            # ---- 1. measure-level reconstruction diffs
            for state in STATES:
                m = summary_keys(models[state])
                for visual, (path, w, h) in MEASURES.items():
                    html = DaxEval((up / path).read_text(encoding='utf-8'), dax_values(visual, m)).render()
                    name = f'{visual}-{state}'
                    (OUT / f'upstream-{name}.html').write_text(upstream_page(html, visual, w, h), encoding='utf-8')
                    shots = {}
                    for side, url in (('upstream', f'{base}/.qa-output/vf-05-city/upstream-{name}.html'),
                                      ('adaptation', f'{base}{harness}?state={state}&visual={visual}&w={w}&h={h}')):
                        # The chart headers' fade-in-up ignores motion settings upstream; let the adaptation play it too so
                        # both end in the same composited state.
                        motion = 'no-preference' if visual.endswith('Header') else 'reduce'
                        page = browser.new_page(viewport={'width': int(w + 0.999), 'height': int(h + 0.999)}, device_scale_factor=2, reduced_motion=motion)
                        page.goto(url, wait_until='networkidle')
                        if side == 'adaptation':
                            page.wait_for_selector('body[data-ready="1"]')
                        page.wait_for_timeout(1000)  # the upstream headers play a 0.8 s fade-in-up regardless of motion settings
                        shots[side] = OUT / f'{side}-{name}.png'
                        page.screenshot(path=str(shots[side]))
                        page.close()
                    pct, blocks = compare(shots['upstream'], shots['adaptation'], OUT / f'diff-{name}.png')
                    report['measures'].append({'visual': visual, 'state': state, 'dax': path, 'size': [w, h], 'diff_pct': pct})
                    print(f'{visual:12} {state:11} diff {pct:6.2f} %')
                    if pct > 1.0 or blocks:
                        fail.append(f'{name}: {pct} % and {blocks} blocks differ')

            # card hover (author's flip) vs upstream hover
            for visual in ('livability', 'strongest'):
                path, w, h = MEASURES[visual]
                name = f'{visual}-base-hover'
                html = DaxEval((up / path).read_text(encoding='utf-8'), dax_values(visual, summary_keys(models['base']))).render()
                (OUT / f'upstream-{name}.html').write_text(upstream_page(html, visual, w, h), encoding='utf-8')
                shots = {}
                for side, url, sel in (('upstream', f'{base}/.qa-output/vf-05-city/upstream-{name}.html', 'body > div > div'),
                                       ('adaptation', f'{base}{harness}?state=base&visual={visual}&w={w}&h={h}', '.cty-card')):
                    page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2, reduced_motion='reduce')
                    page.goto(url, wait_until='networkidle')
                    page.hover(sel, position={'x': 100, 'y': 80})
                    page.wait_for_timeout(600)
                    shots[side] = OUT / f'{side}-{name}.png'
                    page.screenshot(path=str(shots[side]))
                    page.close()
                pct, blocks = compare(shots['upstream'], shots['adaptation'], OUT / f'diff-{name}.png')
                report['measures'].append({'visual': visual, 'state': 'base (hover)', 'dax': path, 'size': [w, h], 'diff_pct': pct})
                print(f'{visual:12} hover       diff {pct:6.2f} %')
                if pct > 1.0 or blocks:
                    fail.append(f'{name}: {pct} % and {blocks} blocks differ')

            # ---- 2. page vs the author's screenshot
            page = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, reduced_motion='reduce')
            page.goto(f'{base}{harness}?state=replica', wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]')
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT / 'page-replica.png'))
            page.close()
            shot = up / SCREENSHOT
            pct = masked_diff(shot, OUT / 'page-replica.png', OUT / 'page-replica-diff.png')
            report['page'] = {'screenshot': SCREENSHOT, 'masked_regions': MASKS, 'offset_px': [1, 1], 'threshold': 40, 'diff_pct': pct}
            print(f'page vs author screenshot (masked) diff {pct:.2f} %')
            if pct > 2.5:  # recorded 1.76 %; an empty page gives 8.8 %
                fail.append(f'page vs author screenshot: {pct} % > 2.5 %')

            # ---- 3. behaviour
            page = browser.new_page(viewport={'width': 1440, 'height': 900})
            errors, foreign = [], []
            page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('request', lambda r: foreign.append(r.url) if not r.url.startswith(base) and not r.url.startswith('data:') else None)
            page.goto(f'{base}{harness}?state=base', wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]')

            def check(name, ok, detail=''):
                report['behaviour'].append({'check': name, 'pass': bool(ok), 'detail': detail})
                print(f'{name}: {"PASS" if ok else "FAIL"} {detail}')
                if not ok:
                    fail.append(f'{name} {detail}')

            tip_y = "(s) => { const t = document.querySelector(s + ' .cty-flip__tip'); return t.getBoundingClientRect().top - t.closest('.cty-card').getBoundingClientRect().top; }"
            page.hover("[data-visual='livability'] .cty-card")
            page.wait_for_timeout(700)
            check('card hover reveals the explanation', page.evaluate(tip_y, "[data-visual='livability']") < 20)
            page.mouse.move(5, 5)
            page.wait_for_timeout(700)
            page.focus("[data-visual='rank'] .cty-card")
            page.keyboard.press('Shift+Tab')
            page.keyboard.press('Tab')
            page.wait_for_timeout(700)
            check('keyboard focus reveals the explanation', page.evaluate(tip_y, "[data-visual='rank']") < 20)
            page.keyboard.press('Escape')
            page.wait_for_timeout(700)
            check('Esc hides the explanation', page.evaluate(tip_y, "[data-visual='rank']") > 100)
            page.click(".cty-tile[data-order='1']")
            check('metric tile updates the header', 'Housing Affordability' in page.inner_text("[data-visual='header']"))
            page.focus(".cty-tile[data-order='1']")
            page.keyboard.press('ArrowRight')
            check('arrow key moves the metric selection', page.get_attribute(".cty-tile[data-order='2']", 'aria-checked') == 'true'
                  and page.evaluate("document.activeElement.dataset.order") == '2')
            page.click(".cty-toggle__btn[data-view='Compare']")
            check('view toggle shows Compare', page.locator("[data-visual='columnChart']").count() == 1 and page.get_attribute(".cty-toggle__btn[data-view='Compare']", 'aria-pressed') == 'true')
            page.click(".cty-toggle__btn[data-view='Ranking']")
            check('view toggle shows Ranking', page.locator('.cty-table tbody tr').count() == 12)
            check('no console errors', not errors, '; '.join(errors[:3]))
            check('no non-local requests', not foreign, '; '.join(foreign[:3]))
            page.close()

            touch = browser.new_context(viewport={'width': 1280, 'height': 800}, has_touch=True, is_mobile=False).new_page()
            touch.goto(f'{base}{harness}?state=base', wait_until='networkidle')
            touch.tap("[data-visual='weakest'] .cty-card")
            touch.wait_for_timeout(700)
            check('tap toggles the explanation', touch.get_attribute("[data-visual='weakest'] .cty-card", 'data-open') == 'true')
            # A touch screen leaves :hover and the focus on the tapped card: the second tap must still close what the first opened.
            revealed = """() => { const card = document.querySelector("[data-visual='weakest'] .cty-card"); const c = card.getBoundingClientRect(); const t = card.querySelector('.cty-flip__tip').getBoundingClientRect(); return t.top <= c.top + c.height / 2 && t.bottom >= c.top + c.height / 2; }"""
            seen = [touch.evaluate(revealed)]
            for _ in range(2):
                touch.tap("[data-visual='weakest'] .cty-card")
                touch.wait_for_timeout(700)
                seen.append(touch.evaluate(revealed))
            check('taps 1, 2, 3 on a card open, close and open its explanation', seen == [True, False, True], str(seen))
            touch.close()

            # hostile host CSS must not change the page
            shots = {}
            for side, q in (('plain', ''), ('hostile', '&hostile=1')):
                page = browser.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce')
                page.goto(f'{base}{harness}?state=base{q}', wait_until='networkidle')
                page.wait_for_timeout(300)
                shots[side] = OUT / f'page-{side}.png'
                page.screenshot(path=str(shots[side]))
                page.close()
            pct, blocks = compare(shots['plain'], shots['hostile'], OUT / 'diff-hostile.png')
            check('hostile host CSS leaves the page unchanged', pct < 0.5 and not blocks, f'{pct} %, {blocks} blocks')

            for width in (1440, 1024, 768, 390, 320):
                for motion in ('no-preference', 'reduce'):
                    page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion=motion)
                    errs = []
                    page.on('pageerror', lambda e: errs.append(str(e)))
                    page.goto(f'{base}{DIR}/demo.html?state=base', wait_until='networkidle')
                    page.wait_for_selector('body[data-ready="1"]')
                    page.wait_for_timeout(900)
                    res = page.evaluate("""() => {
                        const root = document.querySelector('.cty');
                        const over = document.scrollingElement.scrollWidth - innerWidth;
                        const anim = getComputedStyle(document.querySelector('.cty-flip__face')).transitionDuration;
                        const clipped = [...document.querySelectorAll('.cty-v')].filter((v) => getComputedStyle(v).display !== 'none' && v.getBoundingClientRect().right > root.getBoundingClientRect().right + 1).length;
                        return { over, anim, clipped, layout: getComputedStyle(document.querySelector('.cty__canvas')).display };
                    }""")
                    ok = res['over'] <= 0 and res['clipped'] == 0 and not errs and (motion == 'no-preference' or res['anim'] in ('0s', '0s, 0s'))
                    report['viewports'].append({'width': width, 'motion': motion, **res, 'errors': errs, 'pass': ok})
                    print(f'demo {width}px {motion}: {"PASS" if ok else "FAIL"} {res}')
                    if not ok:
                        fail.append(f'demo {width} {motion}: {res} {errs}')
                    if motion == 'no-preference':
                        page.screenshot(path=str(OUT / f'demo-{width}.png'), full_page=True)
                    page.close()

            page = browser.new_page(viewport={'width': 1280, 'height': 720}, forced_colors='active')
            page.goto(f'{base}{harness}?state=base', wait_until='networkidle')
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT / 'page-forced-colors.png'))
            page.close()
            browser.close()
    finally:
        server.shutdown()

    (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    if args.evidence:
        from PIL import Image
        if EVIDENCE.exists():
            shutil.rmtree(EVIDENCE)
        EVIDENCE.mkdir(parents=True)
        keep = ['page-replica.png', 'page-replica-diff.png', 'page-forced-colors.png', 'demo-1440.png', 'demo-768.png', 'demo-390.png',
                'upstream-livability-base.png', 'adaptation-livability-base.png', 'upstream-lineHeader-base.png', 'adaptation-lineHeader-base.png',
                'upstream-strongest-base-hover.png', 'adaptation-strongest-base-hover.png']
        for name in keep:
            Image.open(OUT / name).convert('RGB').quantize(colors=256).save(EVIDENCE / name, optimize=True)
        shutil.copy(OUT / 'report.json', EVIDENCE / 'report.json')
    print(f'{len(fail)} failure(s)')
    for f in fail:
        print('  -', f)
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
