#!/usr/bin/env python3
"""Check of the recipes in headless Chromium without a network: every recipe is started into a folder of its own with start_page.py, served
from there, and opened at 1440 and 390 px: all files found, no error, one main heading, nothing wider than the window, each part drawn. Then
the sites in dark, addresses with a #place, a mistake in data.json, no web server, and index.html after write.mjs without script.

Requires pypdf besides Playwright. Usage: python scripts/qa_recipes.py     (pictures and report: .qa-output/recipes/)
"""
import json
import re
import subprocess
import sys
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright
from pypdf import PdfReader

from qa_kit_site import CONTRAST

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'recipes'
# What must be on the page: selector and how many at least.
PARTS = {'dashboard': [('.figures > div', 4), ('.chart svg', 4), ('.table tbody tr', 10), ('.filters select', 2)], 'pictures': [('[data-picture]', 3), ('[data-picture] svg', 3)], 'project-page': [('.ku-figures > div', 4), ('#plan .ks', 1), ('#where .kx-draw', 1), ('#decision svg', 1), ('details', 2)], 'public-site': [('.ku-steps li', 4), ('form.kf', 1), ('.kf-field', 5)], 'article': [('.ku-contents a', 4), ('.ku-table', 1), ('.kp-code', 1), ('.ku-notes li', 3)], 'calculator': [('.kf-result strong', 1), ('.kf-slide', 1)], 'comparison': [('.ku-compare tbody tr', 6), ('.ku-tag', 5)], 'talk': [('section', 6)], 'report': [('table', 1), ('h2', 3)]}
# A colour that only page.css gives: selector, property, value.
OWN = {'project-page': ('.ku-first', 'backgroundColor', 'rgb(11, 107, 83)'), 'public-site': ('.ku-first', 'backgroundColor', 'rgb(154, 52, 18)'), 'article': ('.ku-contents a', 'color', 'rgb(107, 63, 160)'), 'comparison': ('.ku-tag', 'color', 'rgb(29, 78, 137)'), 'calculator': ('.kf', 'accentColor', 'rgb(11, 107, 83)')}
SITES = {'project-page': 'questions', 'public-site': 'ask', 'article': 'part-5', 'comparison': 'open'}  # each with a #place far down
# Mistakes in data.json: recipe, what is done to the text, what must stand on the page.
WRONG = {'an extra comma': ('project-page', lambda s: s.replace('"items": [', '"items": [,', 1), 'data.json is missing or is not valid JSON'), 'a misspelt name': ('project-page', lambda s: s.replace('"value"', '"valu"', 1), 'sections[0].items[0].valu is not a field here'), 'a task after nobody': ('project-page', lambda s: s.replace('"after": "setup"', '"after": "nobody"'), 'nobody'), 'no data.json': ('talk', None, 'data.json is missing or is not valid JSON'), 'a wrong word in a report': ('report', lambda s: s.replace('"subtitle"', '"subtitel"', 1), 'subtitel is not a field here')}


