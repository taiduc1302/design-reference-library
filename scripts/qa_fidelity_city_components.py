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


def strip_trailing_comments(text: str) -> str:
    """Remove '// ...' comments that follow code on a line and /* ... */ blocks (outside DAX string literals)."""
    out, quote, i = [], False, 0
    while i < len(text):
        ch = text[i]
        if ch == '"':
            quote = not quote
        elif not quote and text.startswith('/*', i):
            i = text.index('*/', i) + 2
            continue
        elif not quote and text.startswith('//', i):
            j = text.find('\n', i)
            i = len(text) if j < 0 else j
            continue
        out.append(ch)
        i += 1
    return ''.join(out)


class CityDax(DaxStrings):
    """DaxStrings for measures whose VARs contain nested VAR ... RETURN blocks (ADDCOLUMNS
    expressions): the measure's own RETURN is the last one that starts a line at column 0."""

    def __init__(self, source: str, values: dict):
        source = '\n'.join(line for line in source.splitlines() if not line.strip().startswith(('//', '--')))
        source = strip_trailing_comments(source)
        last = None
        for last in re.finditer(r'^RETURN\b', source, flags=re.MULTILINE):
            pass
        if last is None:
            super().__init__(source, values)
            return
        body, ret = source[:last.start()], source[last.end():]
        pieces = re.split(r'(?:^|\s)VAR\s+(\w+)\s*=\s*', body)
        self.defs = {pieces[i]: pieces[i + 1].strip() for i in range(1, len(pieces), 2)}
        self.ret = ret.strip()
        self.values = values
        self.cache = {}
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

def img_body(uri: str, w: int, h: int):
    assert '"' not in uri
    return f'<img src="{uri}" width="{w}" height="{h}" style="display:block" alt="">'


def pill_values(m: dict):
    """Page-4 YoY Pill: the three VARs SVGOutput reads."""
    return {'_BgColor': m['_BgColor'], '_TextColor': m['_TextColor'], 'FormattedValue': m['FormattedValue']}


def pill_reconstruct(dax: str, m: dict, inp: dict, size=(76, 22)):
    uri = CityDax(dax, pill_values(m)).render()
    # Substitution (explicit): the measure writes '#' raw inside a data URI, which a browser reads as the
    # fragment start (the image would not load, see pill_raw_check); '#' -> '%23' as the sparkline measure does.
    return img_body(uri.replace('#', '%23'), *size)


PILL_DAX = {'livability': 'Livability', 'affordability': 'Affordability', 'transit': 'Transit', 'emissions': 'Emissions', 'greenSpace': 'Green-Space'}


def spark_values(m: dict):
    """Page-4 Overall Trend Sparkline: every VAR SVGImageURL reads, by exact expression text."""
    if not m['visible']:
        return {'NOT(ISBLANK(CurrentCity)) && CurrentYear >= 2015': False, 'BLANK()': ''}
    return {'NOT(ISBLANK(CurrentCity)) && CurrentYear >= 2015': True, 'BLANK()': '', 'CurrentYear > 2015': m['showBullets'],
            'GradID': m['GradID'], 'Points': m['Points'], 'LastX': str(m['LastX']),
            'LowX': str(m['LowX']), 'LowY': str(m['LowY']), 'PeakX': str(m['PeakX']), 'PeakY': str(m['PeakY'])}


def spark_reconstruct(dax: str, m: dict, inp: dict, size=(76, 22)):
    uri = CityDax(dax, spark_values(m)).render()
    return img_body(uri, *size) if uri else ''


