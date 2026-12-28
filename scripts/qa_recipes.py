#!/usr/bin/env python3
"""Check of the recipes in headless Chromium without a network: every recipe is started into a folder of its own with start_page.py, served
from there, and opened at 1440 and 390 px: all files found, no error, one main heading, nothing wider than the window, each part drawn. Then
the sites in dark, addresses with a #place, the review queue (order, numbers, marks, address, keyboard, other data, files, paper), a mistake in data.json, no web server, and index.html after write.mjs without script.

Requires pypdf besides Playwright. Usage: python scripts/qa_recipes.py     (pictures and report: .qa-output/recipes/)
"""
import csv as tables
import io
import json
import random
import re
import subprocess
import sys
import tempfile
from datetime import date, datetime, timezone
from decimal import Decimal
from fractions import Fraction
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

from qa_kit_site import CONTRAST

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'recipes'
# What must be on the page: selector and how many at least.
PARTS = {'dashboard': [('.figures > div', 4), ('.chart svg', 3), ('.table tbody tr', 10), ('.filters select', 2)], 'review-queue': [('.row', 30), ('.group', 4), ('.pill', 5), ('.mark', 3)], 'pictures': [('[data-picture]', 3), ('[data-picture] svg', 3)], 'project-page': [('.ku-figures > div', 4), ('#plan .ks', 1), ('#where .kx-draw', 1), ('#decision svg', 1), ('details', 2)], 'public-site': [('.ku-steps li', 4), ('form.kf', 1), ('.kf-field', 5)], 'article': [('.ku-contents a', 4), ('.ku-table', 1), ('.kp-code', 1), ('.ku-notes li', 3)], 'calculator': [('.kf-result strong', 1), ('.kf-slide', 1)], 'comparison': [('.ku-compare tbody tr', 6), ('.ku-tag', 5)], 'talk': [('section', 6)], 'report': [('table', 1), ('h2', 3)]}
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
         'an id with a space too many': ('review-queue', lambda s: s.replace('"id": "Q-02"', '"id": "Q-01 "', 1), 'items[1].id is "Q-01 ", and another item writes "Q-01"'),
         'an id in another capital': ('review-queue', lambda s: s.replace('"id": "Q-02"', '"id": "q-01"', 1), 'items[1].id is "q-01", and another item writes "Q-01"'),
         'an id with a sign that nobody sees': ('review-queue', lambda s: s.replace('"id": "Q-02"', '"id": "Q-01\u200b"', 1), 'items[1].id is "Q-01\\u200b", and another item writes "Q-01"'),
         'a kind written in two ways': ('review-queue', lambda s: s.replace('"kind": "Area"', '"kind": "area"', 1), 'and another item writes "area"; write it the same way in both places'),
         'a person with two spaces between the names': ('review-queue', lambda s: s.replace('"person": "Ines Calloway"', '"person": "Ines  Calloway"', 1), 'and another item writes "Ines  Calloway"'),
         'a number of 16 digits': ('review-queue', lambda s: s.replace('"value": 5960', '"value": 9007199254740991', 1), 'items[0].compare.values[1].value has more than 15 digits'),
         'a negative number of 16 digits': ('review-queue', lambda s: s.replace('"value": 5960', '"value": -9007199254740991', 1), 'items[0].compare.values[1].value has more than 15 digits'),
         'a tolerance of 16 digits': ('review-queue', lambda s: s.replace('{ "percent": 2 }', '{ "amount": 1000000000000000 }', 1), 'items[0].compare.tolerance.amount has more than 15 digits'),
         'a day that is not there': ('review-queue', lambda s: s.replace('"due": "2027-03-05"', '"due": "2027-02-30"', 1), 'items[1].due must be a day such as'),
         'a word that is missing': ('review-queue', lambda s: s.replace('"nextWaiting": "Next one waiting",', '', 1), 'words.nextWaiting must be a text'),
         'a word with a wrong place': ('review-queue', lambda s: s.replace('{n} of {all} items', '{m} of {all} items', 1), 'words.shown has {m}; it can fill {n}, {all}'),
         'a word that leaves out its place': ('review-queue', lambda s: s.replace('"needed": "Needed {date}"', '"needed": "Needed"', 1), 'words.needed leaves out {date}'),
         'two states with one name': ('review-queue', lambda s: s.replace('"returned": "Sent back"', '"returned": "accepted"', 1), 'states: two states have the same name, "accepted"'),
         'a version written in two ways': ('review-queue', lambda s: s.replace('"version": "C", "page": 1, "place": "plan, north half"', '"version": "c", "page": 1, "place": "plan, north half"', 1), 'items[0].sources[0].version is "c", and "sources" writes "C" for C-204'),
         'an item with nothing found': ('review-queue', lambda s: s.replace('["Measured inside the edging stones."]', '[]', 1), 'items[25].found must hold at least one text'),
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
    'one bad cell in a column': (lines('Date,Route,V,W', [f'{d},A,5,2' for d in TEN] + ['2026-11-09,A,about 7,2']), {'figures': [{'label': 'Sum', 'value': 'V'}, {'label': 'Good', 'value': 'W'}, {'label': 'Cells', 'value': 'V', 'how': 'count'}], 'charts': [{'type': 'line', 'title': 'Bad', 'value': 'V'}, {'type': 'line', 'title': 'Fine', 'value': 'W'}]}, [], ['the first in line 42: "about 7"', 'cannot be worked out: the column "V" holds texts', 'Good 82', 'Cells 41', 'This chart cannot be drawn', '41 rows', '!could not be drawn']),
    'a year in bars side by side': (lines('Date,Route,V', [f'2026-{m:02d}-{d:02d},R{z},1' for m in range(1, 13) for d in range(1, 29) for z in range(3)]), {'charts': [{'type': 'bar', 'title': 'Bars', 'value': 'V', 'split': 'Route'}]}, [], ['Sum 1,008', '!cannot be drawn', '!could not be drawn']),
    'the answer that was proposed': (lines('Date,Route,V,Kurs', [f'{d},A,"12,50",1.08' for d in TEN]), {'read': {'decimal': ','}, 'figures': [{'label': 'Sum', 'value': 'V'}, {'label': 'Kurs', 'value': 'Kurs', 'how': 'mean'}]}, [], ['Sum 500', 'Kurs 1.08', '!Please check', '!cannot be worked out']),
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
    exact = lambda v: Decimal(str(v))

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
            room = lambda v: exact(t['percent']) * abs(exact(v)) / 100 if 'percent' in t else exact(t['amount'])
            over = any(abs(exact(first) - exact(v)) > room(v) for v in others)
            apart = lambda v: Fraction(abs(exact(first) - exact(v)))
            share = lambda v: apart(v) / Fraction(abs(exact(v)))
            far = share(max(others, key=share if 'percent' in t else apart)) if others else -1  # of several values the one that is furthest away by what the tolerance counts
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
    want = {'Q-01': '7.7 % apart, 2 % allowed', 'Q-02': '2 piles apart, 0 allowed', 'Q-08': 'Not the same', 'Q-10': 'Not known: In the bill', 'Q-13': 'There is nothing to compare it with', 'Q-04': 'C-204: version B here, C is current; 10.3 % apart, 2 % allowed', 'Q-29': 'No difference'}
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
                then = page.evaluate(QUEUE)
                wrong += [(at, value, i, k, len(then['rows']))] if len(then['rows']) != k else []
                wrong += [(at, value, i, 'the number in the menu', then['kind'][at])] if dict(then['kind'][at])[value] != k else []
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
    hint = page.locator('.keys').is_visible()
    page.locator('.row[aria-current]').focus()
    page.keyboard.press('ArrowDown')
    used = page.evaluate("(() => { const k = document.querySelector('.keys').getBoundingClientRect(); const r = document.activeElement.getBoundingClientRect(); return [getComputedStyle(document.querySelector('.keys')).visibility, k.bottom <= innerHeight, r.bottom <= k.top || r.top >= k.bottom]; })()")
    check('review-queue: what the keys do stands in the list while somebody moves in it, and covers no row that has the focus', not hint and used == ['visible', True, True], (hint, used))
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
        over = page.evaluate("(() => { const p = document.querySelector('.panel'); const r = p.getBoundingClientRect(); return [r.left, r.top, r.width, r.height, p.getAttribute('role'), p.contains(document.activeElement), document.getAnimations().length, Boolean(document.querySelector('.queue').closest('[inert]'))]; })()")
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
    page.wait_for_timeout(1100)  # the second click of the first double click is no longer waited for
    page.locator('.mark').first.click()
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
        hid += page.evaluate("(() => { const r = document.querySelector('.row[aria-current]').getBoundingClientRect(); const q = document.querySelector('.queue').getBoundingClientRect(); return r.top < q.top - 1 || r.bottom > Math.min(q.bottom, innerHeight) + 1 ? [[document.querySelector('h2#open-item .id').textContent, r.top, r.bottom, q.top, q.bottom]] : []; })()")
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
                    if what == 'from right to left' and width == 390:
                        turned = page.locator('.back .turns').evaluate('(e) => getComputedStyle(e).transform')
                    if what == 'from right to left' and width == 1440:
                        sides = page.evaluate("[document.querySelector('.panel').getBoundingClientRect().right < document.querySelector('.queue').getBoundingClientRect().left, document.querySelector('.gap').textContent.includes('\u2066+')]")
                page.close()
        check(f'review-queue {what}: nothing leaves the window at 1440, 768, 390 and 320 px', not bad, bad[:4])
    check('review-queue: read from the right the panel stands on the left, the arrow of "back" turns, numbers keep their sign in front', all(sides) and turned.startswith('matrix(-1'), (sides, turned))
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

    # Paper, at its own width: the open item and the whole note are there, the buttons are not, dark is light. What was opened by hand stays open though paper is narrow.
    page = look('review-queue', lambda s: s.replace('"theme": "light"', '"theme": "dark"'))
    mark(page, 'Sent back').click()
    note(page).fill('First line\nsecond line')
    page.emulate_media(media='print')
    page.set_viewport_size({'width': 700, 'height': 1000})
    page.wait_for_timeout(200)
    paper = page.evaluate("(() => { const s = (q) => getComputedStyle(document.querySelector(q)); const e = document.querySelector('.evidence'); return { item: document.querySelector('.panel').hidden, moves: s('.panel').animationName, place: s('.panel').position, ink: s('.title').color, note: s('.written').display, tools: s('.tools').display, back: s('.back').display, list: s('.queue').overflowY, low: e.scrollHeight - e.clientHeight, under: document.querySelector('.panel').getBoundingClientRect().top >= document.querySelector('.queue').getBoundingClientRect().bottom }; })()")
    check('review-queue on paper: the open item stands after the list, in dark ink, with the note', paper == {'item': False, 'moves': 'none', 'place': 'static', 'ink': 'rgb(27, 36, 48)', 'note': 'block', 'tools': 'none', 'back': 'none', 'list': 'visible', 'low': 0, 'under': True}, paper)
    page.close()