DASHBOARD = {'title': 'T', 'file': './data.csv', 'date': 'Date', 'filter': {'column': 'Route', 'all': 'All'}, 'period': {'label': 'Time', 'all': 'All of it'}, 'figures': [{'label': 'Sum', 'value': 'V'}], 'charts': [{'type': 'line', 'title': 'Sum', 'value': 'V', 'split': 'Route'}], 'table': {'title': 'Rows', 'newestFirst': True}}
TEN = [f'2026-10-{d:02d}' for d in range(1, 32)] + [f'2026-11-{d:02d}' for d in range(1, 10)]
lines = lambda head, rows: '\n'.join([head, *rows])
# Files as people have them: what stands in the file, own entries of data.json, what is chosen, what the page must say (! what it must not).
FILES = {
    'rows without a date or a group': (lines('Date,Route,V', [f'{d},A,1' for d in TEN] + [',A,1000', '2026-10-05,,500']), {}, [], ['1,540', '42 rows', '1 without Date, 1 without Route: in the figures, not in every chart']),
    'a decimal sign that is open': (lines('Date;Route;V', [f'{d};A;1.500' for d in TEN]), {}, [], ['Please check how data.csv was read', 'column "V": "1.500" is read with "." as the decimal sign', '"read" in data.json']),
    'the answer in read': (lines('Date;Route;V', [f'{d};A;1.500' for d in TEN]), {'read': {'decimal': ','}}, [], ['60,000', '!Please check']),
    'a month that is not over': (lines('Date,Route,V', [f'{d},A,10' for d in TEN]), {}, [('Time', '2026-11')], ['not compared: Nov 2026 ends on 9 Nov', '90', '!↓']),
    'groups that are numbers': (lines('Date,Route,V', [f'{d},{z},{z}' for d in TEN for z in (1, 2, 3)]), {}, [('Route', '2')], ['40 rows', 'Sum 80']),
    'more rows than the table takes': (lines('Date,Route,V', [f'{TEN[i % 31]},R{i % 9},1' for i in range(8000)]), {}, [], ['Rows (the first 5,000 of 8,000 rows; the CSV file has all)', '8,000 rows', 'Other', '!cannot be drawn']),
    'five years in bars': (lines('Date,Route,V', [f'{y}-{m:02d},R{z},1' for y in range(2020, 2025) for m in range(1, 13) for z in range(8)]), {'charts': [{'type': t, 'title': t, 'value': 'V', 'split': 'Route'} for t in ('bar', 'stacked')]}, [], ['2020', '2024', 'Other', '480 rows', '!cannot be drawn']),
    'one month in the file': (lines('Date,Route,V', [f'2026-10-{d:02d},{z},{d}' for d in range(1, 32) for z in 'AB']), {}, [], ['1 Oct 2026 to 31 Oct 2026, 62 rows', '16 Oct', '!cannot be drawn']),
    'months without days': (lines('Date,Route,V', [f'2026-{m:02d},{z},{m}' for m in range(1, 13) for z in 'AB']), {}, [('Time', '2026-03')], ['Mar 2026, 2 rows', '!Mar 2026 to', '!cannot be drawn']),
    'columns that have the same key': (lines('Date,Route,V,ID,План 2026,Факт 2026,X,' + ','.join(f'c{i}' for i in range(20)), [f'{d},A,1,7,1,2,49.1234567,' + ','.join('1' * 20) for d in TEN]), {}, [], ['ПЛАН 2026', 'ФАКТ 2026', '49.123457', 'the first 24 of 27 columns']),
    'money': (lines('Date,Route,V,Share', [f'{d},A,$1200.50,4%' for d in TEN]), {}, [], ['$48,020', '$1,200.5', '4 %']),
    'a group that has no rows in the month': (lines('Date,Route,V', [f'{d},{z},{z == "C" and 7 or 5}' for d in TEN[:31] for z in 'ABC'] + [f'2026-11-{d:02d},{z},9' for d in range(1, 31) for z in 'AC']), {}, [('Time', '2026-11')], ['60 rows', 'B', '!cannot be drawn']),
    'a large group that is called Other': (lines('Date,Route,V', [f'{d},{z},{k + 1}' for d in TEN for k, z in enumerate(['A', 'B', 'C', 'D', 'E', 'Other'])]), {'charts': [{'type': 'line', 'title': 'Sum', 'value': 'V', 'split': 'Route'}, {'type': 'bar', 'title': 'Bars', 'value': 'V', 'by': 'Route', 'limit': 4}]}, [], ['Sum 840', 'Other', '!cannot be drawn', '!could not be drawn']),
    'a list between commas': (lines('Date,Route,Floors,V', [f'{d},A,"1,2","1,200"' for d in TEN]), {}, [], ['Sum 48,000', 'column "Floors": "1,2" is read as a number', 'column "V": "1,200" is read with "," between thousands']),
    'a list of years between commas': (lines('Date,Route,Seasons,V', [f'{d},A,"2019,2020",1.234' for d in TEN]), {}, [], ['Please check', 'column "Seasons": "2019,2020" is read as a number', 'column "V": "1.234" is read with']),
    'codes of two digits between commas': (lines('Date,Route,Trades,V', [f'{d},A,"01,02",1.234' for d in TEN]), {}, [], ['Sum 49.36', '!Please check']),
    'the other answer that was proposed': (lines('Date;Route;V;Kurs;Width', [f'{d};A;12,50;1.085;52.52' for d in TEN]), {'read': {'decimal': '.'}, 'figures': [{'label': 'Sum', 'value': 'V'}, {'label': 'Kurs', 'value': 'Kurs', 'how': 'mean', 'decimals': 3}]}, [], ['Sum 500', 'Kurs 1.085', '!Please check', '!cannot be']),
    'the hours of Excel': (lines('Date,Route,V', [f'{d} 7:40,A,5' for d in TEN]), {}, [], ['Sum 200', '1 Oct 2026 to 9 Nov 2026, 40 rows', '!could not be drawn']),
    'the time stamps of a form': (lines('Date,Route,V', [f'{d.replace("-", "/")} 9:05:33 AM EST,A,5' for d in TEN]), {}, [], ['Sum 200', '40 rows', '!could not be drawn']),
    'days in eight digits': (lines('Date,Route,V', [f'{d.replace("-", "")},A,5' for d in TEN]), {}, [], ['Sum 200', '1 Oct 2026 to 9 Nov 2026, 40 rows', '!could not be drawn']),
    'days in eight digits under another name': (lines('Booked,Route,V', [f'{d.replace("-", "")},A,5' for d in TEN]), {'date': 'Booked'}, [], ['column "Booked" holds no dates', '{ "types": { "Booked": "date" } }']),
    'a last line of totals': (lines('Date,Route,V', [f'{d},A,5' for d in TEN] + [',Total,200']), {}, [], ['Please check', 'line 42 has no "Date"', 'looks like a line of totals']),
    'one bad cell in a column': (lines('Date,Route,V,W', [f'{d},A,5,2' for d in TEN] + ['2026-11-09,A,about 7,2']), {'figures': [{'label': 'Sum', 'value': 'V'}, {'label': 'Good', 'value': 'W'}, {'label': 'Cells', 'value': 'V', 'how': 'count'}], 'charts': [{'type': 'line', 'title': 'Bad', 'value': 'V'}, {'type': 'line', 'title': 'Fine', 'value': 'W'}]}, [], ['the first in line 42: "about 7"', 'cannot be worked out: the column "V" holds texts', 'Good 82', 'Cells 41', 'This chart cannot be drawn', '41 rows', '!could not be drawn']),
    'a year in bars side by side': (lines('Date,Route,V', [f'2026-{m:02d}-{d:02d},R{z},1' for m in range(1, 13) for d in range(1, 29) for z in range(3)]), {'charts': [{'type': 'bar', 'title': 'Bars', 'value': 'V', 'split': 'Route'}]}, [], ['Sum 1,008', '!cannot be drawn', '!could not be drawn']),
    'the answer that was proposed': (lines('Date,Route,V,Kurs', [f'{d},A,"12,50",1.08' for d in TEN]), {'read': {'decimal': ','}, 'figures': [{'label': 'Sum', 'value': 'V'}, {'label': 'Kurs', 'value': 'Kurs', 'how': 'mean'}]}, [], ['Sum 500', 'Kurs 1.08', '!Please check', '!cannot be worked out']),
    'the answer for one column': (lines('Date;Route;V;Kurs;W', [f'{d};A;12,50;{"1.08" if i % 2 else "1.085"};1.234' for i, d in enumerate(TEN)]), {'read': {'decimal': ',', 'types': {'Kurs': '1.5'}}, 'figures': [{'label': 'Kurs', 'value': 'Kurs', 'how': 'max', 'decimals': 3}, {'label': 'W', 'value': 'W'}]}, [], ['Kurs 1.085', 'W 49,360', '!Please check', '!cannot be']),
    'one wrong year': (lines('Date,Route,V', [f'{d},A,1' for d in TEN] + ['1926-11-05,A,1']), {}, [], ['Sum 41', 'line 42: "1926-11-05": more than 20 years from all other dates', '5 Nov 1926 to 9 Nov 2026, 41 rows', '!cannot be drawn', '!could not be drawn']),
    'fifty years of months': (lines('Date,Route,V', [f'{y}-{m:02d},A,1' for y in range(1980, 2030) for m in range(1, 13)]), {}, [], ['Sum 600', 'Jan 1980 to Dec 2029, 600 rows', '!cannot be drawn', '!could not be drawn']),
    'one month of five years': (lines('Date,Route,V', [f'{y}-{m:02d},A,{m}' for y in range(2020, 2025) for m in range(1, 13)]), {'charts': [{'type': 'bar', 'title': 'Bars', 'value': 'V'}]}, [('Time', '2022-03')], ['Mar 2022, 1 rows', 'Bars Mar 2022']),
    'a second column of dates': (lines('Date,Delivered,Route,V', [f'{d},2026-12-{int(d[8:]):02d},A,1' for d in TEN]), {'charts': [{'type': 'bar', 'title': 'Bars', 'value': 'V', 'by': 'Delivered', 'step': 'month'}]}, [], ['Bars Dec 2026', '!cannot be drawn']),
    'a year of two digits': (lines('Date,Route,V', ['Jan-27,A,1', 'Feb-27,A,1']), {}, [], ['line 2: "Jan-27" has a year of two digits', '!dmy']),
    'fractions as programs write them': (lines('Date,Route,V', [f'{d},A,0.3333333333333333' for d in TEN]), {}, [], ['Sum 13.33', '0.333333']),
    'the accounts of Excel': (lines('Date,Route,V', [f'{d},A, $ (5.00)' for d in TEN] + ['2026-11-09,A, $ -   ']), {}, [], ['Sum −$200.00', '−$5.00', '$0.00']),
    'numbers that are names': (lines('Date,Route,Year,Order ID,Trips,V', [f'{d},A,2026,{12345 + i},2000,1.5E-05' for i, d in enumerate(TEN)]), {'figures': [{'label': 'Trips', 'value': 'Trips'}]}, [], ['Trips 80,000', '2,000', '2026 12384', '0.000015', '!2,026', '!12,384']),
    'decimals that data.json leaves open': (lines('Date,Route,V', [f'{d},A,{i % 7 / 10}' for i, d in enumerate(TEN)]), {'figures': [{'label': 'Sum', 'value': 'V'}, {'label': 'Mean', 'value': 'V', 'how': 'mean'}], 'charts': [{'type': 'bar', 'title': 'Bars', 'value': 'V', 'how': 'mean'}]}, [], ['Sum 11.5', 'Mean 0.29', '0.28', '0.31']),
    'a sum that rounds to zero': (lines('Date,Route,V', [f'{d},A,-0.01' for d in TEN]), {'figures': [{'label': 'Sum', 'value': 'V', 'decimals': 0}]}, [], ['Sum 0']),
    'values that are missing in the month before': (lines('Date,Route,V', [f'2026-10-{d:02d},A,{"n/a" if d < 3 else 10}' for d in range(1, 32)] + [f'2026-11-{d:02d},A,10' for d in range(1, 31)]), {}, [('Time', '2026-11')], ['on Oct 2026; 2 of 31 values not known in Oct 2026']),
    'a small group that is chosen': (lines('Date,Route,V', [f'{d},R{z},{z}' for d in TEN for z in range(9)]), {}, [('Route', 'R3')], ['Sum 120', 'Route: R3; 1 Oct 2026 to 9 Nov 2026, 40 rows']),
    'a group of which no number is known': (lines('Date,Route,V', [f'2026-{m}-{d},{z},5' for m in (10, 11) for d in ('03', '09') for z in 'AB'] + ['2026-11-20,C,']), {'charts': [{'type': 'stacked', 'title': 'Parts', 'value': 'V', 'split': 'Route'}]}, [], ['Oct 2026: A 10, B 10, C 0, Total 20;', 'Nov 2026: A 10, B 10, C no data', '20*', '* a value is not known']),
    'a count of rows, one without its group': (lines('Date,Route,V', [f'2026-10-0{d},{z},' for d in (1, 2) for z in 'AB'] + ['2026-10-05,,1', '2026-11-03,A,1']), {'charts': [{'type': 'stacked', 'title': 'Parts', 'how': 'count', 'split': 'Route'}]}, [], ['A 2, B 2, Total 4 (a value is not known)', 'A 1, B 0, Total 1.', '4*', '!1*', '1 without Route']),
    'a stack of means, one group without rows': (lines('Date,Route,V', [f'2026-{m}-{d},{z},5' for m in (10, 11) for d in ('03', '09') for z in 'AB' if (m, z) != (11, 'B')]), {'charts': [{'type': 'stacked', 'title': 'Parts', 'value': 'V', 'how': 'mean', 'split': 'Route'}]}, [], ['* a part is missing', '5.0*', '!not known']),
    'a stack in which a group has no rows, and one a cell without its number': (lines('Date,Route,V', [f'2026-{m:02d}-{d:02d},{z},{"" if (m, d, z) == (11, 5, "A") else 1}' for m in (10, 11) for d in range(1, 31) for z in 'ABC' if (m, z) != (10, 'B')] + ['2026-12-31,A,1']), {'charts': [{'type': 'stacked', 'title': 'Parts', 'value': 'V', 'split': 'Route'}]}, [], ['60', '!60*', '89*', '* a value is not known', 'Oct 2026: A 30, B 0, C 30, Total 60;', 'Total 89 (a value is not known)', '!no data']),
    'groups in the order of their names, a label, a rate that leaves out rows': (lines('Date,bay,V,H', [f'{d},Bay {z},10,{"" if d < "2026-10-03" else 2}' for d in TEN for z in (10, 3, 1)]), {'filter': {'column': 'bay', 'label': 'Workshop bay', 'all': 'All bays'}, 'figures': [{'label': 'Rate', 'value': 'V', 'per': 'H'}, {'label': 'Sum', 'value': 'V'}], 'charts': [{'type': 'line', 'title': 'Sum', 'value': 'V', 'split': 'bay'}]}, [], ['Workshop bay', 'All bays Bay 1 Bay 3 Bay 10', 'Rate 5.0 from 114 of 120 rows', 'Sum 1,200 ']),
    'dates that can be read in two ways': (lines('Date,Route,V', [f'0{m}/0{m + 1}/2026,A,1' for m in range(1, 8)]), {}, [], ['data.csv: column "Date"', 'can be read in two ways', '{ "dates": "dmy" }', '!is in data.json.']),
    'a misspelt name': (lines('Date,Route,V', ['2026-10-01,A,1']), {'figures': [{'label': 'Sum', 'value': 'V', 'lowerIsbetter': True}]}, [], ['figures[0].lowerIsbetter is not a field here']),
    'a kind of chart that is not there': (lines('Date,Route,V', ['2026-10-01,A,1']), {'charts': [{'type': 'pie', 'title': 'P', 'value': 'V'}]}, [], ['charts[0].type must be line, bar, stacked, not "pie"']),
}


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    results = []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    recipes = json.loads((ROOT / 'recipes/recipes.json').read_text(encoding='utf-8'))
    with tempfile.TemporaryDirectory(prefix='drl-recipes-') as folder, sync_playwright() as p:
        started = {n: subprocess.Popen([sys.executable, str(ROOT / 'scripts/start_page.py'), '--recipe', n, '--out', str(Path(folder) / n)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT) for n in recipes}
        said = {n: (s.communicate()[0].decode('utf-8', 'replace'), s.returncode) for n, s in started.items()}
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=folder))
        Thread(target=server.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{server.server_port}'
        browser = p.chromium.launch()
        for name in recipes:
            if said[name][1]:
                check(f'{name}: start_page.py', False, said[name][0][-300:])
                continue
            for width in (1440, 390):
                page = browser.new_page(viewport={'width': width, 'height': 900})
                page.set_default_timeout(30000)
                trouble = []
                page.on('pageerror', lambda e: trouble.append(str(e)))
                page.on('console', lambda m: trouble.append(m.text) if m.type == 'error' and 'favicon' not in m.location.get('url', '') else None)
                page.on('response', lambda r: trouble.append((r.status, r.url)) if r.status >= 400 and 'favicon' not in r.url else None)
                page.on('request', lambda r: trouble.append(r.url) if not r.url.startswith((base, 'data:', 'blob:')) else None)
                page.goto(f'{base}/{name}/index.html', wait_until='networkidle')
                page.wait_for_function("document.documentElement.dataset.ready === '1'")
                missing = [s for s, n in PARTS[name] if page.locator(s).count() < n]
                sel, prop, colour = OWN.get(name, ('body', 'marginTop', '0px'))
                own = page.evaluate('([s, p]) => getComputedStyle(document.querySelector(s))[p]', [sel, prop])
                check(f'{name} {width} px: page.css is at work', own == colour, own)
                over = page.evaluate('document.documentElement.scrollWidth - innerWidth')
                heads = page.locator('h1').count()
                check(f'{name} {width} px: files, parts, one h1, fits', not trouble and not missing and over <= 0 and heads == 1 and page.title() not in ('', 'null'), (trouble[:3], missing, over, heads, page.title()))
                page.screenshot(path=str(OUT / f'{name}-{width}.png'), full_page=name != 'talk')
                if name == 'public-site' and width == 390:
                    page.get_by_role('button', name='Send the question').click()
                    wrong = page.locator('.kf-summary li').count()
                    page.get_by_label('School and class').fill('Lighthouse School, 5b')
                    page.get_by_label('Children').fill('24')
                    page.get_by_label('Any day in the season').check()
                    page.get_by_label('E-mail').fill('a@b.ca')
                    page.get_by_role('button', name='Send the question').click()
                    page.wait_for_function("document.querySelector('.kf-state').textContent.includes('nothing was sent')")
                    check('public-site: the form checks and answers', wrong == 4, wrong)
                if name == 'project-page':
                    # The site kit's rules for bare elements must not reach into a part of another kit.
                    alone = page.evaluate('''async () => { const out = []; const look = (e) => { const s = getComputedStyle(e); return ['paddingTop', 'paddingLeft', 'marginTop', 'fontSize', 'fontWeight', 'color', 'borderBottomWidth', 'listStyleType', 'textDecorationLine'].map((k) => s[k]).join('|'); };
                      for (const id of ['plan', 'where', 'decision']) { const inside = [...document.querySelectorAll('#' + id + ' *')]; const was = inside.map(look); const box = document.getElementById(id); const site = box.closest('.ku'); const hold = document.createElement('div'); hold.style.width = box.clientWidth + 'px'; hold.style.font = getComputedStyle(site).font; site.after(hold); hold.append(...box.childNodes); const now = inside.map(look); inside.forEach((e, i) => { if (was[i] !== now[i]) out.push([id, e.tagName, e.className.baseVal ?? e.className, was[i], now[i]]); }); box.append(...hold.childNodes); hold.remove(); }
                      return out; }''')
                    check(f'project-page {width} px: the kits look the same inside the site kit as alone', not alone, alone[:4])
                if name == 'dashboard':
                    page.locator('.filters select').nth(1).select_option('2027-01')
                    month = (page.locator('.said').inner_text(), page.locator('.refused').count(), page.locator('.chart').nth(2).locator('svg text').all_text_contents()[-1], page.evaluate('document.documentElement.scrollWidth - innerWidth'))
                    check(f'dashboard {width} px: a month redraws figures, charts and table', not trouble and month[0].startswith('1 Jan 2027 to 31 Jan 2027, 93 rows') and month[1] == 0 and month[2] in ('29', '31') and month[3] <= 0, (trouble[:2], month))
                    bars = page.evaluate("[...document.querySelectorAll('[data-kc-orientation]')].map((e) => [e.dataset.kcOrientation, Math.round(e.getBoundingClientRect().height)])")
                    check(f'dashboard {width} px: the days of a month stand upright, the card stays low', bool(bars) and all(b[0] == 'vertical' and b[1] < 420 for b in bars), bars)
                    page.locator('.filters select').nth(0).select_option('Night Ferry')
                    check(f'dashboard {width} px: one route keeps its colour', page.locator('.chart').nth(0).locator('div').first.evaluate("(e) => e.style.getPropertyValue('--look-accent')").startswith('var(--look-series-'), '')
                if name == 'calculator':
                    page.get_by_label('Guests').fill('41')
                    full = page.locator('.kf-result').inner_text()
                    page.get_by_label('Harbour Queen').check()
                    check(f'calculator {width} px: the rule of the price is followed', full.startswith('This boat has 40 seats') and page.locator('.kf-result strong').inner_text() == '3,358', (full, page.locator('.kf-result').inner_text()))
                    rows = page.evaluate("[...document.querySelectorAll('.kf-result dl > div')].map((r) => Number(r.lastElementChild.textContent.replace(/[^\\d.]/g, '')))")
                    check(f'calculator {width} px: the lines add up to the sum', len(rows) == 3 and sum(rows) == 3358, rows)
                if name == 'talk' and width == 1440:  # on a phone the slides are a page to read
                    page.keyboard.press('ArrowRight')
                    page.wait_for_timeout(300)
                    check(f'talk {width} px: the arrow keys go on, and the address follows', page.url.endswith('#why'), page.url)
                if name == 'report':
                    sides = page.evaluate("[...document.querySelectorAll('table .kp-right')].map((e) => getComputedStyle(e).textAlign)")
                    check(f'report {width} px: numbers stand to the right', len(sides) > 9 and set(sides) == {'right'}, set(sides))
                page.close()

        def look(name, change=None, place='', csv=None, **options):
            """A page of its own with changed data; back when it is drawn or tells a mistake."""
            page = browser.new_page(viewport={'width': 1440, 'height': 900}, **options)
            page.set_default_timeout(30000)
            text = (Path(folder) / name / 'data.json').read_text(encoding='utf-8')
            page.route('**/data.json', lambda r: r.fulfill(status=404, content_type='text/html', body='<!DOCTYPE html>') if change is None else r.fulfill(content_type='application/json', body=change(text)))
            if csv is not None:
                page.route('**/data.csv', lambda r: r.fulfill(content_type='text/csv; charset=utf-8', body=csv))
            page.goto(f'{base}/{name}/index.html{place}')
            page.wait_for_function("document.documentElement.dataset.ready === '1' || document.querySelector('[role=alert]')")
            return page

        for name, place in SITES.items():
            for theme in ('dark', 'auto'):
                page = look(name, lambda s, t=theme: s.replace('"name":', f'"theme": "{t}", "name":', 1), color_scheme='dark' if theme == 'auto' else 'light')
                page.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
                low = page.evaluate(CONTRAST)
                pale = page.evaluate("[...document.querySelectorAll('.ku-place > *')].filter((e) => getComputedStyle(e).colorScheme !== 'dark' && !getComputedStyle(e).colorScheme.includes('dark')).map((e) => e.className)")
                check(f'{name} {theme}: every text can be read, the kits inside are dark too', not low['out'] and not pale, (low['out'][:5], pale))
                if theme == 'dark':
                    page.screenshot(path=str(OUT / f'{name}-dark.png'), full_page=True)
                page.close()
            page = look(name, lambda s: s, f'#{place}')
            page.wait_for_timeout(300)
            at = page.evaluate("(id) => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.top), scrollY > 0, scrollY + innerHeight >= document.documentElement.scrollHeight - 2]; }", place)
            check(f'{name}: an address with #{place} opens there', at[1] and (abs(at[0]) < 4 or at[2] and 0 < at[0] < 900), at)
            page.close()
        for what, (name, change, said) in WRONG.items():
            page = look(name, change)
            told = page.evaluate("(() => { const e = document.querySelector('[role=alert]'); return e && e.getBoundingClientRect().top === 0 && e.getBoundingClientRect().height > 30 ? e.textContent : ''; })()")
            check(f'{what} is told on the page', said in told, told)
            page.close()
        for what, (csv, own, press, wanted) in FILES.items():
            page = look('dashboard', lambda s, o=own: json.dumps({**DASHBOARD, **o}), csv=csv)
            for label, option in press:
                page.locator('.filters label').filter(has_text=label).first.locator('select').select_option(option)
            got = page.evaluate("[document.querySelector('[role=alert]')?.textContent, document.querySelector('main')?.innerText, ...[...document.querySelectorAll('.filters select')].map((e) => [...e.options].map((o) => o.text).join(' ')), ...[...document.querySelectorAll('.chart desc')].map((e) => e.textContent)].filter(Boolean).join('\\n').replace(/\\s+/g, ' ')")
            absent = [w for w in wanted if w.lstrip('!') in got and w[0] == '!' or w[0] != '!' and w not in got]
            check(f'dashboard with {what}', not absent, (absent, got[:700]))
            page.screenshot(path=str(OUT / f"csv-{what.split(',')[0].replace(' ', '-')}.png"), full_page=True)
            page.close()
        # More bars than have room for numbers: the asterisk of the one that is not whole stands alone, at its bar.
        csv = lines('Date,Route,V', [f'{2026 + m // 12}-{m % 12 + 1:02d}-05,{z},{"" if (m, z) == (3, "B") else 5}' for m in range(15) for z in 'AB'])
        for wide in (False, True):
            page = look('dashboard', lambda s, w=wide: json.dumps({**DASHBOARD, 'charts': [{'type': 'stacked', 'title': 'Parts', 'value': 'V', 'split': 'Route', 'wide': w}]}), csv=csv)
            got = page.evaluate('''() => { const svg = document.querySelector('.chart svg'); const up = svg.closest('[data-kc-orientation]').dataset.kcOrientation === 'vertical'; const at = (e) => { const b = e.getBoundingClientRect(); return up ? b.left + b.width / 2 : b.top + b.height / 2; };
              const bars = [...new Set([...svg.querySelectorAll('.kcm')].filter((e) => !e.closest('.kcx__legend')).map((e) => Math.round(at(e))))].sort((a, b) => a - b); const signs = [...svg.querySelectorAll('.kcx__val')]; return { up, bars: bars.length, step: bars[1] - bars[0], signs: signs.map((e) => [e.textContent, at(e) - bars[3]]), note: svg.textContent.includes('* a value is not known') }; }''')
            check(f'dashboard with fifteen months{", wide" if wide else ""}: the asterisk stands without a number, at the month that lacks a value', got['bars'] == 15 and got['note'] and len(got['signs']) == 1 and got['signs'][0][0] == '*' and abs(got['signs'][0][1]) < got['step'] / 3, got)
            page.screenshot(path=str(OUT / f'csv-fifteen-months{"-wide" if wide else ""}.png'), full_page=True)
            page.close()
        # On paper: the words of the charts keep their size, and the heading row is there again on the next page. It is moved in small steps, or the table might not break.
        page = look('dashboard', lambda s: s)
        wide = page.evaluate("[...document.querySelectorAll('.chart svg')].map((e) => Math.round(e.viewBox.baseVal.width))")
        page.evaluate("dispatchEvent(new Event('beforeprint'))")
        paper = page.evaluate("[...document.querySelectorAll('.chart svg')].map((e) => Math.round(e.viewBox.baseVal.width))")
        page.evaluate("dispatchEvent(new Event('afterprint'))")
        check('dashboard: charts are drawn for paper and again for the window', max(wide) > 1000 and max(paper) == 640 and page.evaluate("[...document.querySelectorAll('.chart svg')].map((e) => Math.round(e.viewBox.baseVal.width))") == wide, (wide, paper))
        if browser.browser_type.name == 'chromium':
            broken = []
            for gap in range(0, 1200, 60):
                page.evaluate("(h) => { document.querySelector('main').style.paddingTop = `${h}px`; }", gap)
                (OUT / 'dashboard.pdf').write_bytes(page.pdf(format='A4', print_background=True))
                sheets = [s.extract_text() for s in PdfReader(OUT / 'dashboard.pdf').pages]
                broken += [s for s in [[t for t in sheets if re.search(r'2027-0\d-\d\d', t)]] if len(s) > 1]
            check('dashboard on paper: a table that goes on has its heading again, nothing to press', broken and all('CANCELLED' in t for s in broken for t in s) and not any('Next' in t for s in broken for t in s), (len(broken), [t[:80] for s in broken for t in s if 'CANCELLED' not in t][:3]))
            page.evaluate("document.querySelector('main').style.paddingTop = ''")
            page.locator('[data-table-filter]').fill('night')
            (OUT / 'dashboard.pdf').write_bytes(page.pdf(format='A4', print_background=True))
            told = re.search(r'[^\n]*matching rows[^\n]*', '\n'.join(s.extract_text() for s in PdfReader(OUT / 'dashboard.pdf').pages))
            check('dashboard on paper: the words that the rows were searched for are there', told and '"night"' in told[0], told and told[0])
        page.close()

        page = browser.new_page()
        page.goto((Path(folder) / 'talk' / 'index.html').as_uri())
        page.wait_for_timeout(500)
        if browser.browser_type.name != 'firefox':  # the one of Playwright reads files from the disk, so the page is simply drawn
            check('without a web server the page says what to do', 'python -m http.server' in page.evaluate('document.body.innerText'), page.evaluate('document.body.innerText'))
        page.close()

        made = [subprocess.run(['node', 'write.mjs'], cwd=Path(folder) / n, capture_output=True, text=True).returncode for n in SITES]
        for name in SITES:
            page = browser.new_page(java_script_enabled=False)
            page.goto(f'{base}/{name}/index.html')
            still = [page.locator('h1').count(), page.locator('.ku-section').count() > 2, page.locator('meta[name="description"]').count(), page.locator('meta[property^="og:"]').count()]
            page.close()
            page = browser.new_page()
            page.add_init_script("new MutationObserver((all) => { for (const m of all) for (const n of m.removedNodes) if (n.className === 'ku') window.redrawn = true; }).observe(document, { childList: true, subtree: true });")
            page.goto(f'{base}/{name}/index.html')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            twice = page.evaluate("[window.redrawn === true, document.querySelectorAll('.ku').length]")
            page.close()
            check(f'{name}: after write.mjs the page is whole without script and is not drawn again with it', set(made) == {0} and still == [1, True, 1, 3] and twice == [False, 1], (made, still, twice))
        version = browser.version
        browser.close()
        server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 4 * len(recipes) + 32 + len(FILES) else 0)


if __name__ == '__main__':
    main()