def intrinsic_check(key, reconstruct, states, size):
    """Compare upstream and adaptation SVGs at their intrinsic canvas size as well (no table scaling)."""
    def run(browser, base, up, report):
        spec = SPECS[key]
        out = OUT / key
        for set_name, i in states:
            got = browser.new_page()
            got.goto(f'{base}/.qa-output/vf-04-city/{key}/harness.html?c={key}&set=__none__&i=0')
            entry = got.evaluate(f"""async () => {{ const f = await import('{spec['fixtures']}'); const m = await import('{spec['module']}');
                const v = '{set_name}'.split('.').reduce((o, k) => o[k], f); const inp = Array.isArray(v) ? v[{i}] : v;
                return {{ input: inp, model: m['{spec['model']}'](inp), uri: m['{spec['uri']}'](inp) }}; }}""")
            got.close()
            dax_text = (up / spec['dax'](entry['input'])).read_text(encoding='utf-8')
            name = f"{set_name.split('.')[-1]}-{i}-intrinsic"
            (out / f'upstream-{name}.html').write_text(UPSTREAM_PAGE.format(body=reconstruct(dax_text, entry['model'], entry['input'], size)), encoding='utf-8')
            (out / f'adaptation-{name}.html').write_text(UPSTREAM_PAGE.format(body=img_body(entry['uri'].replace('"', '%22'), *size)), encoding='utf-8')
            shots = {}
            for side in ('upstream', 'adaptation'):
                page = browser.new_page(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=4)
                page.goto(f'{base}/.qa-output/vf-04-city/{key}/{side}-{name}.html', wait_until='networkidle')
                page.wait_for_timeout(spec.get('settle', 300))
                shots[side] = out / f'{side}-{name}.png'
                page.screenshot(path=str(shots[side]))
                page.close()
            stats = compare(shots['upstream'], shots['adaptation'], out / f'compare-{name}.png')
            report['components'][-1]['pairs'].append({'state': name, 'limit': 0.01, **stats})
            if stats['changed_pixel_ratio'] > 0.01:
                report['failures'].append(f'{key}/{name}: {stats["changed_pixel_ratio"]:.2%} of pixels differ')
            print(f'{key:16s} {name:34s} changed={stats["changed_pixel_ratio"]:.4f} mean={stats["mean_abs_diff"]}')
    return run


def pill_raw_check(browser, base, up, report):
    """Observation N2: does the measure's raw (unencoded '#') data URI load in Chromium?"""
    dax = (up / 'dax/10-temporal-analysis/Page-4---Livability-YoY-Pill.dax').read_text(encoding='utf-8')
    raw = CityDax(dax, {'_BgColor': '#E3F2FD', '_TextColor': '#1565C0', 'FormattedValue': '+1.5'}).render()
    page = browser.new_page()
    page.set_content(f'<img id="r" src="{raw}"><img id="e" src="{raw.replace("#", "%23")}">')
    page.wait_for_timeout(300)
    loaded = page.evaluate("[document.querySelector('#r').naturalWidth, document.querySelector('#e').naturalWidth]")
    page.close()
    report['observations'].append({'component': 'yoy-pill', 'check': 'raw measure data URI with unencoded #',
                                   'raw_natural_width': loaded[0], 'encoded_natural_width': loaded[1]})
    print(f'yoy-pill         raw data URI natural width={loaded[0]} (encoded: {loaded[1]})')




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
    'yoy-pill': {
        'module': f'{FIX}/city-yoy-pill/city-yoy-pill.mjs', 'fixtures': f'{FIX}/city-yoy-pill/fixtures.mjs',
        'css': [f'{FIX}/city-yoy-pill/city-yoy-pill.css'], 'mount': 'mountYoyPill', 'model': 'computeYoyPillModel', 'uri': 'renderYoyPill',
        'pick': 'list', 'size': (76, 22), 'dpr': 4, 'demo': f'{FIX}/city-yoy-pill/demo.html',
        'dax': lambda inp: f"dax/10-temporal-analysis/Page-4---{PILL_DAX[inp['dimension']]}-YoY-Pill.dax",
        'reconstruct': pill_reconstruct,
        'states': [(f'PILL_STATES.{k}', 0, None) for k in ('first', 'good', 'bad', 'neutral', 'emissionsGood', 'emissionsBad', 'negativeZero', 'allYears', 'allYearsEmissions', 'wide')]
                  + [(f'PILL_ROWS.{d}', i, None) for d in ('affordability', 'transit', 'greenSpace') for i in (1, 5)] + [('PILL_STATES.good', 0, 'hostile')],
        'demo_box': '.demo-card', 'demo_inner': 'img, td, th',
        'evidence': ['good-0', 'bad-0', 'neutral-0', 'first-0', 'emissionsGood-0', 'wide-0', 'good-0-intrinsic', 'emissionsBad-0-intrinsic'],
    },
    'trend-sparkline': {
        'module': f'{FIX}/city-trend-sparkline/city-trend-sparkline.mjs', 'fixtures': f'{FIX}/city-trend-sparkline/fixtures.mjs',
        'css': [f'{FIX}/city-trend-sparkline/city-trend-sparkline.css'], 'mount': 'mountSparkline', 'model': 'computeSparklineModel', 'uri': 'renderSparkline',
        'pick': 'list', 'size': (76, 22), 'dpr': 4, 'settle': 2500, 'demo': f'{FIX}/city-trend-sparkline/demo.html',
        'dax': lambda inp: 'dax/06-html-visuals/Page-4---Overall-Trend-Sparkline.dax',
        'reconstruct': spark_reconstruct,
        'states': [(f'SPARK_STATES.{k}', 0, None) for k in ('full', 'first', 'third', 'declining', 'spacedName', 'flat', 'noCity')]
                  + [('SPARK_ROWS', i, None) for i in (1, 4, 6)] + [('SPARK_STATES.full', 0, 'hostile')],
        'demo_box': '.demo-card', 'demo_inner': 'img, td, th',
        'reduce_check': "[...document.querySelectorAll('img.cts')].every((i) => !decodeURIComponent(i.src).includes('<animate'))",
        'evidence': ['full-0', 'declining-0', 'third-0', 'first-0', 'full-0-intrinsic', 'declining-0-intrinsic'],
    },
}
SPECS['yoy-pill']['extra'] = [intrinsic_check('yoy-pill', pill_reconstruct, [('PILL_STATES.good', 0), ('PILL_STATES.emissionsBad', 0), ('PILL_STATES.first', 0), ('PILL_STATES.wide', 0)], (90, 28)), pill_raw_check]
SPECS['trend-sparkline']['extra'] = [intrinsic_check('trend-sparkline', spark_reconstruct, [('SPARK_STATES.full', 0), ('SPARK_STATES.declining', 0), ('SPARK_STATES.first', 0)], (84, 28))]


