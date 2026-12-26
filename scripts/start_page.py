#!/usr/bin/env python3
"""Start a page of your own from a recipe: copies the page, exports the kits it needs beside it.

Usage:
    python scripts/start_page.py --list
    python scripts/start_page.py --recipe project-page --out ../my-page

Written to <out>: index.html, app.mjs, data.json, page.css, for a dashboard also data.csv (yours from now on) and design-reference-library/ (the kits with licences and
NOTICE.md; refresh them later with scripts/export_component.py). A folder that already holds one of these files is refused.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_component import EXPORT_DIR, ExportError, export, utf8_output  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
FILES = ('index.html', 'app.mjs', 'data.json', 'page.css')


def main() -> int:
    parser = argparse.ArgumentParser(description='Start a page from a recipe (see the docstring).')
    parser.add_argument('--list', action='store_true', help='print the recipes')
    parser.add_argument('--recipe', help='name of a recipe')
    parser.add_argument('--out', help='folder for the page; made when it does not exist')
    args = parser.parse_args()
    utf8_output()
    recipes = json.loads((ROOT / 'recipes' / 'recipes.json').read_text(encoding='utf-8'))
    if args.list:
        for name, r in recipes.items():
            print(f'{name}: {r["title"]}. {r["use_for"]} Kits: {", ".join(r["items"])}.')
        return 0
    if not args.recipe or not args.out:
        parser.error('use --list, or --recipe NAME --out DIR')
    if args.recipe not in recipes:
        raise ExportError(f'no recipe "{args.recipe}"; there are {", ".join(recipes)}')
    out = Path(args.out)
    files = [*FILES, *recipes[args.recipe].get('files', [])]
    taken = [f for f in files if (out / f).exists()]
    if taken:
        raise ExportError(f'{out} already holds {", ".join(taken)}; choose another folder. Nothing was written')
    # The export comes first: it refuses folders inside this library and changed files, and then nothing else is written.
    code = export(recipes[args.recipe]['items'], out, False, False, False)
    if code:
        return code
    for name in files:
        text = (ROOT / 'recipes' / args.recipe / name).read_text(encoding='utf-8').replace('../../components/', f'./{EXPORT_DIR}/components/')
        (out / name).write_text(text, encoding='utf-8', newline='\n')
    print(f'\nThe page is in {out}. Look at it:\n  python -m http.server 8000 --directory "{out}"\n  http://localhost:8000/\nIts words and figures are made up: replace them in data.json, and in app.mjs where the page works something out. Its colours are in page.css.' + (' Its numbers come from data.csv: put your own file in its place.' if 'data.csv' in files else ''))
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except ExportError as error:
        print(f'ERROR: {error}', file=sys.stderr)
        sys.exit(2)