# What the queue tells, part by part: every function opens its own pages and can be run alone.
READY = "document.documentElement.dataset.ready === '1' || document.querySelector('[role=alert]')"
OPENED = "document.querySelector('.panel').hidden ? null : document.querySelector('h2#open-item .id').textContent"
HITS = "[...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).map((r) => r.querySelector('.id').textContent)"
WHY = "Object.fromEntries([...document.querySelectorAll('.row')].map((r) => [r.querySelector('.id').textContent, [r.closest('.group').classList[1], r.querySelector('.why').textContent.replaceAll('\\u00a0', ' ')]]))"
# The letters of an element from left to right as they stand on the screen, whatever their order in the text.
AS_SEEN = """(e) => { const out = []; const r = document.createRange(); const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let t = walk.nextNode(); t; t = walk.nextNode()) for (let i = 0; i < t.length; i += 1) { r.setStart(t, i); r.setEnd(t, i + 1); const b = r.getBoundingClientRect(); if (b.width) out.push([b.left, t.data[i]]); } return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('').replaceAll('\\u00a0', ' '); }"""


def one_line(text):
    """A text without the marks of direction, with plain spaces."""
    return ' '.join(re.sub('[\u2066-\u2069]', '', text).replace('\u00a0', ' ').split())


def shown_day(day):
    d = date.fromisoformat(day)
    return f'{d.day} {d:%b} {d.year}'


def answer(body):
    """A handler that gives this data.json. It takes one argument: a second one, also one with a default, would be given the request."""
    return lambda route: route.fulfill(content_type='application/json', body=body)


def press(page, name):
    page.get_by_role('button', name=name, exact=True).click()


def files_of(page):
    """The marks as they leave the page: the rows of the CSV file, the JSON file."""
    out = []
    for name in ('Save as CSV', 'Save as JSON'):
        with page.expect_download() as got:
            press(page, name)
        out.append(Path(got.value.path()).read_text(encoding='utf-8-sig'))
    return list(tables.DictReader(io.StringIO(out[0], newline=''))), json.loads(out[1])