def insights_values(m: dict):
    """Page 4 - 10-Year Insights Panel: every VAR / condition the RETURN reads, by exact expression text."""
    v = m['vars']
    f = v['fmt']
    return {
        'TotalAlerts = 0': v['TotalAlerts'] == 0, 'TotalAlerts > 1': v['TotalAlerts'] > 1, 'TotalAlerts': str(v['TotalAlerts']),
        'CurrentCity': v['CurrentCity'], 'StartYear': str(v['StartYear']), 'EndYear': str(v['EndYear']),
        'HasAlert1': v['HasAlert1'], 'HasAlert2': v['HasAlert2'], 'HasAlert3': v['HasAlert3'],
        'AlertColor': v['AlertColor'], 'AlertLabel': v['AlertLabel'], 'IsGoodChange': v['IsGoodChange'],
        'BiggestTransformer': v['BiggestTransformer'],
        'BiggestTransformer = "Housing" || BiggestTransformer = "Emissions"': v['BiggestTransformer'] in ('Housing', 'Emissions'),
        'BiggestTransformerValue < 0': v['BiggestTransformerValue'] < 0, 'BiggestTransformerValue >= 0': v['BiggestTransformerValue'] >= 0,
        'FORMAT(ABS(BiggestTransformerValue), "0.0")': f['moverAbs'],
        'BaselineChange >= 0': v['BaselineChange'] >= 0, 'FORMAT(ABS(BaselineChange), "0.0")': f['baselineAbs'],
        'MostVolatile': v['MostVolatile'], 'FORMAT(MaxRange, "0.0")': f['maxRange'], 'FORMAT(BaselineChange, "+0.0;-0.0")': f['baselineSigned'],
    }


