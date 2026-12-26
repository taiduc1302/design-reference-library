#!/usr/bin/env python3
"""VF-05: extract report page layouts from a pinned pbi-tools source tree.

Reads src/Report/sections/*/ (section.json, config.json, visualContainers/*/config.json)
of a pinned upstream clone and writes one JSON per report: every page with its canvas
size, background resource, and every visual container with absolute geometry
(group children are stored relative to their group in the source), z order,
visual type, parent group, default visibility, projected fields and the formatting
objects that matter for a faithful reconstruction (background, border, radius,
shadow, padding, title, text/button/shape styles).

Nothing is executed and no media is copied: resource references are recorded by name.

Usage:
    python -I scripts/extract_pbi_layout.py --upstream PATH/to/clone --name city \
        --out catalog/visual-fidelity/report-layouts/city.json
"""
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

KEEP_VC_OBJECTS = ('background', 'border', 'dropShadow', 'padding', 'title', 'subTitle', 'divider', 'spacing', 'visualHeader', 'general')
KEEP_OBJECTS = ('fill', 'line', 'shape', 'outline', 'text', 'icon', 'rotation', 'general', 'lineStyles', 'dataPoint',
                'categoryAxis', 'valueAxis', 'labels', 'legend', 'markers', 'seriesLabels', 'items', 'header',
                'image', 'columnHeaders', 'values', 'grid', 'imageScaling', 'layout', 'value', 'selection',
                'background', 'accentBar', 'shapeCustomRectangle', 'glow', 'shadow', 'plotArea', 'y1AxisReferenceLine')


def literal(node):
    """Simplify Power BI expression trees to plain values where possible."""
    if isinstance(node, dict):
        expr = node.get('expr', node)
        if isinstance(expr, dict):
            if 'Literal' in expr:
                v = expr['Literal']['Value']
                if isinstance(v, str):
                    if v.endswith('D') and v[:-1].replace('.', '', 1).replace('-', '', 1).isdigit():
                        return float(v[:-1])
                    if v.endswith('L') and v[:-1].lstrip('-').isdigit():
                        return int(v[:-1])
                    if v in ('true', 'false'):
                        return v == 'true'
                    if v.startswith("'") and v.endswith("'"):
                        return v[1:-1]
                return v
            if 'ThemeDataColor' in expr:
                t = expr['ThemeDataColor']
                return {'themeColor': t.get('ColorId'), 'percent': t.get('Percent', 0)}
            if 'ResourcePackageItem' in expr:
                return {'resource': expr['ResourcePackageItem'].get('ItemName')}
            if 'Measure' in expr:
                return {'measure': expr['Measure'].get('Property')}
            if 'Aggregation' in expr or 'Column' in expr or 'FillRule' in expr or 'Conditional' in expr:
                return {'dataBound': True}
        if 'solid' in node:
            return literal(node['solid'].get('color'))
        if 'image' in node and isinstance(node['image'], dict):
            return {k: literal(v) for k, v in node['image'].items()}
        return {k: literal(v) for k, v in node.items()}
    if isinstance(node, list):
        return [literal(v) for v in node]
    return node


def simplify_objects(objects: dict, keep) -> dict:
    out = {}
    for key, entries in (objects or {}).items():
        if key not in keep:
            continue
        simple = []
        for entry in entries:
            props = {k: literal(v) for k, v in (entry.get('properties') or {}).items()}
            sel = entry.get('selector')
            if sel:
                props['_selector'] = {k: v for k, v in sel.items() if k in ('id', 'metadata', 'order')}
            simple.append(props)
        out[key] = simple
    return out


def load(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def extract(clone: Path, name: str) -> dict:
    head = subprocess.run(['git', '-C', str(clone), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    pages = []
    for sec in sorted((clone / 'src' / 'Report' / 'sections').iterdir()):
        meta = load(sec / 'section.json')
        cfg = load(sec / 'config.json') if (sec / 'config.json').exists() else {}
        raw = {}
        for vc_dir in sorted((sec / 'visualContainers').iterdir()):
            vc = load(vc_dir / 'visualContainer.json')
            c = load(vc_dir / 'config.json')
            sv = c.get('singleVisual') or {}
            grp = c.get('singleVisualGroup')
            vtype = sv.get('visualType') or ('group' if grp else 'unknown')
            hidden = bool((sv.get('display') or {}).get('mode') == 'hidden' or (grp or {}).get('isHidden'))
            fields = [p['queryRef'] for v in (sv.get('projections') or {}).values() for p in v]
            raw[c['name']] = {
                'id': c['name'], 'folder': vc_dir.name, 'title': vc_dir.name.split('_', 1)[-1],
                'type': vtype, 'parent': c.get('parentGroupName'), 'hiddenByDefault': hidden,
                'rel': {k: round(float(vc.get(k, 0)), 2) for k in ('x', 'y', 'width', 'height')},
                'z': vc.get('z', 0), 'tabOrder': vc.get('tabOrder'), 'fields': fields,
                'vcObjects': simplify_objects(sv.get('vcObjects') or (grp or {}).get('objects') or {}, KEEP_VC_OBJECTS),
                'objects': simplify_objects(sv.get('objects') or {}, KEEP_OBJECTS),
            }
        # Children are positioned relative to their group: resolve absolute boxes and effective visibility.
        def absolute(vid):
            v = raw[vid]
            if 'abs' in v:
                return v['abs'], v['effectiveHidden']
            box, hid = dict(v['rel']), v['hiddenByDefault']
            if v['parent'] in raw:
                pbox, phid = absolute(v['parent'])
                box['x'] = round(box['x'] + pbox['x'], 2)
                box['y'] = round(box['y'] + pbox['y'], 2)
                hid = hid or phid
            v['abs'], v['effectiveHidden'] = box, hid
            return box, hid
        for vid in raw:
            absolute(vid)
        bg = simplify_objects(cfg.get('objects') or {}, ('background', 'outspace', 'wallpaper'))
        pages.append({
            'folder': sec.name, 'name': meta.get('displayName'), 'id': meta.get('name'), 'ordinal': meta.get('ordinal'),
            'width': meta.get('width'), 'height': meta.get('height'), 'pageObjects': bg,
            'visuals': sorted(raw.values(), key=lambda v: (v['effectiveHidden'], v['z'], v['folder'])),
        })
    bookmarks = []
    bdir = clone / 'src' / 'Report' / 'bookmarks'
    if bdir.exists():
        for b in sorted(bdir.iterdir()):
            bm = load(b / 'bookmark.json') if (b / 'bookmark.json').exists() else {}
            bookmarks.append({'folder': b.name, 'name': bm.get('displayName'), 'id': bm.get('name'),
                              'page': (bm.get('explorationState') or {}).get('activeSection')})
    return {'schema': 'pbi-layout/1', 'report': name, 'commit': head,
            'source': 'src/Report/sections/*/{section.json,config.json,visualContainers/*/config.json}',
            'note': 'Geometry in canvas px. abs = absolute box (children of groups are stored relative to the group upstream).',
            'pages': pages, 'bookmarks': bookmarks}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--upstream', required=True, type=Path)
    ap.add_argument('--name', required=True)
    ap.add_argument('--out', required=True, type=Path)
    args = ap.parse_args()
    data = extract(args.upstream, args.name)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    n = sum(len(p['visuals']) for p in data['pages'])
    print(f"{args.out}: {len(data['pages'])} pages, {n} visual containers, {len(data['bookmarks'])} bookmarks")


if __name__ == '__main__':
    main()
