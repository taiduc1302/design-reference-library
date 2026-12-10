#!/usr/bin/env python3
"""VF-04: classify every upstream HTML template for porting.

Reads only this repository's JSON records (no upstream checkout needed):
  catalog/visual-fidelity/upstream-inventory.json  (VF-01)
  catalog/visual-fidelity/patterns.json            (ports and their status)
and writes catalog/visual-fidelity/template-catalog.json.

Categories come from the template names (checked by hand against the source
on 2026-12-09); priorities follow issue #12 VF-04: scorecard/KPI/rank cards,
filter/insight panels, radar, sparkline and chart headers first.
"""
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INVENTORY = ROOT / 'catalog/visual-fidelity/upstream-inventory.json'
PATTERNS = ROOT / 'catalog/visual-fidelity/patterns.json'
OUT = ROOT / 'catalog/visual-fidelity/template-catalog.json'

# (regex on template name, category, priority, reusable pattern family)
RULES = [
    (r'^_Test', 'TEST_DRAFT', 'P3', None),
    (r'Tutorial', 'TUTORIAL_STEP', 'P3', 'guided-tutorial'),
    (r'^Icon---|Field-Parameter---Icon', 'ICON', 'P3', 'metric-icon'),
    (r'Video|Cover', 'MEDIA_COVER', 'P3', 'media-cover'),
    (r'KPI-Row|KPI-Trade-Tower', 'KPI_ROW', 'P1', 'kpi-row'),
    (r'Card-Rank|Card---Rank|Ranking-Display|Ranking-YoY', 'RANK_CARD', 'P1', 'rank-card'),
    (r'Peak-Card|Overall-Performance-Card|Card---', 'KPI_CARD', 'P1', 'kpi-card'),
    (r'YoY-Pill', 'DELTA_PILL', 'P1', 'delta-pill'),
    (r'Radar', 'RADAR', 'P1', 'radar'),
    (r'Sparkline', 'SPARKLINE', 'P1', 'sparkline'),
    (r'Filter-Panel', 'FILTER_PANEL', 'P1', 'filter-panel'),
    (r'Insight|Notifications', 'INSIGHT_PANEL', 'P1', 'insight-panel'),
    (r'HTML-Header|Header---|Map-Header', 'CHART_HEADER', 'P1', 'chart-header'),
    (r'Trend-Chart|Bar-Chart|Waffle|Continental-Share|Volume-Efficiency', 'CHART', 'P2', 'chart'),
    (r'Tabular', 'TABLE', 'P2', 'table'),
]

RIGHTS_SENSITIVE = {'pub-ae61e2e039ab4ff99bddfbd577e1ad75.r2.dev', 'images.unsplash.com', 'api.iconify.design', 'flagcdn.com'}


def classify(name):
    for pattern, category, priority, family in RULES:
        if re.search(pattern, name):
            return category, priority, family
    raise SystemExit(f'unclassified template: {name} (add a rule)')


def main():
    inventory = json.loads(INVENTORY.read_text(encoding='utf-8'))
    patterns = json.loads(PATTERNS.read_text(encoding='utf-8'))
    ported = {}
    for entry in patterns['entries']:
        if entry.get('kind') == 'design-system':  # tokens cite many measures but port no template
            continue
        for path in (entry.get('source') or {}).get('paths', []):
            key = (entry['source']['repository'], path)
            # A page that reuses a ported component cites its template too; the component keeps the credit.
            if key in ported and entry.get('kind') == 'page':
                continue
            ported[key] = (entry['id'], entry['fidelity_status'])
    templates = []
    for repo in inventory['repositories']:
        for comp in repo.get('html_components', []):
            category, priority, family = classify(comp['name'])
            hosts = comp['external_hosts']
            port = ported.get((repo['repository'], comp['dax'])) or ported.get((repo['repository'], comp['html']))
            blockers = []
            if set(hosts) & RIGHTS_SENSITIVE:
                blockers.append('rights-unclear media/icons: replace with original art or caller input')
            if 'fonts.googleapis.com' in hosts:
                blockers.append('Google Fonts: vendor OFL files first')
            if comp['uses_script']:
                blockers.append('inline script: review before porting (no eval, no network)')
            if comp['uses_video']:
                blockers.append('video element: media not cleared')
            templates.append({
                'repository': repo['repository'],
                'commit': repo['commit'],
                'name': comp['name'],
                'category': category,
                'family': family,
                'priority': priority,
                'source_dax': comp['dax'],
                'source_html': comp['html'],
                'source_css': comp['css'],
                'dax_bytes': comp['dax_bytes'],
                'external_hosts': hosts,
                'source_risks': blockers,
                'port': {'id': port[0], 'fidelity_status': port[1]} if port else None,
            })
    templates.sort(key=lambda t: (t['priority'], t['family'] or '', t['repository'], t['name']))
    summary = {
        'templates': len(templates),
        'by_repository': dict(Counter(t['repository'] for t in templates)),
        'by_category': dict(sorted(Counter(t['category'] for t in templates).items())),
        'by_priority': dict(sorted(Counter(t['priority'] for t in templates).items())),
        'ported': sum(1 for t in templates if t['port']),
        'p1_without_source_risks': sum(1 for t in templates if t['priority'] == 'P1' and not t['source_risks']),
    }
    OUT.write_text(json.dumps({
        'schema_version': 1,
        'generated_from': [str(INVENTORY.relative_to(ROOT)).replace('\\', '/'), str(PATTERNS.relative_to(ROOT)).replace('\\', '/')],
        'generator': 'scripts/catalog_templates.py',
        'policy': 'Classification only. Porting a template still requires the VF acceptance contract (paired evidence, deviations, reviewer verdict).',
        'summary': summary,
        'templates': templates,
    }, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()