def complete_values(m: dict):
    """Notifications Panel - Complete."""
    v = m['vars']
    f = v['fmt']
    a = lambda k: v[k]['city'] if v[k] else ''
    return {
        'TotalAlerts = 0': v['TotalAlerts'] == 0, 'TotalAlerts > 1': v['TotalAlerts'] > 1, 'TotalAlerts': str(v['TotalAlerts']),
        'CurrentYear': str(v['CurrentYear']),
        'HasAlert1': bool(v['Alert1']), 'HasAlert2': bool(v['Alert2']), 'HasAlert3': bool(v['Alert3']),
        'Alert1City': a('Alert1'), 'Alert2City': a('Alert2'), 'Alert3City': a('Alert3'),
        'FORMAT(Alert1Value, "0.0")': f['a1Value'], 'FORMAT(Alert1Current, "0.0")': f['a1Current'],
        'FORMAT(Alert2Value, "0.0")': f['a2Value'], 'FORMAT(Alert3Current, "0.0")': f['a3Current'],
    }


def page2_values(m: dict):
    """Page 2 - Notifications Panel."""
    v = m['vars']
    f = v['fmt']
    return {
        'TotalAlerts = 0': v['TotalAlerts'] == 0, 'TotalAlerts > 1': v['TotalAlerts'] > 1, 'TotalAlerts': str(v['TotalAlerts']),
        'CurrentCity': v['CurrentCity'], 'CurrentYear': str(v['CurrentYear']), 'PrevYear': str(v['PrevYear']),
        'HasAlert1': v['HasAlert1'], 'HasAlert2': v['HasAlert2'], 'HasAlert3': v['HasAlert3'],
        'AlertColor': v['AlertColor'], 'AlertLabel': v['AlertLabel'], 'AlertVerb': v['AlertVerb'], 'IsGoodChange': v['IsGoodChange'],
        'BiggestMover': v['BiggestMover'],
        'BiggestMover = "Housing" || BiggestMover = "Emissions"': v['BiggestMover'] in ('Housing', 'Emissions'),
        'BiggestMoverValue < 0': v['BiggestMoverValue'] < 0, 'BiggestMoverValue >= 0': v['BiggestMoverValue'] >= 0,
        'FORMAT(ABS(BiggestMoverValue), "0.0")': f['moverAbs'],
        'BaselineChange >= 0': v['BaselineChange'] >= 0, 'FORMAT(ABS(BaselineChange), "0.0")': f['baselineAbs'], 'FORMAT(BaselineScore, "0.0")': f['baselineScore'],
        'StrongestDimension': v['StrongestDimension'], 'FORMAT(MaxScore, "0.0")': f['maxScore'],
        'WeakestDimension': v['WeakestDimension'], 'FORMAT(MinScore, "0.0")': f['minScore'],
    }


def panel_spec(mount, model, dax, values, sets, demo=False):
    spec = {
        'module': f'{FIX}/city-notifications-panel/city-notifications-panel.mjs', 'fixtures': f'{FIX}/city-notifications-panel/fixtures.mjs',
        'css': [f'{FIX}/city-notifications-panel/city-notifications-panel.css'], 'mount': mount, 'model': model, 'pick': 'list',
        'size': (280, 720), 'settle': 1800, 'dax': lambda inp: dax, 'values': values,
        'states': [(s, 0, None) for s in sets] + [(sets[0], 0, 'hostile')],
        'demo_box': '.cnp-panel', 'demo_inner': '.cnp-card, .cnp-h, .cnp-sub > *, .cnp-title, .cnp-text',
        'evidence': [f"{s.split('.')[-1]}-0" for s in sets[:2]] + [f"{sets[0].split('.')[-1]}-0-hostile"],
    }
    if demo:
        spec['demo'] = f'{FIX}/city-notifications-panel/demo.html'
    return spec


SPECS['insights-panel'] = panel_spec('mountInsightsPanel', 'computeInsightsPanelModel', 'dax/04-html-panels/Page-4---10-Year-Insights-Panel.dax', insights_values,
                                     ['INSIGHTS_STATES.base', 'INSIGHTS_STATES.three', 'INSIGHTS_STATES.allCities', 'INSIGHTS_STATES.longName'], demo=True)
