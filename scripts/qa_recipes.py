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
from calendar import monthrange
from csv import DictReader
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import StringIO
from pathlib import Path
from threading import Thread

from playwright.sync_api import Error, sync_playwright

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
    came = {(r['Sender'], r['Month']): (r['Arrived'], r['Processed']) for r in DictReader(StringIO(text))}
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
    sys.exit(1 if failed or len(results) < 4 * len(recipes) + 28 + len(FILES) + len(DUE) + 66 else 0)


if __name__ == '__main__':
    main()
