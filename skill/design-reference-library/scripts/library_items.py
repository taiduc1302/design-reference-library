#!/usr/bin/env python3
"""List the items of design-reference-library, or show what one item needs, from a checkout or an exported copy.

    python library_items.py                       every item: id, kind, tags, what it is for
    python library_items.py --need "kpi trend"    items for this need: kits that serve it first, then ports, best match first
    python library_items.py --tag chart-line      items with this tag
    python library_items.py city-radar            one item: files to load, the call (every part of a kit), its input
    python library_items.py --lib ../vendor city-radar

The library is found two folders above the skill folder that holds this script; give --lib PATH when the skill
was copied elsewhere. PATH is a checkout (it has catalog/library-index.json) or an exported copy (the folder
design-reference-library/ with MANIFEST.json, or the folder that holds it). An exported copy lists only the
items that were exported into it. Paths are printed relative to the library folder.
--need compares words with the tags, parts, title and description of an item and with what it is "not for", and
prints which words an item matched. It knows common words and phrases for them ("fill in", "pops up", "against last
year"), but it does not understand a sentence: read "use for" and "not for" yourself.
Exit code 2: no library found, or an unknown id. Python 3.9+, standard library only, no network.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

INDEX = 'catalog/library-index.json'
MANIFEST = 'MANIFEST.json'
EXPORT_DIR = 'design-reference-library'
SMALL_WORDS = {'the', 'and', 'for', 'with', 'from', 'that', 'this', 'need', 'want', 'show', 'shown', 'some', 'one', 'our', 'own', 'per', 'into', 'over', 'has', 'have', 'like',
               'data', 'page', 'web', 'app', 'new', 'nice', 'good', 'small', 'big', 'simple', 'using', 'use', 'can', 'all', 'each', 'when', 'where', 'which', 'their', 'your', 'its',
               'component', 'widget', 'element', 'display', 'view', 'make', 'build', 'create', 'add', 'project',
               'how', 'who', 'what', 'why', 'are', 'was', 'were', 'did', 'does', 'not', 'but', 'out', 'about', 'between', 'during', 'while', 'something', 'anything', 'someone', 'people', 'thing',
               'very', 'more', 'less', 'few', 'many', 'went', 'goes', 'get', 'give', 'let', 'say', 'see', 'look', 'put', 'them', 'they', 'then', 'there', 'here', 'you', 'also', 'just', 'only', 'two',
               'three', 'four', 'five', 'six', 'ten', 'left', 'right', 'side', 'screen', 'large', 'long', 'short', 'different', 'inside', 'file'}
SOURCE_WORDS = {'csv'}  # where the numbers come from: no word of the need as long as no item answers it
# Words that say little on their own: "radar chart" is about radar. They count in full only where the need asks for the
# thing itself ("a chart, a table"), that is when no other word stands before them.
BROAD_WORDS = {'chart', 'graph', 'plot', 'card', 'panel', 'visual', 'box', 'diagram', 'text', 'report', 'design', 'style', 'list', 'number', 'value', 'figure'}
# Plain speech -> the word of MEANS that it stands for ('': only says where on the page). The first one that fits takes its words.
PHRASES = [(re.compile(pattern), word) for pattern, word in (
    (r'\b(?:big|key|main|important|large|headline) (?:numbers?|figures?|values?)\b', 'kpi'),
    (r'\b(?:menu|navigation|links)\b(?: \w+){0,3} (?:left|right|side)\b', 'sidebar'),
    (r'\b(?:at|on|along) (?:the )?(?:top|bottom|left|right)(?: side)?(?: of (?:the |a |each |every )?(?:page|screen))?\b', ''),
    (r'\bup and down\b|\b(?:rises?|rose|goes|went) and falls?\b', 'trend'),
    (r'\bup or down\b|\b(?:against|versus|vs|than|with|to|since) (?:the )?(?:last|previous|prior) (?:year|month|week|quarter)\b', 'delta'),
    (r'\b(year|month|week|day|quarter) by \1\b|\bover time\b', 'history'),
    (r'\bwhere (?:the|our|my|your) (?:money|time|budget) (?:goes|went|comes from)\b|\bmade up of\b', 'breakdown'),
    (r'\bheat map\b', 'heatmap'),
    (r'\bwhere\b(?=(?: \w+){1,4} (?:are|is|lives?)\b)', 'map'),
    (r'\bfill(?:ed|ing)? (?:in|out)\b|\bsign(?:ing)?[ -]up\b|\bget in touch\b', 'form'),
    (r'\bwork(?:s|ing)? out\b|\bhow much (?:it|that|this) costs\b', 'calculator'),
    (r'\bquestions and answers\b|\bfrequently asked\b', 'faq'),
    (r'\bpop(?:s|ping)?[ -]?up\b', 'popover'),
    (r'\bhand(?:ed|ing)?[ -]?outs?\b', 'print'),
    (r'\bto-dos?\b(?: lists?\b)?|\bto ?do lists?\b|\btodos?\b', 'checklist'),
    (r'\b(?:fastest|slowest|cheapest|dearest|busiest|lowest|smallest|longest|shortest|strongest|weakest|most expensive)\b', 'best'),
    (r'\bwho does what\b|\bstart(?:ing)? and (?:end|finish)(?:ing)?\b', 'schedule'),
    (r'\bhow far\b(?: along| on)?', 'progress'),
    (r'\b(?:to|for) new (?:staff|users?|people|colleagues?|employees?|members?)\b', 'onboarding'),
    (r'\bhow (?:an?|the|our) (?:\w+ ){1,4}(?:is|are|gets?) (?:handled|made|done|decided|processed|approved)\b', 'process'),
    (r'\blong (?:text|read|story)\b', 'article'),
    (r'\b(?:there (?:is|are) )?(?:no|without) (?:data|results?|rows?|entries)\b|\bnothing (?:to show|found|there)\b', 'empty'),
)]
SAME_WORD = {'printed': 'print', 'printer': 'print', 'printing': 'print', 'printable': 'print', 'loading': 'load', 'sorted': 'sort', 'sorting': 'sort', 'searching': 'search', 'moving': 'move', 'waiting': 'wait'}
SUBJECT_AFTER = {'of', 'per', 'by', 'about'}  # "a chart of revenue per region": what follows is in the data, it is not what is asked for
SUBJECT_ENDS = {'with', 'in', 'on', 'as', 'for', 'from', 'to', 'at', 'that', 'when', 'which', 'where', ','}
ARTICLES = {'a', 'an', 'the', 'our', 'my', 'some'}
# What a need word means in tags of the library (catalog/library-index.json, "vocabulary") or in parts of its kits.
MEANS = {
    'kpi': 'kpi-card kpi-row', 'card': 'kpi-card', 'metric': 'kpi-card kpi-row', 'scorecard': 'kpi-card dashboard-page page-shell', 'score': 'kpi-card', 'stat': 'kpi-card', 'statistic': 'kpi-card',
    'headline': 'kpi-card', 'number': 'kpi-card', 'figure': 'kpi-card', 'trend': 'chart-line sparkline delta-pill', 'line': 'chart-line', 'area': 'chart-line', 'history': 'chart-line sparkline timeline', 'monthly': 'chart-line',
    'yearly': 'chart-line', 'year': 'chart-line', 'month': 'chart-line', 'week': 'chart-line', 'day': 'chart-line', 'quarter': 'chart-line', 'development': 'chart-line', 'chart': 'chart-line chart-bar chart-other radar', 'graph': 'chart-line chart-bar chart-other', 'plot': 'chart-line chart-bar chart-other', 'bar': 'chart-bar', 'column': 'chart-bar',
    'change': 'delta-pill', 'delta': 'delta-pill', 'growth': 'delta-pill', 'pill': 'delta-pill', 'badge': 'delta-pill', 'yoy': 'delta-pill', 'difference': 'delta-pill', 'arrow': 'delta-pill',
    'donut': 'chart-other', 'doughnut': 'chart-other donut-chart', 'pie': 'chart-other donut-chart', 'ring': 'chart-other', 'circle': 'chart-other donut-chart',
    'share': 'chart-other donut-chart stacked-bar-chart', 'proportion': 'chart-other donut-chart stacked-bar-chart', 'percentage': 'chart-other donut-chart stacked-bar-chart', 'breakdown': 'chart-other donut-chart stacked-bar-chart waterfall-chart',
    'budget': 'bullet-chart', 'target': 'bullet-chart', 'goal': 'bullet-chart', 'actual': 'bullet-chart', 'distribution': 'chart-bar', 'histogram': 'chart-bar', 'waterfall': 'chart-other', 'waffle': 'chart-other', 'spider': 'radar',
    'table': 'table', 'grid': 'table', 'sortable': 'table', 'spreadsheet': 'table', 'sort': 'data-table', 'search': 'data-table', 'rank': 'ranking', 'top': 'ranking', 'best': 'ranking', 'worst': 'ranking', 'biggest': 'ranking', 'largest': 'ranking', 'highest': 'ranking', 'leaderboard': 'ranking chart-bar', 'league': 'ranking',
    'alert': 'notifications', 'warning': 'notifications', 'notice': 'notifications', 'message': 'notifications', 'error': 'empty-state overlay', 'slicer': 'filter-panel', 'filter': 'filter-panel', 'dropdown': 'filter-panel overlay', 'facet': 'filter-panel',
    'menu': 'navigation overlay', 'sidebar': 'page-shell', 'nav': 'navigation', 'header': 'page-shell', 'shell': 'page-shell', 'layout': 'page-shell dashboard-page', 'frame': 'page-shell',
    'dashboard': 'dashboard-page page-shell', 'report': 'dashboard-page page-shell', 'switch': 'toggle', 'segmented': 'toggle', 'tab': 'toggle', 'button': 'toggle navigation', 'selector': 'toggle filter-panel',
    'tooltip': 'overlay hover-detail', 'hint': 'overlay hover-detail', 'mouse': 'overlay hover-detail', 'popover': 'overlay hover-detail', 'explanation': 'hover-detail', 'insight': 'insight-panel', 'summary': 'insight-panel', 'narrative': 'insight-panel', 'finding': 'insight-panel',
    'tour': 'tutorial-overlay narration', 'onboarding': 'tutorial-overlay', 'walkthrough': 'tutorial-overlay', 'guide': 'tutorial-overlay', 'help': 'tutorial-overlay', 'explain': 'tutorial-overlay', 'tutorial': 'tutorial-overlay',
    'story': 'scrollytelling', 'scroll': 'scrollytelling', 'briefing': 'scrollytelling narration', 'caption': 'narration', 'before': 'comparison', 'after': 'comparison', 'versus': 'comparison', 'compare': 'comparison', 'scenario': 'comparison',
    'colour': 'design-tokens color-engine', 'color': 'design-tokens color-engine', 'palette': 'design-tokens color-engine', 'token': 'design-tokens token-data', 'theme': 'design-tokens light-dark color-engine', 'brand': 'color-engine',
    'font': 'typography', 'type': 'typography', 'typeface': 'typography', 'dark': 'light-dark', 'mode': 'light-dark', 'welcome': 'cover-page', 'cover': 'cover-page', 'landing': 'website cover-page', 'geographic': 'map', 'region': 'map', 'location': 'map', 'place': 'map', 'route': 'map', 'geojson': 'map',
    'stacked': 'chart-other', 'heatmap': 'chart-other', 'scatter': 'chart-other', 'bullet': 'chart-other', 'funnel': 'chart-other',
    'uptime': 'tracker', 'downtime': 'tracker', 'outage': 'tracker', 'streak': 'tracker', 'attendance': 'tracker',
    'event': 'timeline', 'timeline': 'timeline', 'chronology': 'timeline', 'gantt': 'schedule', 'milestone': 'schedule', 'programme': 'schedule', 'deadline': 'schedule', 'plan': 'schedule', 'timetable': 'schedule', 'roadmap': 'schedule', 'progress': 'progress-ring schedule',
    'dialog': 'overlay', 'modal': 'overlay', 'toast': 'overlay', 'command': 'overlay', 'drawer': 'overlay',
    'slide': 'presentation', 'deck': 'presentation', 'talk': 'presentation', 'powerpoint': 'presentation', 'keynote': 'presentation', 'pitch': 'presentation',
    'letter': 'print-document', 'pdf': 'print-document', 'print': 'print-document', 'printed': 'print-document', 'paper': 'print-document', 'memo': 'print-document', 'pager': 'print-document', 'document': 'print-document', 'sheet': 'print-document', 'leaflet': 'print-document', 'flyer': 'print-document', 'poster': 'print-document', 'brochure': 'print-document',
    'flow': 'diagram', 'flowchart': 'diagram', 'architecture': 'diagram', 'sequence': 'diagram', 'quadrant': 'diagram', 'process': 'diagram', 'approve': 'diagram', 'step': 'diagram tutorial-overlay', 'workflow': 'diagram', 'mermaid': 'diagram',
    'skeleton': 'loading', 'spinner': 'loading', 'load': 'loading', 'wait': 'loading', 'empty': 'empty-state', 'pictogram': 'icon', 'symbol': 'icon', 'animation': 'motion', 'move': 'motion', 'fade': 'motion', 'transition': 'motion', 'animate': 'motion',
    'survey': 'form', 'questionnaire': 'form', 'input': 'form', 'field': 'form', 'checkbox': 'form', 'signup': 'form', 'contact': 'form', 'slider': 'form', 'calculator': 'form', 'calculate': 'form', 'estimate': 'form', 'question': 'form', 'ask': 'form', 'booking': 'form', 'tick': 'form filter-panel', 'choose': 'form filter-panel', 'registration': 'form',
    'site': 'website', 'homepage': 'website', 'portfolio': 'website', 'gallery': 'website', 'photo': 'website', 'article': 'website', 'blog': 'website', 'pricing': 'website', 'faq': 'website', 'hero': 'website', 'testimonial': 'website',
    'csv': 'data-file', 'excel': 'data-file', 'spreadsheet': 'data-file', 'aggregate': 'data-file', 'sum': 'data-file', 'pivot': 'data-file', 'average': 'data-file', 'median': 'data-file', 'month': 'chart-line data-file', 'sales': 'chart-line data-file',
}
MOST = 8


class NotFound(Exception):
    pass


def find_library(given: str | None) -> tuple[Path, str]:
    """(library folder, 'checkout' or 'export')."""
    starts = [Path(given).expanduser()] if given else [Path(__file__).resolve().parents[3]]
    for start in starts:
        for folder, kind, marker in ((start, 'checkout', INDEX), (start / EXPORT_DIR, 'export', MANIFEST), (start, 'export', MANIFEST)):
            if (folder / marker).is_file():
                return folder.resolve(), kind
    where = starts[0]
    raise NotFound(f'no library in {where}: expected {INDEX} (a checkout) or {MANIFEST} (an exported copy). Give --lib PATH.')


def load(lib: Path, kind: str) -> tuple[list[dict], dict]:
    if kind == 'checkout':
        index = json.loads((lib / INDEX).read_text(encoding='utf-8'))
        by_id = {i['id']: i for i in index['items']}
        items = []
        for i in index['items']:
            if i['kind'] == 'tool':
                continue
            system = by_id.get(i.get('design_system') or '')
            items.append({
                'id': i['id'], 'kind': i['kind'], 'title': i['title'], 'tags': i['tags'], 'use_for': i['use_for'], 'not_for': i.get('not_for'),
                'limits': i.get('limits') or [], 'entrypoint': i.get('entrypoint'), 'css': i.get('css') or [], 'primary': i.get('primary'),
                'usage_doc': i.get('usage_doc'), 'input_schema': i.get('input_schema'), 'source_doc': i.get('source_doc'),
                'design_doc': i.get('design_doc') or (system or {}).get('design_doc'), 'design_system': i.get('design_system'), 'design_systems': i.get('design_systems') or [], 'parts': i.get('parts') or [], 'pages': i.get('pages') or [], 'token_names': i.get('token_names') or [],
                'status': i['status'], 'not_run': len(i.get('not_run') or []), 'example': None, 'fixtures': i.get('fixtures'),
                'functions': [f for f in (i.get('exports') or {}).get('function', []) if not f.endswith('Error')] if i['kind'] == 'kit' else [],
            })
        return items, {'vocabulary': index.get('vocabulary', {}), 'commit': None, 'export_tool': index.get('export_tool')}
    manifest = json.loads((lib / MANIFEST).read_text(encoding='utf-8'))
    by_id = {i['id']: i for i in manifest.get('items', [])}
    items = []
    for i in manifest.get('items', []):
        system = by_id.get(i.get('design_system') or '')
        items.append({
            'id': i['id'], 'kind': i['kind'], 'title': i['title'], 'tags': i.get('tags') or [], 'use_for': i.get('use_for') or i['title'], 'not_for': i.get('not_for'),
            'limits': i.get('limits') or [], 'entrypoint': i.get('entrypoint'), 'css': i.get('css') or [], 'primary': i.get('primary'),
            'usage_doc': i.get('usage_doc'), 'input_schema': i.get('input_schema'), 'source_doc': i.get('source_doc'),
            'design_doc': i.get('design_doc') or (system or {}).get('design_doc'), 'design_system': i.get('design_system'), 'design_systems': i.get('design_systems') or [], 'parts': i.get('parts') or [], 'pages': i.get('pages') or [], 'token_names': i.get('token_names') or [],
            'status': i.get('status') or {}, 'not_run': i.get('checks_not_run'), 'example': i.get('example'), 'fixtures': i.get('fixtures'), 'functions': i.get('functions') or [],
        })
    return items, {'vocabulary': {}, 'commit': (manifest.get('library') or {}).get('commit'), 'export_tool': None}


def stem(word: str) -> str:
    """The singular of a plain English plural: charts -> chart, colours -> colour, priorities -> priority."""
    if len(word) > 4 and word.endswith('ies'):
        return word[:-3] + 'y'
    return word[:-1] if len(word) > 3 and word.endswith('s') and not word.endswith(('ss', 'us', 'is')) else word


def words_of(text: str) -> set[str]:
    return {stem(w) for w in re.findall(r'[a-z0-9]+', text.lower())}


class Need:
    """The words of a need. `strong` are the ones it is about; the others only help to put the answers in order."""

    def __init__(self, text: str, known: set[str] | None = None):
        self.typed: dict[str, str] = {}
        text = text.lower()
        for pattern, word in PHRASES:
            for found in pattern.finditer(text):
                if word:
                    self.typed.setdefault(word, found.group(0))
            text = pattern.sub(f' {word} ', text)
        tokens = re.findall(r'[a-z0-9]+|,', text)
        self.words, weak, subject, before = [], set(), None, None
        self.subjects: set[str] = set()
        for at, token in enumerate(tokens):
            word = SAME_WORD.get(token) or SAME_WORD.get(stem(token)) or stem(token)
            if token in SUBJECT_AFTER:
                subject = bool(self.words)
            elif token in SUBJECT_ENDS or token == 'and' and tokens[at + 1:at + 2] and tokens[at + 1] in ARTICLES:
                subject = False
            small = len(token) <= 2 or token in SMALL_WORDS or word in SMALL_WORDS or (word in SOURCE_WORDS and known is not None and word not in known)
            if not small and word not in self.words:
                self.words.append(word)
                self.typed.setdefault(word, token)
                if word in BROAD_WORDS and before is not None:
                    weak.add(word)
                if subject:
                    self.subjects.add(word)
            before = None if small or token == ',' else token
        if 'table' in self.words and 'column' in self.words:
            weak.add('column')  # a column of a table is no chart
        asked = [w for w in self.words if w not in weak and w not in self.subjects]
        if not any(known is None or w in known for w in asked):  # "a page of photos", "visitors per month": the subject is all there is
            asked, self.subjects = [w for w in self.words if w not in weak], set()
        self.strong = asked or self.words


def known_words(items: list[dict]) -> set[str]:
    """The words that a tag, a part or the table of meanings answers."""
    named = {name for item in items for name in names_of(item)}
    return {w for name in named for w in words_of(name)} | {w for w, means in MEANS.items() if named & set(means.split())}


def names_of(item: dict) -> set[str]:
    return set(item['tags']) | {part['name'] for part in item['parts']}


def nearness(item: dict, need: Need) -> int:
    """0 when the item has the first tag that MEANS names for every strong word; the later the tag, the further away."""
    named = names_of(item)
    return sum(next((n for n, tag in enumerate(MEANS.get(w, '').split()) if tag in named), 0) for w in need.strong)


def match(item: dict, words: list[str]) -> dict:
    """How well an item fits: {need word: 3 (a tag or a kit part), 2 (id or title), 1 (description)}, and the words that
    only its "not for" names."""
    named = names_of(item)
    # "chart" in the part name chart-header says what the header is for: a broad word counts only as the last word of a name.
    named_words = {w for name in named for n, w in enumerate(reversed(re.findall(r'[a-z0-9]+', name))) if n == 0 or stem(w) not in BROAD_WORDS}
    named_words |= {stem(w) for w in named_words}
    title, text, excluded = words_of(item['id'] + ' ' + item['title']), words_of(item['use_for']), words_of(item['not_for'] or '')
    points = {}
    unsure = []
    for word in words:
        means = set(MEANS.get(word, '').split())
        if word in named_words or named & (means - {'chart-other'}):
            points[word] = 3
        elif word in title:
            points[word] = 2
        elif word in text:
            points[word] = 1
        elif 'chart-other' in means and 'chart-other' in named:
            points[word] = 1
            unsure.append(word)
    # A word that a tag answers is not excluded: "Notifications that need a button" does not speak against a switch with buttons.
    against = [w for w in words if w in excluded and w not in BROAD_WORDS and w not in text and points.get(w, 0) < 2]
    return {'points': {w: p for w, p in points.items() if w not in against}, 'against': against, 'unsure': unsure}


def rank(items: list[dict], need: Need) -> list[tuple[dict, dict]]:
    """Kits that serve a word of the need come first: they take the reader's own labels and units. A kit whose "not for"
    names a word of the need does not, and neither does one that matches only a word such as "chart" of "radar chart" or
    that serves the need less than half as well as another item, unless it adds a word that the kits in front do not serve."""
    strong = need.strong
    fits = [match(item, need.words) for item in items]
    points = lambda fit: sum(p for w, p in fit['points'].items() if w in strong)
    score = lambda fit: sum(p if w in strong else p / 4 for w, p in fit['points'].items())
    most = max(map(points, fits), default=0)
    serves = {}  # kits: the strong words that a tag or a part of the kit answers
    for order, (item, fit) in enumerate(zip(items, fits)):
        full = {w for w, p in fit['points'].items() if p == 3 and w in strong}
        if item['kind'] == 'kit' and full and not fit['against']:
            serves[order] = full
    first = {order for order in serves if points(fits[order]) * 2 >= most}
    # "a chart, a table and figures": one kit has the table and the figures, the chart kit stands beside it.
    for order in sorted(set(serves) - first, key=lambda order: -score(fits[order])) if first else []:
        if serves[order] - set().union(*(serves[o] for o in first)):
            first.add(order)
    found = []
    for order, (item, fit) in enumerate(zip(items, fits)):
        if not fit['points'] or not any(w in fit['points'] or w in fit['against'] for w in strong):
            continue  # nothing, or only a word such as "chart" of "gantt chart"
        found.append((order not in first, -score(fit), bool(fit['against']), (nearness(item, need), len(item['tags'])) if order in first else (0, 0), order, item, fit))  # of two kits the one nearer to the words, then the one made for this alone
    found.sort(key=lambda row: row[:5])
    return [(row[5], row[6]) for row in found]


def matching_recipes(lib: Path, need: Need) -> tuple[list[str], set[str]]:
    """Whole pages to start from (recipes/, only in a checkout), best first, and the words that they serve. A recipe
    answers when its name, title or word list has a word of the need, or its description two of them."""
    file = lib / 'recipes' / 'recipes.json'
    if not file.is_file():
        return [], set()
    found, served = [], set()
    for name, r in json.loads(file.read_text(encoding='utf-8')).items():
        near, far = words_of(f"{name} {r['title']} {' '.join(r.get('words', []))}"), words_of(r['use_for'])
        hits, hints = {w for w in need.strong if w in near}, {w for w in need.strong if w in far and w not in near}
        if hits or len(hints) > 1:
            found.append((-2 * len(hits) - len(hints), name, r))
            served |= hits
    return [f"  {name}: {r['title']}. {r['use_for']} ({', '.join(r['items'])})" for _, name, r in sorted(found, key=lambda x: x[:2])[:3]], served


def call_text(primary: dict | None) -> list[str]:
    if not primary:
        return []

    def literal(value):
        text = json.dumps(value, ensure_ascii=False)
        return text if len(text) <= 48 else 'options'

    def args(spec, lead):
        rest = ', '.join('input' if a == 'input' else literal(a['value']) for a in (spec or ['input']))
        return ', '.join(x for x in (lead, rest) if x)
    lines = []
    if primary.get('mount'):
        lines.append(f"{primary['mount']}({args(primary.get('mount_args'), 'element')})  returns {{ update, destroy }}; it owns the children of element")
    if primary.get('render'):
        lines.append(f"{primary['render']}({args(primary.get('render_args'), '')})  returns an HTML string (no DOM needed)")
    if primary.get('fixture'):
        lines.append(f"example input: {primary['fixture']} (fictional data: never show it as real)"
                     + ('; the options of the example are in the item record of the index or in examples/<id>.html' if 'options' in ' '.join(lines) else ''))
    return lines


def part_lines(item: dict) -> list[str]:
    """Every part of a kit with its own call, its example input and the file whose first comment describes the input."""
    lines = []
    for part in item['parts']:
        first = part['args'][0] if part['args'] else 'input'
        rest = [f"{{ {', '.join(part['callbacks'])} }}"] if part['callbacks'] else part['args'][1:]
        call = f"{part['mount']}({', '.join(['element', first] + rest)})" if part['mount'] else f"{part['render']}({', '.join(part['args'])})  returns HTML, no mount function"
        example = part['example']
        given = f'{example}.data, {example}.options' if example and first == 'data' else example
        lines.append(f"{part['name']}:  {call}  | {part['module'].rsplit('/', 1)[-1]}" + (f' | {given}' if given else ''))
    return lines


def text_of(lib: Path, relative: str | None) -> str:
    path = lib / relative if relative else None
    return path.read_text(encoding='utf-8') if path and path.is_file() else ''


def show(item: dict, kind: str, info: dict, lib: Path) -> list[str]:
    status = item['status']
    state = f"{status.get('fidelity') or ('a kit, no fidelity status' if item['kind'] == 'kit' else 'not catalogued')} / {status.get('qa') or '-'}" + ('' if status.get('approved') else '; no reviewer verdict: do not call it source-faithful')
    out = [f"{item['id']}  ({item['kind']})  {item['title']}", f"  use for:  {item['use_for']}"]
    if item['not_for']:
        out.append(f"  not for:  {item['not_for']}")
    out += [f'  limit:    {limit}' for limit in item['limits']]
    out.append(f'  status:   {state}' + (f"; {item['not_run']} checks were not run on it" if item['not_run'] else ''))
    if item['entrypoint']:
        out.append(f"  module:   {item['entrypoint']}")
    out += [f'  style:    {sheet}' for sheet in item['css']]
    if item['parts']:
        folder = item['parts'][0]['module'].rsplit('/', 1)[0]
        out.append(f"  parts:    {len(item['parts'])}, all imported from the module above. Each line: the call | the file in {folder}/ that holds it, with a comment")
        out.append(f"            on what it takes | an example input from {item['fixtures']}. options and opts may be left out where that comment does not ask for them.")
        out += [f'    {line}' for line in part_lines(item)]
        if any(part['mount'] for part in item['parts']):
            out.append('  mount:    mount...() owns the children of element and returns a handle with destroy() and, where the input can change later, update(input);')
            out.append('            render...() with the same arguments, without element, returns an HTML string')
        out.append('  examples: fictional data, never show it as real')
    else:
        out += [f'  call:     {line}' for line in call_text(item['primary'])]
    guide = text_of(lib, item['usage_doc'] or item['source_doc'])
    others = [name for name in item['functions'] if re.search(rf'\b{re.escape(name)}\(', guide)]
    if others:
        out.append(f"  also:     {', '.join(others)}  functions of the same module; their calls are in {item['usage_doc'] or item['source_doc']}")
    if item['usage_doc']:
        out.append(f"  input:    {item['usage_doc']}" + (f" and {item['input_schema']}" if item['input_schema'] else '') + '  (read it before you write the data)')
    else:
        where = ' and '.join(x for x in (item['source_doc'], 'the comment above the render function in the module') if x and (item['entrypoint'] or x == item['source_doc']))
        out.append(f'  input:    no usage page yet; read {where}' + (f", and the fixture {item['fixtures']}" if item['fixtures'] else ''))
    if item['design_doc']:
        out.append(f"  look:     {item['design_doc']}" + (f"  (design system {item['design_system']})" if item['design_system'] else '') + '  colours, type and what the look is not for')
        if item['design_system'] and kind == 'checkout':
            out.append(f"            its tokens as a stylesheet, for what you add around the item: export {item['design_system']} together with it")
    elif item['design_system']:
        out.append(f"  look:     design system {item['design_system']} (not in this copy: export it from a checkout into the same folder)")
    elif item['kind'] == 'kit' and item['css'] and re.search(r'--k\w*-[\w-]+:', text_of(lib, item['css'][-1])):
        out.append(f"  look:     the neutral one of the kits, no DESIGN file: its custom properties (--k...) are declared in {item['css'][-1]}; the font is Inter")
    systems = [s for s in item['design_systems'] if s != item['design_system']]
    if systems:
        out.append(f"  looks:    also drawn in {', '.join(systems)}; see the item's README for the style option")
    if item['token_names']:
        out.append(f"  names:    {', '.join(item['token_names'])}  the tokens under the names of shadcn/ui and Tailwind v4, for a project that uses those")
    out += [f'  open:     {page}  (live page; through a local web server)' for page in item['pages']]
    if kind == 'export':
        out.append(f"  example:  {item['example']}  (open it through a local web server, not from file://)")
        out.append(f'  library:  {lib.as_posix()}')
    else:
        out.append(f"  copy it:  python {(lib / info['export_tool']).as_posix()} --id {item['id']} --out <folder in your project>")
    return out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description='List the items of design-reference-library or show one (see the module docstring).')
    parser.add_argument('ids', nargs='*', metavar='id', help='item id(s) to show in full')
    parser.add_argument('--lib', help='library checkout or exported copy (default: two folders above this skill)')
    parser.add_argument('--need', help='words that describe what you need, for example "kpi card trend"')
    parser.add_argument('--tag', help='only items with this tag')
    parser.add_argument('--all', action='store_true', help=f'with --need: every match, not the best {MOST}')
    parser.add_argument('--json', action='store_true', help='print the records as JSON')
    args = parser.parse_args(argv)
    try:
        lib, kind = find_library(args.lib)
    except NotFound as error:
        print(f'ERROR: {error}', file=sys.stderr)
        return 2
    items, info = load(lib, kind)
    by_id = {i['id']: i for i in items}
    out: list[str] = []
    more = 0
    if args.ids:
        unknown = [i for i in args.ids if i not in by_id]
        if unknown:
            hint = ' This is an exported copy: it holds only the items exported into it.' if kind == 'export' else ''
            print(f'ERROR: unknown item id(s): {", ".join(unknown)}. Known: {", ".join(by_id)}.{hint}', file=sys.stderr)
            return 2
        chosen = [by_id[i] for i in args.ids]
        if args.json:
            out.append(json.dumps(chosen, indent=2, ensure_ascii=False))
        else:
            for item in chosen:
                out += show(item, kind, info, lib) + ['']
    else:
        chosen, fits, words, typed = items, {}, [], {}
        if args.tag:
            chosen = [i for i in chosen if args.tag in i['tags']]
        if args.need:
            need = Need(args.need, known_words(items))
            words, typed = need.words, need.typed
            matches = rank(chosen, need)
            fits = {item['id']: fit for item, fit in matches}
            chosen = [item for item, _ in matches]
            more = len(chosen) - MOST if not args.all else 0
            chosen = chosen if args.all else chosen[:MOST]
        if args.json:
            out.append(json.dumps(chosen, indent=2, ensure_ascii=False))
        else:
            what = 'checkout' if kind == 'checkout' else f"exported copy, library commit {str(info['commit'])[:12]}"
            out.append(f'design-reference-library at {lib.as_posix()} ({what}): {len(chosen)} of {len(items)} items')
            pages, served = matching_recipes(lib, need) if args.need else ([], set())
            nowhere = [w for w in words if w not in served and w not in need.subjects and not any(w in match(item, words)['points'] for item in items)]
            # It compared words. That is no proof that the library has nothing, and a copy holds only a part of it.
            say_so = ('Try another word for it and read the whole list (without --need)' + ('' if kind == 'checkout' else '; this copy holds only the items exported into it, a checkout of the library has more')
                      + '. If nothing there fits, say so, and do not bend another item to fit')
            if nowhere:
                out.append(f"no item is for: {', '.join(typed[w] for w in nowhere)}. If that is the point of the need: {say_so[0].lower() + say_so[1:]}.")
            for item in chosen:
                out.append(f"{item['id']}  ({item['kind']}; {', '.join(item['tags']) or 'no tags'})")
                out.append(f"    use for: {item['use_for']}")
                if item['not_for']:
                    out.append(f"    not for: {item['not_for']}")
                if words:
                    fit = fits[item['id']]
                    # A source such as a CSV file is asked of the page, not of each part: the item that reads it stands in the list itself.
                    absent = [w for w in words if w not in fit['points'] and w not in fit['against'] and w not in SOURCE_WORDS]
                    out.append(f"    matches: {', '.join(typed[w] + (' (one of its other charts? look)' if w in fit['unsure'] else '') for w in fit['points'])}" + (f"; not found here: {', '.join(typed[w] for w in absent)}" if absent else '')
                               + (f"; ITS \"NOT FOR\" NAMES: {', '.join(typed[w] for w in fit['against'])}" if fit['against'] else ''))
            if args.need and more > 0:
                out.append(f'({more} weaker matches not shown: add --all)')
            if pages:
                out += ['whole pages to start from (in the checkout: python scripts/start_page.py --recipe <name> --out <folder>):', *pages]
            if not chosen and not pages:
                out.append(('nothing matches' if nowhere else f'nothing matches. {say_so}') + ('; tags: ' + ', '.join(info['vocabulary']) if info['vocabulary'] else ''))
            out.append('')
            out.append('A kit (kit-*) takes your own labels and units; every other component or page is a port and keeps its author\'s: use it only when your data means the same.')
            out.append('Two kits can serve one need together. Show one item in full, with its calls: library_items.py <id>')
    sys.stdout.buffer.write(('\n'.join(out) + '\n').encode('utf-8'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