SPECS['notifications-complete'] = panel_spec('mountNotificationsComplete', 'computeNotificationsModel', 'dax/04-html-panels/Notifications-Panel---Complete.dax', complete_values,
                                             ['COMPLETE_STATES.base', 'COMPLETE_STATES.oneAlert', 'COMPLETE_STATES.longNames'])
SPECS['notifications-page2'] = panel_spec('mountPage2Notifications', 'computePage2NotificationsModel', 'dax/04-html-panels/Page-2---Notifications-Panel.dax', page2_values,
                                          ['PAGE2_STATES.base', 'PAGE2_STATES.declining', 'PAGE2_STATES.allCities'])


def js_number(x: float) -> str:
    """JavaScript String(number) for the magnitudes used here (shortest round trip; integers without '.0')."""
    return str(int(x)) if float(x).is_integer() else repr(float(x))


class ArithmeticDax(CityDax):
    """CityDax plus +, -, *, / over numeric VAR values (the radar concatenates (DataX + 14) etc.).
    The VAR values themselves come from the adaptation model, so cos/sin are not recomputed here."""

    def __init__(self, source: str, values: dict, numbers: dict):
        super().__init__(source, values)
        self.numbers = numbers

    def eval(self, expr: str):
        text = expr.strip()
        if text in self.values or text in self.numbers:
            return self.values[text] if text in self.values else js_number(self.numbers[text])
        if re.fullmatch(r'[\w\s.+\-*/()]+', text) and not text.startswith('"') and re.search(r'[+\-*/]', text):
            import ast
            tree = ast.parse(text, mode='eval')
            allowed = (ast.Expression, ast.BinOp, ast.Name, ast.Constant, ast.Load, ast.Add, ast.Sub, ast.Mult, ast.Div, ast.UnaryOp, ast.USub)
            assert all(isinstance(node, allowed) for node in ast.walk(tree)), text
            return js_number(eval(compile(tree, '<dax>', 'eval'), {'__builtins__': {}}, dict(self.numbers)))
        return super().eval(expr)


RADAR_VAR = {'transit': 'Transit', 'livability': 'Livability', 'greenSpace': 'Green', 'affordability': 'Housing', 'emissions': 'Emissions'}


def radar_reconstruct(dax: str, m: dict, inp: dict):
    numbers = {'CenterX': m['CenterX'], 'CenterY': m['CenterY'], 'MaxRadius': m['MaxRadius']}
    values = {}
    for a in m['axes']:
        v = RADAR_VAR[a['key']]
        numbers.update({f'Outer{v}X': a['outerX'], f'Outer{v}Y': a['outerY'], f'Data{v}X': a['dataX'], f'Data{v}Y': a['dataY'],
                        f'Label{v}X': a['labelX'], f'Label{v}Y': a['labelY']})
        values[f'FORMAT({v}Score, "0")'] = a['valueText'][:-1]
    html = ArithmeticDax(dax, values, numbers).render()
    return html


SPECS['radar'] = {
    'module': f'{FIX}/city-radar/city-radar.mjs', 'fixtures': f'{FIX}/city-radar/fixtures.mjs',
    'css': [f'{FIX}/city-radar/city-radar.css'], 'mount': 'mountRadar', 'model': 'computeRadarModel', 'pick': 'list',
    'size': (515, 508), 'settle': 1800, 'demo': f'{FIX}/city-radar/demo.html',
    'dax': lambda inp: 'dax/06-html-visuals/Page-2---City-Performance-Radar-Elegant-HTML.dax',
    'reconstruct': radar_reconstruct,
    'states': [('BASE_RADAR', 0, None)] + [(f'RADAR_STATES.{k}', 0, None) for k in ('marrowdale', 'full', 'low', 'overflow')] + [('BASE_RADAR', 0, 'hostile')],
    'demo_box': '.crd', 'demo_inner': '.crd-svg',
    'reduce_check': "[...document.querySelectorAll('.crd-svg')].every((s) => !s.querySelector('animate'))",
    'evidence': ['BASE_RADAR-0', 'marrowdale-0', 'full-0', 'low-0', 'overflow-0', 'BASE_RADAR-0-hostile'],
}