def queue_panel(browser, base, look, check, source):
    """Everything data.json says of an item stands in the panel, and the search finds all of it."""
    data = json.loads(source)
    page = look('review-queue', lambda s: s)
    told = page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('.row')].map((r) => { r.click(); const p = document.querySelector('.panel'); return [r.querySelector('.id').textContent, { all: p.innerText, heads: [...p.querySelectorAll('h3')].map((h) => h.textContent), drawn: [...p.querySelectorAll('.sketch svg text')].map((t) => t.textContent),
      lines: [...p.querySelectorAll('.facts dd, .values dt, .values dd > *, .verdict, .more p, .more li > *, figcaption, .sketch svg text')].map((e) => [...e.childNodes].filter((n) => n.nodeName !== 'A' || e.nodeName !== 'FIGCAPTION').map((n) => n.textContent).join('')).filter((t) => t.trim()) }]; }))""")
    absent = []
    for it in data['items']:
        want = [it['title'], it['kind'], it['person'], it.get('waits', ''), *it['found'], it.get('picture', {}).get('caption', '')] + ([shown_day(it['due'])] if 'due' in it else [])
        for s in it['sources']:
            now = data['sources'][s['id']]
            current = s['version'] == now['version']
            want += [f"{s['id']} {now['title']}", f"version {s['version']}{' of ' + shown_day(now['date']) if current else ''}, page {s['page']}{', ' + s['place'] if 'place' in s else ''}"] + ([] if current else [f"Current is version {now['version']} of {shown_day(now['date'])}"])
        want += [x for h in it['history'] for x in (shown_day(h['date']), h['text'])]
        for v in it.get('compare', {}).get('values', []):
            want += [v['label'], 'Not known' if v['value'] is None else v['value'] if isinstance(v['value'], str) else f"{v['value']:,} {it['compare']['unit']}"]
        text = one_line(told[it['id']]['all'])
        heads = ['The values', 'What was found', *(['In a picture'] if 'picture' in it or 'diagram' in it else []), 'Where it comes from', 'History']
        absent += [(it['id'], w) for w in want if one_line(w) not in text] + ([] if told[it['id']]['heads'] == heads else [(it['id'], told[it['id']]['heads'])])
        words = ' '.join(told[it['id']]['drawn'])
        absent += [(it['id'], n['label']) for n in it.get('diagram', {}).get('nodes', []) if any(w not in words for w in n['label'].split())]
    check('review-queue: the panel holds everything that data.json says of an item, each number as it is written there', not absent, absent[:6])
    # Line by line: what can be read in the panel is found in the list.
    lost = page.evaluate("""(told) => { const box = document.querySelector('input[type=search]'); const out = []; let n = 0; for (const [id, { lines }] of Object.entries(told)) for (const line of new Set(lines)) { box.value = line; box.dispatchEvent(new Event('input')); n += 1; const row = [...document.querySelectorAll('.row')].find((r) => r.querySelector('.id').textContent === id); if (!row.getClientRects().length) out.push([id, line]); } return [n, out]; }""", told)
    box = page.locator('input[type=search]')
    hits = {}
    for words in ('Stainless', '1.4462', 'C35/45', '6,418', '6418', 'line 2.10', '12 Mar', 'counted twice', 'hatched strip', 'storm drainage', '-14 m2', 'Height on section B', 'no such words'):
        box.fill(words)
        hits[words] = page.evaluate(HITS)
    storm = [it['id'] for it in data['items'] if any(s['id'] in ('C-310', 'C-311') for s in it['sources'])]
    want = {'Stainless': {'Q-08'}, '1.4462': {'Q-08'}, 'C35/45': {'Q-27'}, '6,418': {'Q-01'}, '6418': {'Q-01'}, 'line 2.10': {'Q-01'}, 'counted twice': {'Q-02'}, 'hatched strip': {'Q-01'}, 'storm drainage': set(storm), '-14 m2': {'Q-18'}, 'Height on section B': {'Q-03'}, 'no such words': set()}
    check('review-queue: the search finds every line that the panel shows, and nothing for what is not there', lost[0] > 300 and not lost[1] and all(v <= set(hits[k]) for k, v in want.items()) and not hits['no such words'] and len(hits['1.4462']) == len(hits['hatched strip']) == 1 and {it['id'] for it in data['items'] if it.get('due') == '2027-03-12'} <= set(hits['12 Mar']), (lost[0], lost[1][:5], hits))
    page.close()


def queue_old(browser, base, look, check, source):
    """Marks whose items have changed since: told in the list beside a long note, counted, found, and on the way of "Next one waiting"."""
    changed = json.loads(source)
    for i in (0, 2):
        changed['items'][i]['compare']['values'][1]['value'] = 3000
    for i in (19, 27):
        changed['items'][i]['found'] = 'Measured again.'
    marked = {'Q-01': 0, 'Q-02': 0, 'Q-03': 0, 'Q-20': 2, 'Q-28': 1}  # which of the three marks each gets
    old = [i for i in ranked(changed) if i in marked and i != 'Q-02']
    told = 'Checked against the drawing on Tuesday; the bus bay belongs to it, and the bill will be corrected with its next issue, as was agreed at the meeting on site.'
    # Is every letter of it inside all boxes that cut something off, and nothing over it?
    seen = """(id) => { const row = [...document.querySelectorAll('.row')].find((r) => r.querySelector('.id').textContent === id); row.scrollIntoView({ block: 'center' }); const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT); let t = walk.nextNode(); while (t && !t.data.includes('The item has changed since your mark.')) t = walk.nextNode(); if (!t) return 'not there'; const range = document.createRange(); const from = t.data.indexOf('The item has changed'); range.setStart(t, from); range.setEnd(t, from + 36); const boxes = [...range.getClientRects()]; if (!boxes.length) return 'not there';
      for (let e = t.parentElement; e !== document.body; e = e.parentElement) if (e.getClientRects().length && getComputedStyle(e).overflowY !== 'visible') { const b = e.getBoundingClientRect(); if (boxes.some((r) => r.top < b.top - 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1 || r.right > b.right + 1)) return `cut off by ${e.className}`; } return t.parentElement.parentElement.querySelector('svg') ? '' : 'without a sign'; }"""
    for width, height in ((1440, 900), (390, 844)):
        page = look('review-queue', lambda s: s, viewport={'width': width, 'height': height}, reduced_motion='reduce')
        for id_, which in marked.items():
            page.goto(f'{base}/review-queue/index.html#item={id_}')
            page.wait_for_function(f"!document.querySelector('.panel').hidden && document.querySelector('h2#open-item .id').textContent === '{id_}'")
            page.locator('.mark').nth(which).click()
            page.get_by_label('Your note', exact=True).fill(told)
        page.unroute('**/data.json')
        page.route('**/data.json', answer(json.dumps(changed)))
        page.goto(f'{base}/review-queue/index.html?again')
        page.wait_for_function(READY)
        cut = {i: page.evaluate(seen, i) for i in marked}
        check(f'review-queue {width} px: an old mark is told in the list whatever the length of the note', cut == {**dict.fromkeys(old, ''), 'Q-02': 'not there'}, cut)
        page.locator('input[type=search]').fill('has changed since')
        hits = page.evaluate(HITS)
        page.locator('input[type=search]').fill('')
        way = []
        if width >= 960:
            for _ in range(29):
                press(page, 'Next one waiting')
                way.append(page.evaluate(OPENED))
        else:
            page.locator('.row').first.click()
            page.wait_for_timeout(1100)
            for _ in range(29):
                press(page, 'Next one waiting')
                way.append(page.evaluate(OPENED))
            press(page, 'Back to the list')
            page.wait_for_function("document.querySelector('.panel').hidden")
            page.wait_for_timeout(1100)
        check(f'review-queue {width} px: the search finds the old marks, and "next one waiting" stops at them but not at a mark that still holds', hits == old and set(old) <= set(way) and 'Q-02' not in way and len(set(way)) == 29, (hits, way))
        # The way from the head of the page goes through all of them in the order of the list. A filter stays as long as it shows the next one.
        count = page.locator('.older').inner_text()
        got, wrong = [], []
        for state in ('waiting', 'accepted'):
            page.locator(f'.pill input[value={state}]').check()
            for _ in range(5):
                shown = page.evaluate(HITS)
                before = page.locator('.pill input:checked').get_attribute('value')
                page.locator('.older').click()
                got.append(page.evaluate(OPENED))
                if page.locator('.pill input:checked').get_attribute('value') != (before if got[-1] in shown else '') or width >= 960 and not page.evaluate(OPEN_ROW)[0]:
                    wrong.append((state, before, got[-1], page.evaluate(OPEN_ROW)))
                if width < 960:
                    page.wait_for_timeout(1100)
                    press(page, 'Back to the list')
                    page.wait_for_function("document.querySelector('.panel').hidden")
                    page.wait_for_timeout(1100)
        fine = count.strip() == 'Changed since your mark: 4' and not wrong and all(old.index(b) == (old.index(a) + 1) % 4 for a, b in zip(got, got[1:]))
        for id_ in old:
            page.goto(f'{base}/review-queue/index.html?again#item={id_}')
            page.wait_for_function(f"!document.querySelector('.panel').hidden && document.querySelector('h2#open-item .id').textContent === '{id_}'")
            page.wait_for_timeout(1100)
            page.locator('.mark').first.click()
        check(f'review-queue {width} px: the number of old marks stands beside that of the marks and leads to them, until each is marked again', fine and not page.locator('.older').is_visible() and not page.locator('.row .aged:not([hidden])').count(), (count, got, wrong, page.locator('.sum').inner_text()))
        page.close()


def queue_marks(browser, base, look, check, source):
    """A mark and a note in every place where they are told, and what makes a mark an old one."""
    data = json.loads(source)
    order = ranked(data)
    page = look('review-queue', lambda s: s)
    heard = lambda: page.locator('.heard').inner_text()
    page.locator('.row').filter(has_text='Q-01').click()
    page.locator('.mark').nth(1).click()
    said = [heard()]
    page.get_by_label('Your note', exact=True).fill('Ask the quarryman')
    in_row = page.locator('.row[aria-current]').inner_text()
    page.locator('input[type=search]').fill('QUARRYMAN')
    by_note = page.evaluate(HITS)
    page.locator('input[type=search]').fill('')
    press(page, 'Take the mark back')
    said.append(heard())
    after = page.evaluate("[[...document.querySelectorAll('.mark')].map((b) => b.getAttribute('aria-pressed')).join(), document.activeElement.textContent, document.querySelector('.row[aria-current] .state').textContent, document.querySelector('.after').textContent, Object.values(JSON.parse(Object.values(localStorage)[0])).map((m) => [m.state, m.note])]")
    check('review-queue: a note stands in its row and is found; a mark that is taken back is gone, and its note is not', 'Sent back' in in_row and 'Ask the quarryman' in in_row and by_note == ['Q-01'] and after == ['false,false,false', 'Accepted', 'Waiting', '', [[None, 'Ask the quarryman']]], (in_row, by_note, after))
    press(page, 'Item after')
    said.append(heard())
    following = order[order.index('Q-01') + 1]
    title = next(it['title'] for it in data['items'] if it['id'] == following)
    check('review-queue: a screen reader is told what a mark, taking it back and a step have done', said == ['Q-01: Sent back. Kept in this browser, not sent anywhere.', 'Q-01: the mark is taken back.', f'{following} {title}'] and page.locator('.heard').get_attribute('role') == 'status' and page.locator('.said').get_attribute('role') == 'status', said)
    page.locator('.row').nth(1).click()
    page.locator('.mark').first.click()
    page.locator('.row').first.click()
    press(page, 'Next one waiting')
    check('review-queue: "next one waiting" passes over an item that is marked', page.evaluate(OPENED) == order[2], (page.evaluate(OPENED), order[:3]))
    page.close()

    # The mark of Q-01 and the note alone on Q-02 were made for the item as it was. What of data.json may change without a word, and what not?
    page = look('review-queue', lambda s: s, '#item=Q-02')
    page.get_by_label('Your note', exact=True).fill('only a note')
    page.locator('.row').filter(has_text='Q-01').click()
    page.locator('.mark').first.click()

    def turned(value):
        return {k: turned(value[k]) for k in reversed(list(value))} if isinstance(value, dict) else [turned(v) for v in value] if isinstance(value, list) else value
    first = lambda d: d['items'][0]
    changes = {
        'keys in another order': (False, lambda d: d['items'].__setitem__(slice(0, 2), [turned(it) for it in d['items'][:2]])), 'the page of a source as a text': (False, lambda d: first(d)['sources'][0].update(page='1')), 'a line of the history more': (False, lambda d: first(d)['history'].append({'date': '2027-03-01', 'text': 'Looked at.'})),
        'a new version of the drawing': (True, lambda d: [d['sources'][k].update(version=v) for k, v in (('C-204', 'D'), ('S-120', 'D'))]), 'another text': (True, lambda d: [it['found'].append('And more.') for it in d['items'][:2]]), 'another value': (True, lambda d: [it['compare']['values'][1].update(value=6000) for it in d['items'][:2]]),
        'another tolerance': (True, lambda d: [it['compare'].update(tolerance={'percent': 9}) for it in d['items'][:2]]), 'another page': (True, lambda d: [it['sources'][0].update(page=9) for it in d['items'][:2]]), 'another title': (True, lambda d: [it.update(title='Something else') for it in d['items'][:2]])}
    wrong = []
    for what, (old, change) in changes.items():
        changed = json.loads(source)
        change(changed)
        page.unroute('**/data.json')
        page.route('**/data.json', answer(json.dumps(changed)))
        page.reload()
        page.wait_for_function(READY)
        got = [page.locator('.since').is_visible(), [page.locator('.row').filter(has=page.locator(f'.id:text-is("{k}")')).locator(x).all_inner_texts() for k, x in (('Q-01', '.aged:visible'), ('Q-01', '.note:visible'), ('Q-02', '.aged:visible'), ('Q-02', '.note:visible'))], {r['Item']: (r['Mark'], r['Changed since']) for r in files_of(page)[0]}]
        if got[0] != old or got[1] != [['The item has changed since your mark.'] if old else [], [], [], ['only a note']] or got[2] != {'Q-01': ('Accepted', 'yes' if old else ''), 'Q-02': ('Waiting', '')}:
            wrong.append((what, got))
    check('review-queue: a mark is old when the values, the sources or the text of its item have changed, not when the file is only written anew, and a note alone never is', not wrong, wrong[:3])
    page.close()


def queue_files(browser, base, look, check, source):
    """The files, west of Greenwich in the evening: the day and the clock are those of the page, and no mark is left behind."""
    context = browser.new_context(viewport={'width': 1440, 'height': 900}, timezone_id='America/Phoenix', accept_downloads=True)  # a clock that is never changed
    page = context.new_page()
    page.set_default_timeout(30000)
    page.clock.set_fixed_time(datetime(2026, 12, 28, 1, 30, tzinfo=timezone.utc))
    held = {'text': source}
    page.route('**/data.json', lambda r: r.fulfill(content_type='application/json', body=held['text']))
    page.goto(f'{base}/review-queue/index.html#item=Q-02')
    page.wait_for_function(READY)
    page.get_by_label('Your note', exact=True).fill('only a note')
    page.locator('.row').filter(has_text='Q-01').click()
    page.locator('.mark').nth(1).click()
    page.get_by_label('Your note', exact=True).fill('ask')
    shown = [one_line(t) for t in (page.locator('.row[aria-current] .meta').inner_text(), page.locator('.facts').inner_text(), page.locator('.history').inner_text(), page.locator('.after').inner_text())]
    rows, told = files_of(page)
    first = {'Item': 'Q-01', 'Quantity': 'Apron, asphalt for heavy vehicles', 'Kind': 'Area', 'Who checks': 'Ines Calloway', 'Needed': '2027-03-12', 'Mark': 'Sent back', 'Note': 'ask', 'Marked at': '2026-12-27T18:30:00-07:00', 'Changed since': ''}
    second = {'Item': 'Q-02', 'Quantity': 'Steel piles under the linkspan', 'Kind': 'Count', 'Who checks': 'Jonas Weir', 'Needed': '2027-03-05', 'Mark': 'Waiting', 'Note': 'only a note', 'Marked at': '', 'Changed since': ''}
    check('review-queue: a day of data.json is the same day everywhere, also west of Greenwich', shown[0] == 'Needed 12 Mar 2027 · Area · Ines Calloway' and 'Needed 12 Mar 2027' in shown[1] and shown[2].startswith('22 Feb 2027 Measured'), shown)
    check('review-queue: every column of the files holds what its name says, and the time is that of the page', rows == [second, first] and shown[3] == 'Marked 27 Dec 2026, 18:30' and told['taken'] == first['Marked at'] and told['marks'] == [{'id': 'Q-02', 'title': second['Quantity'], 'kind': 'Count', 'person': 'Jonas Weir', 'due': '2027-03-05', 'state': 'waiting', 'note': 'only a note', 'at': None, 'changed': False}, {'id': 'Q-01', 'title': first['Quantity'], 'kind': 'Area', 'person': 'Ines Calloway', 'due': '2027-03-12', 'state': 'returned', 'note': 'ask', 'at': first['Marked at'], 'changed': False}], (rows, shown[3], told))
    held['text'] = source.replace('"id": "Q-01"', '"id": "Q-01b"', 1)
    page.goto(f'{base}/review-queue/index.html?again')
    page.wait_for_function(READY)
    lone = page.locator('.yours').inner_text()
    rows, told = files_of(page)
    check('review-queue: a mark whose item has left the list is counted and still in both files', 'not in this list: 1.' in lone and [(r['Item'], r['Mark'], r['Note']) for r in rows] == [('Q-02', 'Waiting', 'only a note'), ('Q-01', 'Sent back', 'ask')] and [m['id'] for m in told['marks']] == ['Q-02', 'Q-01'], (lone, rows, told['marks']))
    context.close()


def queue_limits(browser, base, look, check, source):
    """Values on the limit of their tolerance and one last digit beyond it, against a second calculation in decimal numbers."""
    dice = random.Random(20261227)
    D = Decimal
    pairs = [(D(a), D(b), kind, D(t)) for a, b, kind, t in (('3489008.91', '3489008.90', 'amount', '0.01'), ('84609.609', '84609.608', 'amount', '0.001'), ('2981524.85', '2981524.80', 'amount', '0.05'), ('4439711.7', '4439711.6', 'amount', '0.1'), ('1020000000.01', '1000000000', 'percent', '2'), ('1020000000', '1000000000', 'percent', '2'), ('123456789012.34', '1', 'amount', '1'))]
    for i in range(320):
        step = D(1).scaleb(-dice.randint(0, 3))
        b = dice.randint(1, 10 ** dice.randint(2, 9)) * step * (100 if i % 2 else 1)
        kind, t = ('percent', D(dice.choice(['0.5', '1', '2', '2.5', '5']))) if i % 2 else ('amount', dice.randint(0, 60) * step)
        room = abs(b) * t / 100 if i % 2 else t
        pairs.append((b + dice.choice([-1, 1]) * (room + dice.choice([0, 0, 1, -1]) * step), b, kind, t))

    def filled(text):
        d = json.loads(text)
        d['items'] = [{**{k: v for k, v in d['items'][0].items() if k != 'picture'}, 'id': f'P{i:03d}', 'sources': [], 'compare': {'unit': 'CAD', 'tolerance': {kind: float(t)}, 'values': [{'label': 'A', 'value': float(a)}, {'label': 'B', 'value': float(b)}]}} for i, (a, b, kind, t) in enumerate(pairs)]
        return json.dumps(d)
    page = look('review-queue', filled)
    said = page.evaluate(WHY)
    wrong = []
    for i, (a, b, kind, t) in enumerate(pairs):
        over = abs(a - b) > (abs(b) * t / 100 if kind == 'percent' else t)
        group, why = said[f'P{i:03d}']
        m = re.fullmatch(r'([\d,.]+) (CAD|%) apart, ([\d,.]+)(?: %)? allowed', why)
        number = D(m[1].replace(',', '')) if m else None
        # The words must not contradict the group either: a number beyond the limit where it is outside, none where it is inside.
        fine = why == 'No difference' and a == b if not m else D(m[3].replace(',', '')) == t and ((number > t) == over if (m[2] == '%') == (kind == 'percent') else number == abs(a - b))
        if group != ('outside' if over else 'inside') or not fine:
            wrong.append((str(a), str(b), kind, str(t), group, why))
    check('review-queue: on the limit is inside and one last digit further is outside, with small and large numbers, amounts and per cent', not wrong, (len(wrong), len(pairs), wrong[:5]))
    page.close()

    # The same in per cent, whatever the computer makes of it: such items keep the order of the file.
    ties = [(D('12.43'), D('11.3')), (D('0.77'), D('0.7'))]
    for _ in range(300):
        b, times, share = dice.randint(1, 999), dice.randint(2, 97), dice.randint(3, 60)
        ties += [(D(b * (100 + share)).scaleb(-3), D(b * 100).scaleb(-3)), (D(b * times * (100 + share)).scaleb(-4), D(b * times * 100).scaleb(-4))]

    def tied(text):
        d = json.loads(text)
        plain = {k: v for k, v in d['items'][0].items() if k not in ('picture', 'due')}
        d['items'] = [{**plain, 'id': f'E{i:03d}', 'sources': [], 'compare': {'unit': 'm', 'tolerance': {'percent': 2}, 'values': [{'label': 'A', 'value': float(a)}, {'label': 'B', 'value': float(b)}]}} for i, (a, b) in enumerate(ties)]
        return json.dumps(d)
    page = look('review-queue', tied)
    got, want = page.evaluate(HITS), ranked(json.loads(tied(source)))
    check('review-queue: items that are equally far apart in per cent keep the order of the file', got == want and got.index('E000') + 1 == got.index('E001'), [(i, a, b) for i, (a, b) in enumerate(zip(got, want)) if a != b][:5])
    page.close()

    # More than two values: the row tells the largest difference, and the order goes by it, also where nothing at all is allowed.
    several = [([34, 33, 20], 'amount', 0), ([10, 5], 'amount', 0), ([10, 9, 2], 'amount', 0), ([10, 9.9, 2], 'percent', 0), ([10, 100, 5], 'amount', 1)]
    several += [([dice.randint(1, 400) for _ in range(dice.randint(3, 5))], kind, t) for _ in range(40) for kind, t in (('amount', 0), ('percent', 0), ('amount', 30), ('percent', 12.5))]

    def many(text):
        d = json.loads(text)
        plain = {k: v for k, v in d['items'][0].items() if k not in ('picture', 'due')}
        d['items'] = [{**plain, 'id': f'S{i:03d}', 'sources': [], 'compare': {'unit': 'm', 'tolerance': {kind: t}, 'values': [{'label': f'Value {k}', 'value': v} for k, v in enumerate(values)]}} for i, (values, kind, t) in enumerate(several)]
        return json.dumps(d)
    page = look('review-queue', many)
    said, got, want, wrong = page.evaluate(WHY), page.evaluate(HITS), ranked(json.loads(many(source))), []
    for i, ((first, *others), kind, t) in enumerate(several):
        most = max(abs(first - Fraction(str(v))) * (Fraction(100) / Fraction(str(v)) if kind == 'percent' else 1) for v in others)
        told = re.match(r'([\d,.]+) (m|%) apart', said[f'S{i:03d}'][1])
        number, unit = (Fraction(told[1].replace(',', '')), told[2]) if told else (0, None)
        if abs(number - most) > (Fraction(1, 20) if kind == 'percent' else 0) or told and (unit == '%') != (kind == 'percent'):
            wrong.append((first, others, kind, t, said[f'S{i:03d}'], float(most)))
    check('review-queue: of several values the one that is furthest away stands in the row and gives the item its place', not wrong and got == want, (len(wrong), wrong[:3], [(i, a, b) for i, (a, b) in enumerate(zip(got, want)) if a != b][:5]))
    page.close()

    # Fractions as programs add them up, more decimals than anybody reads, a version that the register does not know yet, a picture inside data.json.
    def odd(text):
        d = json.loads(text)
        values = [(0.1 + 0.2, 0.3, 0), (28.499999999999996, 28.5, 0), (2.5e-7, 5e-7, 0), (14.28, 15, 1), (100.015, 100.005, 0.01)]
        extra = [{**d['items'][1], 'id': f'F{i}', 'sources': [], 'compare': {'unit': 't', 'tolerance': {'amount': t}, 'values': [{'label': 'A', 'value': a}, {'label': 'B', 'value': b}]}} for i, (a, b, t) in enumerate(values)]
        d['items'][0]['sources'][0]['version'] = 'D'
        d['items'][0]['picture']['src'] = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='60'/%3E"
        d['items'] += extra
        texts = [{**d['items'][1], 'id': f'T{i}', 'sources': [], 'compare': {'values': [{'label': 'A', 'value': 'S355J2'}, {'label': 'B', 'value': v}]}} for i, v in enumerate(('s355j2', ' S355J2'))]
        mixed = {**d['items'][1], 'id': 'M0', 'sources': [], 'compare': {'unit': 't', 'tolerance': {'amount': 1}, 'values': [{'label': 'A', 'value': 10}, {'label': 'B', 'value': None}, {'label': 'C', 'value': 20}]}}
        d['items'] += [*texts, mixed]
        d['sources']['C-204']['link'] = './sheets/c-204.pdf'
        return json.dumps(d)
    page = look('review-queue', odd)
    title = page.locator('.sources li').filter(has_text='C-204').locator('a')
    said = page.evaluate(WHY)
    cards = []
    for i in range(5):
        page.locator('.row').filter(has_text=f'F{i}').click()
        cards.append([one_line(t) for t in page.locator('.values strong').all_inner_texts()])
    page.locator('.row').filter(has_text='Q-01').click()
    newer = one_line(page.locator('.sources .old').inner_text())
    check('review-queue: what a computer adds up is read as it is meant, and no value gets decimals that data.json does not give it', [said[f'F{i}'] for i in range(5)] == [['inside', 'No difference'], ['inside', 'No difference'], ['outside', '0.00000025 t apart, 0 allowed'], ['inside', '0.72 t apart, 1 allowed'], ['inside', '0.010 t apart, 0.01 allowed']] and cards == [['0.3 t', '0.3 t'], ['28.5 t', '28.5 t'], ['0.00000025 t', '0.0000005 t'], ['14.28 t', '15 t'], ['100.015 t', '100.005 t']], ([said[f'F{i}'] for i in range(5)], cards))
    link = [(a.inner_text(), a.get_attribute('href')) for a in title.all()]
    check('review-queue: a source with an address is a link', link == [('Apron and vehicle lanes', './sheets/c-204.pdf')], link)
    check('review-queue: texts that differ in capitals only are not the same, a space at the end is nothing; a value beyond the tolerance counts more than one that is not known', [said['T0'], said['T1'], said['M0']] == [['outside', 'Not the same'], ['inside', 'The same'], ['outside', '10 t apart, 1 allowed; Not known: B']], [said['T0'], said['T1'], said['M0']])
    check('review-queue: a version that the register does not have is told without guessing which is the later one; a picture inside data.json has no link that opens nothing', said['Q-01'] == ['old', 'C-204: version D here, C is current; 7.7 % apart, 2 % allowed'] and newer == 'Current is version C of 9 Feb 2027' and page.locator('.seen img').count() == 1 and page.locator('figcaption a').count() == 0, (said['Q-01'], newer, page.locator('figcaption').inner_text()))
    page.close()


# Where the parts of the panel stand as the page opens: what of the values can be seen, whether every mark can, and how much of the window the evidence has.
ROOMY = """() => { const at = (e) => e.getBoundingClientRect(); const panel = at(document.querySelector('.panel')); const marks = [...document.querySelectorAll('.mark')].map(at); const over = document.querySelector('.panel').getAttribute('role') === 'dialog'; const top = Math.max(panel.top, ...[...document.querySelectorAll('.head, .bar')].filter((e) => e.getClientRects().length).map((e) => at(e).bottom));
  let end = Math.min(...marks.map((m) => m.top)); for (let e = document.querySelector('.set').parentElement; e && !e.matches('.panel'); e = e.parentElement) if (e.getClientRects().length) end = Math.min(end, at(e).top); const seen = [...document.querySelectorAll('.values strong, .values .gap, .verdict')].map((e) => at(e).bottom <= end && at(e).top >= top - 1);
  return { evidence: Math.round(end - top), marks: marks.every((m) => m.top >= 0 && m.bottom <= innerHeight), seen, over, page: document.documentElement.scrollHeight - innerHeight }; }"""


# The open row: whether all of it can be seen in its list, where the button to the next item stands, how far the page is scrolled.
OPEN_ROW = """() => { const r = document.querySelector('.row[aria-current]').getBoundingClientRect(); let e = document.querySelector('.row[aria-current]').parentElement; let [top, end] = [0, innerHeight]; for (; e; e = e.parentElement) if (e.getClientRects().length && getComputedStyle(e).overflowY === 'auto') { const b = e.getBoundingClientRect(); [top, end] = [Math.max(top, b.top), Math.min(end, b.bottom)]; } return [r.top >= top - 1 && r.bottom <= end + 1, Math.round(document.querySelectorAll('.step')[1].getBoundingClientRect().top), scrollY]; }"""


def queue_room(browser, base, look, check, source):
    """The room of the evidence in the windows people have, the list that follows the open item, a tablet that is turned."""
    bad = {}
    for width, height, least, values in ((1920, 1080, .5, 5), (1440, 900, .5, 5), (1366, 650, .38, 5), (1280, 720, .38, 5), (1366, 600, .35, 5), (1280, 600, .35, 5), (1280, 577, .35, 5), (1200, 577, .35, 5), (1024, 577, .35, 5), (960, 577, .35, 5), (1024, 768, .5, 5), (768, 1024, .5, 5), (390, 844, .45, 4), (390, 664, .6, 4)):
        page = look('review-queue', lambda s: s, '#item=Q-01', viewport={'width': width, 'height': height}, reduced_motion='reduce')
        for state in ('', '-old'):
            if state:  # the same item with a mark that has become an old one
                page.locator('.mark').first.click()
                page.unroute('**/data.json')
                page.route('**/data.json', answer(source.replace('"value": 5960', '"value": 5961', 1)))
                page.reload()
                page.wait_for_function(READY)
            page.evaluate("document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))))")  # measured in the typeface that the reader sees
            got = page.evaluate(ROOMY)
            fine = (state or got['evidence'] >= least * height) and got['marks'] and sum(got['seen']) >= values and got['over'] == (width < 960) and (got['over'] or got['page'] <= 0) and page.locator('.since').is_visible() == bool(state)
            page.screenshot(path=str(OUT / f'queue-room-{width}x{height}{state}.png'))
            if not fine:
                bad[f'{width}x{height}{state}'] = got
        page.close()
    check('review-queue: as an item opens, its values with their differences and all three marks are in view, also with an old mark, and the evidence has the most room', not bad, bad)

    cut = {}
    for width, height, name in [(*size, name) for size in ((1920, 1080), (1440, 900), (1280, 720), (1200, 700), (1024, 768), (960, 700), (390, 844), (320, 568)) for name in ('Ines Calloway', 'Ines Calloway, surveyor')]:
        page = look('review-queue', lambda s: s.replace('Ines Calloway', name), viewport={'width': width, 'height': height}, reduced_motion='reduce')
        page.evaluate("document.fonts.ready.then(() => 0)")
        got = page.evaluate("[...document.querySelectorAll('.tools select')].map((e) => { const has = e.offsetWidth; e.style.width = 'max-content'; const needs = e.offsetWidth; e.style.width = ''; return [has, needs]; })")
        if any(has < needs - 1 for has, needs in got):
            cut[width, name] = got
        page.close()
    check('review-queue: a menu has room for its longest entry, or the number at the end of a name would be cut off', not cut, cut)

    lost = []
    for width, height in ((1440, 900), (1024, 768)):
        page = look('review-queue', lambda s: s, viewport={'width': width, 'height': height}, reduced_motion='reduce')
        way = []
        for name in ['Item after'] * 16 + ['Item before'] * 16:
            press(page, name)
            way.append(page.evaluate(OPEN_ROW))
        lost += [(width, i, w) for i, w in enumerate(way) if not w[0] or w[1] != way[0][1] or w[2]]
        page.locator('.row').nth(20).click()
        page.locator('.pill input').nth(1).check()  # all of them wait: the list is as long as before
        top = page.evaluate("document.querySelector('.queue').scrollTop")
        page.close()
        page = look('review-queue', lambda s: s, '#item=Q-20', viewport={'width': width, 'height': height}, reduced_motion='reduce')
        link = page.evaluate(OPEN_ROW)
        page.close()
        lost += ([] if link[0] else [(width, 'a link to Q-20', link)]) + ([(width, 'after a filter the list does not start at its top', top)] if top else [])
    check('review-queue: the list follows the open item with every step and at a link, the buttons stay under the pointer, a filter shows the list from its top', not lost, lost[:5])

    page = look('review-queue', lambda s: s, viewport={'width': 768, 'height': 1024}, reduced_motion='reduce')
    page.locator('.row').nth(2).click()
    page.set_viewport_size({'width': 1024, 'height': 768})
    page.wait_for_function("document.querySelector('.panel').getAttribute('role') === null")
    page.locator('.tools select').first.select_option('Volume')
    page.locator('input[type=search]').fill('wall')
    page.locator('.row').filter(has_text='Q-07').click()
    page.set_viewport_size({'width': 768, 'height': 1024})
    page.wait_for_function("document.querySelector('.panel').getAttribute('role') === 'dialog'")
    inside = page.evaluate("document.querySelector('.panel').contains(document.activeElement)")
    press(page, 'Back to the list')
    page.wait_for_function("document.querySelector('.panel').hidden")
    kept = [page.evaluate(HITS), page.locator('.tools select').first.input_value(), page.locator('input[type=search]').input_value(), page.url.split('#')[-1]]
    page.reload()
    page.wait_for_function(READY)
    want = [it['id'] for it in json.loads(source)['items'] if it['kind'] == 'Volume' and 'wall' in json.dumps(it).lower()]
    check('review-queue: a tablet that is turned to filter and back keeps the filters when the panel closes, and in the address', inside and sorted(kept[0]) == sorted(want) and kept[1:] == ['Volume', 'wall', 'kind=Volume&q=wall'] and page.evaluate(HITS) == kept[0], (inside, kept, want, page.evaluate(HITS)))
    page.close()

    page = look('review-queue', lambda s: s, '#item=Q-01', viewport={'width': 390, 'height': 664}, reduced_motion='reduce')
    page.locator('.onward').scroll_into_view_if_needed()
    far = page.evaluate("document.querySelector('.panel').scrollTop")
    press(page, 'Next one waiting')
    top = page.evaluate("(() => { const h = document.querySelector('h2#open-item').getBoundingClientRect(); return [document.querySelector('.panel').scrollTop, h.top >= document.querySelector('.bar').getBoundingClientRect().bottom - 1 && h.bottom < innerHeight]; })()")
    check('review-queue on a phone: whoever has read to the end of an item sees the next one from its beginning', far > 300 and top == [0, True], (far, top))
    page.close()

    # A second tap that comes late, measured in the page itself, because a busy computer taps later than it is told.
    page = look('review-queue', lambda s: s, viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    late = page.evaluate("""async () => { const tap = (e) => e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); const wait = (ms) => new Promise((done) => setTimeout(done, ms)); const out = [];
      for (let i = 0; i < 20 && !out.some((o) => o[0] > 420 && o[0] < 640); i += 1) { if (!document.querySelector('.panel').hidden) { await wait(1100); tap(document.querySelector('.back')); await wait(1100); } const at = performance.now(); tap(document.querySelectorAll('.row')[5]); await wait(450); tap(document.querySelector('.mark')); out.push([Math.round(performance.now() - at), localStorage.length]); }
      await wait(1100); tap(document.querySelector('.mark')); return [out.at(-1), localStorage.length]; }""")
    check('review-queue 390 px: a second tap half a second after the first marks nothing, one that somebody means does', 420 < late[0][0] < 640 and late[0][1] == 0 and late[1] == 1, late)
    page.close()


def queue_windows(browser, base, look, check, source):
    """The same item in two windows, high contrast, a page read from the right, a list that has become empty."""
    context = browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    page, other = context.new_page(), context.new_page()
    for window in (other, page):
        window.set_default_timeout(30000)
        window.route('**/data.json', lambda r: r.fulfill(content_type='application/json', body=source))
        window.bring_to_front()
        window.goto(f'{base}/review-queue/index.html#item=Q-01')
        window.wait_for_function(READY)
    field = page.get_by_label('Your note', exact=True)
    field.click()
    page.keyboard.type('from the first window')
    other.bring_to_front()
    other.get_by_label('Your note', exact=True).fill('a long note from the second window')
    page.bring_to_front()
    page.wait_for_function("document.querySelector('.row[aria-current] .note').textContent.includes('second window')")
    stands = field.input_value()
    page.keyboard.press('End')
    page.keyboard.type('!')
    kept = page.evaluate("Object.values(localStorage).map((v) => JSON.parse(v)['Q-01'].note)")
    check('review-queue: a note written in another window comes into the field where the cursor stands, and typing on does not lose it', stands == 'a long note from the second window' and kept == ['a long note from the second window!'], (stands, kept))
    empty = json.dumps({**json.loads(source), 'items': []})
    page.unroute('**/data.json')
    page.route('**/data.json', lambda r: r.fulfill(content_type='application/json', body=empty))
    page.reload()
    page.wait_for_function(READY)
    apart = page.evaluate("(() => { const a = document.querySelector('h1').parentElement.getBoundingClientRect(); const b = document.querySelector('.yours').getBoundingClientRect(); return b.left - a.right >= 8 || b.top - a.bottom >= 8; })()")
    lone = page.locator('.yours').inner_text()
    check('review-queue without an item: marks that are left can still be taken out, beside the words of the page', apart and 'not in this list: 1.' in lone and page.get_by_role('button', name='Save as CSV').is_visible() and len(files_of(page)[0]) == 1, (apart, lone))
    context.close()

    # Two folders of one server, each with its own marks; then a store in which something else has written.
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    here, there = context.new_page(), context.new_page()

    def moved(route):
        with urlopen(route.request.url.replace('/another-queue/', '/review-queue/')) as file:
            route.fulfill(content_type=file.headers['Content-Type'], body=file.read())
    there.route('**/another-queue/**', moved)
    for window, folder, which in ((here, 'review-queue', 0), (there, 'another-queue', 1)):
        window.goto(f'{base}/{folder}/index.html#item=Q-01')
        window.wait_for_function(READY)
        window.locator('.mark').nth(which).click()
    two = []
    for window in (here, there):
        window.reload()
        window.wait_for_function(READY)
        two.append(window.locator('.row[aria-current] .state').inner_text())
    check('review-queue: the same page in another folder has marks of its own', two == ['Accepted', 'Sent back'], two)
    stands = lambda: [m.inner_text() for m in here.locator('[role=alert]').all()] or ['', *here.evaluate(QUEUE)['pills']]
    here.evaluate("(() => { const [k] = Object.keys(localStorage).filter((x) => x.includes('/review-queue/')); const good = JSON.parse(localStorage.getItem(k))['Q-01']; localStorage.setItem(k, JSON.stringify({ 'Q-01': { ...good, state: 'approved' }, 'Q-02': { ...good, state: 'held' }, 'Q-03': 'accepted', 'Q-05': null, 'Q-06': { state: 'accepted' }, 'Q-07': { ...good, at: 'yesterday' } })); })()")
    here.reload()
    here.wait_for_function(READY)
    damaged = stands()
    here.evaluate("localStorage.setItem(Object.keys(localStorage).find((x) => x.includes('/review-queue/')), 'not ours')")
    here.reload()
    here.wait_for_function(READY)
    damaged += stands()
    check('review-queue: a damaged entry in the store of the browser is left out, and the sound ones beside it stand', damaged == ['', 30, 29, 0, 0, 1, '', 30, 30, 0, 0, 0], damaged)
    context.close()

    page = look('review-queue', lambda s: json.dumps({**json.loads(s), 'lang': 'he', 'dir': 'rtl'}), '#item=Q-01')
    seen = [page.locator('.values strong').first.evaluate(AS_SEEN), page.locator('.values .gap').first.evaluate(AS_SEEN), page.locator('.row[aria-current] .why').evaluate(AS_SEEN)]
    check('review-queue read from the right: a value and its difference are written the same way round', seen[0] == '6,418 m²' and '+458 m²' in seen[1] and '7.7 %' in seen[2], seen)
    page.close()
    if browser.browser_type.name == 'chromium':
        page = look('review-queue', lambda s: s, '#item=Q-01', forced_colors='active')
        page.locator('.row').nth(8).focus()
        page.keyboard.press('ArrowDown')
        styles = page.evaluate("[...document.querySelectorAll('.row')].slice(4, 11).map((r) => { const s = getComputedStyle(r); return [r.hasAttribute('aria-current'), r === document.activeElement, s.borderInlineStartColor !== s.backgroundColor && s.borderInlineStartColor !== getComputedStyle(r.closest('ol')).backgroundColor, s.outlineStyle]; })")
        check('review-queue in high contrast: only the open row has a bar, and it and the row with the focus differ by more than a colour', [s[2] for s in styles] == [s[0] for s in styles] and [s[3] for s in styles] == ['solid' if s[0] else 'dashed' if s[1] else 'none' for s in styles] and sum(s[0] for s in styles) == sum(s[1] for s in styles) == 1, styles)
        page.close()


def queue_paper(browser, base, look, check, source):
    """Real sheets: what stands in the text of a PDF. Only Chromium makes one."""
    if browser.browser_type.name != 'chromium':
        return
    from pypdf import PdfReader
    data = json.loads(source)

    def sheets(page, name):
        page.pdf(path=str(OUT / f'queue-{name}.pdf'), format='Letter', margin={s: '15mm' for s in ('top', 'bottom', 'left', 'right')})
        return [one_line(p.extract_text() or '') for p in PdfReader(str(OUT / f'queue-{name}.pdf')).pages]

    def item_of(all_of):
        """The sheets of the open item, which may be more than one: from the one with its evidence to the end."""
        return ' '.join(all_of[next((k for k, t in enumerate(all_of) if 'What was found' in t), len(all_of)):])
    first = ranked(data)[0]
    item = {it['id']: it for it in data['items']}
    page = look('review-queue', lambda s: s)
    page.locator('.row').nth(1).focus()
    out = {'just opened': sheets(page, 'opened')}
    stays = page.evaluate("[document.activeElement === document.querySelectorAll('.row')[1], document.querySelector('.panel').hidden, document.documentElement.className]")
    page.close()
    page = look('review-queue', lambda s: s, '#kind=Volume')
    out['filtered'] = sheets(page, 'filtered')
    volume = page.evaluate(OPENED)
    page.close()
    wrong = [(what, k, len(t)) for what, all_of in out.items() for k, t in enumerate(all_of) if not t]
    for what, id_ in (('just opened', first), ('filtered', volume)):
        last = item_of(out[what])
        wrong += [(what, w) for w in (item[id_]['title'], item[id_]['found'][0][:40], 'Where it comes from', item[id_]['history'][-1]['text']) if w not in last] + [(what, f'“{w}” though there is no mark') for w in ('Mark it for yourself as', 'Your note', 'Next one waiting', 'approve nothing') if w in last]
    check('review-queue on paper: what is open on the screen is printed after the list, on no empty sheet, and the screen is as it was', not wrong and stays == [True, False, 'beside'] and all('What was found' not in all_of[0] for all_of in out.values()), (wrong, stays, {k: len(v) for k, v in out.items()}))
    page = look('review-queue', lambda s: s.replace('"theme": "light"', '"theme": "dark"'), '#item=Q-01', viewport={'width': 390, 'height': 844})
    page.locator('.mark').nth(1).click()
    page.get_by_label('Your note', exact=True).fill('First line\nand a second one that is long enough to be cut off in the list, where two lines of a note are all that is shown of it, but not here')
    told = sheets(page, 'phone')
    page.close()
    absent = [w for w in ('Sent back', 'Marked ', 'Your note First line', 'but not here', 'approve nothing in any system', item['Q-01']['title'], item['Q-01']['found'][1][:40], item['Q-01']['history'][-1]['text']) if w not in item_of(told)]
    check('review-queue on paper from a phone: the list, then the open item with its mark and the whole note', not absent and all(told) and not any(w in ' '.join(told) for w in ('Back to the list', 'Take the mark back', 'Save as CSV', 'On hold')), (absent, [len(t) for t in told], told[-1][:900]))


QUEUE_TELLS = (queue_panel, queue_old, queue_marks, queue_files, queue_limits, queue_room, queue_windows, queue_paper)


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
        for part in (review_queue, *QUEUE_TELLS):
            part(browser, base, look, check, (Path(folder) / 'review-queue' / 'data.json').read_text(encoding='utf-8'))
        for what, (name, change, said) in WRONG.items():
            page = look(name, change)
            told = page.evaluate("(() => { const e = document.querySelector('[role=alert]'); return e && e.getBoundingClientRect().top === 0 && e.getBoundingClientRect().height > 30 ? e.textContent : ''; })()")
            check(f'{what} is told on the page', said in told, told)
            page.close()
        for what, (csv, own, press, wanted) in FILES.items():
            page = look('dashboard', lambda s, o=own: json.dumps({**DASHBOARD, **o}), csv=csv)
            for label, option in press:
                page.locator('.filters label').filter(has_text=label).first.locator('select').select_option(option)
            got = page.evaluate("[document.querySelector('[role=alert]')?.textContent, document.querySelector('main')?.innerText].filter(Boolean).join('\\n').replace(/\\s+/g, ' ')")
            absent = [w for w in wanted if w.lstrip('!') in got and w[0] == '!' or w[0] != '!' and w not in got]
            check(f'dashboard with {what}', not absent, (absent, got[:700]))
            page.screenshot(path=str(OUT / f"csv-{what.split(',')[0].replace(' ', '-')}.png"), full_page=True)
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
    sys.exit(1 if failed or len(results) < 4 * len(recipes) + 50 + len(FILES) + len(WRONG) else 0)


if __name__ == '__main__':
    main()
