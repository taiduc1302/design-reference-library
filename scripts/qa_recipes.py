#!/usr/bin/env python3
"""Check of the recipes in headless Chromium without a network: every recipe is started into a folder of its own with start_page.py, served
from there, and opened at 1440 and 390 px: all files found, no error, one main heading, nothing wider than the window, each part drawn. Then
the sites in dark, addresses with a #place, a mistake in data.json, no web server, and index.html after write.mjs without script. The
dashboard and the document calendar are drawn with files and settings as people have them.

Usage: python scripts/qa_recipes.py     (pictures and report: .qa-output/recipes/)
"""
import json
import subprocess
import sys
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from qa_kit_site import CONTRAST

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'recipes'
# What must be on the page: selector and how many at least.
PARTS = {'document-calendar': [('.now li', 6), ('.legend dt', 6), ('.table tbody tr', 12), ('.cell', 144), ('.day', 28), ('.steps ol > li', 5), ('.filters select', 2)], 'dashboard': [('.figures > div', 4), ('.chart svg', 3), ('.table tbody tr', 10), ('.filters select', 2)], 'pictures': [('[data-picture]', 3), ('[data-picture] svg', 3)], 'project-page': [('.ku-figures > div', 4), ('#plan .ks', 1), ('#where .kx-draw', 1), ('#decision svg', 1), ('details', 2)], 'public-site': [('.ku-steps li', 4), ('form.kf', 1), ('.kf-field', 5)], 'article': [('.ku-contents a', 4), ('.ku-table', 1), ('.kp-code', 1), ('.ku-notes li', 3)], 'calculator': [('.kf-result strong', 1), ('.kf-slide', 1)], 'comparison': [('.ku-compare tbody tr', 6), ('.ku-tag', 5)], 'talk': [('section', 6)], 'report': [('table', 1), ('h2', 3)]}
# A colour that only page.css gives: selector, property, value.
OWN = {'document-calendar': ('.now .sign.late', 'backgroundColor', 'rgb(163, 39, 29)'), 'project-page': ('.ku-first', 'backgroundColor', 'rgb(11, 107, 83)'), 'public-site': ('.ku-first', 'backgroundColor', 'rgb(154, 52, 18)'), 'article': ('.ku-contents a', 'color', 'rgb(107, 63, 160)'), 'comparison': ('.ku-tag', 'color', 'rgb(29, 78, 137)'), 'calculator': ('.kf', 'accentColor', 'rgb(11, 107, 83)')}
SITES = {'project-page': 'questions', 'public-site': 'ask', 'article': 'part-5', 'comparison': 'open'}  # each with a #place far down
# Mistakes in data.json: recipe, what is done to the text, what must stand on the page.
WRONG = {'an extra comma': ('project-page', lambda s: s.replace('"items": [', '"items": [,', 1), 'data.json is missing or is not valid JSON'), 'a misspelt name': ('project-page', lambda s: s.replace('"value"', '"valu"', 1), 'sections[0].items[0].valu is not a field here'), 'a task after nobody': ('project-page', lambda s: s.replace('"after": "setup"', '"after": "nobody"'), 'nobody'), 'no data.json': ('talk', None, 'data.json is missing or is not valid JSON'), 'a wrong word in a report': ('report', lambda s: s.replace('"subtitle"', '"subtitel"', 1), 'subtitel is not a field here'),
         'a rhythm that is none': ('document-calendar', lambda s: s.replace('"every": "month", "day": 12', '"every": "monthly", "day": 12'), 'senders[3].rhythm.every must be month, quarter, year, once, not "monthly"'), 'a word that is missing': ('document-calendar', lambda s: s.replace('"allHere"', '"allhere"'), 'words.allhere is not a field here'),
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


HEAD = 'Sender,Month,Arrived,Processed'
LONG = 'Donaudampfschifffahrtsgesellschaftskapitaenswitwenrentenauszahlungsstelle'
sender = lambda name='A', day=5, **more: {'name': name, 'rhythm': {'every': 'month', 'day': day}, **more}
# The document calendar: own entries of data.json, the file, the clock of the reader and its time zone, what the page must say (! what it must not).
DUE = {
    'no sender': ({'senders': []}, HEAD, None, ['There are no senders yet', '!could not be drawn']),
    'one sender and a file with only a head': ({'senders': [sender(grace=30)]}, HEAD, None, ['7 documents are late. 1 is due now.', 'Senders shown: 1 of 1', '!Please check']),
    'nothing missing': ({'senders': [sender(day='last')], 'months': {'first': '2027-02', 'count': 2}}, HEAD, None, ['Nothing is late or due today.', '!Save this list']),
    'only due': ({'senders': [sender(day=26)], 'months': {'first': '2027-02', 'count': 1}}, HEAD, None, ['Nothing is late. 1 document is due now.', 'due today']),
    'an evening in Vancouver': ({'today': None, 'months': {'back': 1, 'count': 3}, 'senders': [sender(day='last')]}, HEAD, ('2027-03-01T05:30:00Z', 'America/Vancouver'), ['On Sun, 28 Feb 2027, in the months from January 2027 to March 2027.', '1 document is late. 1 is due now.', 'due today', '!Your clock says']),
    'the same moment on Kiritimati': ({'today': None, 'months': {'back': 1, 'count': 3}, 'senders': [sender(day='last')]}, HEAD, ('2027-03-01T05:30:00Z', 'Pacific/Kiritimati'), ['On Mon, 1 Mar 2027, in the months from February 2027 to April 2027.', '1 document is late.', 'due Sun, 28 Feb 2027, 1 day ago']),
    'the turn of the year': ({'today': '2028-01-02', 'months': {'back': 1, 'count': 3}, 'senders': [sender(day='last', grace=2)]}, HEAD, None, ['from December 2027 to February 2028', '1 document is due now', 'in the days of grace until Sun, 2 Jan 2028', '29 Feb']),
    'days as others write them': ({'senders': [sender()], 'months': {'first': '2027-01', 'count': 2}}, 'Sender;Month;Arrived;Processed\nA;Jan 2027;13.01.2027;14.01.2027\nA;Feb 2027;03.02.2027;', None, ['Nothing is late or due today.', '13 Jan', 'Process it', '!Please check']),
    'a sender that nobody knows': ({'senders': [sender()]}, f'{HEAD}\nB,2027-02,2027-02-04,\n,2027-02,2027-02-04,', None, ['Please check data.csv', '"B" is in the file, but not among the senders', '1 line has no sender or no month']),
    'a line that is there twice, a day to come, a wrong order': ({'senders': [sender()], 'months': {'first': '2027-01', 'count': 2}}, f'{HEAD}\nA,2027-01,2027-01-04,\nA,2027-01,2027-01-06,2027-01-05\nA,2027-02,2027-02-28,', None, ['January 2027, is in the file twice. The later line counts.', 'January 2027: processed before it arrived.', 'February 2027: Sun, 28 Feb 2027 is after today', '1 document is late.']),
    'a cell that is no day': ({'senders': [sender()]}, f'{HEAD}\nA,2027-01,soon,\nA,2027-02,2027-02-04,', None, ['data.csv: column "Arrived"', 'line 2: "soon"', '!What the page says is in data.json']),
    'a month where a day belongs': ({'senders': [sender()]}, f'{HEAD}\nA,2027-01,2027-01,', None, ['column "Arrived" of "A", 2027-01: "2027-01" is a month, not a day']),
    'a column that is not there': ({'senders': [sender()]}, 'Sender,Period,Arrived,Processed\nA,2027-01,2027-01-04,', None, ['there is no column "Month", which data.json names as columns.month; there are Sender, Period, Arrived, Processed']),
    'days that can be read in two ways': ({'senders': [sender()]}, f'{HEAD}\nA,2027-01,02/03/2027,', None, ['can be read in two ways', '{ "dates": "dmy" }']),
    'months that lie in the past': ({'months': {'first': '2025-01', 'count': 3}, 'senders': [sender()]}, HEAD, None, ['Today, Fri, 26 Feb 2027, is not in the months that are shown', '3 documents are late.', 'Days of the month: March 2025', 'Falls due']),
}


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def calendar(browser, base: str, folder: Path, check) -> None:
    """The document calendar with files as people have them, by keyboard, with notes, filters in the address, in sizes, themes and on paper."""
    home = folder / 'document-calendar'
    data, rows = json.loads((home / 'data.json').read_text(encoding='utf-8')), (home / 'data.csv').read_text(encoding='utf-8')
    ready = "document.documentElement.dataset.ready === '1' || document.querySelector('[role=alert]')"
    many = [sender(f'Sender {i:03d}', 'last' if i % 5 == 0 else i % 28 + 1, kind=['Account', 'Permit'][i % 2], grace=i % 9) for i in range(500)]

    def draw(own=None, csv=rows, clock=None, place='', width=1440, **options):
        page = browser.new_page(viewport={'width': width, 'height': 900}, **({'timezone_id': clock[1]} if clock else {}), **options)
        page.set_default_timeout(30000)
        page.wrong = []
        page.on('pageerror', lambda e: page.wrong.append(str(e)))
        if clock:
            page.clock.set_fixed_time(clock[0])
        text = json.dumps({k: v for k, v in {**data, **(own or {})}.items() if v is not None})
        page.route('**/data.json', lambda r: r.fulfill(content_type='application/json', body=text))
        page.route('**/data.csv', lambda r: r.fulfill(content_type='text/csv; charset=utf-8', body=csv))
        page.goto(f'{base}/document-calendar/index.html{place}')
        page.wait_for_function(ready)
        return page

    said = "[document.querySelector('[role=alert]')?.textContent, document.querySelector('main')?.innerText].filter(Boolean).join('\\n').replace(/\\s+/g, ' ')"
    for what, (own, csv, clock, wanted) in DUE.items():
        page = draw(own, csv, clock)
        got = page.evaluate(said)
        absent = [w for w in wanted if (w[1:] in got if w[0] == '!' else w not in got)]
        check(f'document-calendar: {what}', not absent, (absent, got[:900]))
        page.close()

    held = "(() => { const e = document.activeElement; return e.dataset.item ? [e.closest('[data-place]').dataset.place, ...e.dataset.item.split('\\n')].join('|') : e.dataset.go ?? e.tagName; })()"
    page = draw(accept_downloads=True)
    heading = lambda: page.locator('.now h2').inner_text()
    check('document-calendar: what is missing stands first, late before due, the oldest first', heading() == '4 documents are late. 2 are due now.' and page.evaluate("[...document.querySelectorAll('.now li')].map((e) => [e.querySelector('.sign').innerText.trim(), Number(e.querySelector('.when').textContent.match(/(\\d+) days? ago/)[1])]).join(' ')") == 'Late,88 Late,58 Late,26 Late,14 Due,6 Due,1', heading())
    bare = page.evaluate("[...document.querySelectorAll('.cell, .legend dt, .now li, .day li, .steps ul li')].filter((e) => { if (!e.checkVisibility()) return false; const s = e.querySelector('.sign'); const v = s?.querySelector('svg'); return !v || !v.getClientRects().length || s.innerText.trim().length < 2; }).length")
    signs = page.evaluate("new Set([...document.querySelectorAll('.legend .sign')].map((s) => s.querySelector('svg').innerHTML)).size")
    check('document-calendar: every state has a word and a sign of its own beside its colour', bare == 0 and signs == 6, (bare, signs))
    check('document-calendar: it says that it approves nothing', 'approves nothing in any system' in page.locator('.legend').inner_text())
    stops = []
    for _ in range(60):
        page.keyboard.press('Tab')
        stops.append(page.evaluate(held))
        if stops[-1] == 'BODY':
            break
    check('document-calendar: the table is one stop for Tab, and Tab gets out of the page', sum(s.startswith('table|') for s in stops) == 1 and stops[-1] == 'BODY', stops)
    page.locator('.cell[tabindex="0"]').focus()
    way = []
    for key in ('ArrowRight', 'ArrowDown', 'End', 'ArrowRight', 'Home', 'Control+End', 'Control+Home', 'ArrowUp'):
        page.keyboard.press(key)
        way.append(page.evaluate(held).split('|', 1)[1].replace('Quayside Bank, ', ''))
    check('document-calendar: the arrow keys move through the table and stop at its edges', way == ['current account|2027-03', 'savings account|2027-03', 'savings account|2027-06', 'savings account|2027-06', 'savings account|2026-07', 'Safety certificate, Heron|2027-06', 'current account|2026-07', 'current account|2026-07'], way)
    page.keyboard.press('Enter')
    page.keyboard.press('Escape')
    page.locator('dialog').wait_for(state='detached')
    check('document-calendar: Escape gives the focus back to the month', page.evaluate(held) == 'table|Quayside Bank, current account|2026-07', page.evaluate(held))
    page.locator('.now .name').nth(3).focus()
    page.keyboard.press('Enter')
    about = page.locator('dialog').inner_text()
    page.locator('dialog [name=arrived]').fill('2027-02-25')
    page.locator('dialog [name=processed]').fill('2027-02-20')
    page.keyboard.press('Enter')
    refused = page.locator('dialog').count()
    page.locator('dialog [name=processed]').fill('')
    page.keyboard.press('Enter')
    page.locator('dialog').wait_for(state='detached')
    page.wait_for_function("document.querySelector('.said').textContent.startsWith('Noted')")
    check('document-calendar: a note counts at once, says that nothing is approved, refuses a wrong order, and the focus stays on its month', heading() == '3 documents are late. 2 are due now.' and 'nothing is approved in any system' in about and refused == 1 and page.evaluate(held) == 'table|Northlight Energy|2027-02', (heading(), refused, page.evaluate(held)))
    with page.expect_download() as got:
        page.locator('.notes button').click()
    saved = Path(got.value.path()).read_text(encoding='utf-8-sig').splitlines()
    page.reload()
    page.wait_for_function(ready)
    kept = heading()
    page.evaluate('localStorage.clear()')
    other = draw(csv='\n'.join(saved))
    check('document-calendar: a note outlives a reload, and the saved records take the place of the file', kept == '3 documents are late. 2 are due now.' and 'Northlight Energy,2027-02,2027-02-25,' in saved and len(saved) == len(rows.splitlines()) + 1 and other.locator('.now h2').inner_text() == kept and other.locator('.notes').is_hidden(), (kept, len(saved), other.locator('.now h2').inner_text()))
    other.close()
    page.reload()
    page.wait_for_function(ready)
    with page.expect_download() as got:
        page.locator('.now > button').click()
    lines_ = Path(got.value.path()).read_text(encoding='utf-8-sig').splitlines()
    check('document-calendar: the CSV file of what is missing', lines_[:2] == ['Sender,Kind,Document,Month,Due,State,Days since due', '"Harbour dues, quarterly return",Permit,Receipt,2026-11,2026-11-30,Late,88'] and len(lines_) == 7, lines_)
    page.locator('.filters select').nth(1).select_option('due')
    page.locator('.filters select').nth(0).select_option('Harbour Card')
    page.locator('[data-go=later]').click()
    address = page.url.split('#')[1]
    shown = lambda p: p.evaluate("[document.querySelectorAll('tbody tr').length, document.querySelector('.bar h2 span').textContent, ...[...document.querySelectorAll('.filters select')].map((s) => s.value), document.querySelectorAll('.steps ul li').length]")
    other = draw(place=f'#{address}')
    check('document-calendar: filters and month stand in the address, and the address brings them back', address == 'sender=Harbour+Card&state=due&month=2027-03' and shown(page) == [1, 'March 2027', 'Harbour Card', 'due', 1] == shown(other) and heading() == '4 documents are late. 2 are due now.', (address, shown(page), shown(other)))
    other.evaluate("location.hash = 'sender=Nobody&state=late'")
    other.wait_for_function("document.querySelectorAll('tbody tr').length === 4")
    check('document-calendar: an address that names nobody is told', 'is left out: "Nobody"' in other.locator('.said').inner_text(), other.locator('.said').inner_text())
    other.close()
    page.locator('.cell.late').first.click()
    refusals = page.evaluate("""() => { const e = document.querySelector('dialog [name=arrived]'); e.type = 'text'; return ['yesterday', '2027-02-29', '2027-03-01', '2027-02-26'].map((v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); return e.validationMessage; }); }""")
    page.keyboard.press('Escape')
    check('document-calendar: where a browser takes the day as plain text, the page refuses what is no day or after today', all('2027-02-26' in r for r in refusals[:3]) and refusals[3] == '', refusals)
    check('document-calendar: no error on the way', not page.wrong, page.wrong[:3])
    page.close()

    right = {'dir': 'rtl', 'lang': 'he', 'words': {**data['words'], 'states': {'late': 'באיחור', 'due': 'לתשלום', 'arrived': 'הגיע', 'expected': 'צפוי', 'processed': 'טופל', 'none': 'לא צפוי'}}}
    long = {'title': LONG, 'text': LONG, 'senders': [{**s, 'name': f'{LONG} {i}', 'kind': LONG, 'document': LONG} for i, s in enumerate(data['senders'])]}
    cases = {'as it is': ({}, rows), 'no sender': ({'senders': []}, HEAD), 'one sender': ({'senders': [sender()]}, HEAD), '500 senders': ({'senders': many}, HEAD), 'very long words': (long, HEAD), 'from the right': (right, rows)}
    for what, (own, csv) in cases.items():
        found = {}
        for width in (1440, 768, 390, 320):
            page = draw(own, csv, width=width)
            page.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })") if what != '500 senders' else None
            # Nothing is wider than the window or cut off beside it; the present month is in sight beside the names.
            found[width] = page.evaluate("""() => { const out = [...document.querySelectorAll('main *')].filter((e) => !e.closest('.wide') && !e.closest('.unseen') && e.getClientRects().length && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).length; const m = document.querySelector('th.present'); if (!m) return [document.documentElement.scrollWidth - innerWidth, out, true];
              const [a, b, c] = [m, document.querySelector('.wide'), document.querySelector('thead th')].map((e) => e.getBoundingClientRect()); return [document.documentElement.scrollWidth - innerWidth, out, document.dir === 'rtl' ? a.right <= c.left + 1 && a.left >= b.left - 1 : a.left >= c.right - 1 && a.right <= b.right + 1]; }""")
            if page.wrong:
                found[width] = page.wrong[:2]
            page.screenshot(path=str(OUT / f"document-calendar-{what.replace(' ', '-')}-{width}.png"), full_page=what != '500 senders')
            page.close()
        check(f'document-calendar, {what}: fits at four widths, the present month in sight', all(f == [0, 0, True] for f in found.values()), found)
    page = draw(right, rows)
    page.locator('.cell[tabindex="0"]').focus()
    page.keyboard.press('ArrowLeft')
    check('document-calendar, from the right: the left arrow goes on in time', page.evaluate(held).endswith('|2027-03'), page.evaluate(held))
    page.close()
    page = draw({'senders': many}, HEAD)
    page.locator('.table > button').click()
    check('document-calendar: all of 500 senders on request, the focus on the first new one', page.locator('tbody tr').count() == 500 and page.evaluate(held) == 'table|Sender 050|2026-07', (page.locator('tbody tr').count(), page.evaluate(held)))
    page.close()
    for theme in ('light', 'dark', 'auto'):
        page = draw({'theme': theme}, color_scheme='dark' if theme == 'auto' else 'light', reduced_motion='reduce')
        low = page.evaluate(CONTRAST)
        page.locator('.cell.late').first.click()
        moving = page.evaluate('document.getAnimations().length')
        inside = page.evaluate(CONTRAST)
        page.screenshot(path=str(OUT / f'document-calendar-{theme}-open.png'))
        page.keyboard.press('Escape')
        page.emulate_media(media='print')
        dark = page.evaluate("(() => { const n = (e) => getComputedStyle(e).color.match(/\\d+/g).slice(0, 3).reduce((a, v) => a + Number(v), 0); return [Math.max(...[...document.querySelectorAll('main .sign, main .small, main h2, main .cell')].map(n)), [...document.querySelectorAll('.filters select, main button:not(.cell, .name)')].filter((e) => e.getClientRects().length).length]; })()")
        page.set_viewport_size({'width': 1046, 'height': 718})  # an A4 sheet on its side between its margins
        wide = page.evaluate("[document.querySelector('table').getBoundingClientRect().right <= innerWidth + 1, [...document.querySelectorAll('.cell .sign')].filter((e) => e.getBoundingClientRect().right > e.closest('td').getBoundingClientRect().right + 1).length]")
        check(f'document-calendar {theme}: every text can be read, nothing moves with reduced motion, on paper dark on white, without controls, twelve months wide', not low['out'] and not inside['out'] and moving == 0 and dark[0] < 400 and dark[1] == 0 and wide == [True, 0], (low['out'][:4], inside['out'][:4], moving, dark, wide))
        page.close()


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
            got = page.evaluate("[document.querySelector('[role=alert]')?.textContent, document.querySelector('main')?.innerText].filter(Boolean).join('\\n').replace(/\\s+/g, ' ')")
            absent = [w for w in wanted if w.lstrip('!') in got and w[0] == '!' or w[0] != '!' and w not in got]
            check(f'dashboard with {what}', not absent, (absent, got[:700]))
            page.screenshot(path=str(OUT / f"csv-{what.split(',')[0].replace(' ', '-')}.png"), full_page=True)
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
    sys.exit(1 if failed or len(results) < 4 * len(recipes) + 28 + len(FILES) + len(DUE) + 25 else 0)


if __name__ == '__main__':
    main()
