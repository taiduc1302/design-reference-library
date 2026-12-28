#!/usr/bin/env python3
"""Check of the recipes in headless Chromium without a network: every recipe is started into a folder of its own with start_page.py, served
from there, and opened at 1440 and 390 px: all files found, no error, one main heading, nothing wider than the window, each part drawn. Then
the sites in dark, addresses with a #place, the review queue (order, numbers, marks, address, keyboard, other data), a mistake in data.json, no web server, and index.html after write.mjs without script. The
dashboard and the document calendar are drawn with files and settings as people have them.

Requires pypdf besides Playwright. Usage: python scripts/qa_recipes.py     (pictures and report: .qa-output/recipes/)
"""
import csv as tables
import io
import json
import re
import subprocess
import sys
import tempfile
from calendar import monthrange
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import Error, sync_playwright
from pypdf import PdfReader

from qa_kit_site import CONTRAST

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'recipes'
# What must be on the page: selector and how many at least.
PARTS = {'document-calendar': [('.now li', 6), ('.legend dt', 6), ('.table tbody tr', 12), ('.cell', 144), ('.day', 28), ('.steps ol > li', 5), ('.filters select', 2)], 'dashboard': [('.figures > div', 4), ('.chart svg', 4), ('.table tbody tr', 10), ('.filters select', 2)], 'review-queue': [('.row', 30), ('.group', 4), ('.pill', 5), ('.mark', 3)], 'pictures': [('[data-picture]', 3), ('[data-picture] svg', 3)], 'project-page': [('.ku-figures > div', 4), ('#plan .ks', 1), ('#where .kx-draw', 1), ('#decision svg', 1), ('details', 2)], 'public-site': [('.ku-steps li', 4), ('form.kf', 1), ('.kf-field', 5)], 'article': [('.ku-contents a', 4), ('.ku-table', 1), ('.kp-code', 1), ('.ku-notes li', 3)], 'calculator': [('.kf-result strong', 1), ('.kf-slide', 1)], 'comparison': [('.ku-compare tbody tr', 6), ('.ku-tag', 5)], 'talk': [('section', 6)], 'report': [('table', 1), ('h2', 3)]}
# A colour that only page.css gives: selector, property, value.
OWN = {'document-calendar': ('.now .sign.late', 'backgroundColor', 'rgb(163, 39, 29)'), 'review-queue': ('.pill input:checked + span', 'backgroundColor', 'rgb(11, 107, 83)'), 'project-page': ('.ku-first', 'backgroundColor', 'rgb(11, 107, 83)'), 'public-site': ('.ku-first', 'backgroundColor', 'rgb(154, 52, 18)'), 'article': ('.ku-contents a', 'color', 'rgb(107, 63, 160)'), 'comparison': ('.ku-tag', 'color', 'rgb(29, 78, 137)'), 'calculator': ('.kf', 'accentColor', 'rgb(11, 107, 83)')}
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
         'a diagram with a loose line': ('review-queue', lambda s: s.replace('{ "from": "bill", "to": "billed" }', '{ "from": "bill", "to": "nobody" }', 1), 'items[2].diagram: '),
         'a rhythm that is none': ('document-calendar', lambda s: s.replace('"every": "month", "day": 12', '"every": "monthly", "day": 12'), 'senders[3].rhythm.every must be month, quarter, year, once, not "monthly"'), 'a word of the calendar that is missing': ('document-calendar', lambda s: s.replace('"allHere"', '"allhere"'), 'words.allhere is not a field here'),
         'a word with a wrong place for a number': ('document-calendar', lambda s: s.replace('{n} more"', '{m} more"', 1), 'words.more: {m} means nothing here; there are {n}'), 'a sender that is there twice': ('document-calendar', lambda s: s.replace('"name": "Harbour Card"', '"name": "Tidewater Fuel"'), 'senders[4].name: "Tidewater Fuel" is there twice'), 'a day that is none': ('document-calendar', lambda s: s.replace('"today": "2027-02-26"', '"today": "2027-02-29"'), 'today must be a day such as')}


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