def insight_values(m: dict):
    """Page 2 - Insight - Performance Analysis."""
    return {'SelectedCityName': m['SelectedCityName'], 'OverallCategory': m['OverallCategory'],
            'StrongestDimension': m['StrongestDimension'], 'FORMAT(MaxScore, "0.0")': m['maxText'],
            'WeakestDimension': m['WeakestDimension'], 'FORMAT(MinScore, "0.0")': m['minText'],
            'IsBalanced': m['IsBalanced'], 'DimensionsAboveAvg': str(m['DimensionsAboveAvg'])}


SPECS['performance-insight'] = {
    'module': f'{FIX}/city-performance-insight/city-performance-insight.mjs', 'fixtures': f'{FIX}/city-performance-insight/fixtures.mjs',
    'css': [f'{FIX}/city-performance-insight/city-performance-insight.css'], 'mount': 'mountPerformanceInsight', 'model': 'computePerformanceInsightModel', 'pick': 'list',
    'size': (471, 210), 'demo': f'{FIX}/city-performance-insight/demo.html',
    'dax': lambda inp: 'dax/14-helpers/Page-2---Insight---Performance-Analysis.dax', 'values': insight_values,
    'states': [('BASE_INSIGHT', 0, None)] + [(f'INSIGHT_STATES.{k}', 0, None) for k in ('strong', 'uneven', 'marrowdale', 'noCity', 'longName')] + [('BASE_INSIGHT', 0, 'hostile')],
    'demo_box': '.cpi', 'demo_inner': '.cpi-head, .cpi-text',
    'evidence': ['BASE_INSIGHT-0', 'uneven-0', 'longName-0', 'BASE_INSIGHT-0-hostile'],
}


CARD_DAX = {'livability': 'Livability', 'affordability': 'Housing-Affordability', 'transit': 'Transit-Score', 'emissions': 'Emissions', 'greenSpace': 'Green-Space', 'overall': 'Overall-Baseline'}
CARD_SUFFIX = {'livability': 'livability', 'affordability': 'housing', 'transit': 'transit', 'emissions': 'emissions', 'greenSpace': 'green', 'overall': 'baseline'}


def card_reconstruct(dax: str, m: dict, inp: dict):
    # Page 2 - Card - * HTML. The measure builds SVGSparkline as SUBSTITUTE(SUBSTITUTE(SVG_Raw, "#", "%23"), "'", <one double quote>);
    # the same two substitutions are applied here to the evaluated SVG_Raw.
    value = m['valueText'].rstrip('%')
    values = {f'FORMAT([{k}], "0.0")': value for k in ('Avg Livability Score', 'Avg Housing Affordability', 'Avg Transit Score', 'Avg Emissions', 'Avg Green Space')}
    values['FORMAT(BaselineScore, "0.0")'] = value
    values.update({'GradID': m['GradID'], 'Points': m['Points'], 'LastX': str(m['LastX']), 'MidX': str(m['MidX']), 'HasYearFilter': m['HasYearFilter']})
    if m['dot']:
        values.update({'SelectedX': str(m['dot']['SelectedX']), 'SelectedY': str(m['dot']['SelectedY']), 'BulletColor': m['dot']['BulletColor']})
    ev = CityDax(dax, values)
    raw = ev.eval('SVG_Raw')
    ev.values['SVGSparkline'] = 'data:image/svg+xml;utf8,' + raw.replace('#', '%23').replace("'", '"')
    return ev.render()


