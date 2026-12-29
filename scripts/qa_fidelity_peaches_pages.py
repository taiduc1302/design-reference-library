#!/usr/bin/env python3
"""VF-05 browser QA for The World of Peaches report pages (components/fidelity/peaches-dashboard).

Evidence kinds
1. Measure level: every HTML measure on a page is rebuilt from the pinned DAX with scripts/dax_eval.py
   (scoped mode), fed with the base values the adaptation's model computes for the same state, rendered at
   the visual's report size in the same container (HTML Content defaults: 16 px, line-height 1.5) and
   pixel-diffed against the adaptation's visual (DPR 2). Substitutions in the reconstruction, all explicit:
   Google Fonts <link> -> the vendored OFL fonts (also added to measures without a link: the author's
   screenshots show Jost/Cormorant in every visual); author CDN photos/videos -> this repository's placeholder
   art (the same art the adaptation draws); every animation is settled before capture (finite ones finished,
   infinite ones held at their start) on both sides. Requests outside the local server are blocked.
   The measures' own inline chart scripts run in the reconstruction (headless Chromium, network blocked;
   the scripts only build SVG from the DAX-generated numbers and were read before running).
2. Page level: the REPLICA state (figures read from the author's screenshots) is rendered at 1280 x 720
   (DPR 1) and diffed against docs/screenshots/<page>.png (5104 x 2872, ~4.0 px per canvas px) after
   resampling to canvas size; the sub-pixel offset is searched (MEASURED) and placeholder-art regions masked.
   The frame alone is also compared with the page background raster (Page_*.png).
3. Behaviour: page navigation, slicers (mouse + keyboard), metric buttons, hover/focus/tap/Esc,
   hostile host CSS, widths 1440/1024/768/390/320 x reduced motion, forced colours, no non-local requests.

Usage:
    python scripts/qa_fidelity_peaches_pages.py --upstream PATH/to/the-world-of-peaches [--evidence] [--only trend,share]
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import compare as _compare, known_names, serve, ROOT, reconstruct_upstream, dax_values as kpi_dax_values  # noqa: E402
from dax_eval import DaxEval  # noqa: E402

PIN = '0692068e53acf75550c0290824f0fc0aa6090a8a'
OUT = ROOT / '.qa-output' / 'vf-05-peaches'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-05-peaches'
DIR = '/components/fidelity/peaches-dashboard'
FONTS = '/components/fidelity/fonts/fonts.css'
K = 4.0021  # screenshot px per canvas px (MEASURED from the header rule: 3904 px for 975.5 canvas px)
# Screenshot offsets (canvas px) from the rule's left end and the sidebar edge (MEASURED); refined by search.
SHOT_OFFSETS = {'Overview': (-3.14, -1.06), 'Production': (-0.64, -1.06), 'Trade': (-1.14, -1.06)}
SCREENSHOTS = {'Overview': 'docs/screenshots/overview.png', 'Production': 'docs/screenshots/production.png', 'Trade': 'docs/screenshots/trade.png'}
BACKGROUNDS = {'Overview': 'Page_1_v2___Sidebar_Suggestion8981481583374826.png', 'Production': 'Page_2___Who_Produces8162400129884718.png',
               'Trade': 'Page_3___Who_Trades04287433794245088.png', 'Tabular View': 'Page_4___Tabular_View07597426086654635.png'}
# Placeholder-art regions (canvas px) excluded from the page diff: emblem, photos/videos, flags, map.
MASKS = {  # emblem, navigation icons (own drawings), then each page's placeholder art (photos/videos, flags, maps)
    'Overview': [(20, 20, 175, 100), (20, 135, 50, 335), (272, 141, 666, 351), (782, 300, 806, 316), (978, 300, 1008, 316), (876, 490, 1248, 688)],
    'Production': [(20, 20, 175, 100), (20, 135, 50, 335), (869, 352, 1250, 689)],
    'Trade': [(20, 20, 175, 100), (20, 135, 50, 335), (272, 141, 555, 690), (580, 530, 790, 680), (1140, 500, 1190, 530)],
}
FRAME_MASKS = [(20, 20, 175, 100), (20, 135, 50, 335)]  # emblem, navigation icons (own drawings)

# ---------------------------------------------------------------- measure registry
# spec: dax path, page, layout key (size from LAYOUTS), values(model) -> dict, extra substitutions
def _trend_values(m):
    t = m['trend']
    return {'_SelMetric': m['state']['metric'], '_MaxYear': float(m['ctx']['year']), '_ValsStr': t['valsStr'], '_YrsStr': t['yrsStr'],
            '_SP': t['_SP'], '_EP': t['_EP'], '_SE': t['_SE'], '_EE': t['_EE'], '_SI': t['_SI'], '_EI': t['_EI']}


def _share_values(m):
    s = m['share']
    return {'_SelMetric': m['state']['metric'], '_HasCountry': s['hasCountry'], '_CountryRaw': s['countryRaw'],
            '_CountryPct': float(s['countryPct']), '_R1Name': s['r1Name'], '_R2Name': s['r2Name'], '_R1Pct': float(s['r1Pct']), '_R2Pct': float(s['r2Pct'])}


def _flow(m):
    imp = m['state']['tradeFlow'] == 'Import'
    return {'_HasExport': not imp, '_HasImport': imp, '_LatestYear': float(m['ctx']['year'])}


def _insight_values(m):
    t = m['insight']
    num = lambda v: None if v is None else float(v)  # noqa: E731
    return {**_flow(m), '_IsSingleCountry': t['single'], '_IsSingleRegion': t['singleRegion'], '_SelCountryRaw': t['selCountryRaw'], '_SelRegion': t['selRegion'],
            '_GlobalVal': num(t['globalVal']), '_TopRegionName': t['topRegionName'], '_TopRegionVal': num(t['topRegionVal']),
            '_C1Raw': t['c1Raw'], '_C1Val': num(t['c1Val']), '_C2Raw': t['c2Raw'], '_C2Val': num(t['c2Val']), '_C3Raw': t['c3Raw'], '_C1Qty': num(t['c1Qty']),
            '_SelVal': num(t['selVal']), '_SelQty': num(t['selQty']), '_SelRank': num(t['selRank']), '_TotalRanked': num(t['totalRanked']),
            '_SelPrev': num(t['selPrev']), '_RegVal': num(t['regVal']), '_RegCountryCount': num(t['regCountryCount']), '_MinYear': num(t['minYear']),
            '_GrowthStartVal': num(t['growthStartVal'])}


def _bars_values(m):
    b = m['bars']
    v = {**_flow(m), '_SelContinent': b['selContinent']}
    for i, r in enumerate(b['rows'], 1):
        v[f'_C{i}Exp'] = float(r['exp'])
        v[f'_C{i}Imp'] = float(r['imp'])
    return v


def _map_header_values(m):
    h = m['mapHeader']
    return {**_flow(m), **{f'_{k[0].upper()}{k[1:]}': float(h[k]) for k in ('expVal', 'impVal', 'expPrev', 'impPrev', 'expStart', 'impStart')}}


VIDEO = "<video class='bg-vid' src='https://pub-ae61e2e039ab4ff99bddfbd577e1ad75.r2.dev/{name}#t=2' autoplay muted loop playsinline preload='auto'></video>"
INSIGHT_MEDIA = {VIDEO.format(name=n): "<img class='bg-vid' src='@INSIGHT_ART@' alt=''>" for n in ('Cargo_ship_arriving_at_port_delpmaspu_%20(1).mp4', 'Flow_delpmaspu_%20(1).mp4')}

MEASURES = {
    'insight': {'dax': 'dax/Page-3---001---Trade-Insight.dax', 'page': 'Trade', 'values': _insight_values, 'media': INSIGHT_MEDIA},
    'bars': {'dax': 'dax/Page-3---002---Trade-Bar-Chart.dax', 'page': 'Trade', 'values': _bars_values},
    'mapHeader': {'dax': 'dax/Page-3---003---Map-Header-Combo.dax', 'page': 'Trade', 'values': _map_header_values},
    # tower: the reused component wraps a long leader name inside the card instead of letting it overflow (tower D5);
    # with the flag of the fictional importer that happens in the import state too.
    'tower': {'dax': 'dax/Page-3---005---KPI-Trade-Tower.dax', 'page': 'Trade', 'tower': True, 'limit': {'longLabels': 15.0}},
    'trend': {'dax': 'dax/Page-1---002---Overview-Trend-Chart.dax', 'page': 'Overview', 'values': _trend_values},
    'share': {'dax': 'dax/Page-1---003---Continental-Share.dax', 'page': 'Overview', 'values': _share_values},
    'kpi': {'dax': 'dax/Page-1---001---KPI-Row.dax', 'page': 'Overview', 'kpi': True, 'limit': {'longLabels': 5.0}},
}
STATES = {'Overview': ['base', 'exportValue', 'tradeBalance', 'europe', 'country', 'longLabels', 'sparse'],
          'Trade': ['base', 'importFlow', 'europe', 'country', 'longLabels', 'sparse']}
from qa_peaches_pages_registry import register  # noqa: E402  (the measures of the other pages, same interface)
register(MEASURES, STATES)

HARNESS = """<!DOCTYPE html><html><head><meta charset='utf-8'>
<link rel='stylesheet' href='{fonts}'>
<link rel='stylesheet' href='/components/fidelity/peaches-kpi-row/peaches-kpi-row.css'>
<link rel='stylesheet' href='/components/fidelity/peaches-trade-tower/peaches-trade-tower.css'>
<link rel='stylesheet' href='{dir}/peaches-dashboard.css'>
<style>html,body{{margin:0;background:#fff;overflow:hidden}} body{{width:1280px}}</style></head><body>
<main id='t'></main>
<script type='module'>
import * as D from '{dir}/peaches-dashboard.mjs';
import {{ BASE, STATES }} from '{dir}/fixtures.mjs';
const all = {{ base: BASE, ...STATES }};
const q = new URLSearchParams(location.search);
const input = {{ ...all[q.get('state')], page: q.get('page') || 'Overview' }};
if (q.get('hostile')) {{
  const css = document.createElement('style');
  css.textContent = 'div{{padding:3px;line-height:2}} span{{letter-spacing:1px}} p{{margin:1em 0;font-size:18px}} button{{background:pink;border:2px solid red;padding:6px 10px;font:16px serif}} svg{{width:100%;height:auto}} img{{display:block;width:100%;max-width:100%}} ul{{padding-left:40px;list-style:disc}} li{{margin:6px 0}} nav{{padding:20px}} table{{border:3px double;}} td,th{{padding:10px}} article{{background:pink}} *{{box-sizing:content-box}}';
  document.head.append(css);
}}
const visual = q.get('visual');
if (visual) {{
  const b = D.LAYOUTS[input.page][visual];
  document.querySelector('#t').outerHTML = `<div class='wopd' style='position:relative;width:1280px;height:720px'><div class='wopd-v' data-visual='${{visual}}' style='--x:0;--y:0;--w:${{b.w}};--h:${{b.h}};--z:0'>${{D.renderVisual(visual, input, {{ idPrefix: 'qa' }})}}</div></div>`;
  D.drawCharts(document, input, {{ idPrefix: 'qa' }});
}} else {{
  window.__handle = D.mountPeachesDashboard(document.querySelector('#t'), input, {{ idPrefix: 'qa' }});
  if (q.get('frameOnly')) document.querySelectorAll('.wopd-v').forEach((v) => {{ v.style.visibility = 'hidden'; }});
}}
await document.fonts.ready;
document.body.dataset.ready = '1';
</script></body></html>"""

# Captures of one page are not always the same picture. Measured on 2026-12-25 with the source page of the cover
# alone (no port involved): 14 of 477 loads drew the last figure of the stats row about one device pixel to the left,
# with the same layout (the same getBoundingClientRect values and loaded fonts). Neither awaiting the animations to
# their own end, nor main-thread animations, nor animations of 1 ms, nor software drawing, nor Playwright's
# animations='disabled' changed the rate (about 3 % per load). A full run takes a hundred captures, so about one
# run in three failed on 2 or 3 changed blocks around one figure, on unchanged code. A difference that is real is
# there in every capture: so a pair that differs only by blocks is captured again (CAPTURES in all), each attempt
# is printed and counted in the report, and the measure fails only if every attempt differs.
CAPTURES = 3
SETTLE = """() => { for (const a of document.getAnimations()) { const t = a.effect.getComputedTiming(); if (t.iterations === Infinity) { a.pause(); a.currentTime = 0; } else { a.finish(); } } }"""


def compare(a, b, out):
    stats = _compare(a, b, out)
    return round(100 * stats['changed_pixel_ratio'], 2), stats['changed_blocks']


def reconstruct(up: Path, spec: dict, model: dict, base: str) -> str:
    src = (up / spec['dax']).read_text(encoding='utf-8')
    if spec.get('tower'):
        # scripts/qa_fidelity_peaches_tower.py's reconstruction, plus one explicit substitution: the measure draws CSS
        # flags for ten real countries in _TopFlag; the fictional leader's flag art goes into the same 24 x 15 slot.
        from qa_fidelity_peaches_tower import dax_values as tower_values
        from qa_fidelity_peaches_kpi import DaxStrings
        m = model['towerModel']
        values = tower_values(m)
        if m.get('topFlagUrl'):
            values['_TopFlag'] = (f"<img style='display:inline-block;width:24px;height:15px;margin-left:8px;border-radius:3px;object-fit:cover;"
                                  f"vertical-align:middle' src='{m['topFlagUrl']}' alt=''/>")
        ev = DaxStrings(src, values)
        gap_template, accent = ev.eval('_GapRow'), ev.eval('_Accent')
        for i, g in enumerate(m['gap'], 1):
            ev.values[f'_GRow{i}'] = (gap_template.replace('$N', g['name']).replace('$S', g['share']).replace('$P', g['rate'])
                                      .replace('$C', '#C62828' if g['low'] else accent))
        return f"<link rel='stylesheet' href='{FONTS}'>" + ev.render()
    if spec.get('kpi'):
        from_component = model['kpiModel']
        html = reconstruct_upstream(src, from_component, model['state']['metric'], FONTS)
        return html.replace('html,body{background:#F5F5F4!important}', '')
    html = DaxEval(src, spec['values'](model), scoped=True).render()
    html, n = re.subn(r"<link href='https://fonts\.googleapis\.com[^']*' rel='stylesheet'>", f"<link rel='stylesheet' href='{FONTS}'>", html)
    if n == 0:
        html = f"<link rel='stylesheet' href='{FONTS}'>" + html
    for old, new in spec.get('media', {}).items():
        html = html.replace(old, new.replace('@INSIGHT_ART@', model.get('insightArtUrl') or ''))
    for old, new in model.get('media', {}).items():
        html = html.replace(old, new)
    return html


def upstream_page(html: str, w: float, h: float, background: str) -> str:
    # Power BI gives each visual a frame of exactly w x h; a browser viewport is whole pixels, so the measures'
    # 100vh (= the frame height) is written as the visual height (explicit substitution).
    html = html.replace('100vh', f'{h}px')
    return (f"<!DOCTYPE html><html><head><meta charset='utf-8'><style>html,body{{margin:0;background:{background};overflow:hidden}}</style></head>"
            f"<body><div style='position:relative;width:{w}px;height:{h}px;overflow:hidden;font-size:16px;line-height:1.5'>{html}</div></body></html>")


def shot_to_canvas(shot_path: Path, offset):
    """Resample the author's screenshot to the 1280 x 720 canvas: LANCZOS to 1/K, then a sub-pixel shift (canvas px)."""
    from PIL import Image
    im = Image.open(shot_path).convert('RGB')
    small = im.resize((round(im.width / K), round(im.height / K)), Image.LANCZOS)
    sx, sy = small.width / (im.width / K), small.height / (im.height / K)
    ox, oy = offset
    # canvas (x, y) <- small ((x + ox) * sx, (y + oy) * sy)
    return small.transform((1280, 720), Image.AFFINE, (sx, 0, ox * sx, 0, sy, oy * sy), resample=Image.BICUBIC, fillcolor=(245, 245, 244))


def masked_diff(canvas_img, port_path: Path, masks, out: Path | None = None, threshold=40):
    from PIL import Image, ImageChops, ImageDraw
    port = Image.open(port_path).convert('RGB')
    w, h = port.size
    mask = Image.new('L', (w, h), 255)
    draw = ImageDraw.Draw(mask)
    for x0, y0, x1, y1 in masks:
        draw.rectangle((x0, y0, x1, y1), fill=0)
    diff = ImageChops.difference(canvas_img, port).convert('L').point(lambda v: 255 if v > threshold else 0)
    diff = ImageChops.multiply(diff, mask)
    changed, total = diff.histogram()[255], sum(mask.histogram()[255:])
    if out is not None:  # heat map drawn on the adaptation (the author's images are never re-published)
        heat = Image.blend(port, Image.new('RGB', (w, h), (255, 255, 255)), 0.6)
        heat.paste((220, 0, 80), mask=diff)
        heat.paste(Image.new('RGB', (w, h), (40, 40, 40)), mask=ImageChops.invert(mask).point(lambda v: 90 if v else 0))
        heat.save(out)
    return round(100 * changed / total, 2)



def capture_again(pct: float, blocks: int, limit: float, known: int) -> bool:
    """True when a pair of pictures is within its pixel limit and differs only by changed blocks: the one case in
    which the browser's second way of drawing a text run can be the cause. A pair over its limit is a failure at
    once, and a measure whose limit is above 1 % has no block rule."""
    return pct <= limit and limit <= 1 and blocks > known


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--upstream', type=Path, required=True)
    ap.add_argument('--evidence', action='store_true')
    ap.add_argument('--only', default='', help='comma-separated measure keys and/or "page", "behaviour"')
    ap.add_argument('--out', default='vf-05-peaches', help='output folder name under .qa-output (parallel runs need distinct names)')
    args = ap.parse_args()
    global OUT
    OUT = ROOT / '.qa-output' / args.out
    only = set(known_names(ap, '--only', args.only, [*MEASURES, 'page', 'behaviour']))
    run = lambda key: not only or key in only  # noqa: E731
    up = args.upstream.resolve()
    head = subprocess.run(['git', '-C', str(up), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    dirty = subprocess.run(['git', '-C', str(up), 'status', '--porcelain'], capture_output=True, text=True, check=True).stdout.strip()
    if head != PIN or dirty:
        sys.exit(f'upstream HEAD {head} != pin {PIN} or tree not clean')
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    (OUT / 'harness.html').write_text(HARNESS.format(dir=DIR, fonts=FONTS), encoding='utf-8')
    harness = f'/.qa-output/{args.out}/harness.html'

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'upstream': {'repository': 'gusbavia/the-world-of-peaches', 'commit': PIN, 'path': 'src/Report/sections',
                           'measures': sorted({s['dax'] for s in MEASURES.values()})},
              'substitutions': ['Google Fonts link -> vendored OFL fonts (added where a measure has no link)', 'author CDN media -> placeholder art',
                                'animations settled before capture (finite: finished; infinite: start)'],
              'measures': [], 'pages': [], 'frames': [], 'behaviour': [], 'viewports': [], 'failures': []}
    fail = report['failures']

    def block_foreign(page):
        page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) or route.request.url.startswith('data:') else route.abort())

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            pg = browser.new_page()
            pg.goto(f'{base}{harness}?state=base&visual=kpi', wait_until='networkidle')
            all_states = sorted({s for v in STATES.values() for s in v} | {'base'})
            models = pg.evaluate(f"""async (states) => {{
                const d = await import('{DIR}/peaches-dashboard.mjs'); const f = await import('{DIR}/fixtures.mjs');
                const all = {{ base: f.BASE, ...f.STATES }};
                const out = {{}};
                for (const s of states) for (const page of d.PAGES) {{ if (page === 'Welcome' && !d.computePage) continue; out[s + '|' + page] = d.computePage ? d.computePage({{ ...all[s], page }}) : null; }}
                return {{ models: out, layouts: d.LAYOUTS }};
            }}""", all_states)
            layouts = models['layouts']
            pg.close()

            # ---- 1. measure-level reconstruction diffs
            for key, spec in MEASURES.items():
                if not run(key):
                    continue
                b = layouts[spec['page']][spec.get('layout', key)]
                w, h = b['w'], b['h']
                for state in STATES.get(spec['page'], ['base']):
                    model = models['models'][f"{state}|{spec['page']}"]
                    name = f'{key}-{state}'
                    try:
                        html = reconstruct(up, spec, model, base)
                    except Exception as exc:  # a DAX branch the evaluator cannot assemble is a QA failure, not a skip
                        fail.append(f'{name}: reconstruction failed: {exc}')
                        print(f'{key:10} {state:13} RECONSTRUCTION FAILED {exc}')
                        continue
                    (OUT / f'upstream-{name}.html').write_text(upstream_page(html, w, h, spec.get('background', 'transparent')), encoding='utf-8')
                    limit = spec.get('limit', {}).get(state, 1.0)
                    known = 4 if key == 'kpi' else 0  # the name of the data source in the hero card
                    attempts = []
                    for attempt in range(1, CAPTURES + 1):
                        shots = {}
                        for side, url in (('upstream', f'{base}/.qa-output/{args.out}/upstream-{name}.html'),
                                          ('adaptation', f"{base}{harness}?state={state}&page={spec['page'].replace(' ', '+')}&visual={spec.get('layout', key)}")):
                            page = browser.new_page(viewport={'width': int(w + 0.999), 'height': int(h + 0.999)}, device_scale_factor=2, reduced_motion='no-preference')
                            block_foreign(page)
                            page.goto(url, wait_until='networkidle')
                            if side == 'adaptation':
                                page.wait_for_selector('body[data-ready="1"]')
                            page.evaluate('document.fonts.ready')
                            page.wait_for_timeout(1700)
                            page.evaluate(SETTLE)
                            page.wait_for_timeout(100)
                            shots[side] = OUT / f'{side}-{name}.png'
                            page.screenshot(path=str(shots[side]))
                            page.close()
                        pct, blocks = compare(shots['upstream'], shots['adaptation'], OUT / f'diff-{name}.png')
                        attempts.append({'diff_pct': pct, 'changed_blocks': blocks})
                        # Only a pair that is within its limit and differs by blocks alone is worth another capture.
                        if not capture_again(pct, blocks, limit, known):
                            break
                        print(f'{key:10} {state:13} capture {attempt}: {blocks} blocks differ ({known} are known)'
                              + (', capturing again' if attempt < CAPTURES else ''))
                    report['measures'].append({'visual': key, 'page': spec['page'], 'state': state, 'dax': spec['dax'], 'size': [w, h], 'diff_pct': pct, 'limit_pct': limit,
                                               'captures': len(attempts), **({'attempts': attempts} if len(attempts) > 1 else {})})
                    report['captures_repeated'] = report.get('captures_repeated', 0) + len(attempts) - 1
                    print(f'{key:10} {state:13} diff {pct:6.2f} %' + (f'  (capture {len(attempts)} of {CAPTURES})' if len(attempts) > 1 else ''))
                    if pct > limit:
                        fail.append(f'{name}: {pct} % > {limit} %')
                    elif limit <= 1 and blocks > known:
                        fail.append(f'{name}: {blocks} blocks differ ({known} are known) in each of {len(attempts)} captures')

            # ---- 2. page vs the author's screenshot, frame vs page background
            if run('page'):
                from PIL import Image
                for page_name, shot_rel in SCREENSHOTS.items():
                    if page_name not in layouts:
                        report['pages'].append({'page': page_name, 'status': 'NOT_RUN (page not assembled yet)'})
                        continue
                    page = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, reduced_motion='reduce')
                    block_foreign(page)
                    page.goto(f"{base}{harness}?state=base&page={page_name}", wait_until='networkidle')
                    page.wait_for_selector('body[data-ready="1"]')
                    page.wait_for_timeout(400)
                    port = OUT / f'page-{page_name.lower()}.png'
                    page.screenshot(path=str(port))
                    page.close()
                    best = None
                    ox0, oy0 = SHOT_OFFSETS[page_name]
                    for dx in [i * 0.25 for i in range(-4, 5)]:
                        for dy in [i * 0.25 for i in range(-4, 5)]:
                            canvas = shot_to_canvas(up / shot_rel, (ox0 + dx, oy0 + dy))
                            pct = masked_diff(canvas, port, MASKS[page_name])
                            if best is None or pct < best[0]:
                                best = (pct, (round(ox0 + dx, 2), round(oy0 + dy, 2)))
                    canvas = shot_to_canvas(up / shot_rel, best[1])
                    pct = masked_diff(canvas, port, MASKS[page_name], OUT / f'page-{page_name.lower()}-diff.png')
                    report['pages'].append({'page': page_name, 'screenshot': shot_rel, 'state': 'REPLICA (= base)', 'offset_canvas_px': best[1], 'scale': K,
                                            'masked_regions': MASKS[page_name], 'threshold': 40, 'diff_pct': pct})
                    print(f'page {page_name} vs author screenshot (masked, offset {best[1]}) diff {pct:.2f} %')
                    if pct > 3.5:  # recorded 2.0 to 2.8 %; an empty page gives 27 %
                        fail.append(f'page {page_name} vs author screenshot: {pct} % > 3.5 %')
                for page_name, bg in BACKGROUNDS.items():
                    if page_name not in layouts:
                        report['frames'].append({'page': page_name, 'status': 'NOT_RUN (page not assembled yet)'})
                        continue
                    page = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=2, reduced_motion='reduce')
                    block_foreign(page)
                    page.goto(f"{base}{harness}?state=base&page={page_name.replace(' ', '+')}&frameOnly=1", wait_until='networkidle')
                    page.wait_for_selector('body[data-ready="1"]')
                    page.wait_for_timeout(300)
                    port2 = OUT / f'frame-{page_name.lower().replace(" ", "-")}@2x.png'
                    page.screenshot(path=str(port2))
                    page.close()
                    small = OUT / f'frame-{page_name.lower().replace(" ", "-")}.png'
                    Image.open(port2).convert('RGB').resize((1280, 720), Image.LANCZOS).save(small)
                    raster = Image.open(up / 'src/StaticResources/RegisteredResources' / bg).convert('RGB').resize((1280, 720), Image.LANCZOS)
                    pct = masked_diff(raster, small, FRAME_MASKS, OUT / f'frame-{page_name.lower().replace(" ", "-")}-diff.png')
                    report['frames'].append({'page': page_name, 'background': f'src/StaticResources/RegisteredResources/{bg}', 'masked_regions': FRAME_MASKS, 'threshold': 40, 'diff_pct': pct})
                    print(f'frame {page_name} vs page background (masked) diff {pct:.2f} %')
                    if pct > 0.5:  # recorded 0.18 to 0.23 %
                        fail.append(f'frame {page_name} vs page background: {pct} % > 0.5 %')

            # ---- 3. behaviour
            if run('behaviour'):
                behaviour(browser, base, harness, report, block_foreign)
            browser.close()
    finally:
        server.shutdown()

    (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    if args.evidence:
        from PIL import Image
        if EVIDENCE.exists():
            shutil.rmtree(EVIDENCE)
        EVIDENCE.mkdir(parents=True)
        keep = [f.name for f in OUT.glob('*.png') if f.name.startswith(('page-', 'frame-')) and '@2x' not in f.name and 'hostile' not in f.name and 'plain' not in f.name]
        keep += [f.name for f in OUT.glob('demo-*.png') if f.name.endswith('-390.png') or f.name in ('demo-overview-1440.png', 'demo-overview-768.png')]
        keep += [f'{side}-{k}-base.png' for k in MEASURES for side in ('upstream', 'adaptation') if (OUT / f'{side}-{k}-base.png').exists()]
        for name in sorted(set(keep)):
            im = Image.open(OUT / name).convert('RGB')
            if name.startswith(('upstream-', 'adaptation-')) and im.width > 1200:  # illustrative copy; statistics come from the full renders
                im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
            im.quantize(colors=256).save(EVIDENCE / name, optimize=True)
        shutil.copy(OUT / 'report.json', EVIDENCE / 'report.json')
    if report.get('captures_repeated'):
        print(f"{report['captures_repeated']} capture(s) repeated because only blocks differed (see CAPTURES); every attempt is in report.json")
    print(f'{len(fail)} failure(s)')
    for f in fail:
        print('  -', f)
    sys.exit(1 if fail else 0)


def behaviour(browser, base, harness, report, block_foreign):
    fail = report['failures']

    def check(name, ok, detail=''):
        report['behaviour'].append({'check': name, 'pass': bool(ok), 'detail': detail})
        print(f'{name}: {"PASS" if ok else "FAIL"} {detail}')
        if not ok:
            fail.append(f'{name} {detail}')

    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    errors, foreign = [], []
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: foreign.append(r.url) if not r.url.startswith(base) and not r.url.startswith('data:') else None)
    page.goto(f'{base}{harness}?state=base&page=Overview', wait_until='networkidle')
    page.wait_for_selector('body[data-ready="1"]')
    # metric buttons: click + arrows
    page.click(".wopd-bs__cell[data-value='Export Value']")
    check('metric button switches the trend chart', 'Export Value 14y Trend' in page.inner_text("[data-visual='trend']"))
    page.focus(".wopd-bs__cell[data-value='Export Value']")
    page.keyboard.press('ArrowRight')
    check('arrow key moves the metric selection', page.get_attribute(".wopd-bs__cell[data-value='Import Value']", 'aria-checked') == 'true'
          and page.evaluate('document.activeElement.dataset.value') == 'Import Value')
    # year dropdown by keyboard
    page.focus("[data-visual='year'] .wopd-dd__btn")
    page.keyboard.press('ArrowDown')
    check('year dropdown opens with ArrowDown', page.get_attribute("[data-visual='year'] .wopd-dd__btn", 'aria-expanded') == 'true')
    page.keyboard.press('ArrowDown')
    page.keyboard.press('Enter')
    check('keyboard selects 2023 and returns focus', 'vs 2022' in page.inner_text("[data-visual='kpi']") and page.evaluate("document.activeElement.classList.contains('wopd-dd__btn')"))
    page.keyboard.press('ArrowDown')
    page.keyboard.press('Escape')
    check('Esc closes the dropdown', page.get_attribute("[data-visual='year'] .wopd-dd__btn", 'aria-expanded') == 'false')
    # region dropdown by mouse
    page.click("[data-visual='region'] .wopd-dd__btn")
    page.click("[data-visual='region'] .wopd-dd__opt[data-value='c:Europe']")
    check('region slicer filters the KPI row', page.inner_text("[data-visual='region'] .wopd-dd__val") == 'Europe' and '79 countries' not in page.inner_text("[data-visual='kpi']"))
    # trend tooltip: hover + keyboard
    page.click("[data-visual='region'] .wopd-dd__btn")
    page.click("[data-visual='region'] .wopd-dd__opt[data-value='']")
    page.hover("[data-visual='trend'] .wt-hz[data-i='5']", force=True)
    page.wait_for_timeout(300)  # 0.15 s opacity transition
    check('trend hover shows the tooltip', page.evaluate("getComputedStyle(document.querySelector('.wt-hovertip')).opacity") == '1')
    page.focus("[data-visual='trend'] .wt-chart")
    page.keyboard.press('End')
    check('trend keyboard (End) shows the last point', 'PEAK VALUE' in page.inner_text('.wt-hovertip') or 'vs' in page.inner_text('.wt-hovertip'))
    page.keyboard.press('Escape')
    page.wait_for_timeout(300)
    check('Esc hides the trend tooltip', page.evaluate("getComputedStyle(document.querySelector('.wt-hovertip')).opacity") == '0')
    # the first year has no trend to step through: an empty box, and the arrow keys must not fail
    shown = page.get_attribute("[data-visual='year'] .wopd-dd__opt[aria-selected='true']", 'data-value')
    def pick_year(value):
        page.click("[data-visual='year'] .wopd-dd__btn")
        page.click(f"[data-visual='year'] .wopd-dd__opt[data-value='{value}']")
    before = len(errors)
    pick_year(2010)
    page.focus("[data-visual='trend'] .wt-chart")
    for key in ('ArrowRight', 'ArrowLeft', 'Home', 'End'):
        page.keyboard.press(key)
    check('arrow keys on the empty trend chart of the first year do not fail', len(errors) == before and page.locator("[data-visual='trend'] .wt-hdot").count() == 0, str(errors[before:][:1]))
    pick_year(shown)
    page.keyboard.press('Escape')  # keyboard again: after a click a scripted focus does not match :focus-visible
    # KPI card focus reveal
    page.focus("[data-visual='kpi'] .wop-card[data-metric='Import Value']")
    page.wait_for_timeout(450)
    check('KPI card focus reveals the explanation', page.evaluate("getComputedStyle(document.querySelector('.wop-card[data-metric=\"Import Value\"] .wop-ov')).opacity") == '1')
    # page navigation
    for target in [p for p in ('Trade', 'Production', 'Tabular View', 'Overview')]:
        page.click(f".wopd-nav__item[data-page='{target}']")
        check(f'navigator opens {target}', page.get_attribute('.wopd', 'data-page') == target)
    check('no console errors', not errors, '; '.join(errors[:3]))
    check('no non-local requests', not foreign, '; '.join(foreign[:3]))
    page.close()

    touch = browser.new_context(viewport={'width': 1280, 'height': 800}, has_touch=True).new_page()
    touch.goto(f'{base}{harness}?state=base&page=Overview', wait_until='networkidle')
    touch.tap("[data-visual='kpi'] .wop-card[data-metric='Export Value']")
    touch.wait_for_timeout(450)
    check('tap toggles the KPI explanation', touch.get_attribute("[data-visual='kpi'] .wop-card[data-metric='Export Value']", 'data-explain') == 'true')
    touch.close()
    # A touch screen leaves :hover and the focus on the tapped tile: the second tap must still close what the first opened.
    shown = """([tileSel, panelSel]) => { const tile = document.querySelector(tileSel); return Number(getComputedStyle(tile.querySelector(panelSel)).opacity) > 0.5; }"""
    for page_name, tile, panel in [('Overview', "[data-visual='kpi'] .wop-card[data-metric='Export Value']", '.wop-ov'), ('Overview', "[data-visual='kpi'] .wop-hero", '.wop-hov'),
                                   ('Trade', '.wopd .wtt-row', '.wtt-tip'), ('Trade', '.wopd .wti-root', '.wti-over'), ('Trade', '.wopd .wmh-card[data-explain-toggle]', '.wmh-ov'),
                                   ('Production', '.wopd .wk-card', '.wk-ov'), ('Production', '.wopd .wf-mini', '.wf-over'), ('Production', '.wopd .wv-wrap', '.wv-over')]:
        touch = browser.new_context(viewport={'width': 1280, 'height': 800}, has_touch=True).new_page()
        touch.goto(f'{base}{harness}?state=base&page={page_name}', wait_until='networkidle')
        touch.wait_for_timeout(1200)
        seen = []
        for _ in range(3):
            touch.locator(tile).first.tap()
            touch.wait_for_timeout(700)
            seen.append(touch.evaluate(shown, [tile, panel]))
        check(f'{page_name}: taps 1, 2, 3 on {tile} open, close and open its explanation', seen == [True, False, True], str(seen))
        touch.context.close()

    # Narrow pages: the year and value labels of the trend chart must not run into each other or under a PEAK / LOW call-out.
    overlaps = """() => {
      const svg = document.querySelector("[data-chart='trend'] svg");
      if (!svg) return ['no trend chart'];
      if (svg.getBoundingClientRect().width > innerWidth - 20) return ['the chart is not narrow'];
      const box = (el) => { const r = el.getBoundingClientRect(); return { text: el.textContent, l: r.left, r: r.right, t: r.top, b: r.bottom }; };
      const texts = [...svg.querySelectorAll('text')];
      const years = texts.filter((t) => t.classList.contains('wt-yr')).map(box);
      const values = texts.filter((t) => !t.classList.contains('wt-yr') && !t.closest('.wt-tip-box') && t.getAttribute('font-size') === '10px').map(box);
      const pills = [...svg.querySelectorAll('.wt-tip-box rect')].map(box);
      // The changes below the years: a covered sign turns a fall into a rise, so here nothing may touch.
      const changes = texts.filter((t) => t.getAttribute('font-size') === '7px' && t.getAttribute('font-weight') === '600').map((t) => ({ ...box(t), y: Number(t.getAttribute('y')) }));
      const hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
      const out = [];
      for (const list of [years, values]) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (hit(list[i], list[j])) out.push(list[i].text + ' on ' + list[j].text);
      for (let i = 0; i < changes.length; i++) for (let j = i + 1; j < changes.length; j++) if (Math.abs(changes[i].y - changes[j].y) < 6 && Math.min(changes[i].r, changes[j].r) > Math.max(changes[i].l, changes[j].l)) out.push(changes[i].text + ' on ' + changes[j].text);
      if (changes.length < 2) out.push('no changes below the years found');
      for (const v of values) for (const p of pills) if ((v.l + v.r) / 2 > p.l && (v.l + v.r) / 2 < p.r && hit(v, p)) out.push(v.text + ' under a call-out');
      if (!years.length || !pills.length) out.push('no year labels or call-outs found');
      return out;
    }"""
    for width in (430, 390, 360, 320):
        for metric in (None, 'Export Value', 'Import Value', 'Trade Balance'):
            pg = browser.new_context(viewport={'width': width, 'height': 900}).new_page()
            pg.goto(f'{base}{DIR}/demo.html?state=base&page=Overview', wait_until='networkidle')  # the harness holds the page at 1280 px
            pg.wait_for_timeout(800)
            if metric:
                pg.locator(f".wopd-bs__cell[data-value='{metric}']").first.click()
                pg.wait_for_timeout(800)
            found = pg.evaluate(overlaps)
            check(f'trend chart at {width} px, {metric or "Production"}: no label runs into another', not found, '; '.join(found[:4]))
            pg.context.close()
        # The cover: the badge must not lie on the three figures. The table of yields: every country has a name that can be read.
        pg = browser.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce').new_page()
        pg.goto(f'{base}{DIR}/demo.html?state=base&page=Welcome', wait_until='networkidle')
        found = pg.evaluate("""() => {
          const box = (el) => el.getBoundingClientRect(), out = [];
          const words = [...document.querySelectorAll('.wopd .wc-center > *')], stats = [...document.querySelectorAll('.wopd .wc-stat')];
          for (const w of words) for (const s of stats) { const a = box(w), b = box(s); if (Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)) out.push(w.textContent.trim().slice(0, 20) + ' on ' + s.textContent.trim()); }
          const cover = box(document.querySelector('.wopd .wc-cover')); for (const e of [...words, ...stats]) if (box(e).top < cover.top || box(e).bottom > cover.bottom) out.push(e.textContent.trim().slice(0, 20) + ' is cut');
          return stats.length === 3 && words.length ? out : ['cover not found'];
        }""")
        check(f'cover at {width} px: no word lies on a figure', not found, '; '.join(found[:4]))
        pg.goto(f'{base}{DIR}/demo.html?state=yieldTable&page=Production', wait_until='networkidle')
        found = pg.evaluate("""() => {
          const names = [...document.querySelectorAll('.wopd .wf-tbl-page.active td:nth-child(2)')];
          const heads = [...document.querySelectorAll('.wopd .wf-tbl th')], cells = [...document.querySelectorAll('.wopd .wf-tbl-page.active tr:first-child td')];
          if (!names.length || heads.length !== cells.length) return ['no table'];
          return [...names.filter((n) => n.clientWidth < 40 || n.scrollWidth > n.clientWidth).map((n) => n.textContent.trim() + ' in ' + n.clientWidth + ' px'),
            ...heads.filter((h, i) => Math.abs(h.getBoundingClientRect().right - cells[i].getBoundingClientRect().right) > 1.5).map((h) => h.textContent + ' is not above its column')];
        }""")
        check(f'table of yields at {width} px: the names of the countries can be read, each heading is above its column', not found, '; '.join(found[:4]))
        pg.context.close()
    # The dot charts: a country name of 40 letters breaks into several lines and must not be cut at the top of its card, nor the volume at its foot.
    for width in (560, 521, 390, 320):
        pg = browser.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce').new_page()
        pg.goto(f'{base}{DIR}/demo.html?state=longLabels&page=Production', wait_until='networkidle')
        found = pg.evaluate("""() => {
          const box = (e) => e.getBoundingClientRect(), room = box(document.querySelector('.wopd .wf-carousel'));
          const minis = [...document.querySelectorAll('.wopd .wf-mini')];
          if (!minis.some((m) => m.querySelector('.wf-name').textContent.length > 40)) return ['no long name'];
          return minis.flatMap((m) => ['.wf-name', '.wf-vol', '.wf-ov-rank', '.wf-ov-bar'].map((q) => m.querySelector(q)).filter((e) => box(e).top < room.top - 0.5 || box(e).bottom > room.bottom + 0.5)
            .map((e) => `${e.className} of ${m.querySelector('.wf-name').textContent}: ${Math.round(box(e).top - room.top)} to ${Math.round(box(e).bottom - room.top)} of ${Math.round(room.height)}`));
        }""")
        check(f'dot charts at {width} px: a long country name is whole, on the card and in its explanation', not found, '; '.join(found[:4]))
        pg.context.close()

    for pname in ('Overview', 'Trade', 'Production', 'Tabular View'):
        shots = {}
        for side, q in (('plain', ''), ('hostile', '&hostile=1')):
            pg = browser.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce')
            pg.goto(f"{base}{harness}?state=base&page={pname.replace(' ', '+')}{q}", wait_until='networkidle')
            pg.wait_for_timeout(400)
            shots[side] = OUT / f'page-{side}-{pname.lower().replace(" ", "-")}.png'
            pg.screenshot(path=str(shots[side]))
            pg.close()
        pct, blocks = compare(shots['plain'], shots['hostile'], OUT / f'diff-hostile-{pname.lower().replace(" ", "-")}.png')
        check(f'hostile host CSS leaves {pname} unchanged', pct < 0.5 and not blocks, f'{pct} %, {blocks} blocks')

    for width in (1440, 1024, 768, 390, 320):
        for motion in ('no-preference', 'reduce'):
            for pname in ('Overview', 'Trade', 'Production', 'Tabular View'):
                pg = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion=motion)
                errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
                pg.goto(f"{base}{DIR}/demo.html?state=base&page={pname.replace(' ', '+')}", wait_until='networkidle')
                pg.wait_for_selector('body[data-ready="1"]')
                pg.wait_for_timeout(500)
                res = pg.evaluate("""() => {
                    const root = document.querySelector('.wopd');
                    const over = document.scrollingElement.scrollWidth - innerWidth;
                    const r = root.getBoundingClientRect();
                    const clipped = [...document.querySelectorAll('.wopd-v')].filter((v) => getComputedStyle(v).display !== 'none' && v.getBoundingClientRect().width > 0 && v.getBoundingClientRect().right > r.right + 1).length;
                    const anims = document.getAnimations().filter((a) => a.playState === 'running').length;
                    // Reused components must keep a size of their own in every layout, and no button may cut its label.
                    const bigIcons = [...document.querySelectorAll('.wop-kpi svg, .wtt svg')].filter((s) => s.getBoundingClientRect().width > 48).length;
                    const cutButtons = [...document.querySelectorAll('.wopd button')].filter((b) => b.getBoundingClientRect().width > 1 && b.scrollWidth > b.clientWidth + 1).length;
                    return { over, clipped, anims, bigIcons, cutButtons, layout: root.dataset.layout };
                }""")
                ok = res['over'] <= 0 and res['clipped'] == 0 and res['bigIcons'] == 0 and res['cutButtons'] == 0 and not errs and (motion == 'no-preference' or res['anims'] == 0)
                report['viewports'].append({'width': width, 'motion': motion, 'page': pname, **res, 'errors': errs, 'pass': ok})
                print(f'demo {pname} {width}px {motion}: {"PASS" if ok else "FAIL"} {res}')
                if not ok:
                    fail.append(f'demo {pname} {width} {motion}: {res} {errs}')
                if motion == 'no-preference' and width in (1440, 768, 390, 320):
                    pg.screenshot(path=str(OUT / f'demo-{pname.lower().replace(" ", "-")}-{width}.png'), full_page=True)
                pg.close()

    pg = browser.new_page(viewport={'width': 1280, 'height': 720}, forced_colors='active')
    pg.goto(f'{base}{harness}?state=base&page=Overview', wait_until='networkidle')
    pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT / 'page-forced-colors.png'))
    pg.close()


if __name__ == '__main__':
    main()
