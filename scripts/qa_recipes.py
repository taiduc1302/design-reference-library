#!/usr/bin/env python3
"""Check of the recipes in headless Chromium without a network: every recipe is started into a folder of its own with start_page.py, served
from there, and opened at 1440 and 390 px: all files found, no error, one main heading, nothing wider than the window, each part drawn. Then
the sites in dark, addresses with a #place, the review queue (order, numbers, marks, address, keyboard, other data), a mistake in data.json, no web server, and index.html after write.mjs without script.

Requires pypdf besides Playwright. Usage: python scripts/qa_recipes.py     (pictures and report: .qa-output/recipes/)
"""
import csv as tables
import io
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
PARTS = {'dashboard': [('.figures > div', 4), ('.chart svg', 4), ('.table tbody tr', 10), ('.filters select', 2)], 'review-queue': [('.row', 30), ('.group', 4), ('.pill', 5), ('.mark', 3)], 'pictures': [('[data-picture]', 3), ('[data-picture] svg', 3)], 'project-page': [('.ku-figures > div', 4), ('#plan .ks', 1), ('#where .kx-draw', 1), ('#decision svg', 1), ('details', 2)], 'public-site': [('.ku-steps li', 4), ('form.kf', 1), ('.kf-field', 5)], 'article': [('.ku-contents a', 4), ('.ku-table', 1), ('.kp-code', 1), ('.ku-notes li', 3)], 'calculator': [('.kf-result strong', 1), ('.kf-slide', 1)], 'comparison': [('.ku-compare tbody tr', 6), ('.ku-tag', 5)], 'talk': [('section', 6)], 'report': [('table', 1), ('h2', 3)]}
# A colour that only page.css gives: selector, property, value.
OWN = {'review-queue': ('.pill input:checked + span', 'backgroundColor', 'rgb(11, 107, 83)'), 'project-page': ('.ku-first', 'backgroundColor', 'rgb(11, 107, 83)'), 'public-site': ('.ku-first', 'backgroundColor', 'rgb(154, 52, 18)'), 'article': ('.ku-contents a', 'color', 'rgb(107, 63, 160)'), 'comparison': ('.ku-tag', 'color', 'rgb(29, 78, 137)'), 'calculator': ('.kf', 'accentColor', 'rgb(11, 107, 83)')}
SITES = {'project-page': 'questions', 'public-site': 'ask', 'article': 'part-5', 'comparison': 'open'}  # each with a #place far down
# Mistakes in data.json: recipe, what is done to the text, what must stand on the page.
WRONG = {'an extra comma': ('project-page', lambda s: s.replace('"items": [', '"items": [,', 1), 'data.json is missing or is not valid JSON'), 'a misspelt name': ('project-page', lambda s: s.replace('"value"', '"valu"', 1), 'sections[0].items[0].valu is not a field here'), 'a task after nobody': ('project-page', lambda s: s.replace('"after": "setup"', '"after": "nobody"'), 'nobody'), 'no data.json': ('talk', None, 'data.json is missing or is not valid JSON'), 'a wrong word in a report': ('report', lambda s: s.replace('"subtitle"', '"subtitel"', 1), 'subtitel is not a field here'),
         'a source that nobody registered': ('review-queue', lambda s: s.replace('"sources": [{ "id": "C-204", "version": "C", "page": 1, "place": "plan, north half" }', '"sources": [{ "id": "C-205", "version": "C" }', 1), 'items[0].sources[0].id is "C-205", which "sources" does not name'),
         'a value from a source of another item': ('review-queue', lambda s: s.replace('"value": 412.5, "source": "S-120"', '"value": 412.5, "source": "SV"', 1), 'items[2].compare.values[0].source is "SV", which is not among the sources of this item'),
         'a source that an item names twice': ('review-queue', lambda s: s.replace('"value": 48, "source": 1', '"value": 48, "source": "S-120"', 1), 'items[16].compare.values[0].source is "S-120", which this item names more than once; write its place among them instead, 1 or 2'),
         'a place that no source has': ('review-queue', lambda s: s.replace('"value": 48, "source": 2', '"value": 48, "source": 3', 1), 'items[16].compare.values[1].source is 3, which is not among the sources of this item'),
         'a number in quotation marks': ('review-queue', lambda s: s.replace('"value": 5960', '"value": "5960"', 1), 'items[0].compare.values holds a number beside a text'),
         'all numbers in quotation marks': ('review-queue', lambda s: s.replace('"value": 6418', '"value": "6,418"', 1).replace('"value": 5960', '"value": "5,960"', 1).replace('"value": 6402', '"value": "6,402"', 1), 'items[0].compare.tolerance is for numbers, and these values are texts; write numbers without quotation marks'),
         'a tolerance of two kinds': ('review-queue', lambda s: s.replace('{ "percent": 2 }', '{ "percent": 2, "amount": 1 }', 1), 'items[0].compare.tolerance must be'),
         'two items with one id': ('review-queue', lambda s: s.replace('"id": "Q-02"', '"id": "Q-01"', 1), 'items[1].id is "Q-01", and so is that of another item'),
         'a day that is not there': ('review-queue', lambda s: s.replace('"due": "2027-03-05"', '"due": "2027-02-30"', 1), 'items[1].due must be a day such as'),
         'a word that is missing': ('review-queue', lambda s: s.replace('"nextWaiting": "Next one waiting",', '', 1), 'words.nextWaiting must be a text'),
         'a word with a wrong place': ('review-queue', lambda s: s.replace('{n} of {all} items', '{m} of {all} items', 1), 'words.shown has {m}; it can fill {n}, {all}'),
         'a group left out': ('review-queue', lambda s: s.replace('{ "id": "open", "label"', '{ "id": "old", "label"', 1), 'groups must name each of'),
         'an address that runs code': ('review-queue', lambda s: s.replace('"src": "./piles.svg"', '"src": "javascript:alert(1)"', 1), 'items[1].picture.src must be a file beside the page'),
         'a diagram with a loose line': ('review-queue', lambda s: s.replace('{ "from": "bill", "to": "billed" }', '{ "from": "bill", "to": "nobody" }', 1), 'items[2].diagram: ')}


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