SPECS['dimension-card'] = {
    'module': f'{FIX}/city-dimension-card/city-dimension-card.mjs', 'fixtures': f'{FIX}/city-dimension-card/fixtures.mjs',
    'css': [f'{FIX}/city-dimension-card/city-dimension-card.css'], 'mount': 'mountDimensionCard', 'model': 'computeDimensionCardModel', 'pick': 'list',
    'size': (222, 191), 'settle': 2000, 'demo': f'{FIX}/city-dimension-card/demo.html',
    'dax': lambda inp: f"dax/05-html-cards/Page-2---Card---{CARD_DAX[inp['dimension']]}-HTML.dax",
    'reconstruct': card_reconstruct,
    'states': [('BASE_CARDS', i, None) for i in range(6)] + [('CARD_STATES.declining', i, None) for i in range(6)] + [
        ('CARD_STATES.midYear', 0, None), ('CARD_STATES.midYear', 1, None), ('CARD_STATES.noYear', 0, None), ('CARD_STATES.firstYear', 0, None),
        ('CARD_STATES.spacedName', 0, None), ('BASE_CARDS', 1, 'hover'), ('BASE_CARDS', 0, 'hover'), ('BASE_CARDS', 4, 'focus'),
        ('BASE_CARDS', 1, 'hostile'), ('BASE_CARDS', 5, 'hostile-hover')],
    'hover': ('.cdc', lambda inp: f".card-container-{CARD_SUFFIX[inp['dimension']]}"),
    'focus_check': ("document.querySelector('.cdc')", "getComputedStyle(document.activeElement.querySelector('.cdc-tip')).transform !== 'none'"),
    'demo_box': '.cdc', 'demo_inner': '.cdc-content *, .cdc-tip *',
    'reduce_check': "[...document.querySelectorAll('img.cdc-img')].every((i) => !decodeURIComponent(i.src).includes('<animate'))",
    'evidence': ['base-0', 'base-1', 'base-5', 'declining-4', 'noYear-0', 'base-1-hover', 'base-4-focus', 'base-5-hostile-hover'],
}


RANK_DAX = {'livability': 'Livability', 'affordability': 'Housing', 'transit': 'Transit', 'emissions': 'Emissions', 'greenSpace': 'Green-Space'}
RANK_SUFFIX = {'livability': 'livab', 'affordability': 'housing', 'transit': 'transit', 'emissions': 'emissions', 'greenSpace': 'green'}
RANK_MEASURES = {'livability': ('YoY - Livability', 'Avg Livability Score'), 'affordability': ('YoY - Housing', 'Avg Housing Affordability'),
                 'transit': ('YoY - Transit', 'Avg Transit Score'), 'emissions': ('YoY - Emissions', 'Avg Emissions'), 'greenSpace': ('YoY - Green Space', 'Avg Green Space')}


def rank_reconstruct(dax: str, m: dict, inp: dict):
    """Card Rank - * HTML. Two explicit substitutions after evaluation: the inline <script> (a count-up of the rank
    number, reviewed in city-rank-card.mjs) is removed so no upstream code runs, and its end state is applied
    (the number span shows data-target instead of the initial 0)."""
    yoy, avg = RANK_MEASURES[m['dimension']]
    change = m['RankChange']
    values = {
        'FORMAT(CurrentRank, "0")': m['rankText'], 'NOT(ISBLANK(PreviousYearRank))': m['PreviousYearRank'] is not None,
        'FORMAT(PreviousYearRank, "0")': m['lastText'].lstrip('#'),
        'RankChange > 0': change is not None and change > 0, 'RankChange < 0': change is not None and change < 0,
        'NOT(ISBLANK(RankChange))': change is not None,
        'FORMAT(RankChange, "0")': m['changeText'].lstrip('↑'), 'FORMAT(ABS(RankChange), "0")': m['changeText'].lstrip('↓'),
        f'NOT(ISBLANK([{yoy}])) && [{avg}] <> 0': m['yoyText'] is not None,
        f'FORMAT([{yoy}] / [{avg}], "+0.0%;-0.0%;0%")': m['yoyText'] or '',
    }
    html = CityDax(dax, values).render()
    html, n = re.subn(r'<script>.*?</script>', '', html, flags=re.S)
    assert n == 1, 'expected one inline script in the rank card measure'
    html, n = re.subn(r"(data-target='([^']*)'>)0(</span>)", lambda mt: mt.group(1) + mt.group(2) + mt.group(3), html)
    assert n == 1
    return html


