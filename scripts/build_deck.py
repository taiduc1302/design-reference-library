#!/usr/bin/env python3
"""Make a presentation from JSON with the deck kit (components/kit/deck): one HTML file or a PDF.

Usage:
    python scripts/build_deck.py --example --out deck.html
    python scripts/build_deck.py --input deck.json --out deck.pdf

The HTML file holds everything: styles, fonts, pictures and the player. The PDF has one page per slide.
Relative picture addresses are looked up beside the input file. No network. Every slide is measured in the browser;
a slide whose content does not fit, a missing picture or a font that did not load makes the command fail.

Requires the Python Playwright package with its Chromium, and node.
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

from build_document_pdf import MIME, ORIGIN, ROOT, data_uri, embedded_fonts, local_picture

KIT = ROOT / 'components' / 'kit' / 'deck'
RENDER = """
import { readFileSync } from 'node:fs';
import * as kit from %s;
const { document, lang, css, js } = JSON.parse(readFileSync(0, 'utf8'));
try { process.stdout.write(kit.renderDeckPage(document ?? kit.EXAMPLE_DECK, { lang, styles: [{ css }], player: { js } })); }
catch (error) { if (!(error instanceof kit.DocumentError)) throw error; console.error(error.message); process.exit(3); }
"""


def page_of(document, lang, pdf: bool) -> str:
    css = embedded_fonts(pdf) + '\n' + (KIT / 'kit-deck.css').read_text(encoding='utf-8')
    run = subprocess.run(['node', '--input-type=module', '-e', RENDER % json.dumps((KIT / 'index.mjs').as_uri())],
                         input=json.dumps({'document': document, 'lang': lang, 'css': css, 'js': (KIT / 'player.mjs').read_text(encoding='utf-8')}), capture_output=True, encoding='utf-8')
    if run.returncode:
        raise SystemExit(f'deck refused: {run.stderr.strip()}' if run.returncode == 3 else run.stderr)
    return run.stdout


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--input', type=Path, help='JSON file')
    source.add_argument('--example', action='store_true')
    parser.add_argument('--out', type=Path, required=True, help='.html or .pdf')
    parser.add_argument('--lang', default='en')
    args = parser.parse_args()
    if args.out.suffix.lower() not in ('.pdf', '.html'):
        parser.error('--out must end in .html or .pdf')
    document = json.loads(args.input.read_text(encoding='utf-8-sig')) if args.input else None
    if args.input and not isinstance(document, dict):
        raise SystemExit('deck refused: input must be an object')
    folder = args.input.resolve().parent if args.input else KIT
    problems = []

    def inline(match):
        if re.match(r'data:', match[1], re.I):
            return match[0]
        picture = None if re.match(r'[a-z][a-z0-9+.-]*:', match[1], re.I) else local_picture(match[1], folder)
        if not picture:
            problems.append(f'picture not found or not local: {match[1]}')
            return match[0]
        return f'<img src="{data_uri(picture, MIME[picture.suffix.lower()])}"'

    html = re.sub(r'<img src="([^"]+)"', inline, page_of(document, args.lang, args.out.suffix.lower() == '.pdf'))
    args.out.parent.mkdir(parents=True, exist_ok=True)

    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 1280, 'height': 720})
        page.on('pageerror', lambda e: problems.append(f'script error: {e}'))
        page.route('**/*', lambda r: r.fulfill(body=html, content_type='text/html; charset=utf-8') if r.request.url == f'{ORIGIN}/' else r.abort())
        page.goto(f'{ORIGIN}/', wait_until='load')
        page.evaluate('Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))])')
        if not page.evaluate("[...document.fonts].some((f) => f.status === 'loaded')"):
            problems.append('the font did not load')
        player = json.dumps('data:text/javascript;base64,' + data_uri(KIT / 'player.mjs', 'x').split(',', 1)[1])
        for slide in page.evaluate(f"import({player}).then((m) => m.findOverflow(document.querySelector('.kk')))"):
            problems.append(f"slide {slide['id']} does not fit: {slide['by'] / 10:.0f} % of the slide's height too much; shorten it or split it")
        count = page.locator('.kk-slide').count()
        if args.out.suffix.lower() == '.pdf':
            page.pdf(path=str(args.out), prefer_css_page_size=True, print_background=True, tagged=True, outline=True)
        else:
            args.out.write_text(html, encoding='utf-8', newline='\n')
        browser.close()
    print(f'wrote {args.out}: {count} slides, {args.out.stat().st_size} bytes')
    for problem in problems:
        print(f'PROBLEM: {problem}', file=sys.stderr)
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