QUEUE = """() => ({ rows: [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).map((r) => r.querySelector('.id').textContent), pills: [...document.querySelectorAll('.pill')].map((p) => Number(p.querySelector('.n').textContent)), kind: [...document.querySelectorAll('select')].map((s) => [...s.options].map((o) => [o.value, Number(o.textContent.replace(/[\u2066-\u2069]/g, '').match(/\\((\\d+)\\)/)[1])])), open: document.querySelector('.panel').hidden ? null : document.querySelector('h2 .id').textContent, over: document.documentElement.scrollWidth - innerWidth, said: document.querySelector('.said').textContent, y: scrollY })"""
WIDER = """() => [...document.querySelectorAll('main *')].filter((e) => { if (e.closest('svg, .kw-view, .heard, .ko-sr') || !e.getClientRects().length) return false; const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1 || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 5) && r.width < 30 && r.height > 90; }).map((e) => [e.tagName, e.className, e.textContent.slice(0, 30)]).slice(0, 4)"""


TOP = '(e) => e.getBoundingClientRect().top'


def ranked(data):
    """The order of the queue, worked out here a second time from data.json: group, day, distance, place in the file."""
    names = [g['id'] for g in data['groups']]

    def key(entry):
        i, it = entry
        old = any(s['version'] != data['sources'][s['id']]['version'] for s in it['sources'])
        c = it.get('compare')
        values = [v['value'] for v in c['values']] if c else []
        first, others = (values[0], [v for v in values[1:] if v is not None]) if values else (None, [])
        far, over = -1, False
        if first is not None and isinstance(first, str):
            over = any(v != first for v in others)
            far = float('inf') if over else -1
        elif first is not None:
            t = c['tolerance']
            room = lambda v: t['percent'] * abs(v) / 100 if 'percent' in t else t['amount']
            over = any(abs(first - v) > room(v) + 1e-9 for v in others)
            far = max((abs(first - v) / abs(v) for v in others), default=-1)
        group = 'old' if old else 'outside' if over else 'open' if not c or None in values else 'inside'
        return names.index(group), it.get('due', '9999'), -far, i
    return [it['id'] for _, it in sorted(enumerate(data['items']), key=key)]


def queue_items(count, change=None):
    """data.json of the review queue with so many items, made from its own ones."""
    def make(text):
        data = json.loads(text)
        data['items'] = [{**data['items'][i % len(data['items'])], 'id': f'Q-{i + 1:03d}'} for i in range(count)]
        if change:
            change(data)
        return json.dumps(data)
    return make