SPECS['rank-card'] = {
    'module': f'{FIX}/city-rank-card/city-rank-card.mjs', 'fixtures': f'{FIX}/city-rank-card/fixtures.mjs',
    'css': [f'{FIX}/city-rank-card/city-rank-card.css'], 'mount': 'mountRankCard', 'model': 'computeRankCardModel', 'pick': 'list',
    'size': (180, 184), 'settle': 1800, 'demo': f'{FIX}/city-rank-card/demo.html',
    'dax': lambda inp: f"dax/05-html-cards/Card-Rank---{RANK_DAX[inp['dimension']]}-HTML.dax",
    'reconstruct': rank_reconstruct,
    'states': [('BASE_RANK_CARDS', i, None) for i in range(5)] + [('RANK_STATES.marrowdale', i, None) for i in range(5)] + [
        ('RANK_STATES.noPrevious', 0, None), ('RANK_STATES.tie', 0, None), ('RANK_STATES.manyCities', 0, None),
        ('BASE_RANK_CARDS', 0, 'hover'), ('BASE_RANK_CARDS', 3, 'focus'), ('BASE_RANK_CARDS', 0, 'hostile'), ('RANK_STATES.tie', 0, 'hostile-hover')],
    'hover': ('.crk', lambda inp: f".card-container-rank-{RANK_SUFFIX[inp['dimension']]}"),
    'focus_check': ("document.querySelector('.crk')", "getComputedStyle(document.activeElement.querySelector('.crk-tip')).transform !== 'none'"),
    'demo_box': '.crk', 'demo_inner': '.crk-content *, .crk-tip *',
    'evidence': ['base-0', 'base-1', 'marrowdale-2', 'noPrevious-0', 'tie-0', 'manyCities-0', 'base-0-hover', 'base-3-focus', 'tie-0-hostile-hover'],
}


# ------------------------------------------------------------------ runner
def state_name(set_name: str, i, mode):
    short = set_name.split('.')[-1].replace('BASE_PEAK_CARDS', 'base').replace('BASE_CARDS', 'base').replace('BASE_RANK_CARDS', 'base')
    return f"{short}-{i}" + (f'-{mode}' if mode else '')


def hover_without_scroll(page, selector: str, viewport_h: int):
    """Move the mouse over the visible part of the element. page.hover() would scroll an element that is taller
    than the viewport (the source cards are content-box: 100 % height plus padding), which the report never does."""
    box = page.locator(selector).first.bounding_box()
    top = max(box['y'], 0)
    page.mouse.move(box['x'] + box['width'] / 2, top + (min(box['y'] + box['height'], viewport_h) - top) / 2)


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
        body = spec.get('reconstruct', lambda d, m, inp: CityDax(d, spec['values'](m)).render())(dax_text, entry['model'], entry['input'])
        assert 'https://' not in body.replace('http://www.w3.org', ''), f'{key}/{name}: reconstruction references an external URL'
        src = out / f'upstream-{name}.html'
        src.write_text(UPSTREAM_PAGE.format(body=body), encoding='utf-8')
        query = f"c={key}&set={quote(set_name)}&i={i}" + ('&hostile=1' if mode and mode.startswith('hostile') else '')
        shots = {}
        for side, url in (('upstream', f'{base}/.qa-output/vf-04-city/{key}/{src.name}'),
                          ('adaptation', f'{base}/.qa-output/vf-04-city/{key}/harness.html?{query}')):
            page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=spec.get('dpr', 2))
            page.goto(url, wait_until='networkidle')
            if side == 'adaptation':
                page.wait_for_selector('body[data-ready="1"]')
            page.wait_for_timeout(spec.get('settle', 300))
            if mode and mode.endswith('hover'):
                sel = spec['hover'][0] if side == 'adaptation' else spec['hover'][1](entry['input'])
                hover_without_scroll(page, sel, h)
                page.wait_for_timeout(700)
            elif mode == 'focus':
                if side == 'adaptation':
                    page.keyboard.press('Tab')
                else:
                    hover_without_scroll(page, spec['hover'][1](entry['input']), h)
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
            if spec.get('reduce_check'):
                result['reduce_check'] = page.evaluate(spec['reduce_check'])
            problems = []
            if scheme == 'reduce' and spec.get('reduce_check') and not result['reduce_check']:
                problems.append('component still animates under reduced motion')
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
              'components': [], 'viewports': [], 'observations': [], 'failures': []}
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
