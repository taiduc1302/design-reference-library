#!/usr/bin/env python3
"""VF-05 browser QA for the City Sustainability Scorecard report pages (Welcome, Performance, Ranking,
Temporal Analysis, 10 Year Overview, filter pane, notification panels).

1. Measure level. Text measures (titles, subtitles, colours, trend direction, period change, ranking
   subtitles, bar colours) are evaluated from the pinned DAX with scripts/dax_eval.py on base values this
   script computes itself from the fixture rows (not from the JavaScript port) and compared string for string
   with the port. HTML measures (Overall Performance card, five Icon measures, Filter Panel, four page headers,
   the Welcome cover without media) are rebuilt the same way and pixel-diffed against the port (DPR 2).
2. Page level. The temporal replica (figures read from the author's screenshot) is rendered at 1280 x 720 with
   the tutorial's dimming layer (#002F49 at 53 % transparency, from the page config) composited on top, and
   diffed against docs/screenshots/temporal-analysis.png with the tutorial card and placeholder art masked.
   The Welcome page (author's copy injected at QA time only, art off) is diffed against home.png.
3. Behaviour: navigation, nav and back buttons, filter pane and notification panels (focus, Tab trap, Esc,
   focus return), disclosures, Executive Summary interactions inside the report, widths 1440/1024/768/390/320 x
   reduced motion per page, hostile host CSS per page, forced colours, no non-local requests.

Usage:
    python scripts/qa_fidelity_city_pages.py --upstream PATH/to/city-sustainability-scorecard [--evidence]
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import compare as _compare, serve, ROOT  # noqa: E402
from dax_eval import DaxEval  # noqa: E402

PIN = '87020be37c73b8b5e34c91407919987e55e75780'
OUT = ROOT / '.qa-output' / 'vf-05-city-pages'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-05-city-pages'
DIR = '/components/fidelity/city-dashboard'
DIMS = ['livability', 'affordability', 'transit', 'emissions', 'greenSpace']
COL = {'livability': 'LivabilityComposite', 'affordability': 'HousingAffordabilityIndex', 'transit': 'TransitScore',
       'emissions': 'EmissionsIndex', 'greenSpace': 'GreenSpacePct'}
HIGHER = {'livability': True, 'affordability': False, 'transit': True, 'emissions': False, 'greenSpace': True}
TEMPORAL_DAX = {
    'livability': ('10-temporal-analysis/Page-2---Temporal-Analysis---Title.dax', '10-temporal-analysis/Page-2---Temporal-Analysis---Subtitle.dax', 'Livability', 'Livability'),
    'affordability': ('12-titles-and-text/Page-2---Housing-Affordability---Title.dax', '12-titles-and-text/Page-2---Housing-Affordability---Subtitle.dax', 'Housing', 'Housing'),
    'transit': ('12-titles-and-text/Page-2---Transit-Quality---Title.dax', '12-titles-and-text/Page-2---Transit-Quality---Subtitle.dax', 'Transit', 'Transit'),
    'emissions': ('12-titles-and-text/Page-2---Emissions---Title.dax', '12-titles-and-text/Page-2---Emissions---Subtitle.dax', 'Emissions', 'Emissions'),
    'greenSpace': ('12-titles-and-text/Page-2---Green-Space---Title.dax', '12-titles-and-text/Page-2---Green-Space---Subtitle.dax', 'Green-Space', 'Green-Space'),
}
RANK_DAX = {'livability': 'Livability', 'affordability': 'Housing', 'transit': 'Transit', 'emissions': 'Emissions', 'greenSpace': 'Green-Space'}
TEMPORAL_STATES = ['temporalReplica', 'temporal', 'temporalAllCities', 'temporal2020', 'temporalDeclining']
RANKING_STATES = ['ranking', 'rankingAllCities', 'longLabels']
PAGES = ['welcome', 'executive', 'performance', 'ranking', 'temporal', 'overview']
# Placeholder-art regions (canvas px) and the tutorial card of temporal-analysis.png (with its pointer).
ART_MASKS = [(0, 0, 197, 128), (0, 296, 197, 560), (0, 585, 28, 720), (130, 585, 197, 720), (0, 640, 197, 720)]
TUTORIAL_MASK = (668, 428, 962, 660)
WELCOME_MASKS = [(30, 30, 145, 100), (1005, 55, 1212, 104)]

HARNESS = """<!DOCTYPE html><html><head><meta charset='utf-8'>
<link rel='stylesheet' href='{dir}/city-dashboard.css'><link rel='stylesheet' href='{dir}/city-report.css'>
<style>html,body{{margin:0;background:#fff;overflow:hidden}} body{{width:1280px}}</style></head><body>
<main id='t'></main>
<script type='module'>
import * as H from '{dir}/city-report-html.mjs';
import {{ renderPageHeader }} from '{dir}/city-page-html.mjs';
import * as D from '{dir}/city-report-data.mjs';
import {{ mountCityReport, renderCityReport }} from '{dir}/city-report.mjs';
import {{ REPORT_STATES }} from '{dir}/report-fixtures.mjs';
const q = new URLSearchParams(location.search);
const input = REPORT_STATES[q.get('state')];
if (q.get('hostile')) {{
  const css = document.createElement('style');
  css.textContent = 'div{{padding:3px;line-height:2}} span{{letter-spacing:1px}} p{{margin:1em 0;font-size:18px}} button{{background:pink;border:2px solid red;padding:6px 10px;font:16px serif}} svg{{width:100%;height:auto}} img{{display:block;width:100%;max-width:100%}} ul,ol{{padding-left:40px;list-style:disc}} li{{margin:6px 0}} nav{{padding:20px}} table{{border:3px double;}} td,th{{padding:10px}} h1,h2{{margin:20px;font-size:40px}} figure{{margin:30px}} select{{font-size:20px}} *{{box-sizing:border-box}}';
  document.head.append(css);
}}
const visual = q.get('visual');
if (visual) {{
  const [w, h] = [Number(q.get('w')), Number(q.get('h'))];
  const ctx = {{ city: input.city ?? null, year: input.periodYear ?? null }};
  const t = D.temporalMeasures(input.data, ctx);
  const html = {{
    overall: () => `<div class='cty-disclose' tabindex='0'>${{H.renderOverallPerformanceCard(t.overall)}}</div>`,
    filterPanel: () => H.renderFilterPanel(D.filterPanelValues({{ city: input.city ?? null, year: input.year ?? null }})),
    headerPerformance: () => renderPageHeader({{ title: 'City Performance', city: input.city, year: input.year }}),
    headerRanking: () => renderPageHeader({{ title: 'City Rankings', city: input.city, year: input.year }}),
    headerTemporal: () => renderPageHeader({{ title: 'Temporal Analysis', city: input.city }}),
    headerOverview: () => renderPageHeader({{ title: '10-Year Overview', city: input.city }}),
    welcome: () => H.renderWelcomeCover({{ text: JSON.parse(q.get('text') || 'null') ?? undefined, art: '' }}),
  }}[visual]?.() ?? H.renderIconMeasure(visual.replace('icon-', ''));
  const cls = visual === 'filterPanel' ? ' cty-panel' : '';
  const pad = visual.startsWith('icon-') || visual === 'filterPanel' ? " data-pad='5'" : '';
  const key = visual.startsWith('header') ? 'header' : visual === 'filterPanel' ? 'panel' : visual === 'welcome' ? 'cover' : visual;
  document.querySelector('#t').outerHTML = `<div class='cty${{cls}}' style='position:relative;width:1280px;height:720px;${{visual === 'filterPanel' ? 'background:#16324A' : ''}}'><div class='cty-v' data-visual='${{key}}'${{pad}} style='--x:0;--y:0;--w:${{w}};--h:${{h}}'>${{html}}</div></div>`;
}} else if (q.get('model')) {{
  window.__model = {{ data: input.data, city: input.city ?? null, year: input.year ?? null, periodYear: input.periodYear ?? null,
    temporal: D.temporalMeasures(input.data, {{ city: input.city ?? null, year: input.periodYear ?? null }}),
    ranking: D.rankingMeasuresPage(input.data, {{ city: input.city ?? null, year: input.year ?? null }}) }};
}} else {{
  const extra = q.get('text') ? {{ welcomeText: JSON.parse(q.get('text')) }} : {{}};
  window.__handle = mountCityReport(document.querySelector('#t'), {{ ...input, ...extra }}, {{ animate: q.get('animate') === '1' ? undefined : false, coverArt: q.get('art') === '0' ? '' : undefined }});
}}
document.body.dataset.ready = '1';
</script></body></html>"""


def compare(a, b, out):
    stats = _compare(a, b, out)
    return round(100 * stats['changed_pixel_ratio'], 2), stats['changed_blocks']


# ---------------------------------------------------------------- independent measure values (Python, from the rows)
class Model:
    def __init__(self, m):
        self.rows, self.city, self.year, self.period = m['data']['rows'], m['city'], m['year'], m['periodYear']
        self.years = sorted({r['year'] for r in self.rows})
        self.cities = [c['city'] for c in m['data']['cities']]

    def avg(self, dim, city=None, year=None):
        vals = [r[COL[dim]] for r in self.rows if (city is None or r['city'] == city) and (year is None or r['year'] == year)
                and isinstance(r.get(COL[dim]), (int, float))]
        return sum(vals) / len(vals) if vals else None

    def ctx_years(self, year):
        return self.years if year is None else [y for y in self.years if y == year]


def b0(v):
    return 0 if v is None else v


def temporal_values(md: Model, dim):
    ys = md.ctx_years(md.period)
    first, last = md.avg(dim, md.city, ys[0]), md.avg(dim, md.city, ys[-1])
    scores = [(y, md.avg(dim, md.city, y)) for y in ys]

    def topn(desc):
        key = [(-math.inf if s is None else s) for _, s in scores]
        best = max(key) if desc else min(key)
        tied = [(y, s) for (y, s), k in zip(scores, key) if k == best]
        vals = [s for _, s in tied if s is not None]
        return max(y for y, _ in tied), (max(vals) if vals else None)

    hi = HIGHER[dim]
    above = 0
    for y in ys:
        c = md.avg(dim, md.city, y) if md.city else None
        g = md.avg(dim, None, y)
        above += (b0(c) > b0(g)) if hi else (b0(c) < b0(g))
    best = topn(hi)
    worst = topn(not hi)
    return {'FirstValue': first, 'LastValue': last, 'YearsAboveAvg': above or None, 'BestYear': best[0], 'BestScore': best[1],
            'WorstYear': worst[0], 'WorstScore': worst[1], 'PctChange': None}  # [Analysis - Period Change %]: no Parameter on the page


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--upstream', type=Path, required=True)
    ap.add_argument('--evidence', action='store_true')
    args = ap.parse_args()
    up = args.upstream.resolve()
    head = subprocess.run(['git', '-C', str(up), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    dirty = subprocess.run(['git', '-C', str(up), 'status', '--porcelain'], capture_output=True, text=True, check=True).stdout.strip()
    if head != PIN or dirty:
        sys.exit(f'upstream HEAD {head} (dirty={bool(dirty)}) != clean pin {PIN}')
    dax = lambda rel: (up / 'dax' / rel).read_text(encoding='utf-8')  # noqa: E731
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    (OUT / 'harness.html').write_text(HARNESS.format(dir=DIR), encoding='utf-8')
    harness = '/.qa-output/vf-05-city-pages/harness.html'

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'upstream': {'repository': 'gusbavia/city-sustainability-scorecard', 'commit': PIN, 'path': 'src/Report/sections/004_Temporal Analysis'},
              'text_measures': [], 'html_measures': [], 'page': {}, 'behaviour': [], 'viewports': [], 'failures': []}
    fail = report['failures']

    def check(name, ok, detail=''):
        report['behaviour'].append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f'{name}: {"PASS" if ok else "FAIL"} {detail}')
        if not ok:
            fail.append(f'{name} {detail}')

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'

            def model(state):
                pg = browser.new_page()
                pg.goto(f'{base}{harness}?state={state}&model=1')
                pg.wait_for_selector('body[data-ready="1"]', state='attached')
                m = pg.evaluate('window.__model')
                pg.close()
                return m

            # ---- 1a. text measures
            def text_check(measure, state, expected, got):
                ok = expected == got if not isinstance(expected, float) else (got is not None and abs(expected - got) < 1e-9)
                report['text_measures'].append({'measure': measure, 'state': state, 'dax': expected, 'port': got, 'pass': ok})
                if not ok:
                    fail.append(f'{measure} [{state}]: DAX {expected!r} != port {got!r}')

            models = {}
            for state in TEMPORAL_STATES:
                m = models[state] = model(state)
                md = Model(m)
                for chart in m['temporal']['charts']:
                    dim = chart['dim']
                    title_f, sub_f, trend_k, year_k = TEMPORAL_DAX[dim]
                    v = temporal_values(md, dim)
                    period = DaxEval(dax(f'10-temporal-analysis/Analysis---Period-Change-{trend_k}.dax'), {'FirstValue': v['FirstValue'], 'LastValue': v['LastValue']}).run('PctChange')
                    trend = DaxEval(dax(f'10-temporal-analysis/Analysis---Trend-Direction-{trend_k}.dax'), {'FirstValue': v['FirstValue'], 'LastValue': v['LastValue']}).render()
                    text_check(f'Analysis - Period Change % ({dim})', state, float(period) if period is not None else None, chart['pct'])
                    text_check(f'Analysis - Trend Direction ({dim})', state, trend, chart['trend'])
                    text_check(f'{title_f.split("/")[-1][:-4]}', state, DaxEval(dax(title_f), {'TrendValue': trend}).render(), chart['title'])
                    color_f = {'livability': 'Livability', 'affordability': 'Housing', 'transit': 'Transit', 'emissions': 'Emissions', 'greenSpace': 'Green-Space'}[dim]
                    text_check(f'Page-2---{color_f}---Color', state, DaxEval(dax(f'11-colours-and-icons/Page-2---{color_f}---Color.dax'), {'TrendValue': trend}).render(), chart['color'])
                    sub = DaxEval(dax(sub_f), {k: v[k] for k in ('PctChange', 'YearsAboveAvg', 'BestYear', 'BestScore', 'WorstYear', 'WorstScore')}).render()
                    text_check(f'{sub_f.split("/")[-1][:-4]}', state, sub, chart['subtitle'])
            for state in RANKING_STATES:
                m = models[state] = model(state)
                md = Model(m)
                for chart in m['ranking']:
                    dim = chart['dim']
                    vals = {'CidadeSelecionada': md.city, 'ValorCidade': md.avg(dim, md.city, md.year) if md.city else None, 'MediaGeral': md.avg(dim, None, md.year)}
                    text_check(f'Subtitle---{RANK_DAX[dim]}', state, DaxEval(dax(f'12-titles-and-text/Subtitle---{RANK_DAX[dim]}.dax'), vals).render(), chart['subtitleText'])
                    for bar in chart['bars']:
                        col = DaxEval(dax(f'11-colours-and-icons/Bar-Chart-Color---{RANK_DAX[dim]}.dax'), {'CidadeNoEixo': bar['city'], 'CidadeSelecionadaNoSlicer': md.city}).render()
                        text_check(f'Bar-Chart-Color---{RANK_DAX[dim]}', f'{state}/{bar["city"]}', col, bar['color'])
                        text_check(f'Bar-Chart---{RANK_DAX[dim]} (value)', f'{state}/{bar["city"]}', float(md.avg(dim, bar['city'], md.year)), bar['value'])
                    order = [b['city'] for b in sorted(chart['bars'], key=lambda b: (-b['value'], b['city']))]
                    text_check(f'{chart["title"]} sort (OrderBy measure DESC)', state, order, [b['city'] for b in chart['bars']])
            n_text = len(report['text_measures'])
            print(f'text measures: {n_text - sum(not t["pass"] for t in report["text_measures"])}/{n_text} identical')

            # ---- 1b. HTML measures (pixel diffs, DPR 2)
            def upstream_page(html, w, h, pad, bg='#fff'):
                # Power BI's HTML Content visual uses border-box sizing (MEASURED on temporal-analysis.png and home.png, SOURCE.md N7).
                return (f"<!DOCTYPE html><html><head><meta charset='utf-8'><style>html,body{{margin:0;background:{bg};overflow:hidden}} *,*::before,*::after{{box-sizing:border-box}}</style></head>"
                        f"<body><div style='position:relative;width:{w}px;height:{h}px;overflow:hidden;font-size:16px;line-height:1.5;box-sizing:border-box;padding:{pad}'>{html}</div></body></html>")

            def html_pair(name, html, visual, state, w, h, pad, bg='#fff', motion='reduce', wait=600, extra=''):
                (OUT / f'upstream-{name}.html').write_text(upstream_page(html, w, h, pad, bg), encoding='utf-8')
                shots = {}
                for side, url in (('upstream', f'{base}/.qa-output/vf-05-city-pages/upstream-{name}.html'),
                                  ('adaptation', f'{base}{harness}?state={state}&visual={visual}&w={w}&h={h}{extra}')):
                    page = browser.new_page(viewport={'width': int(w + 0.999), 'height': int(h + 0.999)}, device_scale_factor=2, reduced_motion=motion if side == 'upstream' else 'reduce')
                    page.goto(url, wait_until='networkidle')
                    page.wait_for_timeout(wait if side == 'upstream' else 600)
                    shots[side] = OUT / f'{side}-{name}.png'
                    page.screenshot(path=str(shots[side]))
                    page.close()
                pct, blocks = compare(shots['upstream'], shots['adaptation'], OUT / f'diff-{name}.png')
                report['html_measures'].append({'measure': name, 'state': state, 'size': [w, h], 'diff_pct': pct})
                print(f'{name:34} diff {pct:6.2f} %')
                # Known: the placeholder art of the cover, one block of the Overall card.
                known = 80 if name == 'welcome-cover' else 1 if name.startswith('overall-') else 0
                if pct > 1.0 or blocks > known:
                    fail.append(f'{name}: {pct} % and {blocks} blocks differ ({known} are known)')

            overall_dax = dax('05-html-cards/Page-2---Overall-Performance-Card-HTML.dax')
            names = {'livability': 'Livability', 'affordability': 'Housing', 'transit': 'Transit', 'greenSpace': 'Green Space', 'emissions': 'Emissions'}
            for state in TEMPORAL_STATES:
                md = Model(models[state])
                vals = {}
                for dim in DIMS:
                    v = temporal_values(md, dim)
                    pct = DaxEval(dax(f'10-temporal-analysis/Analysis---Period-Change-{TEMPORAL_DAX[dim][2]}.dax'), {'FirstValue': v['FirstValue'], 'LastValue': v['LastValue']}).run('PctChange')
                    trend = DaxEval(dax(f'10-temporal-analysis/Analysis---Trend-Direction-{TEMPORAL_DAX[dim][2]}.dax'), {'FirstValue': v['FirstValue'], 'LastValue': v['LastValue']}).render()
                    vals[f'[Analysis - Period Change % ({names[dim]})]'] = pct
                    vals[f'[Analysis - Trend Direction ({names[dim]})]'] = trend
                html = DaxEval(overall_dax, vals).render()
                # Reduced motion on both sides: the upstream arrow's SMIL pulse is stopped by freezing at t=0 in the comparison.
                html_pair(f'overall-{state}', html.replace("<animate attributeName='opacity' values='1;0.7;1' dur='2s' repeatCount='indefinite' />", ''), 'overall', state, 461, 149, '0 5px')
            for dim, rel in RANK_DAX.items():
                html_pair(f'icon-{dim}', DaxEval(dax(f'11-colours-and-icons/Icon---{rel}.dax'), {}).render(), f'icon-{dim}', 'ranking', 180, 38.89, '5px')
            for state, city, year in (('performance', 'Copperton', 2024), ('performanceAllCities', None, 2024), ('temporal2020', 'Copperton', 2024)):
                vals = {'SelectedCity': city or 'All Cities', 'SelectedYear': year}
                html_pair(f'filterPanel-{state}', DaxEval(dax('04-html-panels/Filter-Panel---Complete.dax'), vals).render(), 'filterPanel', state, 234.44, 720, '5px', bg='#16324A')
            for visual, rel, w in (('headerPerformance', '12-titles-and-text/Page-2---Header---Title-and-Context.dax', 817), ('headerRanking', '12-titles-and-text/Page-3---Header---Title-and-Context.dax', 817),
                                   ('headerTemporal', '10-temporal-analysis/Page-4---Header---Temporal-Analysis.dax', 817), ('headerOverview', '10-temporal-analysis/Page-4---Header---10-Year-Overview.dax', 842)):
                for state in ('performance', 'performanceAllCities', 'longLabels'):
                    i = models.get(state) or model(state)
                    vals = {'SelectedCity': i['city'] or 'All Cities', 'SelectedYear': i['year']}
                    html_pair(f'{visual}-{state}', DaxEval(dax(rel), vals).render(), visual, state, w, 63, '9px 5px 5px')
            # Welcome cover: media VARs emptied (no network), author's copy injected for the comparison only.
            src = dax('06-html-visuals/Video_HTML_MP4_Intro_Final_V6.dax')
            vals = {'VideoURL_Main': '', 'VideoURL_Sig': '', 'ImgURL_Trophy': ''}
            welcome_html = DaxEval(src, vals).render()
            author_text = {
                'kicker': re.search(r"margin-bottom:8px;'>([^<]+)</div>", welcome_html).group(1),
                'title': re.search(r"margin-bottom:12px;'>([^<]+)</div>", welcome_html).group(1),
                'subtitle': re.search(r"margin-bottom:24px;'>([^<]+)</div>", welcome_html).group(1),
                'footer': re.search(r"padding-top:15px;'>\s*([^<]+?)\s*<span", welcome_html).group(1),
                'footerNote': re.search(r"opacity:0.7;'>([^<]+)</span>", welcome_html).group(1),
            }
            text_q = '&text=' + urllib.parse.quote(json.dumps(author_text))
            html_pair('welcome-cover', welcome_html, 'welcome', 'welcome', 1280, 720, '0', motion='no-preference', wait=8500, extra=text_q)

            # ---- 2. page vs the author's screenshots
            from PIL import Image, ImageChops, ImageDraw

            def page_diff(shot_path, port_png, masks, name, overlay=None, offsets=((1, 1),)):
                shot = Image.open(shot_path).convert('RGB')
                port_full = Image.open(port_png).convert('RGB')
                if overlay:
                    color, alpha = overlay
                    port_full = Image.blend(port_full, Image.new('RGB', port_full.size, color), alpha)
                w, h = shot.size
                best = None
                for ox, oy in offsets:
                    port = port_full.crop((ox, oy, ox + w, oy + h))
                    mask = Image.new('L', (w, h), 255)
                    draw = ImageDraw.Draw(mask)
                    for x0, y0, x1, y1 in masks:
                        draw.rectangle((x0 - ox, y0 - oy, x1 - ox, y1 - oy), fill=0)
                    diff = ImageChops.difference(shot, port).convert('L').point(lambda v: 255 if v > 40 else 0)
                    diff = ImageChops.multiply(diff, mask)
                    pct = round(100 * diff.histogram()[255] / sum(mask.histogram()[255:]), 2)
                    if best is None or pct < best[0]:
                        best = (pct, (ox, oy), port, diff, mask)
                pct, off, port, diff, mask = best
                # Heat map drawn on the adaptation (the author's screenshot is referenced, never re-published).
                heat = Image.blend(port, Image.new('RGB', (w, h), (255, 255, 255)), 0.6)
                heat.paste((220, 0, 80), mask=diff)
                heat.paste(Image.new('RGB', (w, h), (40, 40, 40)), mask=ImageChops.invert(mask).point(lambda v: 90 if v else 0))
                heat.save(OUT / f'{name}-diff.png')
                return pct, off, diff, mask

            page = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, reduced_motion='reduce')
            page.goto(f'{base}{harness}?state=temporalReplica', wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]')
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT / 'page-temporal-replica.png'))
            page.close()
            pct, off, diff, mask = page_diff(up / 'docs/screenshots/temporal-analysis.png', OUT / 'page-temporal-replica.png', ART_MASKS + [TUTORIAL_MASK], 'page-temporal',
                                             overlay=((0x00, 0x2F, 0x49), 0.47))
            regions = {}
            for key, (x, y, w, h) in {'header': (266, 17, 817, 63), 'livability': (256, 106, 464, 174), 'affordability': (761, 106, 464, 174), 'transit': (256, 308, 464, 174),
                                      'emissions': (761, 308, 464, 174), 'greenSpace': (256, 512, 464, 174), 'navigation': (19, 131, 178, 161)}.items():
                box = (x - off[0], y - off[1], x - off[0] + w, y - off[1] + h)
                d, mk = diff.crop(box), mask.crop(box)
                regions[key] = round(100 * d.histogram()[255] / max(1, sum(mk.histogram()[255:])), 2)
            report['page']['temporal'] = {'screenshot': 'docs/screenshots/temporal-analysis.png', 'overlay': '#002F49 @ 47 % opacity (Background Filter, 53 % transparency)',
                                          'masked_regions': ART_MASKS + [TUTORIAL_MASK], 'offset_px': off, 'threshold': 40, 'diff_pct': pct, 'regions_diff_pct': regions}
            print(f'temporal page vs author screenshot (masked, overlay composited) {pct:.2f} % — regions {regions}')
            if pct > 3.5:  # recorded 2.83 %
                fail.append(f'temporal page vs author screenshot: {pct} % > 3.5 %')

            page = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, reduced_motion='reduce')
            page.goto(f'{base}{harness}?state=welcome&art=0{text_q}', wait_until='networkidle')
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT / 'page-welcome-authortext.png'))
            page.close()
            pct, off, *_ = page_diff(up / 'docs/screenshots/home.png', OUT / 'page-welcome-authortext.png', WELCOME_MASKS, 'page-welcome',
                                     offsets=[(dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
            report['page']['welcome'] = {'screenshot': 'docs/screenshots/home.png', 'note': "author's copy injected at QA time, placeholder art off; image not kept as evidence",
                                         'masked_regions': WELCOME_MASKS, 'offset_px': off, 'threshold': 40, 'diff_pct': pct}
            print(f'welcome page vs home.png (masked) {pct:.2f} %')
            if pct > 2.0:  # recorded 1.42 %
                fail.append(f'welcome page vs home.png: {pct} % > 2 %')

            # ---- 3. behaviour
            page = browser.new_page(viewport={'width': 1440, 'height': 900})
            errors, foreign = [], []
            page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('request', lambda r: foreign.append(r.url) if not r.url.startswith(base) and not r.url.startswith('data:') else None)
            page.goto(f'{base}{harness}?state=welcome', wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]')
            cur = lambda: page.get_attribute('.cty', 'data-page')  # noqa: E731
            page.click(".cty-wc__btn[data-page='Performance']")
            check('Welcome button opens Performance', cur() == 'Performance')
            check('page change moves focus to the page title', page.evaluate("!!document.activeElement.closest(\"[data-visual='header']\")"))
            page.click(".cty-nav__item[data-page='Ranking']")
            check('page navigator switches page', cur() == 'Ranking' and page.get_attribute(".cty-nav__item[data-page='Ranking']", 'aria-current') == 'page')
            page.click(".cty-nav__item[data-page='Performance']")
            page.click("[data-visual='navButton'] button")
            check('10-Year Overview button (Performance) opens the hidden page', cur() == '10 Year Overview')
            page.click("[data-visual='back'] button")
            check('back button returns to Temporal Analysis', cur() == 'Temporal Analysis')
            page.click("[data-visual='navButton'] button")
            check('10-Year Overview button (Temporal) opens the hidden page', cur() == '10 Year Overview' and page.locator('.cty-ht__table tbody tr').count() == 10)
            page.click("[data-visual='back'] button")
            page.click("button[data-action='filter']")
            check('filter icon opens the filter pane with focus inside', page.locator(".cty-panel[data-panel='filter']").count() == 1
                  and page.evaluate("!!document.activeElement.closest('.cty-panel')"))
            for _ in range(8):
                page.keyboard.press('Tab')
            check('Tab stays inside the open pane', page.evaluate("!!document.activeElement.closest('.cty-panel')"))
            page.select_option("select[data-filter='city']", 'Ashvale')
            check('city slicer filters the page', 'Ashvale' in page.inner_text("[data-visual='header']") and 'Ashvale' in page.inner_text(".cty-panel"))
            page.select_option("select[data-filter='year']", '2020')
            check('year slicer filters the Temporal page (one year)', page.locator("[data-visual='tc-livability'] .cty-tc__dot").count() == 1)
            page.keyboard.press('Escape')
            check('Esc closes the pane and returns focus to the filter icon', page.locator('.cty-panel').count() == 0
                  and page.evaluate("document.activeElement.dataset.action") == 'filter')
            page.click("button[data-action='notifications']")
            check('bell opens the notification panel', page.locator(".cty-panel[data-panel='notifications'] .cnp").count() == 1)
            page.click(".cty-panel .cty-close")
            check('close button closes the panel', page.locator('.cty-panel').count() == 0)
            page.click("button[data-action='filter']")
            page.select_option("select[data-filter='year']", '')
            page.keyboard.press('Escape')
            tip = "() => getComputedStyle(document.querySelector('.cty-ov__tip')).opacity"
            page.hover("[data-visual='insight'] .cty-disclose")
            page.wait_for_timeout(700)
            check('Overall card hover reveals the Quick Guide', page.evaluate(tip) == '1')
            page.mouse.move(5, 5)
            page.focus("[data-visual='insight'] .cty-disclose")
            page.keyboard.press('Shift+Tab')
            page.keyboard.press('Tab')
            page.wait_for_timeout(700)
            check('keyboard focus reveals the Quick Guide', page.evaluate(tip) == '1')
            page.keyboard.press('Escape')
            page.wait_for_timeout(700)
            check('Esc hides the Quick Guide', page.evaluate(tip) == '0')
            page.click(".cty-nav__item[data-page='Executive Summary']")
            page.click(".cty-tile[data-order='1']")
            check('Executive Summary tiles work inside the report', 'Housing Affordability' in page.inner_text("[data-visual='header']"))
            page.click(".cty-toggle__btn[data-view='Ranking']")
            check('Executive Summary view toggle works inside the report', page.locator('.cty-table tbody tr').count() == 12)
            page.click("button[data-action='notifications']")
            check('Executive Summary bell opens Notifications Panel - Complete', page.locator(".cty-panel[data-panel='notifications'] .cnp-h").inner_text() == 'Notifications')
            page.keyboard.press('Escape')
            for pg_name in ('Performance', 'Ranking', '10 Year Overview'):
                page.evaluate(f"window.__handle.update({{ page: '{pg_name}' }})")
                page.wait_for_timeout(200)
            check('no console errors', not errors, '; '.join(errors[:3]))
            check('no non-local requests', not foreign, '; '.join(foreign[:3]))
            page.close()

            touch = browser.new_context(viewport={'width': 1280, 'height': 800}, has_touch=True).new_page()
            touch.goto(f'{base}{harness}?state=temporal', wait_until='networkidle')
            touch.tap("[data-visual='insight'] .cty-disclose")
            touch.wait_for_timeout(700)
            check('tap toggles the Overall card guide', touch.get_attribute("[data-visual='insight'] .cty-disclose", 'data-open') == 'true')
            # A touch screen leaves :hover and the focus on the tapped tile: the second tap must still close what the first opened.
            guide = """() => Number(getComputedStyle(document.querySelector("[data-visual='insight'] .cty-disclose .cty-ov__tip")).opacity) > 0.5"""
            seen = [touch.evaluate(guide)]
            for _ in range(2):
                touch.tap("[data-visual='insight'] .cty-disclose")
                touch.wait_for_timeout(900)
                seen.append(touch.evaluate(guide))
            check('taps 1, 2, 3 on the Overall card open, close and open its guide', seen == [True, False, True], str(seen))
            touch.goto(f'{base}{harness}?state=executive', wait_until='networkidle')
            card_tip = """() => { const card = document.querySelector("[data-visual='weakest'] .cty-card"); const c = card.getBoundingClientRect(); const t = card.querySelector('.cty-flip__tip').getBoundingClientRect(); return t.top <= c.top + c.height / 2 && t.bottom >= c.top + c.height / 2; }"""
            seen = []
            for _ in range(3):
                touch.tap("[data-visual='weakest'] .cty-card")
                touch.wait_for_timeout(700)
                seen.append(touch.evaluate(card_tip))
            check('Executive Summary in the report: taps 1, 2, 3 on a card open, close and open its explanation', seen == [True, False, True], str(seen))
            touch.close()

            rm = browser.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce')
            rm.goto(f'{base}{harness}?state=welcome&animate=1', wait_until='networkidle')
            check('reduced motion: cover animations off', rm.evaluate("getComputedStyle(document.querySelector('.cty-wc__text')).animationName") == 'none')
            rm.evaluate("window.__handle.update({ page: 'Temporal Analysis' })")
            check('reduced motion: no SMIL in the Overall card', rm.locator('.cty-ov animate').count() == 0)
            rm.close()

            for state in PAGES + ['filterOpen', 'notificationsOpen']:
                shots = {}
                for side, q in (('plain', ''), ('hostile', '&hostile=1')):
                    pg = browser.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce')
                    pg.goto(f'{base}{harness}?state={state}{q}', wait_until='networkidle')
                    pg.wait_for_timeout(400)
                    shots[side] = OUT / f'page-{state}-{side}.png'
                    pg.screenshot(path=str(shots[side]))
                    pg.close()
                pct, blocks = compare(shots['plain'], shots['hostile'], OUT / f'diff-hostile-{state}.png')
                check(f'hostile host CSS leaves {state} unchanged', pct < 0.5 and not blocks, f'{pct} %, {blocks} blocks')

            for state in PAGES + ['filterOpen', 'notificationsOpen']:
                for width in (1440, 1024, 768, 390, 320):
                    for motion in ('no-preference', 'reduce'):
                        pg = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion=motion)
                        errs = []
                        pg.on('pageerror', lambda e: errs.append(str(e)))
                        pg.goto(f'{base}{DIR}/report-demo.html?state={state}', wait_until='networkidle')
                        pg.wait_for_selector('body[data-ready="1"]')
                        pg.wait_for_timeout(500)
                        res = pg.evaluate("""() => {
                            const root = document.querySelector('.cty');
                            const over = document.scrollingElement.scrollWidth - innerWidth;
                            const right = root.getBoundingClientRect().right + 1;
                            const clipped = [...document.querySelectorAll('.cty-v')].filter((v) => getComputedStyle(v).display !== 'none' && v.getBoundingClientRect().width > 0 && v.getBoundingClientRect().right > right).length;
                            return { over, clipped, layout: root.dataset.layout };
                        }""")
                        ok = res['over'] <= 0 and res['clipped'] == 0 and not errs
                        report['viewports'].append({'state': state, 'width': width, 'motion': motion, **res, 'errors': errs, 'pass': ok})
                        if not ok:
                            fail.append(f'demo {state} {width} {motion}: {res} {errs}')
                        if motion == 'no-preference' and width in (1440, 390):
                            pg.screenshot(path=str(OUT / f'demo-{state}-{width}.png'), full_page=True)
                        pg.close()
            print(f"viewports: {sum(v['pass'] for v in report['viewports'])}/{len(report['viewports'])} pass")

            pg = browser.new_page(viewport={'width': 1280, 'height': 720}, forced_colors='active')
            pg.goto(f'{base}{harness}?state=temporal', wait_until='networkidle')
            pg.wait_for_timeout(300)
            pg.screenshot(path=str(OUT / 'page-forced-colors.png'))
            pg.close()
            browser.close()
    finally:
        server.shutdown()

    (OUT / 'report.json').write_text(json.dumps(report, indent=2, default=str) + '\n', encoding='utf-8')
    if args.evidence:
        from PIL import Image
        if EVIDENCE.exists():
            shutil.rmtree(EVIDENCE)
        EVIDENCE.mkdir(parents=True)
        keep = ['page-temporal-replica.png', 'page-temporal-diff.png', 'page-forced-colors.png',
                'page-performance-plain.png', 'page-ranking-plain.png', 'page-overview-plain.png', 'page-welcome-plain.png', 'page-filterOpen-plain.png', 'page-notificationsOpen-plain.png',
                'demo-temporal-390.png', 'demo-overview-390.png', 'demo-welcome-390.png',
                'upstream-overall-temporalReplica.png', 'adaptation-overall-temporalReplica.png', 'upstream-filterPanel-performance.png', 'adaptation-filterPanel-performance.png']
        for name in keep:
            Image.open(OUT / name).convert('RGB').quantize(colors=256).save(EVIDENCE / name, optimize=True)
        shutil.copy(OUT / 'report.json', EVIDENCE / 'report.json')
    print(f'{len(fail)} failure(s)')
    for f in fail[:40]:
        print('  -', f)
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
