#!/usr/bin/env python3
"""Start a page of your own from a recipe: copies the page, exports the kits it needs beside it.

Usage:
    python scripts/start_page.py --list
    python scripts/start_page.py --recipe project-page --out ../my-page

Written to <out>: index.html, app.mjs, data.json, page.css, for a site also write.mjs, for a dashboard data.csv, for a document calendar
data.csv and due.mjs, for a review queue its pictures (all yours from now on), and design-reference-library/ (the kits with licences and
NOTICE.md; refresh them later with scripts/export_component.py). A folder that already holds one of these files is refused.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_component import EXPORT_DIR, ExportError, export, utf8_output  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
FILES = {'index.html': '{}/index.html', 'app.mjs': '{}/app.mjs', 'data.json': '{}/data.json', 'page.css': '{}/page.css', 'write.mjs': 'write.mjs'}  # name in the new folder: place in recipes/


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
    if out.exists() and not out.is_dir():
        raise ExportError(f'{out} is a file; name a folder. Nothing was written')
    site = 'kit-site' in recipes[args.recipe]['items']
    files = {name: place.format(args.recipe) for name, place in FILES.items() if site or name != 'write.mjs'}
    files.update({name: f'{args.recipe}/{name}' for name in recipes[args.recipe].get('files', [])})
    taken = [f for f in files if (out / f).exists()]
    if taken:
        raise ExportError(f'{out} already holds {", ".join(taken)}; choose another folder. Nothing was written')
    # The export comes first: it refuses folders inside this library and changed files, and then nothing else is written.
    try:
        code = export(recipes[args.recipe]['items'], out, False, False, False)
    except ExportError as error:  # --force is an option of the export only
        raise ExportError(str(error).replace('Re-run with --force to replace them.', 'Choose another folder. Nothing was written')) from None
    if code:
        return code
    for name, place in files.items():
        text = (ROOT / 'recipes' / place).read_text(encoding='utf-8')
        for up in ('../../components/', '../components/'):
            text = text.replace(up, f'./{EXPORT_DIR}/components/')
        (out / name).write_text(text, encoding='utf-8', newline='\n')
    print(f'\nThe page is in {out}. Look at it:\n  python -m http.server 8000 --directory "{out}"\n  http://localhost:8000/\nIts words and figures are made up: replace them in data.json, and in app.mjs where the page works something out. Its colours are in page.css.'
          + (' Its rows come from data.csv: put your own file in its place.' if 'data.csv' in files else '')
          + ('\nBefore it goes public, run node write.mjs in the folder: index.html then holds the words, the title and the link preview too.' if site else ''))
    return 0


if __name__ == '__main__':
    for stream in (sys.stdout, sys.stderr):  # a pipe on Windows has a code page that cannot hold every folder name
        stream.reconfigure(encoding='utf-8', errors='replace')
    try:
        sys.exit(main())
    except ExportError as error:
        print(f'ERROR: {error}', file=sys.stderr)
        sys.exit(2)