def every_text(value, change, key=''):
    """All texts of data.json changed, but not ids, versions, days, addresses and what stands in { }."""
    if isinstance(value, dict):
        return {k: v if k in ('id', 'source', 'version', 'date', 'due', 'src', 'lang', 'dir', 'theme', 'store', 'type', 'from', 'to', 'kind') and not (k == 'kind' and key == 'items') else every_text(v, change, k) for k, v in value.items()}
    if isinstance(value, list):
        return [every_text(v, change, key) for v in value]
    return change(value) if isinstance(value, str) else value


def review_queue(browser, base, look, check, source):
    """What a reader does with the queue, and data it was not written for."""
    data = json.loads(source)
    chromium = browser.browser_type.name == 'chromium'
    note = lambda p: p.get_by_label('Your note', exact=True)
    mark = lambda p, name: p.locator('.mark').filter(has_text=name)
    state = lambda p, name: p.locator('.pill').filter(has_text=name).locator('input')
    page = browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True).new_page()  # a second window follows
    page.set_default_timeout(30000)
    page.goto(f'{base}/review-queue/index.html')
    page.wait_for_function("document.documentElement.dataset.ready === '1'")
    sent = []
    page.on('request', lambda r: sent.append((r.method, r.url)) if not r.url.startswith(('data:', 'blob:')) and not r.url.endswith('.svg') else None)
    now = page.evaluate(QUEUE)
    check('review-queue: the order is that of a second calculation, and the first item is open', now['rows'] == ranked(data) and now['open'] == now['rows'][0], (now['rows'], ranked(data)))
    shown = page.locator('.row').evaluate_all("(all) => Object.fromEntries(all.map((r) => [r.querySelector('.id').textContent, r.querySelector('.why').textContent.replaceAll('\u00a0', ' ')]))")
    want = {'Q-01': '7.7 % apart, 2 % allowed', 'Q-02': '2 piles apart, 0 allowed', 'Q-08': 'Not the same', 'Q-10': 'Not known: In the bill', 'Q-13': 'There is nothing to compare it with', 'Q-04': 'C-204 was version B, now it is C; 10.3 % apart, 2 % allowed', 'Q-29': 'No difference'}
    check('review-queue: every row says why it stands there', all(shown[k] == v for k, v in want.items()) and all(shown.values()), {k: shown[k] for k in want})
    page.locator('.row').filter(has_text='Q-01').click()
    gaps = page.locator('.values .gap').all_inner_texts()
    check('review-queue: the differences are worked out', [g.replace('\u00a0', ' ').strip() for g in gaps] == ['+458 m² (+7.7 %)', '+16 m² (+0.2 %)'], gaps)
    page.wait_for_function("(document.querySelector('.seen img') ?? {}).naturalWidth > 0")
    page.locator('.row').filter(has_text='Q-17').click()
    pages = page.locator('.values .from').all_inner_texts()
    check('review-queue: values from two pages of one drawing name each its own', pages == ['S-120, version C, page 3', 'S-120, version C, page 4'], pages)
    levels = page.evaluate("[...document.querySelectorAll('h1, h2, h3, h4')].filter((e) => e.getClientRects().length).map((e) => Number(e.tagName[1]))")
    check('review-queue: the headings leave no level out', levels[0] == 1 and levels.count(2) == 5 and all(b <= a + 1 for a, b in zip(levels, levels[1:])), levels)
    page.locator('.row').filter(has_text='Q-01').click()
    mark(page, 'Sent back').click()
    hint = note(page).get_attribute('placeholder') or ''
    note(page).fill('=1+1 "bay", missing;\nask')
    page.locator('.row').filter(has_text='Q-02').click()
    mark(page, 'Accepted').click()
    page.locator('.row').filter(has_text='Q-03').click()
    mark(page, 'On hold').click()
    four = page.evaluate("[...new Set([...document.querySelectorAll('.row .badge')].map((b) => b.textContent + '|' + b.querySelector('svg').innerHTML))]")
    check('review-queue: a state is told by a word and a sign of its own, not by colour alone', len(four) == 4 and len({f.split('|')[0] for f in four}) == 4 and len({f.split('|')[1] for f in four}) == 4 and 'why' in hint, (four, hint))
    # The number beside every choice is what the list then holds, alone and together with another filter.
    wrong = []
    for at, box in enumerate(page.locator('.tools select').all()):
        for value, n in page.evaluate(QUEUE)['kind'][at]:
            box.select_option(value)
            rows = len(page.evaluate(QUEUE)['rows'])
            wrong += [(at, value, n, rows)] if rows != n else []
            for i, k in enumerate(page.evaluate(QUEUE)['pills']):
                page.locator('.pill input').nth(i).check()
                rows = len(page.evaluate(QUEUE)['rows'])
                wrong += [(at, value, i, k, rows)] if rows != k else []
            page.locator('.pill input').first.check()
        box.select_option('')
    page.locator('input[type=search]').fill('OUTFALL')
    hits = page.evaluate(QUEUE)
    check('review-queue: the numbers in the filters are those of the list', not wrong and hits['rows'] == ['Q-05'] and hits['pills'][0] == 1, (wrong[:4], hits['rows'], hits['pills']))
    page.locator('input[type=search]').fill('no such words')
    empty = page.locator('.none').inner_text()
    page.get_by_role('button', name='Show all items').click()
    check('review-queue: a filter without a hit says so and leads back', 'No item fits' in empty and len(page.evaluate(QUEUE)['rows']) == 30, empty)
    # Marking takes an item out of "Waiting"; the panel stays with it, and the next one follows it.
    state(page, 'Waiting').check()
    first = page.evaluate(QUEUE)['rows'][:3]
    page.locator('.row:visible').nth(1).click()
    mark(page, 'Accepted').click()
    held = page.evaluate(QUEUE)
    place = page.locator('.place').inner_text()
    page.get_by_role('button', name='Item after').click()
    check('review-queue: a marked item leaves the list, not the panel; "after" goes on from its place', held['open'] == first[1] and first[1] not in held['rows'] and 'Not in the list' in place and page.evaluate(QUEUE)['open'] == first[2], (first, held['open'], place, page.evaluate(QUEUE)['open']))
    check('review-queue: nothing is sent', not sent, sent[:3])
    # The files.
    with page.expect_download() as got:
        page.get_by_role('button', name='Save as CSV').click()
    rows = list(tables.DictReader(io.StringIO(Path(got.value.path()).read_text(encoding='utf-8-sig'), newline='')))
    with page.expect_download() as got:
        page.get_by_role('button', name='Save as JSON').click()
    told = json.loads(Path(got.value.path()).read_text(encoding='utf-8'))
    line = next((r for r in rows if r['Item'] == 'Q-01'), {})
    check('review-queue: the marks come out as CSV and JSON', got.value.suggested_filename == 'my-marks.json' and len(rows) == len(told['marks']) == 4 and line.get('Mark') == 'Sent back' and line.get('Note') == '\'=1+1 "bay", missing;\nask' and next(m for m in told['marks'] if m['id'] == 'Q-01')['note'].startswith('=1+1') and 'approve nothing' in told['about'], (rows, told))
    # The address and the marks after a new start, and in a second window that writes too.
    page.locator('.tools select').first.select_option('Count')
    page.wait_for_timeout(50)
    before = page.evaluate(QUEUE)
    second = page.context.new_page()
    second.goto(page.url)
    second.wait_for_function("document.documentElement.dataset.ready === '1'")
    after = second.evaluate(QUEUE)
    check('review-queue: the address brings back filters and item, the browser the marks', {k: before[k] for k in ('rows', 'pills', 'open', 'said')} == {k: after[k] for k in ('rows', 'pills', 'open', 'said')} and before['pills'][0] < 30, (page.url, before, after))
    # A third one that hears nothing of the others: what it writes must not undo what they wrote.
    deaf = page.context.new_page()
    deaf.add_init_script("addEventListener('storage', (event) => event.stopImmediatePropagation());")
    deaf.goto(f'{base}/review-queue/index.html#item=Q-28')
    deaf.wait_for_function("document.documentElement.dataset.ready === '1'")
    second.goto(f'{base}/review-queue/index.html#item=Q-30')
    second.wait_for_function("document.querySelector('h2 .id').textContent === 'Q-30'")
    second.bring_to_front()  # WebKit draws nothing in a window behind another one
    mark(second, 'Accepted').click()
    page.bring_to_front()
    page.goto(f'{base}/review-queue/index.html#item=Q-29')
    page.wait_for_function("document.querySelector('h2 .id').textContent === 'Q-29'")
    mark(page, 'On hold').click()
    second.wait_for_function("document.querySelector('.pill:last-child .n').textContent === '2'")
    deaf.bring_to_front()
    mark(deaf, 'Accepted').click()
    kept = page.evaluate("Object.values(localStorage).map((v) => Object.keys(JSON.parse(v)).length)")
    check('review-queue: three windows lose no mark of each other', kept == [7], kept)
    deaf.close()
    second.close()
    page.bring_to_front()
    page.get_by_role('button', name='Delete them').click()
    page.keyboard.press('Enter')
    safe = page.evaluate('localStorage.length')
    page.get_by_role('button', name='Delete them').click()
    page.locator('dialog').get_by_role('button', name='Delete them').click()
    page.wait_for_function("document.querySelector('.pill:nth-of-type(2) .n').textContent === '30'")
    check('review-queue: marks are deleted only after a question, whose first answer keeps them', safe == 1 and page.evaluate('localStorage.length') == 0, safe)
    page.context.close()

    # By keyboard alone.
    page = look('review-queue', lambda s: s)
    page.locator('input[type=search]').focus()
    seen = []
    for key in ('Tab', 'ArrowDown', 'ArrowDown', 'End', 'Home', 'ArrowDown', 'Enter', 'Tab', 'Tab', 'Tab', 'Tab', 'Space', 'Tab', 'Tab', 'Tab'):
        page.keyboard.press(key)
        seen.append(page.evaluate("(() => { const e = document.activeElement; return e.querySelector?.('.id')?.textContent ?? e.getAttribute('aria-label') ?? (e.textContent.slice(0, 20) || e.className || e.tagName); })()"))
    order = ranked(data)
    if chromium:
        check('review-queue: by keyboard through the list, into the panel and to a mark', seen[:7] == [order[0], order[1], order[2], order[-1], order[0], order[1], order[1]] and page.evaluate(QUEUE)['open'] == order[1] and page.evaluate(QUEUE)['pills'][2] == 1, (seen, page.evaluate(QUEUE)['pills']))
    page.close()

    # A narrow window: the panel lies over the list and gives back the same place, by its button, by Escape and by Back.
    for how in ('button', 'Escape', 'back'):
        page = look('review-queue', lambda s: s, viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
        row = page.locator('.row').nth(14)
        row.scroll_into_view_if_needed()
        page.wait_for_timeout(100)
        was = page.evaluate(QUEUE)
        stood = row.evaluate(TOP)
        row.click()
        over = page.evaluate("(() => { const p = document.querySelector('.panel'); const r = p.getBoundingClientRect(); return [r.left, r.top, r.width, r.height, p.getAttribute('role'), p.contains(document.activeElement), document.getAnimations().length, document.querySelector('.queue').inert]; })()")
        out = []
        for _ in range(14):
            page.keyboard.press('Tab')
            out.append(page.evaluate("document.activeElement === document.body || document.querySelector('.panel').contains(document.activeElement)"))
        note(page).fill('seen')
        page.get_by_role('button', name='Back to the list').click() if how == 'button' else page.keyboard.press('Escape') if how == 'Escape' else page.go_back()
        page.wait_for_function("document.querySelector('.panel').hidden")
        page.wait_for_timeout(200)
        stands = row.evaluate(TOP)  # in the window: the first note puts a box above the list, so the page itself is longer now
        focus = page.evaluate("document.activeElement.querySelector('.id')?.textContent")
        check(f'review-queue 390 px: the panel lies over the list, and closing it ({how}) gives back the place', over[:6] == [0, 0, 390, 844, 'dialog', True] and over[6:] == [0, True] and all(out) and abs(stands - stood) < 3 and was['y'] > 500 and focus == was['rows'][14] and '#item' not in page.url, (over, out, was['y'], stood, stands, focus, page.url))
        page.close()

    page = look('review-queue', lambda s: s, viewport={'width': 390, 'height': 844})
    low = page.locator('.row').first.evaluate('(e) => e.getBoundingClientRect().bottom')
    page.locator('input[type=search]').fill('pipe')
    page.locator('.row:visible').first.click()  # before the address has the search
    page.go_back()
    page.wait_for_function("document.querySelector('.panel').hidden")
    page.wait_for_timeout(400)
    kept = (page.locator('input[type=search]').input_value(), len(page.evaluate(QUEUE)['rows']))
    check('review-queue 390 px: a whole item is seen before anybody scrolls, and a search just typed is still there after Back', low <= 844 and kept[0] == 'pipe' and 0 < kept[1] < 30, (low, kept))
    page.close()
    page = look('review-queue', lambda s: s, viewport={'width': 390, 'height': 844})
    page.locator('.row').nth(2).click()
    for _ in range(9):
        page.get_by_role('button', name='Item after').click()
    page.get_by_role('button', name='Back to the list').click()
    page.wait_for_function("document.querySelector('.panel').hidden")
    page.wait_for_timeout(400)
    end = page.evaluate("(() => { const e = document.activeElement; const r = e.getBoundingClientRect(); return [e.querySelector('.id')?.textContent, r.top, r.bottom]; })()")
    check('review-queue 390 px: whoever went on in the panel comes back to the last item, in view', end[0] == ranked(data)[11] and end[1] > -1 and end[2] < 845, end)
    page.close()
    page = look('review-queue', lambda s: s, '#item=Q-01', viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    box = page.locator('.mark').first.bounding_box()
    page.get_by_role('button', name='Back to the list').click()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    page.locator('.row').nth(5).evaluate('(e, y) => { const r = e.getBoundingClientRect(); scrollBy(0, r.top + r.height / 2 - y); }', y)
    page.mouse.dblclick(x, y)
    page.wait_for_timeout(200)
    twice = (page.evaluate(QUEUE)['open'], page.evaluate('localStorage.length'))
    check('review-queue 390 px: the second click of a double click on a row marks nothing', twice == ('Q-01', 0), twice)
    page.locator('.mark').first.click()
    page.wait_for_timeout(1100)  # the second click of the first double click is no longer waited for
    box = page.locator('.back').bounding_box()
    page.mouse.dblclick(box['x'] + 40, box['y'] + 20)
    page.wait_for_timeout(400)
    after = page.evaluate("[location.pathname.split('/').pop() + location.hash, document.querySelector('.panel')?.hidden, document.querySelectorAll('.row .badge.accepted').length]")
    check('review-queue 390 px: a click after that does, and a double click on "back" goes back to the list, no further', after == ['index.html', True, 1], after)
    page.close()
    for width, height, place in ((1440, 900, ''), (390, 844, '#item=Q-01')):
        page = look('review-queue', lambda s: s, place, viewport={'width': width, 'height': height}, reduced_motion='reduce')
        tops = [[round(e.evaluate(TOP)) for e in (*page.locator('.mark').all(), page.locator('.panel'), page.locator('.row').first)]]
        for name in ('Sent back', 'Accepted', 'On hold', 'Take the mark back', 'Sent back'):
            page.locator('.marks button').filter(has_text=name).click()
            page.wait_for_timeout(100)
            tops.append([round(e.evaluate(TOP)) for e in (*page.locator('.mark').all(), page.locator('.panel'), *([page.locator('.row').first] if width == 1440 else []))])
        check(f'review-queue {width} px: a mark moves nothing under the pointer', all(t == tops[0][:len(t)] for t in tops), tops)
        page.close()
    page = look('review-queue', lambda s: s)
    hid = []
    for _ in range(9):
        page.get_by_role('button', name='Next one waiting').click()
        page.wait_for_timeout(60)
        hid += page.evaluate("(() => { const r = document.querySelector('.row[aria-current]').getBoundingClientRect(); return r.top < -1 || r.bottom > innerHeight + 1 ? [[document.querySelector('h2#open-item .id').textContent, r.top, r.bottom]] : []; })()")
    check('review-queue: "next one waiting" brings its row into view', not hid, hid)
    page.close()

    # All widths, both themes, an odd language: long words everywhere, or read from the right.
    long = lambda d: every_text(d, lambda t: f'{t} Donaudampfschifffahrtsgesellschaftskapitaenswitwe')
    odd = {'as it is': lambda s: s, 'with very long words': lambda s: json.dumps(long(json.loads(s))), 'from right to left': lambda s: json.dumps({**json.loads(s), 'lang': 'he', 'dir': 'rtl'})}
    for what, change in odd.items():
        bad = []
        for width, height in ((1440, 900), (768, 1024), (390, 844), (320, 568)):
            for place in ('', '#item=Q-01', '#item=Q-03'):
                page = look('review-queue', change, place, viewport={'width': width, 'height': height})
                if place:
                    page.locator('.mark').nth(1).click()
                    page.wait_for_timeout(250)
                bad += [(width, place, page.evaluate(QUEUE)['over'], w) for w in [page.evaluate(WIDER)] if w or page.evaluate(QUEUE)['over'] > 0]
                if place == '#item=Q-01':
                    page.screenshot(path=str(OUT / f"queue-{what.replace(' ', '-')}-{width}.png"))
                    if what == 'from right to left' and width == 1440:
                        sides = page.evaluate("[document.querySelector('.panel').getBoundingClientRect().right < document.querySelector('.queue').getBoundingClientRect().left, getComputedStyle(document.querySelector('.pill .turns')).transform, document.querySelector('.gap').textContent.includes('\u2066+')]")
                        check('review-queue: read from the right the panel stands on the left, the arrow turns, numbers keep their sign in front', sides[0] and sides[1].startswith('matrix(-1') and sides[2], sides)
                page.close()
        check(f'review-queue {what}: nothing leaves the window at 1440, 768, 390 and 320 px', not bad, bad[:4])
    for theme in ('light', 'dark', 'auto'):
        low = []
        for width in (1440, 390):
            page = look('review-queue', lambda s, t=theme: s.replace('"theme": "light"', f'"theme": "{t}"'), '#item=Q-04', viewport={'width': width, 'height': 900}, color_scheme='dark' if theme == 'auto' else 'light')
            for name in ('Accepted', 'Sent back', 'On hold'):
                mark(page, name).click()
                page.wait_for_timeout(200)
                low += page.evaluate(CONTRAST)['out']
            ground = page.evaluate("getComputedStyle(document.querySelector('.panel')).backgroundColor")
            page.close()
        check(f'review-queue {theme}: every text can be read', not low and (ground == 'rgb(255, 255, 255)') == (theme == 'light'), (low[:5], ground))

    # No item, one item, many.
    page = look('review-queue', queue_items(0))
    none = (page.locator('main').inner_text(), page.locator('.panel').is_visible(), page.locator('.tools').is_visible())
    check('review-queue without an item says that nothing waits', 'Nothing waits for a check.' in none[0] and none[1:] == (False, False), none)
    page.close()
    page = look('review-queue', queue_items(1))
    alone = page.evaluate(QUEUE)
    ends = page.locator('.step:disabled').count()
    mark(page, 'Accepted').click()
    check('review-queue with one item: no way on, no "next one"', alone['rows'] == ['Q-001'] and ends == 2 and not page.get_by_role('button', name='Next one waiting').is_visible() and not page.locator('.keys').is_visible(), (alone, ends))
    page.close()
    page = look('review-queue', queue_items(500))
    took = page.evaluate("(() => { const s = document.querySelector('input[type=search]'); const t = performance.now(); s.value = 'gravel'; s.dispatchEvent(new Event('input')); const n = [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).length; return [n, performance.now() - t]; })()")
    check('review-queue with 500 items: the search answers at once', took[0] == sum('gravel' in json.dumps(it).lower() for it in json.loads(queue_items(500)(source))['items']) and took[1] < 1000, took)
    page.close()

    # Numbers near the limit, a zero, an old mark, an unknown address, a browser that keeps nothing, a picture that is not there.
    def near(d):
        pairs = [(102, 100), (102.04, 100), (5, 0), (0, 0), (1.1, 1), (-3, 3), (1234567.891, 1234567.89)]
        d['items'] = [{**d['items'][0], 'id': f'N{i}', 'sources': [], 'compare': {'unit': 'm', 'tolerance': {'percent': {4: 10, 6: 0}.get(i, 2)}, 'values': [{'label': 'A', 'value': a}, {'label': 'B', 'value': b}]}, 'picture': {'src': './none.svg', 'alt': 'x'}} for i, (a, b) in enumerate(pairs)]
        return d
    page = look('review-queue', lambda s: json.dumps(near(json.loads(s))))
    say = page.locator('.row').evaluate_all("(all) => Object.fromEntries(all.map((r) => [r.querySelector('.id').textContent, [r.closest('.group').classList[1], r.querySelector('.why').textContent.replaceAll('\u00a0', ' ')]]))")
    page.wait_for_function("document.querySelector('.seen')?.textContent.includes('did not load')")
    check('review-queue: a value on the limit is inside, one just beyond it does not read like the limit, nothing is divided by zero', say == {'N0': ['inside', '2.0 % apart, 2 % allowed'], 'N1': ['outside', '2.04 % apart, 2 % allowed'], 'N2': ['outside', '5 m apart, 2 % allowed'], 'N3': ['inside', 'No difference'], 'N4': ['inside', '10.0 % apart, 10 % allowed'], 'N5': ['outside', '200.0 % apart, 2 % allowed'], 'N6': ['outside', '0.001 m apart, 0 % allowed']}, say)
    page.close()
    page = look('review-queue', lambda s: s, '#item=Q-01&kind=Weight')
    odd_place = page.locator('main > .odd').inner_text()
    mark(page, 'Accepted').click()
    page.unroute('**/data.json')
    page.route('**/data.json', lambda r: r.fulfill(content_type='application/json', body=source.replace('"value": 5960', '"value": 6400', 1).replace('"id": "Q-02"', '"id": "Q-02b"', 1)))
    page.reload()
    page.wait_for_function("document.documentElement.dataset.ready === '1'")
    since = page.locator('.since').inner_text()
    old = []
    for do in (lambda: note(page).fill('ask again'), lambda: mark(page, 'Accepted').click()):
        do()
        with page.expect_download() as got:
            page.get_by_role('button', name='Save as CSV').click()
        old.append((page.locator('.since').is_visible(), [r['Changed since'] for r in tables.DictReader(io.StringIO(Path(got.value.path()).read_text(encoding='utf-8-sig'), newline=''))]))
    check('review-queue: a note does not make an old mark a new one, marking again does', old == [(True, ['yes']), (False, [''])], old)
    page.goto(f'{base}/review-queue/index.html#item=Q-02')
    page.wait_for_function("document.querySelector('main > .odd').textContent.includes('Q-02')")
    check('review-queue: an address that asks for what is not there says so, and a mark says when its item has changed', '“Weight”' in odd_place and 'The item has changed since your mark.' in since, (odd_place, since))
    page.close()
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.add_init_script("Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };")
    page.goto(f'{base}/review-queue/index.html')
    page.wait_for_function("document.documentElement.dataset.ready === '1'")
    mark(page, 'Accepted').click()
    note(page).fill('x')
    check('review-queue: a browser that keeps nothing is named, and the mark still stands', page.locator('.yours .odd').inner_text().startswith('This browser keeps nothing') and page.evaluate(QUEUE)['pills'][2] == 1, page.locator('.yours').inner_text())
    page.close()

    # Paper, at its own width: the open item and the whole note are there, the buttons are not, dark is light.
    page = look('review-queue', lambda s: s.replace('"theme": "light"', '"theme": "dark"'), '#item=Q-01')
    mark(page, 'Sent back').click()
    note(page).fill('First line\nsecond line')
    page.set_viewport_size({'width': 700, 'height': 1000})
    page.emulate_media(media='print')
    paper = page.evaluate("(() => { const s = (q) => getComputedStyle(document.querySelector(q)); return { moves: s('.panel').animationName, place: s('.panel').position, ink: s('.title').color, note: s('.paper').display, tools: s('.tools').display, back: s('.back').display, low: document.querySelector('.evidence').scrollHeight - document.querySelector('.evidence').clientHeight }; })()")
    check('review-queue on paper: the open item stands after the list, in dark ink, with the note', paper == {'moves': 'none', 'place': 'static', 'ink': 'rgb(27, 36, 48)', 'note': 'block', 'tools': 'none', 'back': 'none', 'low': 0}, paper)
    page.close()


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
            page = browser.new_page(**{'viewport': {'width': 1440, 'height': 900}, **options})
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
        review_queue(browser, base, look, check, (Path(folder) / 'review-queue' / 'data.json').read_text(encoding='utf-8'))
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
    sys.exit(1 if failed or len(results) < 4 * len(recipes) + 54 + len(FILES) + len(WRONG) else 0)


if __name__ == '__main__':
    main()