HEAD = 'Sender,Month,Arrived,Processed'
LONG = 'Donaudampfschifffahrtsgesellschaftskapitaenswitwenrentenauszahlungsstelle'
sender = lambda name='A', day=5, **more: {'name': name, 'rhythm': {'every': 'month', 'day': day}, **more}
YEARLY = {'name': 'Fire inspection', 'rhythm': {'every': 'year', 'month': 2, 'day': 20}, 'grace': 45}
WHOLE = '\n'.join([HEAD, *[f'{s},{m},{m}-{d:02d},{m}-{d + 1:02d}' for s, d in (('A', 5), ('B', 12)) for m in [f'2026-{k:02d}' for k in range(7, 13)] + [f'2027-{k:02d}' for k in range(1, 7)]]])
# The document calendar: own entries of data.json, the file (or what is added to the shipped one), the clock of the reader and its time zone, what the page must say (! what it must not).
DUE = {
    'no sender': ({'senders': []}, HEAD, None, ['There are no senders yet', '!could not be drawn']),
    'one sender and a file with only a head': ({'senders': [sender(grace=30)]}, HEAD, None, ['7 documents are late. 1 is due now.', 'Senders shown: 1 of 1', '!Please check']),
    'nothing missing': ({'senders': [sender(day='last')], 'months': {'first': '2027-02', 'count': 2}}, HEAD, None, ['Nothing is late or due today.', '!Save this list', '!are in none of these numbers']),
    'only due': ({'senders': [sender(day=26)], 'months': {'first': '2027-02', 'count': 1}, 'ahead': 0}, HEAD, None, ['Nothing is late. 1 document is due now.', 'due today', 'Today Due now A', '!in the days of grace', '!Last day of grace']),
    'due for long, and the last day of grace lies far ahead': ({'senders': [YEARLY], 'ahead': None}, HEAD, None, ['1 document is due now.', 'in the days of grace until Tue, 6 Apr 2027', 'Until Sun, 28 Mar 2027 Today Due now Fire inspection', '!Last day of grace', '!Nothing to do']),
    'due now, and the last day of grace is near': ({'senders': [YEARLY], 'ahead': 45}, HEAD, None, ['Today Due now Fire inspection', 'Tue, 6 Apr 2027 Last day of grace Fire inspection']),
    'an evening in Vancouver': ({'today': None, 'months': {'back': 1, 'count': 3}, 'senders': [sender(day='last')]}, HEAD, ('2027-03-01T05:30:00Z', 'America/Vancouver'), ['On Sun, 28 Feb 2027, in the months from January 2027 to March 2027.', '1 document is late. 1 is due now.', 'due today', '!Your clock says']),
    'the same moment on Kiritimati': ({'today': None, 'months': {'back': 1, 'count': 3}, 'senders': [sender(day='last')]}, HEAD, ('2027-03-01T05:30:00Z', 'Pacific/Kiritimati'), ['On Mon, 1 Mar 2027, in the months from February 2027 to April 2027.', '1 document is late.', 'due Sun, 28 Feb 2027, 1 day ago']),
    'the turn of the year': ({'today': '2028-01-02', 'months': {'back': 1, 'count': 3}, 'senders': [sender(day='last', grace=2)]}, HEAD, None, ['from December 2027 to February 2028', '1 document is due now', 'in the days of grace until Sun, 2 Jan 2028', '29 Feb']),
    'days as others write them': ({'senders': [sender()], 'months': {'first': '2027-01', 'count': 2}}, 'Sender;Month;Arrived;Processed\nA;Jan 2027;13.01.2027;14.01.2027\nA;Feb 2027;03.02.2027;', None, ['Nothing is late or due today.', '14 Jan', '!13 Jan', 'Process it', '!Please check']),
    'months as a spreadsheet saves them': ({'senders': [sender()], 'months': {'first': '2027-01', 'count': 2}}, f'{HEAD}\nA,Jan-27,2027-01-05,2027-01-06\nA,Feb 27,2027-02-04,', None, ['Nothing is late or due today.', '6 Jan', '4 Feb', '!Please check']),
    'months in another language': ({'senders': [sender()]}, 'Sender;Month;Arrived;Processed\nA;Mrz 27;25.03.2027;', None, ['data.csv: column "Month" of "A": "Mrz 27" is no month. Write a month as 2027-02, or as the whole day 2027-02-01', '!What the page says is in data.json']),
    'the month in which a document came, not that in which it was due': ({}, lambda rows: rows + '"Harbour dues, quarterly return",2026-12,2026-12-02,2026-12-04', None, ['4 documents are late.', 'Please check data.csv: "Harbour dues, quarterly return", December 2026: nothing falls due in this month. Was it November 2026? That month has no line.']),
    'a line that is a month too late': ({}, lambda rows: rows.replace('Lantern Payroll,2027-01,2027-01-28,2027-01-29', 'Lantern Payroll,2027-01,2027-01-04,'), None, ['"Lantern Payroll", January 2027: it was here on Mon, 4 Jan 2027, nearer to the due day of December 2026, and that month has no line. Is the month right?']),
    'a copied line whose month was not changed': ({'senders': [sender('Kiosk')], 'months': {'first': '2027-01', 'count': 2}}, f'{HEAD}\nKiosk,2027-01,2027-02-04,', None, ['1 document is late.', 'Please check data.csv: "Kiosk", January 2027: it was here on Thu, 4 Feb 2027, nearer to the due day of February 2027, and that month has no line. Is the month right?']),
    'a line that has only the day of processing, a month later': ({'senders': [sender('Kiosk')], 'months': {'first': '2027-01', 'count': 2}}, f'{HEAD}\nKiosk,2027-01,,2027-02-04', None, ['1 document is late.', '!Please check']),
    'an odd line in a month that is in no count': ({'senders': [sender('Kiosk')], 'months': {'first': '2027-01', 'count': 2}}, f'{HEAD}\nKiosk,2025-03,2025-04-07,2025-04-08\nKiosk,2025-08,2024-08-05,\nKiosk,2024-08,2024-08-05,\nKiosk,2027-01,2027-01-05,\nKiosk,2027-02,2027-02-05,', None, ['Nothing is late or due today.', '!Please check']),
    'the same line a week before the next due day': ({'senders': [sender('Kiosk')], 'months': {'first': '2027-01', 'count': 2}}, f'{HEAD}\nKiosk,2027-01,2027-01-29,', None, ['1 document is late.', '!Please check']),
    'arrived and processed on one day': ({'senders': [sender()], 'months': {'first': '2027-02', 'count': 1}}, f'{HEAD}\nA,2027-02,2027-02-04,2027-02-04', None, ['Nothing is late or due today.', '!Please check']),
    'an agreement that ends': ({'senders': [sender(until='2027-03-10')], 'months': {'first': '2027-02', 'count': 2}}, f'{HEAD}\nA,2027-02,2027-02-04,2027-02-05', None, ['Fri, 5 Mar 2027 Falls due A March 2027 Wed, 10 Mar 2027 The agreement ends A']),
    'more questions than have room': ({'senders': [sender()]}, '\n'.join([HEAD, *[f'B{i},2027-02,2027-02-04,' for i in range(12)]]), None, ['"B4" is in the file', '!"B5"', 'and 7 more, in the console']),
    'months behind the table': ({'senders': [sender()], 'months': {'first': '2027-01', 'count': 2}}, f'{HEAD}\nA,2027-03,2027-02-25,', None, ['Arrived 0', 'Months after February 2027 are in none of these numbers.', 'Today Ask for it A January 2027 Ask for it A February 2027 Process it A March 2027']),
    'a wrong year in a month': ({}, lambda rows: rows + 'Northlight Energy,2026-02,2027-02-13,2027-02-15', None, ['4 documents are late.', '"Northlight Energy", February 2026: it was here on Sat, 13 Feb 2027, nearer to the due day of February 2027']),
    'a line for a month in which nothing is due, and the right one': ({}, lambda rows: rows + 'Saltmarsh Telecom,2026-09,2026-09-21,', None, ['"Saltmarsh Telecom", September 2026: nothing falls due in this month. Is the month right?', '!Was it']),
    'a wrong year in a day': ({}, lambda rows: rows.replace('Northlight Energy,2026-07,2026-', 'Northlight Energy,2026-07,2025-') + 'Northlight Energy,2025-07,2025-07-13,', None, ['"Northlight Energy", July 2026: it was here on Sun, 13 Jul 2025, more than half a year before it was due. Is the year right?']),
    'a sender that nobody knows': ({'senders': [sender()]}, f'{HEAD}\nB,2027-02,2027-02-04,\n,2027-02,2027-02-04,', None, ['Please check data.csv', '"B" is in the file, but not among the senders', '1 line has no sender or no month']),
    'a line that is there twice, a day to come, a wrong order': ({'senders': [sender()], 'months': {'first': '2027-01', 'count': 2}}, f'{HEAD}\nA,2027-01,2027-01-04,\nA,2027-01,2027-01-06,2027-01-05\nA,2027-02,2027-02-28,', None, ['January 2027, is in the file twice. The later line counts.', 'January 2027: processed before it arrived.', 'February 2027: Sun, 28 Feb 2027 is after today', '1 document is late.']),
    'a cell that is no day': ({'senders': [sender()]}, f'{HEAD}\nA,2027-01,soon,\nA,2027-02,2027-02-04,', None, ['data.csv: column "Arrived"', 'line 2: "soon"', '!What the page says is in data.json']),
    'a month where a day belongs': ({'senders': [sender()]}, f'{HEAD}\nA,2027-01,2027-01,', None, ['column "Arrived" of "A", 2027-01: "2027-01" is a month, not a day']),
    'a column that is not there': ({'senders': [sender()]}, 'Sender,Period,Arrived,Processed\nA,2027-01,2027-01-04,', None, ['there is no column "Month", which data.json names as columns.month; there are Sender, Period, Arrived, Processed']),
    'days that can be read in two ways': ({'senders': [sender()]}, f'{HEAD}\nA,2027-01,02/03/2027,', None, ['can be read in two ways', '{ "dates": "dmy" }']),
    'months that lie in the past': ({'months': {'first': '2025-01', 'count': 3}, 'senders': [sender()]}, HEAD, None, ['Please check data.json: Today, Fri, 26 Feb 2027, is not in the months that the table shows.', '!Please check data.csv', '26 documents are late.', 'in the months from January 2025 to February 2027.', 'Days of the month: February 2027', 'Falls due', 'Months after February 2027 are in none of these numbers.']),
    'months that lie ahead': ({'months': {'first': '2027-06', 'count': 3}, 'senders': [sender()]}, HEAD, None, ['Please check data.json: Today, Fri, 26 Feb 2027, is not', '1 document is late.', 'in the months from February 2027 to August 2027.', 'Today Ask for it A']),
    'a table that ended three weeks ago': ({'today': None, 'months': {'first': '2026-07', 'count': 12}, 'senders': [sender(), sender('B', 12)]}, WHOLE, ('2027-07-20T12:00:00Z', 'UTC'), ['2 documents are late.', 'in the months from July 2026 to July 2027.', 'Late 2 ', 'Today Ask for it A July 2027 Ask for it B July 2027', 'Please check data.json', '!Please check data.csv', '!Nothing is late']),
}


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 64  # a browser opens six connections at once: with the usual 5 places one of them now and then waited for half a second


def owed(senders: list, text: str, today: str, months: list) -> dict:
    """Every state worked out a second time from the rules in the README, without due.mjs: (sender, month) -> (state, due, last day of grace, arrived, processed)."""
    came = {(r['Sender'], r['Month']): (r['Arrived'], r['Processed']) for r in tables.DictReader(io.StringIO(text))}
    out = {}
    for s in senders:
        rule = s['rhythm']
        for month in months:
            m, end = int(month[5:]), monthrange(int(month[:4]), int(month[5:]))[1]
            falls = {'month': True, 'quarter': (m - 1) % 3 + 1 == rule.get('month'), 'year': m == rule.get('month'), 'once': rule.get('date', '')[:7] == month}[rule['every']]
            due = None if not falls else rule['date'] if rule['every'] == 'once' else f"{month}-{end if rule['day'] == 'last' else min(rule['day'], end):02d}"
            due = due if due and s.get('from', due) <= due <= s.get('until', due) else None
            last = due and (date.fromisoformat(due) + timedelta(s.get('grace', 0))).isoformat()
            arrived, processed = (d if d and d <= today else None for d in came.get((s['name'], month), ('', '')))
            out[s['name'], month] = ('processed' if processed else 'arrived' if arrived else 'none' if not due else 'expected' if today < due else 'due' if today <= last else 'late', due, last, arrived, processed)
    return out


def happens(papers: dict, month: str) -> dict:
    """What the month view must show: day -> [(sign, sender)]."""
    days = {}
    for (name, _), (state, due, _, arrived, processed) in papers.items():
        here = arrived or processed
        for day, what in ((here, 'arrived' if arrived else 'processed'), (due if due != here else None, 'day-due' if here else state)):
            if day and day[:7] == month:
                days.setdefault(int(day[8:]), []).append((what, name))
    return {d: sorted(e) for d, e in days.items()}


