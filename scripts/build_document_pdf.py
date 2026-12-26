#!/usr/bin/env python3
"""Make a PDF (or a single HTML file) from a document in JSON with the print kit (components/kit/print).

Usage:
    python scripts/build_document_pdf.py --input letter.json --out letter.pdf
    python scripts/build_document_pdf.py --example report --out report.pdf --footer "Winter season 2026/27"
    python scripts/build_document_pdf.py --input report.json --out report.html      (one file, fonts inside)

The JSON is the input of renderDocument: { "kind": "letter" | "report" | "one-pager", "size": "A4" | "Letter", ... }.
Relative picture addresses are looked up beside the input file. No network: a request that leaves this machine is
blocked and makes the command fail. The PDF has a text layer, tags, bookmarks from the headings, a title and page numbers.
A one-pager that needs a second page is an error; --allow-overflow turns it into a warning.

Requires the Python Playwright package with its Chromium, and node.
"""
import argparse
import base64
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / 'components' / 'kit' / 'print'
TYPE = ROOT / 'components' / 'kit' / 'type'
ORIGIN = 'http://document.localhost'
MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml'}
RENDER = """
import { readFileSync } from 'node:fs';
import * as kit from %s;
const { document, example, title, lang, footer, pageNumbers, css } = JSON.parse(readFileSync(0, 'utf8'));
const input = example ? kit[example] : document;
try {
  const html = kit.renderDocument(input);
  process.stdout.write(kit.renderStandalone(html, { title: title ?? input.title ?? input.subject, lang, footer: footer ?? undefined, pageNumbers, styles: [{ css }] }));
} catch (error) { if (!(error instanceof kit.DocumentError)) throw error; console.error(error.message); process.exit(3); }
"""


def data_uri(path: Path, mime: str) -> str:
    return f'data:{mime};base64,{base64.b64encode(path.read_bytes()).decode("ascii")}'


def embedded_fonts(pdf: bool) -> str:
    """The type kit's stylesheet with the font files inside. For a PDF three static weights: Chromium embeds a static font
    as a font, a variable one only as drawings."""
    if pdf:
        return '\n'.join(f"@font-face {{ font-family: 'Inter'; src: url({data_uri(TYPE / f'inter-static-{name}.woff2', 'font/woff2')}) format('woff2'); font-weight: {span}; font-style: normal; }}"
                         for name, span in ((400, '400 500'), (600, '550 600'), (700, '650 700')))
    return re.sub(r"url\('\./([^']+\.woff2)'\)", lambda m: f"url('{data_uri(TYPE / m[1], 'font/woff2')}')", (TYPE / 'type.css').read_text(encoding='utf-8'))


def standalone(document: dict | None, example: str | None, *, pdf: bool, title=None, lang='en', footer=None, page_numbers=True) -> str:
    names = {'letter': 'EXAMPLE_LETTER', 'report': 'EXAMPLE_REPORT', 'one-pager': 'EXAMPLE_ONE_PAGER'}
    run = subprocess.run(['node', '--input-type=module', '-e', RENDER % json.dumps((KIT / 'index.mjs').as_uri())], input=json.dumps({'document': document, 'example': names.get(example), 'title': title, 'lang': lang, 'footer': footer, 'pageNumbers': page_numbers, 'css': embedded_fonts(pdf) + '\n' + (KIT / 'kit-print.css').read_text(encoding='utf-8')}), capture_output=True, encoding='utf-8')
    if run.returncode:
        raise SystemExit(f'document refused: {run.stderr.strip()}' if run.returncode == 3 else run.stderr)
    return run.stdout


def local_picture(url: str, folder: Path) -> Path | None:
    path = (folder / unquote(urlsplit(url).path).lstrip('/')).resolve()
    return path if folder.resolve() in path.parents and path.suffix.lower() in MIME and path.is_file() else None