def calendar(browser, base: str, folder: Path, check) -> None:
    """The document calendar against figures worked out here, with files as people have them, by keyboard, with notes, filters in the address, in sizes, themes and on paper."""
    home = folder / 'document-calendar'
    data, rows = json.loads((home / 'data.json').read_text(encoding='utf-8')), (home / 'data.csv').read_text(encoding='utf-8')
    ready = "document.documentElement.dataset.ready === '1' || document.querySelector('[role=alert]')"
    many = [sender(f'Sender {i:03d}', 'last' if i % 5 == 0 else i % 28 + 1, kind=['Account', 'Permit'][i % 2], grace=i % 9) for i in range(500)]
    year = [f'{2026 + (m > 12)}-{(m - 1) % 12 + 1:02d}' for m in range(7, 19)]

    def draw(own=None, csv=rows, clock=None, place='', width=1440, ctx=None, file='index.html', **options):
        page = ctx.new_page() if ctx else browser.new_page(viewport={'width': width, 'height': 900}, **({'timezone_id': clock[1]} if clock else {}), **options)
        page.set_default_timeout(30000)
        page.wrong = []
        page.on('pageerror', lambda e: page.wrong.append(str(e)))
        page.warned = []
        page.on('console', lambda m: page.warned.append(m.text) if m.type == 'warning' else None)
        if clock:
            page.clock.set_fixed_time(clock[0])
        text = json.dumps({k: v for k, v in {**data, **(own or {})}.items() if v is not None})
        page.route('**/data.json', lambda r: r.fulfill(content_type='application/json', body=text))
        page.route('**/data.csv', lambda r: r.fulfill(content_type='text/csv; charset=utf-8', body=csv))
        page.goto(f'{base}/document-calendar/{file}{place}')
        page.wait_for_function(ready)
        return page

    say = lambda what, ok, detail='': check(f'document-calendar: {what}', ok, detail)
    said = "[document.querySelector('[role=alert]')?.textContent, document.querySelector('main')?.innerText].filter(Boolean).join('\\n').replace(/\\s+/g, ' ')"
    words = lambda p, at: ' | '.join(' '.join(t.split()) for t in p.locator(at).all_inner_texts())
    heading = lambda p: words(p, '.now h2')
    for what, (own, csv, clock, wanted) in DUE.items():
        page = draw(own, csv(rows) if callable(csv) else csv, clock)
        got = page.evaluate(said)
        absent = [w for w in wanted if (w[1:] in got if w[0] == '!' else w not in got)]
        say(what, not absent, (absent, got[:1100]))
        page.close()

    held = "(() => { const e = document.activeElement; return e.dataset.item ? [e.closest('[data-place]').dataset.place, ...e.dataset.item.split('\\n')].join('|') : e.dataset.go ?? e.tagName; })()"
    # How much of the focused entry can be seen, in hundredths: the names stand over the left of the table.
    seen = "(() => { const e = document.activeElement; const r = e.getBoundingClientRect(); const box = e.closest('.wide')?.getBoundingClientRect(); const names = box && document.querySelector('thead th').getBoundingClientRect(); const rtl = document.dir === 'rtl'; const left = Math.max(r.left, 0, box ? (rtl ? box.left : names.right) : 0); const right = Math.min(r.right, innerWidth, box ? (rtl ? names.left : box.right) : innerWidth); const top = Math.max(r.top, 0, box?.top ?? 0); const bottom = Math.min(r.bottom, innerHeight, box?.bottom ?? innerHeight); return Math.round(Math.max(0, right - left) * Math.max(0, bottom - top) / (r.width * r.height) * 100); })()"

    def cell(p, name, month):
        return p.locator('.cell').nth(p.evaluate('(k) => [...document.querySelectorAll(".cell")].findIndex((e) => e.dataset.item === k)', f'{name}\n{month}'))

    def note(p, at, arrived=None, processed=None):
        """Opens an entry by keyboard, writes what is given, where there is a field for it, and keeps it."""
        at.focus()
        p.keyboard.press('Enter')
        for name, day in (('arrived', arrived), ('processed', processed)):
            field = p.locator(f'dialog [name={name}]')
            if day is not None and field.count():
                field.fill(day)
        p.keyboard.press('Enter')
        p.locator('dialog').wait_for(state='detached')

    def saved(p) -> str:
        with p.expect_download() as got:
            p.locator('.notes button').first.click()
        return Path(got.value.path()).read_bytes().decode('utf-8-sig')

    # The letters are there, and what watches the sizes has had its turn. Then: is the present month in sight, beside the names and not under them?
    calm = "document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))"
    present = "(() => { const m = document.querySelector('th.present'); if (!m) return true; const [a, b, c] = [m, document.querySelector('.wide'), document.querySelector('thead th')].map((e) => e.getBoundingClientRect()); return document.dir === 'rtl' ? a.right <= c.left + 1 && a.left >= b.left - 1 : a.left >= c.right - 1 && a.right <= b.right + 1; })()"

    # The edge at which the table goes on: the least contrast of a text of the table under the darkest place of the shadow (which darkens the text too, or only its ground), and of the line there.
    edge = r"""(() => {
      const rgb = (c) => c.match(/[\d.]+/g).map(Number); const f = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; const lum = ([r, g, b]) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05); const ground = (e) => { const c = rgb(getComputedStyle(e).backgroundColor); return c[3] === 0 ? ground(e.parentElement) : c; };
      const frame = document.querySelector('.frame'); const texts = [], lines = [];
      for (const css of ['::before', '::after'].map((part) => getComputedStyle(frame, part))) {
        const [r, g, b, a = 1] = css.backgroundImage.match(/rgba?\([^)]*\)/g).map(rgb).sort((m, n) => (n[3] ?? 1) - (m[3] ?? 1))[0]; const under = (c) => [r, g, b].map((v, i) => v * a + c[i] * (1 - a));
        for (const e of frame.querySelectorAll('thead th + th *, .cell *')) { const text = rgb(getComputedStyle(e).color), back = under(ground(e)); texts.push(ratio(text, back), ratio(under(text), back)); }
        for (const e of [document.body, frame, frame.querySelector('thead th')]) lines.push(parseFloat(css.borderLeftWidth) >= 1 ? ratio(rgb(css.borderLeftColor), ground(e)) : 1);
      }
      return [Math.min(...texts), Math.min(...lines)];
    })()"""

    def soon(p, what) -> bool:
        try:
            p.wait_for_function(what)
        except Error:
            return False
        return True

    # ---- every state, day, number and name against the figures worked out above
    signs = {**data['words']['states'], 'day-due': data['words']['dueDay']}
    mixed = [sender('A', 'last', grace=3), sender('B', 31), sender('C', 26, grace=2), sender('D', 1, **{'from': '2026-11-01', 'until': '2027-02-01'}), sender('E', 27, until='2027-02-26'),
             *[{'name': f'{every[0]}{k}', 'grace': k * 5, 'rhythm': {'every': every, 'month': k, 'day': day}} for every, most in (('quarter', 3), ('year', 12)) for k in range(1, most + 1) for day in ('last' if k % 2 else 26,)], {'name': 'O', 'rhythm': {'every': 'once', 'date': '2027-02-26'}}, {'name': 'P', 'rhythm': {'every': 'once', 'date': '2028-02-29'}, 'grace': 1}]
    half = '\n'.join([HEAD, 'A,2027-02,2027-02-26,', 'B,2027-01,2027-02-26,2027-02-26', 'C,2027-01,,2027-02-25', 'C,2026-12,2027-01-31,2027-02-27', 'E,2027-01,2027-02-27,', 'O,2027-02,2027-02-25,2027-02-26'])
    for what, senders, text in (('the shipped file', data['senders'], rows), ('every kind of rule, days on the edge', mixed, half)):
        papers = owed(senders, text, '2027-02-26', year)
        page = draw({'senders': senders}, text)
        wanted = [[f'{n}\n{m}', signs[o[0]], {'processed': o[4], 'arrived': o[3]}.get(o[0], o[1]) or ''] for (n, m), o in papers.items()]
        wrong = page.evaluate("""(wanted) => { const short = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); const all = new Map([...document.querySelectorAll('.cell')].map((e) => [e.dataset.item, [e.querySelector('.sign').textContent.trim(), e.querySelector(':scope > .small')?.firstChild.textContent ?? '']]));
          return [all.size - wanted.length, ...wanted.filter(([key, word, day]) => `${all.get(key)}` !== `${[word, day && short.format(new Date(day))]}`).map((w) => [...w, all.get(w[0])])]; }""", wanted)
        say(f'{what}: each month says its state, and below it the day of this state', wrong == [0], wrong[:5])
        often = [sum(o[0] == s for o in papers.values()) for s in ('late', 'due', 'arrived', 'expected', 'processed')]
        heads = page.evaluate("[...document.querySelectorAll('thead th')].slice(1).map((e) => [e.textContent, e.classList.contains('present')])")
        names = [f"{['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'][int(m[5:]) - 1]} {m[:4]}" for m in year]
        got = [int(n) for n in page.locator('.legend dd strong').all_inner_texts()]
        say(f'{what}: the numbers beside the signs, and the names of the columns', got == often and heads == [[n, n == 'Feb 2027'] for n in names], (got, often, heads))
        top = [(e['state'], e['item']) for e in page.evaluate("[...document.querySelectorAll('.now li')].map((e) => ({ state: e.querySelector('.sign').className.split(' ')[1], item: e.querySelector('.name').dataset.item }))")]
        say(f'{what}: at the top stands what is late and what is due, each with the oldest first', top == [(s, f'{n}\n{m}') for s in ('late', 'due') for _, _, (n, m) in sorted((o[1], i, k) for i, (k, o) in enumerate(papers.items()) if o[0] == s)], top)
        bad = []
        for month in ('2027-02', '2027-03', '2026-12'):
            page.evaluate(f"location.hash = 'month={month}'")
            page.wait_for_function("(m) => document.querySelector('.bar h2 span').textContent === new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01`))", arg=month)
            found = page.evaluate("""() => { const heads = [...document.querySelectorAll('.weekdays span')].map((e) => [e.textContent, e.getBoundingClientRect()]); return [...document.querySelectorAll('.days ol > li')].map((e) => { const r = e.getBoundingClientRect(); const x = (r.left + r.right) / 2;
              return [Number(e.querySelector('strong').textContent), heads.find(([, h]) => h.left < x && x < h.right)?.[0], [...e.querySelectorAll('ul li')].map((l) => [l.querySelector('.sign').className.split(' ')[1], l.querySelector('bdi').textContent, l.querySelector('.sign').textContent.trim()])]; }); }""")
            plan = happens(papers, month)
            for d in range(1, monthrange(int(month[:4]), int(month[5:]))[1] + 1):
                want = (d, 'Mon Tue Wed Thu Fri Sat Sun'.split()[date(int(month[:4]), int(month[5:]), d).weekday()], plan.get(d, []))
                got = found[d - 1] if d <= len(found) else (None, None, [])
                if (got[0], got[1], sorted((s, n) for s, n, _ in got[2])) != want or any(w != signs[s] for s, _, w in got[2]):
                    bad.append((month, want, got))
            if len(found) != monthrange(int(month[:4]), int(month[5:]))[1]:
                bad.append((month, len(found)))
        say(f'{what}: three months day by day: the weekday, the sign, the sender', not bad, bad[:3])
        page.close()
    first = []
    for start in ('monday', 'sunday', 'saturday'):
        page = draw({'senders': [sender()], 'weekStart': start}, HEAD)
        first.append(page.evaluate("[document.querySelector('.weekdays span').textContent, (() => { const x = document.querySelector('.days ol > li').getBoundingClientRect(); return [...document.querySelectorAll('.weekdays span')].find((e) => { const r = e.getBoundingClientRect(); return r.left < (x.left + x.right) / 2 && (x.left + x.right) / 2 < r.right; }).textContent; })()]"))
        page.close()
    say('a week begins on Monday, Sunday or Saturday, and 1 February 2027 stays a Monday', first == [['Mon', 'Mon'], ['Sun', 'Mon'], ['Sat', 'Mon']], first)

    page = draw(accept_downloads=True)
    stops = []
    for _ in range(60):
        page.keyboard.press('Tab')
        stops.append(page.evaluate(held))
        if stops[-1] == 'BODY':
            break
    say('the table is one stop for Tab, and Tab gets out of the page', sum(s.startswith('table|') for s in stops) == 1 and stops[-1] == 'BODY', stops)
    say('it names its fixed day and the day of the clock', words(page, '.fixed').startswith('This page shows Fri, 26 Feb 2027,') and 'Your clock says' in words(page, '.fixed') and page.locator('.fixed').is_visible(), words(page, '.fixed'))
    bare = page.evaluate("[...document.querySelectorAll('.cell, .legend dt, .now li, .day li, .steps ul li')].filter((e) => { if (!e.checkVisibility()) return false; const s = e.querySelector('.sign'); const v = s?.querySelector('svg'); return !v || !v.getClientRects().length || s.textContent.trim().length < 2; }).length")
    kinds = page.evaluate("new Set([...document.querySelectorAll('.legend .sign')].map((s) => s.querySelector('svg').innerHTML)).size")
    loud = page.evaluate("[...document.querySelectorAll('.cell.none .sign span')].filter((e) => e.getBoundingClientRect().width > 1).length")
    grounds = page.evaluate("['late', 'due', 'arrived', 'expected'].map((s) => getComputedStyle(document.querySelector(`.cell.${s}`)).backgroundColor)")
    say('every state has a word and a sign of its own beside its colour; "not expected" is a quiet dash in the table', bare == 0 and kinds == 6 and loud == 0 and page.locator('.cell.none').count() == 44 and len(set(grounds)) == 4, (bare, kinds, loud, grounds))
    say('it says that it approves nothing, and which day stands below a state', 'approves nothing in any system' in words(page, '.legend') and 'The day below a state' in words(page, '.legend'))
    facts = []
    for name, month in (('Harbour dues, quarterly return', '2026-11'), ('Brightwater Cleaning', '2027-03'), ('Mooring permit, North Quay', '2027-03'), ('Safety certificate, Heron', '2027-02')):
        cell(page, name, month).click()
        facts.append(words(page, 'dialog .facts'))
        page.keyboard.press('Escape')
        page.locator('dialog').wait_for(state='detached')
    say('the dialog names the rule, the due day, the last day of grace, both days and the agreement', facts == ['Document Receipt Rule every quarter (Feb, May, Aug, Nov), last day of the month Due Mon, 30 Nov 2026 Late after Thu, 10 Dec 2026 Arrived not known Processed not known',
        'Document Invoice Rule every month, day 8 Due Mon, 8 Mar 2027 Late after Sat, 13 Mar 2027 Arrived not known Processed not known Agreement until Wed, 31 Mar 2027', 'Document Renewal Rule every year, 31 Mar Due Wed, 31 Mar 2027 Late after Wed, 31 Mar 2027 Arrived Wed, 24 Feb 2027 Processed not known', 'Document Certificate Rule once, Fri, 12 Mar 2027'], facts)
    cell(page, 'Quayside Bank, current account', '2027-02').focus()
    way = []
    for key in ('ArrowRight', 'ArrowDown', 'End', 'ArrowRight', 'Home', 'Control+End', 'Control+Home', 'ArrowUp'):
        page.keyboard.press(key)
        way.append(page.evaluate(held).split('|', 1)[1].replace('Quayside Bank, ', ''))
    say('the arrow keys move through the table and stop at its edges', way == ['current account|2027-03', 'savings account|2027-03', 'savings account|2027-06', 'savings account|2027-06', 'savings account|2026-07', 'Safety certificate, Heron|2027-06', 'current account|2026-07', 'current account|2026-07'], way)
    page.keyboard.press('Enter')
    page.keyboard.press('Escape')
    page.locator('dialog').wait_for(state='detached')
    say('Escape gives the focus back to the month', page.evaluate(held) == 'table|Quayside Bank, current account|2026-07', page.evaluate(held))
    page.keyboard.press('Control+End')
    round_ = [page.evaluate(held)]
    for key in ('Tab', 'Shift+Tab', 'Shift+Tab'):
        page.keyboard.press(key)
        round_.append(page.evaluate(held))
    say('Tab comes back to the month that was left, and the table stays one stop', round_ == ['table|Safety certificate, Heron|2027-06', 'earlier', 'table|Safety certificate, Heron|2027-06', 'SELECT'], round_)

    # ---- notes
    # The number of a folded list is the number of its entries.
    folds = page.evaluate("[...document.querySelectorAll('[data-list]')].map((d) => [d.dataset.list, Number(d.querySelector('summary').textContent.match(/\\d+/)[0]), d.querySelectorAll(':scope > :is(ul, ol) > li').length])")
    say('the number of a folded list is the number of its entries', len(folds) >= 2 and all(n == own > 0 for _, n, own in folds), folds)
    page.locator('.now .name').nth(3).focus()
    page.keyboard.press('Enter')
    about = page.locator('dialog').inner_text()
    ring = page.evaluate("(() => { const e = document.querySelector('dialog label'); const r = document.createRange(); r.selectNodeContents(e.querySelector('span')); return e.querySelector('input').getBoundingClientRect().top - r.getBoundingClientRect().bottom; })()")
    page.locator('dialog [name=arrived]').fill('2027-02-25')
    page.locator('dialog [name=processed]').fill('2027-02-20')
    page.keyboard.press('Enter')
    refused = page.locator('dialog').count()
    page.locator('dialog [name=processed]').fill('')
    page.keyboard.press('Enter')
    page.locator('dialog').wait_for(state='detached')
    page.wait_for_function("document.querySelector('.said').textContent.startsWith('Noted')")
    say('a note counts at once, says that nothing is approved, refuses a wrong order, and the ring of its field leaves the label free', heading(page) == '3 documents are late. 2 are due now.' and 'nothing is approved in any system' in about and refused == 1 and ring >= 5, (heading(page), refused, ring))
    text = saved(page)
    page.reload()
    page.wait_for_function(ready)
    kept = heading(page)
    other = draw(csv=text)
    say('a note outlives a reload, and the saved records take the place of the file', kept == '3 documents are late. 2 are due now.' and text.replace('\r\n', '\n') == rows + 'Northlight Energy,2027-02,2027-02-25,\n' and heading(other) == kept and other.locator('.notes').is_hidden(), (kept, text[-200:], heading(other)))
    other.close()
    told = []
    for days in (('',), ('',), ('2027-02-24', '2027-02-26')):
        note(page, cell(page, 'Northlight Energy', '2027-02'), *days)
        told.append(words(page, '.said').split('Senders shown')[0].strip())
    say('a note that is taken out is told as such, and where nothing was noted nothing is said', told == ['Your note is taken out: Northlight Energy, February 2027.', '', 'Noted: Northlight Energy, February 2027.'], told)
    done = ' '.join(cell(page, 'Northlight Energy', '2027-02').inner_text().split())
    marked = page.evaluate("[...document.querySelectorAll('.cell')].filter((e) => e.querySelector('.own')).map((e) => [e.dataset.item.replace('\\n', '|'), e.querySelector('.own svg').getBoundingClientRect().width > 6, e.querySelector('.own').textContent])")
    say('a month that rests on a note has a pencil and the words "your note", and no other month has', marked == [['Northlight Energy|2027-02', True, 'your note']], marked)
    # What the file says stands above a note, whatever the browser has kept.
    page.evaluate("() => { const at = Object.keys(localStorage)[0]; const all = JSON.parse(localStorage[at]); all['Harbour Card\\n2027-01'] = { arrived: '2027-01-20', processed: '2027-02-01' }; localStorage[at] = JSON.stringify(all); }")
    page.reload()
    page.wait_for_function(ready)
    cell(page, 'Harbour Card', '2027-01').click()
    both = (done, words(page, 'dialog .facts'), ' '.join(cell(page, 'Harbour Card', '2027-01').inner_text().split()), page.locator('dialog input').evaluate_all('(all) => all.map((e) => e.name)'))
    page.keyboard.press('Escape')
    say('both days of a note count, and it fills only what the file leaves open', done.startswith('Processed 26 Feb') and 'Arrived Sat, 23 Jan 2027 Processed Mon, 1 Feb 2027 (your note)' in both[1] and both[2].startswith('Processed 1 Feb') and both[3] == ['processed'], both)
    page.evaluate('localStorage.clear()')
    page.reload()
    page.wait_for_function(ready)
    with page.expect_download() as got:
        page.locator('.now > button').click()
    lines_ = Path(got.value.path()).read_text(encoding='utf-8-sig').splitlines()
    say('the CSV file of what is missing', lines_[:2] == ['Sender,Kind,Document,Month,Due,State,Days since due', '"Harbour dues, quarterly return",Permit,Receipt,2026-11,2026-11-30,Late,88'] and len(lines_) == 7, lines_)
    page.close()
    # A list is worked through by keyboard: the focus goes on to the next entry, in sight, and ends at the heading.
    for width in (1440, 390):
        went = {}
        for part, count in (('now', 6), ('steps', 4)):
            page = draw(width=width)
            went[part] = []
            for _ in range(count):
                note(page, page.locator(f'[data-place={part}] .name').first, '2027-02-26', '2027-02-26')
                went[part].append((page.evaluate(held).replace('|', ' ', 1), page.evaluate(seen)))
            page.close()
        order = ['Lantern Payroll|2026-12', 'Tidewater Fuel|2027-01', 'Northlight Energy|2027-02', 'Saltmarsh Telecom|2027-02', 'Harbour Card|2027-02']
        say(f'after a note the focus stays in its list and in sight, {width} px', went == {'now': [(f'now {n}', 100) for n in order] + [('H2', 100)], 'steps': [(f'steps {n}', 100) for n in order[:4]]}, went)
    page = draw()
    note(page, page.locator('.steps .name').first, '2027-02-26')  # it goes on as "Process it" in a list that is folded
    folded = page.evaluate(held)
    # Drawn anew in the same moment in which the list is opened.
    stays = page.evaluate("(() => { document.querySelector('.steps summary').click(); document.querySelector('.filters select').dispatchEvent(new Event('change')); return document.querySelector('.steps details').open; })()")
    if stays:
        note(page, page.locator('.steps .name', has_text='Harbour dues').first, None, '2027-02-26')
        stays = page.evaluate("document.querySelector('.steps details').open")
    say('an entry that moves into a folded list gives the focus to the next one, and a list that was opened stays open', folded == 'steps|Lantern Payroll|2026-12' and stays and page.evaluate(held) == 'steps|Quayside Bank, savings account|2027-02', (folded, stays, page.evaluate(held)))
    page.close()
    # Saved files take the place of files as people have them.
    odd = [sender('+Plus Telecom'), sender('@home Internet'), sender('-20 Cold Store')]
    trips = {'semicolons': ({'senders': [sender(), sender('B')], 'read': {'separator': ';'}}, 'Sender;Month;Arrived;Processed\r\nA;2027-02;24.02.2027;\r\n', 'B;2027-02;2027-02-25;\r\n'),
             'names that begin with a sign': ({'senders': [sender('B'), *odd]}, '\r\n'.join([HEAD, *[f"{s['name']},2027-02,2027-02-04," for s in odd[1:]]]) + '\r\n', 'B,2027-02,2027-02-25,\r\n'),
             'columns of its own': ({'senders': [sender(), sender('B')]}, HEAD + ',Amount,Version,Remark\r\nA,2027-02-01,2027-02-04,,"1,200.50",1.10,"said ""yes"", twice"\r\nA,2027-01-01,2027-01-05 10:30,,-7%,007,\r\n', 'B,2027-02-01,2027-02-25,,,,\r\n'),
             'months as a spreadsheet saves them': ({'senders': [sender(), sender('B')]}, f'{HEAD}\r\nA,Feb-27,2027-02-04,\r\n', 'B,2027-02,2027-02-25,\r\n')}
    for what, (own, text, added) in trips.items():
        own = {**own, 'months': {'first': '2027-02', 'count': 1}}
        page = draw(own, text, accept_downloads=True)
        was = heading(page)
        note(page, cell(page, 'B', '2027-02'), '2027-02-25')
        got = saved(page)
        other = draw(own, got)
        say(f'a saved file takes the place of a file with {what}', got == text + added and heading(other) == heading(page) != was and other.locator('.notes').is_hidden() and other.locator('.doubts').is_hidden(), (got, heading(page), heading(other), words(other, '.doubts')))
        page.close()
        other.close()
    page = draw({'senders': [sender('+Plus Telecom')], 'months': {'first': '2027-01', 'count': 2}}, f"{HEAD}\n'+Plus Telecom,2027-01,2027-01-05,2027-01-06", accept_downloads=True)
    note(page, cell(page, '+Plus Telecom', '2027-02'), '2027-02-25')
    got = saved(page)
    say("a name with a ' before its sign, as the data kit writes it, is the same sender", heading(page) == 'Nothing is late or due today.' and got.count("'+Plus Telecom") == 2, (heading(page), got))
    page.close()
    page = draw({'senders': [sender(f'S{i}') for i in range(500)], 'months': {'first': '2027-02', 'count': 1}}, '\n'.join([HEAD, *[f'S{i % 500},{1990 + i // 6000}-{i // 500 % 12 + 1:02d},{1990 + i // 6000}-{i // 500 % 12 + 1:02d}-05,' for i in range(15500)]]))
    note(page, cell(page, 'S1', '2027-02'), '2027-02-25')
    took = page.evaluate("(() => { HTMLAnchorElement.prototype.click = () => {}; const t = performance.now(); document.querySelector('.notes button').click(); return Math.round(performance.now() - t); })()")
    say('a file of 15,500 lines is saved without a wait', took < 4000, f'{took} ms')
    page.close()
    # The day of arrival cannot lie after the processing that the file knows; a day to come in the file leaves its field open.
    own = {'senders': [sender()], 'months': {'first': '2027-02', 'count': 1}}
    page = draw(own, f'{HEAD}\nA,2027-02,,2027-02-10')
    page.locator('.cell').click()
    order = page.evaluate("(() => { const e = document.querySelector('dialog [name=arrived]'); return ['2027-02-20', '2027-02-10'].map((v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); return e.checkValidity(); }); })()")
    page.close()
    page = draw(own, f'{HEAD}\nA,2027-02,2027-02-28,', accept_downloads=True)
    note(page, page.locator('.cell'), '2027-02-18')
    say('a wrong order is refused also against the file, and a note takes the place of a day to come', order == [False, True] and words(page, '.cell').startswith('Arrived 18 Feb') and saved(page).splitlines()[1:] == ['A,2027-02,2027-02-18,'], (order, words(page, '.cell')))
    page.close()
    # The file learns more after the note was made: what contradicts a note is asked, whichever of the two days is the note's, until the note is put right.
    ctx = browser.new_context()
    page = draw(own, HEAD, ctx=ctx)
    note(page, page.locator('.cell'), '2027-02-19', '2027-02-20')
    asks, noted = [words(page, '.doubts')], page.evaluate('Object.entries(localStorage)')
    for line in ('A,2027-02,2027-02-22,', 'A,2027-02,,2027-02-18', 'A,2027-02,2027-02-20,', 'A,2027-02,2027-02-28,'):
        page.evaluate('(all) => { localStorage.clear(); for (const [k, v] of all) localStorage.setItem(k, v); }', noted)
        page.close()
        page = draw(own, f'{HEAD}\n{line}', ctx=ctx)
        asks.append(words(page, '.doubts'))
        if line == 'A,2027-02,2027-02-22,':
            note(page, page.locator('.cell'), None, '2027-02-23')
            asks.append(words(page, '.doubts'))
    say('a note that the file contradicts later is asked about, until it is put right', asks[:3] == ['', 'Please check your note: "A", February 2027: arrived Mon, 22 Feb 2027, processed Sat, 20 Feb 2027 (your note). Nothing can be processed before it arrives.', '']
        and asks[3:] == ['Please check your note: "A", February 2027: arrived Fri, 19 Feb 2027 (your note), processed Thu, 18 Feb 2027. Nothing can be processed before it arrives.', '', 'Please check data.csv: "A", February 2027: Sun, 28 Feb 2027 is after today and does not count yet.'], asks)
    ctx.close()
    # Such a note is asked about where it can be put right: its month is in the table, and its fields are there although nothing falls due any more.
    ctx = browser.new_context()
    six = {'senders': [sender(f'S{i}') for i in range(6)], 'months': {'back': 1, 'count': 3}}
    page = draw(six, HEAD, ctx=ctx)
    note(page, cell(page, 'S0', '2027-01'), '2027-01-10', '2027-01-11')
    page.evaluate("() => { const at = Object.keys(localStorage)[0]; const [[key, days]] = Object.entries(JSON.parse(localStorage[at])); localStorage[at] = JSON.stringify(Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [key.replace('S0', `S${i}`), days]))); }")
    page.close()
    against = '\n'.join([HEAD, *[f'S{i},2027-01,2027-01-20,' for i in range(6)]])
    page = draw(six, '\n'.join([against, *[f'B{i},2027-02,2027-02-04,' for i in range(7)]]), ctx=ctx)
    asks = words(page, '.doubts')
    say('of many questions about the file and about notes five each stand on the page, and the console has them all', all(w in asks for w in ('"S0", January 2027: arrived Wed, 20 Jan 2027, processed Mon, 11 Jan 2027 (your note)', '"S4"', 'and 1 more', '"B4"', 'and 2 more')) and '"S5"' not in asks
        and [sum(f'"{n}{i}"' in w for w in page.warned) for n, most in (('S', 6), ('B', 7)) for i in range(most)] == [1] * 13, (asks, page.warned))
    page.close()
    page = draw({**six, 'today': '2027-06-10'}, against, ctx=ctx)
    gone = (words(page, '.doubts'), words(page, 'thead th.present'))
    page.close()
    page = draw({**six, 'senders': [sender('S0', until='2027-01-01')]}, f'{HEAD}\nS0,2027-01,2027-01-20,', ctx=ctx)
    asks = [words(page, '.doubts')]
    note(page, cell(page, 'S0', '2027-01'), None, '')
    say('a note against the file is asked about while the table has its month, and can be taken out where nothing falls due any more', gone == ('', 'Jun 2027') and 'Please check your note: "S0", January 2027' in asks[0] and 'your note' not in words(page, '.doubts'), (gone, asks, words(page, '.doubts')))
    ctx.close()
    # A browser that lets a page store nothing: the page is whole, and a note that is lost is told.
    lost = []
    for barred in ("Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('barred', 'SecurityError'); } });", "Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };"):
        ctx = browser.new_context()
        ctx.add_init_script(barred)
        page = draw(own, HEAD, ctx=ctx)
        note(page, page.locator('.cell'), '2027-02-19')
        lost.append((words(page, '.said').split('Senders shown')[0].strip(), heading(page), page.wrong))
        ctx.close()
    say('where the browser keeps nothing, a note that is lost is told', lost == [('The browser did not keep the note. It may forbid pages to store anything.', '1 document is late.', [])] * 2, lost)
    # Whose note is it? The address without index.html, the title of the calendar, a sender that is there.
    ctx = browser.new_context()
    card = {'senders': [sender('Harbour Card')], 'months': {'first': '2027-02', 'count': 1}}
    page = draw(card, HEAD, ctx=ctx, file='')
    second = draw(card, HEAD, ctx=ctx, file='')
    second.locator('.cell').focus()
    note(page, page.locator('.cell'), '2027-02-25')
    stays = soon(second, "document.querySelector('.now h2').textContent.startsWith('Nothing')") and second.evaluate(held)
    whose = [heading(page), heading(draw(card, HEAD, ctx=ctx)), heading(draw({**card, 'title': 'Another company'}, HEAD, ctx=ctx)), heading(draw({**card, 'senders': [sender('Harbour Card Ltd')]}, HEAD, ctx=ctx))]
    left = draw({**card, 'title': 'Another company'}, HEAD, ctx=ctx)
    lost = draw({**card, 'senders': [sender('Harbour Card Ltd')]}, HEAD, ctx=ctx)
    say('a note belongs to one calendar and one sender, under both addresses, and is seen at once in a second window', whose == ['Nothing is late or due today.'] * 2 + ['1 document is late.'] * 2 and stays == 'table|Harbour Card|2027-02', (whose, stays))
    about = (words(left, '.notes'), words(lost, '.notes'))
    if lost.locator('.notes button').count():
        lost.locator('.notes button').click()
    say('a note that counts for nothing is told, and can be deleted', f"1 note at this address was made under the title \"{data['title']}\"" in about[0] and 'Harbour Card, February 2027: Arrived Thu, 25 Feb 2027' in about[1] and lost.locator('.notes').is_hidden() and lost.evaluate(held) == 'H2', about)
    ctx.close()

    # ---- what is chosen
    page = draw()
    page.locator('.filters select').nth(1).select_option('due')
    page.locator('.filters select').nth(0).select_option('Harbour Card')
    page.locator('[data-go=later]').click()
    address = page.url.split('#')[1]
    shown = lambda p: p.evaluate("[document.querySelectorAll('tbody tr').length, document.querySelector('.bar h2 span').textContent, ...[...document.querySelectorAll('.filters select')].map((s) => s.value), document.querySelectorAll('.steps ul li').length]")
    other = draw(place=f'#{address}')
    say('filters and month stand in the address, and the address brings them back', address == 'sender=Harbour+Card&state=due&month=2027-03' and shown(page) == [1, 'March 2027', 'Harbour Card', 'due', 2] == shown(other) and heading(page) == '4 documents are late. 2 are due now.', (address, shown(page), shown(other)))
    empty = [words(other, '.days > p')]
    other.evaluate("location.hash = 'state=processed'")
    other.wait_for_function("document.querySelectorAll('tbody tr').length === 10")
    empty.append(words(other, '.steps > p'))
    other.evaluate("location.hash = 'sender=Safety+certificate%2C+Heron&month=2027-02'")
    other.wait_for_function("document.querySelectorAll('tbody tr').length === 1")
    empty.append(words(other, '.days > p'))
    say('while something is chosen, an empty part speaks of the choice', empty == ['In this month nothing fits what you have chosen above.', 'Until Mon, 12 Apr 2027 no step fits what you have chosen above.', 'In this month nothing fits what you have chosen above.'], empty)
    other.evaluate("location.hash = 'sender=Nobody&state=late'")
    other.wait_for_function("document.querySelectorAll('tbody tr').length === 4")
    say('an address that names nobody is told', 'is left out: "Nobody"' in words(other, '.said'), words(other, '.said'))
    other.close()
    page.locator('.cell.due').first.click()
    refusals = page.evaluate("""() => { const e = document.querySelector('dialog [name=arrived]'); e.type = 'text'; return ['yesterday', '2027-02-29', '2027-03-01', '2027-02-26'].map((v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); return e.validationMessage; }); }""")
    page.keyboard.press('Escape')
    say('where a browser takes the day as plain text, the page refuses what is no day or after today', all('2027-02-26' in r for r in refusals[:3]) and refusals[3] == '', refusals)
    say('no error on the way', not page.wrong, page.wrong[:3])
    page.close()
    ctx = browser.new_context(timezone_id='UTC')
    page = ctx.new_page()
    page.clock.install(time='2027-02-28T23:55:00Z')
    text = json.dumps({**{k: v for k, v in data.items() if k != 'today'}, 'months': {'back': 1, 'count': 3}, 'senders': [sender(day='last')]})
    page.route('**/data.json', lambda r: r.fulfill(content_type='application/json', body=text))
    page.route('**/data.csv', lambda r: r.fulfill(content_type='text/csv', body=HEAD))
    page.goto(f'{base}/document-calendar/index.html')
    page.wait_for_function(ready)
    page.locator('.cell').first.focus()
    nights = [words(page, '.now p')]
    kept = []
    for wait in (600, 24 * 3600):
        page.clock.fast_forward(wait * 1000)
        page.wait_for_timeout(100)
        nights.append(words(page, '.now p'))
        kept.append(page.evaluate(held))
        page.locator('[data-go=later]').focus()
    say('at midnight the page goes on to the new day by itself, every night, and the focus stays', nights == ['On Sun, 28 Feb 2027, in the months from January 2027 to March 2027.', 'On Mon, 1 Mar 2027, in the months from February 2027 to April 2027.', 'On Tue, 2 Mar 2027, in the months from February 2027 to April 2027.'] and kept == ['table|A|2027-03', 'later'], (nights, kept))
    ctx.close()

    # ---- sizes, letters from the right, many senders
    right = {'dir': 'rtl', 'lang': 'he', 'words': {**data['words'], 'states': {'late': 'באיחור', 'due': 'לתשלום', 'arrived': 'הגיע', 'expected': 'צפוי', 'processed': 'טופל', 'none': 'לא צפוי'}}}
    german = {'lang': 'de', 'words': {**data['words'], 'dueDay': 'Fälligkeitstag von', 'states': {'late': 'Überschritten', 'due': 'Fällig', 'arrived': 'Eingegangen', 'expected': 'Erwartet', 'processed': 'Verarbeitet', 'none': 'Nicht erwartet'}, 'step': {'ask': 'Nachfragen', 'now': 'Jetzt fällig', 'process': 'Verarbeiten', 'grace': 'Letzter Tag der Nachfrist', 'due': 'Wird fällig', 'end': 'Vereinbarung endet'}}}
    long = {'title': LONG, 'text': LONG, 'senders': [{**s, 'name': f'{LONG} {i}', 'kind': LONG, 'document': LONG} for i, s in enumerate(data['senders'])]}
    cases = {'as it is': ({}, rows), 'no sender': ({'senders': []}, HEAD), 'one sender': ({'senders': [sender()]}, HEAD), '500 senders': ({'senders': many}, HEAD), 'very long words': (long, HEAD), 'longer words for the states': (german, rows),
             'longer words on every day': ({**german, 'senders': [sender(f'S{d}', d) for d in range(1, 29)]}, '\n'.join([HEAD, *[f'S{d},2027-02,2027-02-{d:02d},' for d in range(1, 29)]])), 'from the right': (right, rows)}
    for what, (own, csv) in cases.items():
        found = {}
        for width in (1440, 768, 390, 320):
            page = draw(own, csv, width=width)
            page.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })") if what != '500 senders' else None
            # Nothing is wider than the window or cut off beside it (the table and the days of a month may scroll in their own boxes), and no sign than its day or cell; a name stands beside its sign, neither touching it nor far from it, no word of a sign is broken in two, each day stands below its weekday; the present month is in sight beside the names.
            page.evaluate(calm)
            found[width] = page.evaluate("""() => { const box = document.createRange(); const seen = [...document.querySelectorAll('main *')].filter((e) => e.checkVisibility() && !e.closest('.unseen')); const inside = (e, a, b) => { const r = e.getBoundingClientRect(); return r.left >= a - 1 && r.right <= b + 1; };
              const out = seen.filter((e) => !e.closest('.wide, .month > *') && !inside(e, 0, innerWidth)).length + seen.filter((e) => e.matches(':is(.day, .cell) .sign')).filter((e) => { const r = e.closest('.day, .cell').getBoundingClientRect(); return !inside(e, r.left, r.right); }).length;
              const loose = seen.filter((e) => e.matches('.sign + *')).filter((e) => { const [a, b] = [e.previousElementSibling, e.querySelector('bdi') ?? e].map((x) => x.getClientRects()[0]); const gap = a && b && b.top < a.bottom - 2 && a.top < b.bottom - 2 ? Math.max(a.left - b.right, b.left - a.right) : 9; return gap < 3 || (e.closest('.day') && gap > 80); }).length;
              const heads = [...document.querySelectorAll('.weekdays span')].map((e) => e.getBoundingClientRect()); const beside = heads[0]?.width ? [...document.querySelectorAll('.days ol > li')].filter((e) => { const r = e.getBoundingClientRect(); return !heads.some((h) => Math.abs(h.left - r.left) < 2 && Math.abs(h.right - r.right) < 2); }).length : 0;
              const broken = beside + seen.filter((e) => e.matches('.sign span')).filter((e) => { box.selectNodeContents(e); return new Set([...box.getClientRects()].map((r) => Math.round(r.top))).size > e.textContent.trim().split(/\\s+/).length; }).length;
              return [document.documentElement.scrollWidth - innerWidth, out, loose, broken]; }""") + [page.evaluate(present)]
            if page.wrong:
                found[width] = page.wrong[:2]
            page.screenshot(path=str(OUT / f"document-calendar-{what.replace(' ', '-')}-{width}.png"), full_page=what != '500 senders')
            page.close()
        check(f'document-calendar, {what}: fits at four widths, no word broken, the present month in sight', all(f == [0, 0, 0, 0, True] for f in found.values()), found)
    order = {}
    for width in (1440, 768, 390, 320):
        page = draw(width=width)
        order[width] = page.evaluate("[...document.querySelectorAll('main > :is(section, .filters)')].filter((e) => e.getClientRects().length).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((e) => e.dataset.place ?? 'filters').join(' ')")
        page.close()
    say('on a phone the table comes before the explanation of the signs', list(order.values()) == ['now legend filters table days steps'] * 2 + ['now filters table legend days steps'] * 2, order)
    for way, own in (('left', german), ('right', right)):
        page = draw(own, width=390)
        stands = lambda: page.evaluate(calm) and page.evaluate(f"[{present}, Math.round(Math.abs(document.querySelector('.wide').scrollLeft))]")
        turned = [stands()]
        for width, height in ((844, 390), (390, 844)) * 2:
            page.set_viewport_size({'width': width, 'height': height})
            page.wait_for_function(f'innerWidth === {width}')
            turned.append(stands())
        page.add_style_tag(content='html { font-size: 125%; }')
        larger = stands()
        page.evaluate("document.querySelector('.wide').scrollLeft = 0")
        page.set_viewport_size({'width': 400, 'height': 844})
        moved = stands()
        say(f'read from the {way}: on a phone that is turned and with larger letters the present month gets its place again, and a table that was moved stays where it is', all(s[0] for s in (*turned, larger)) and turned[0] == turned[2] == turned[4] and larger[1] > turned[0][1] and moved == [False, 0], (turned, larger, moved))
        page.close()
    reached = []
    for (own, csv), width in ((cases['longer words on every day'], 768), *((cases['as it is'], w) for w in (1440, 768, 390))):
        page = draw(own, csv, width=width)
        page.evaluate(calm)
        page.locator('[data-go=later]').focus()
        page.keyboard.press('Tab')
        page.keyboard.press('ArrowRight')
        page.wait_for_timeout(300)
        reached.append(page.evaluate("(() => { const box = document.querySelector('.month'); return [box === document.activeElement, box.tabIndex, box.scrollLeft > 0]; })()"))
        page.close()
    say('a month that is wider than its part of the page moves by keyboard; one that fits is no stop for Tab', reached == [[True, 0, True]] + [[False, -1, False]] * 3, reached)
    for width, own, on, back in ((390, {}, 'ArrowRight', 'ArrowLeft'), (320, {}, 'ArrowRight', 'ArrowLeft'), (390, right, 'ArrowLeft', 'ArrowRight')):
        page = draw(own, width=width)
        edges = lambda: page.evaluate("['before', 'after'].map((c) => document.querySelector('.frame').classList.contains(c))")
        hints = [edges()]
        cell(page, 'Quayside Bank, current account', '2027-02').focus()
        part = []
        for key in [on] * 4 + [back] * 11 + [on]:
            page.keyboard.press(key)
            part.append((page.evaluate(held).split('|')[-1], page.evaluate(seen)))
            if part[-1][0] in ('2027-06', '2026-07'):
                page.wait_for_timeout(100)
                hints.append(edges())
        say(f"{width} px{', from the right' if own else ''}: the arrow keys keep the focused month wholly in sight, and the edges show where the table goes on", [m for m, _ in part] == [*year[8:], *reversed(year[:11]), year[1]] and all(p >= 99 for _, p in part) and hints == [[True, True], [True, False], [False, True]], (part, hints))
        page.close()
    big = {}
    for width in (390, 320):
        page = draw(width=width)
        page.add_style_tag(content='html { font-size: 200%; }')
        big[width] = page.evaluate("(() => { const names = document.querySelector('thead th').getBoundingClientRect(); const box = document.querySelector('.wide').getBoundingClientRect(); return [document.documentElement.scrollWidth - innerWidth, names.width < box.width / 2, [...document.querySelectorAll('.day li bdi')].filter((e) => e.getBoundingClientRect().width < 60).length]; })()")
        page.close()
    say('letters twice as large: nothing is wider than the window, the names leave room for the months, and no name stands in a strip', all(b == [0, True, 0] for b in big.values()), big)
    page = draw({'senders': many}, HEAD)
    page.locator('.table > button').click()
    say('all of 500 senders on request, the focus on the first new one', page.locator('tbody tr').count() == 500 and page.evaluate(held) == 'table|Sender 050|2026-07', (page.locator('tbody tr').count(), page.evaluate(held)))
    page.close()
    for theme in ('light', 'dark', 'auto'):
        page = draw({'theme': theme}, color_scheme='dark' if theme == 'auto' else 'light', reduced_motion='reduce')
        low, below = page.evaluate(CONTRAST), page.evaluate(edge)
        page.locator('.cell.late').first.click()
        moving = page.evaluate('document.getAnimations().length')
        inside = page.evaluate(CONTRAST)
        page.screenshot(path=str(OUT / f'document-calendar-{theme}-open.png'))
        page.keyboard.press('Escape')
        page.emulate_media(media='print')
        dark = page.evaluate("(() => { const n = (e) => getComputedStyle(e).color.match(/\\d+/g).slice(0, 3).reduce((a, v) => a + Number(v), 0); return [Math.max(...[...document.querySelectorAll('main .sign, main .small, main h2, main .cell')].map(n)), [...document.querySelectorAll('.filters select, main button:not(.cell, .name)')].filter((e) => e.getClientRects().length).length]; })()")
        page.set_viewport_size({'width': 1046, 'height': 718})  # an A4 sheet on its side between its margins
        wide = page.evaluate("[document.querySelector('table').getBoundingClientRect().right <= innerWidth + 1, [...document.querySelectorAll('.cell .sign')].filter((e) => e.getBoundingClientRect().right > e.closest('td').getBoundingClientRect().right + 1).length]")
        check(f'document-calendar {theme}: every text can be read, under the shadow at the edge of the table too, nothing moves with reduced motion, on paper dark on white, without controls, twelve months wide', not low['out'] and not inside['out'] and below[0] >= 4.5 and below[1] >= 3 and moving == 0 and dark[0] < 400 and dark[1] == 0 and wide == [True, 0], (low['out'][:4], inside['out'][:4], below, moving, dark, wide))
        page.close()
    page = draw(forced_colors='active')
    lined = page.evaluate("(() => { const wide = (at) => parseFloat(getComputedStyle(document.querySelector(at)).borderTopWidth); const own = document.body.appendChild(document.createElement('i')); own.style.color = 'rgb(1, 2, 3)'; const sets = getComputedStyle(own).color !== 'rgb(1, 2, 3)'; own.remove(); return [matchMedia('(forced-colors: active)').matches, Math.min(wide('.cell.late'), wide('.cell.due')) - wide('.cell.expected'), wide('.cell.late .sign'), wide('.now .sign.late'), getComputedStyle(document.querySelector('.day[aria-current]')).outlineStyle, sets, new Set([...document.querySelectorAll('.legend .sign, .legend .sign .ki')].map((e) => getComputedStyle(e).color)).size]; })()")
    page.screenshot(path=str(OUT / 'document-calendar-forced-colours.png'), full_page=True)
    page.close()
    say('where the system sets the colours, lines set apart what is late or due, and today', lined[0] and lined[1] >= 1 and lined[2] == 0 and lined[3] >= 1 and lined[4] == 'solid' and (lined[5:] == [True, 1] or not lined[5] and browser.browser_type.name == 'webkit'), lined)  # WebKit says that the system sets the colours, but sets none
    # On paper nothing can be opened: folded lists are whole and may go on on the next sheet, rows that are left out are counted, and no word is broken in two, however many months there are.
    paper = {}
    for what, own in {'12 months': {}, '24 months': {'months': {'first': '2025-09', 'count': 24}}, '36 months': {'months': {'first': '2025-01', 'count': 36}}, '500 senders': {'senders': many}}.items():
        page = draw(own, HEAD if 'senders' in own else rows)
        page.emulate_media(media='print')
        page.set_viewport_size({'width': 1046, 'height': 718})
        paper[what] = page.evaluate("""() => { const hidden = [...document.querySelectorAll('.now li, .steps li, .day li')].filter((e) => !e.checkVisibility() || !e.getClientRects().length).length; const box = document.createRange();
          const broken = [...document.querySelectorAll('.cell .sign span, .cell .small, thead th span, thead small')].filter((e) => { if (!e.checkVisibility() || e.closest('.unseen')) return false; box.selectNodeContents(e.firstChild ?? e); return new Set([...box.getClientRects()].map((r) => Math.round(r.top))).size > e.textContent.trim().split(/\\s+/).length; }).map((e) => e.textContent); const rest = document.querySelector('.rest');
          return [hidden, [...document.querySelectorAll('summary')].filter((e) => e.checkVisibility()).length, broken.length, document.querySelector('table').getBoundingClientRect().right <= innerWidth + 1, rest?.checkVisibility() ? rest.textContent : null, document.querySelectorAll('.steps details li').length > 0, [...document.querySelectorAll('.now li *, .steps ul li *')].filter((e) => getComputedStyle(e).breakAfter === 'avoid').length]; }""")
        page.close()
    say('on paper folded lists are whole, no word is broken, and rows that are left out are counted', paper == {'12 months': [0, 0, 0, True, None, True, 0], '24 months': [0, 0, 0, True, None, True, 0], '36 months': [0, 0, 0, True, None, True, 0], '500 senders': [0, 0, 0, True, '450 more', True, 0]}, paper)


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
        server = Server(('127.0.0.1', 0), partial(Quiet, directory=folder))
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
        calendar(browser, base, Path(folder), check)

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
    sys.exit(1 if failed or len(results) < 4 * len(recipes) + 54 + len(FILES) + len(WRONG) + len(DUE) + 66 else 0)


if __name__ == '__main__':
    main()