def make_pdf(html: str, out: Path, folder: Path, size: str) -> dict:
    """Print `html` and return {'pages', 'missing', 'overflow'}."""
    from playwright.sync_api import sync_playwright
    missing = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 794, 'height': 1123})

        def serve(route):
            url = route.request.url
            if url == f'{ORIGIN}/':
                return route.fulfill(body=html, content_type='text/html; charset=utf-8')
            picture = local_picture(url, folder) if url.startswith(f'{ORIGIN}/') else None
            if picture:
                return route.fulfill(body=picture.read_bytes(), content_type=MIME[picture.suffix.lower()])
            if not url.endswith('/favicon.ico'):
                missing.append(url.removeprefix(f'{ORIGIN}/'))
            return route.abort()

        page.route('**/*', serve)
        page.goto(f'{ORIGIN}/', wait_until='load')
        page.emulate_media(media='print')
        page.evaluate('Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))])')
        # A word or table wider than the page would be cut off on paper: measured at the width of the page's text.
        width = {'A4': 210, 'Letter': 215.9}[size] - 36
        page.set_viewport_size({'width': round(width / 25.4 * 96), 'height': 1000})
        overflow = page.evaluate("""() => { const a = document.querySelector('.kp').getBoundingClientRect(); return [...document.querySelectorAll('.kp *')].filter((e) => e.getBoundingClientRect().right > a.right + 1).map((e) => `${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 40)}"`).slice(0, 5); }""")
        out.parent.mkdir(parents=True, exist_ok=True)
        page.pdf(path=str(out), format=size, prefer_css_page_size=False, print_background=True, tagged=True, outline=True, margin={'top': '20mm', 'right': '18mm', 'bottom': '18mm', 'left': '18mm'})
        browser.close()
    raw = out.read_bytes()
    pages = [int(n) for n in re.findall(rb'/Type\s*/Pages\b[^>]*?/Count\s+(\d+)', raw)] or [int(n) for n in re.findall(rb'/Count\s+(\d+)[^>]*?/Type\s*/Pages\b', raw)]
    return {'pages': max(pages) if pages else None, 'missing': missing, 'overflow': overflow}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--input', type=Path, help='JSON file')
    source.add_argument('--example', choices=['letter', 'report', 'one-pager'])
    parser.add_argument('--out', type=Path, required=True, help='.pdf or .html')
    parser.add_argument('--title', help='title of the file; default: the title or subject of the document')
    parser.add_argument('--lang', default='en')
    parser.add_argument('--footer', help='text at the bottom left of every page')
    parser.add_argument('--no-page-numbers', action='store_true')
    parser.add_argument('--allow-overflow', action='store_true', help='a one-pager may take more than one page')
    args = parser.parse_args()
    if args.out.suffix.lower() not in ('.pdf', '.html'):
        parser.error('--out must end in .pdf or .html')
    document = json.loads(args.input.read_text(encoding='utf-8-sig')) if args.input else None
    if document is not None and not isinstance(document, dict):
        raise SystemExit('document refused: input must be an object')
    html = standalone(document, args.example, pdf=args.out.suffix.lower() == '.pdf', title=args.title, lang=args.lang, footer=args.footer, page_numbers=not args.no_page_numbers)
    folder = args.input.resolve().parent if args.input else KIT
    if args.out.suffix.lower() == '.html':
        def inline(match):
            picture = None if re.match(r'[a-z][a-z0-9+.-]*:', match[1], re.I) else local_picture(match[1], folder)
            return f'<img src="{data_uri(picture, MIME[picture.suffix.lower()])}"' if picture else match[0]
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(re.sub(r'<img src="([^"]+)"', inline, html), encoding='utf-8', newline='\n')
        print(f'wrote {args.out} ({args.out.stat().st_size} bytes)')
        return
    kind, size = re.search(r'class="kp kp--([\w-]+)" data-size="(\w+)"', html).groups()
    result = make_pdf(html, args.out, folder, size)
    problems = [f'picture not found or not local: {m}' for m in result['missing']] + [f'wider than the page: {o}' for o in result['overflow']]
    if kind == 'one-pager' and result['pages'] != 1 and not args.allow_overflow:
        problems.append(f"the one-pager takes {result['pages']} pages: shorten it, or pass --allow-overflow")
    print(f"wrote {args.out}: {result['pages']} page(s), {args.out.stat().st_size} bytes")
    for problem in problems:
        print(f'PROBLEM: {problem}', file=sys.stderr)
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
