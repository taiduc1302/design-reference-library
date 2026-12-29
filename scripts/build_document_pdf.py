#!/usr/bin/env python3
"""Make a PDF (or a single HTML file) from a document in JSON with the print kit (components/kit/print).

Usage:
    python scripts/build_document_pdf.py --input letter.json --out letter.pdf
    python scripts/build_document_pdf.py --example report --out report.pdf --footer "Winter season 2026/27"
    python scripts/build_document_pdf.py --input report.json --out report.html      (one file, fonts inside)
    python scripts/build_document_pdf.py --input data.json --css page.css --out report.pdf      (your colours and typeface;
                                                      the files that page.css names are looked up beside it and put inside)

The JSON is the input of renderDocument: { "kind": "letter" | "report" | "one-pager", "size": "A4" | "Letter" | "A3" | "Tabloid", "landscape": true, ... }.
Relative picture addresses are looked up beside the input file. What the chart, schedule, diagram and map kits
draw as a string can stand in `html`: their stylesheets are added. No network: a request that leaves this machine is blocked and makes the command fail. The PDF has a text layer,
tags, bookmarks from the headings, a title and page numbers. Both files are laid out as pages and checked: a missing
picture or typeface, something wider than the page and a figure or table row taller than it make the command fail, and so
does a one-pager that needs a second page; --allow-overflow lets it have one.

Requires the Python Playwright package with its Chromium, and node.
"""
import argparse
import base64
import html as markup
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / 'components' / 'kit' / 'print'
TYPE = ROOT / 'components' / 'kit' / 'type'
CHARTS = ROOT / 'components' / 'kit' / 'charts' / 'kit-charts.css'
DRAWN = {'ks': 'schedule', 'kw': 'diagram', 'kx': 'map'}  # root class of a kit whose string can stand in a document
CHART_FONTS = ROOT / 'components' / 'fidelity' / 'fonts' / 'fonts.css'
ORIGIN = 'http://document.localhost'
MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml'}
FONTS = {'.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf'}
WHAT = {'image': 'picture', 'font': 'typeface', 'stylesheet': 'stylesheet'}  # what the browser asks for, in the words of a message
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
    return flat_css(TYPE / 'type.css')


def flat_css(path: Path) -> str:
    """A stylesheet of the library with its imports and font files inside."""
    text = re.sub(r"@import url\('([^']+)'\);", lambda m: flat_css(path.parent / m[1]), path.read_text(encoding='utf-8'))
    return re.sub(r"url\('(\./[^']+\.woff2)'\)", lambda m: f"url('{data_uri(path.parent / m[1], 'font/woff2')}')", text)


def with_kit_styles(html: str, own: str = '') -> str:
    """A chart of the chart kit is nothing without its stylesheet, and two of its looks have a typeface of their own. A schedule,
    a diagram and a map come after the sheet of the document, whose rules for headings and lists would win otherwise; `own`, the
    stylesheet of the person, comes last."""
    styles = set(re.findall(r'''<div class=['"]kc [^>]*data-kc-style=['"]([\w-]+)''', html))
    sheets = ([CHART_FONTS] if styles & {'assisted', 'peaches'} else []) + ([CHARTS] if styles else [])
    html = html.replace('<style>', ''.join(f'<style>\n{flat_css(s)}</style>\n' for s in sheets) + '<style>', 1)
    drawn = {m for m in re.findall(r'''<\w+\b[^>]*?\sclass=["'](k[swx])[\s"']''', html)}
    after = [flat_css(ROOT / 'components' / 'kit' / kit / f'kit-{kit}.css') for root, kit in DRAWN.items() if root in drawn] + ([re.sub(r'</(?=style)', r'<\\/', own, flags=re.I)] if own else [])
    return html.replace('</head>', ''.join(f'<style>\n{s}</style>\n' for s in after) + '</head>', 1)


def standalone(document: dict | None, example: str | None, *, pdf: bool, title=None, lang='en', footer=None, page_numbers=True) -> str:
    names = {'letter': 'EXAMPLE_LETTER', 'report': 'EXAMPLE_REPORT', 'one-pager': 'EXAMPLE_ONE_PAGER'}
    run = subprocess.run(['node', '--input-type=module', '-e', RENDER % json.dumps((KIT / 'index.mjs').as_uri())], input=json.dumps({'document': document, 'example': names.get(example), 'title': title, 'lang': lang, 'footer': footer, 'pageNumbers': page_numbers, 'css': embedded_fonts(pdf) + '\n' + (KIT / 'kit-print.css').read_text(encoding='utf-8')}), capture_output=True, encoding='utf-8')
    if run.returncode:
        raise SystemExit(f'document refused: {run.stderr.strip()}' if run.returncode == 3 else run.stderr)
    return run.stdout


def local_file(address: str, folder: Path, kinds: dict[str, str] = MIME, inside: bool = True) -> Path | None:
    """The file an address means: by its name as it is written ("chart #3.png"), or read as an address ("chart%20one.png?v=2").
    A document may name what lies in its own folder (`inside`), a stylesheet of the person also what lies beside that."""
    for name in (address, unquote(urlsplit(address).path)):
        path = (folder / name.lstrip('/\\')).resolve()
        if (not inside or folder.resolve() in path.parents) and path.suffix.lower() in kinds and path.is_file():
            return path
    return None


QUOTED = r'''"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*\''''
COMMENT = r'/\*[^*]*\*+(?:[^/*][^*]*\*+)*/'
CSS_ADDRESS = re.compile(rf'''{COMMENT}|(?P<at>@import(?:\s|{COMMENT})*)?(?:url\(\s*(?P<url>{QUOTED}|[^()"'\s]+)\s*\)|(?P<text>{QUOTED}))''', re.S | re.I)


def own_styles(path: Path, folder: Path, lost: dict[str, str], above: tuple[Path, ...] = ()) -> str:
    """The stylesheet of the person with the typefaces, pictures and stylesheets that it names inside it. They are looked up as a
    browser does, from the stylesheet that names them, then in `folder`, that of the document, where a "/" before them begins.
    What is not there gets an address that the page can still ask for; `lost` says what stood in its place. Not every name in a
    stylesheet is asked for: of several formats of a typeface the browser takes one."""
    path = path.resolve()

    def put(m):
        address = (m['url'] or (m['text'] if m['at'] else None) or '').strip('"\'')
        if not address or re.match(r'data:|https?:|//|#', address, re.I):
            return m[0]
        kinds = {'.css': 'text/css'} if m['at'] else {**MIME, **FONTS}
        places = () if re.match(r'[a-z][a-z0-9+.-]*:', address, re.I) else (folder,) if address[0] == '/' else (path.parent, folder)
        file = next(filter(None, (local_file(address, place, kinds, inside=False) for place in places)), None)
        if file is None:
            to = f"{ORIGIN}/{len(lost)}/{quote(address, safe='')}"
            lost[to] = f'{address} in {path.name}'
        elif m['at']:  # as an address, not as text: what follows an import, a medium or a layer, holds as it stands; a circle ends
            text = '' if file in (path, *above) else own_styles(file, folder, lost, (path, *above))
            to = f"data:text/css;charset=utf-8;base64,{base64.b64encode(text.encode('utf-8')).decode('ascii')}"
        else:
            part = urlsplit(address).fragment  # a part of an SVG
            to = data_uri(file, kinds[file.suffix.lower()]) + (f"#{quote(part, safe='/(),=&:;')}" if part else '')
        return f'{"@import " if m["at"] else ""}url("{to}")'

    return CSS_ADDRESS.sub(put, read_css(path))


PICTURE_TAG = re.compile(r'''<(?:img|image)\b(?:[^>"']|"[^"]*"|'[^']*')*>''', re.I)
ATTRIBUTE = re.compile(r'''(\s([\w:-]+)\s*=\s*)("[^"]*"|'[^']*'|[^\s>"']+)''')


def with_pictures(html: str, folder: Path) -> tuple[str, list[str]]:
    """The page with the local pictures of <img> and <image> inside, and the addresses for which there is none."""
    missing = []

    def put(m):
        address = markup.unescape(m[3].strip('"\''))
        if m[2].lower() not in ('src', 'href', 'xlink:href') or re.match('data:|#', address, re.I):
            return m[0]
        picture = None if re.match(r'[a-z][a-z0-9+.-]*:', address, re.I) else local_file(address, folder)
        if not picture:
            missing.append(address)
            return m[0]
        return f'{m[1]}"{data_uri(picture, MIME[picture.suffix.lower()])}"'

    return PICTURE_TAG.sub(lambda tag: ATTRIBUTE.sub(put, tag[0]), html), missing


def serve_page(page, html: str, folder: Path, missing: list[str], problems: list[str], single_file: bool, lost: dict[str, str] | None = None) -> None:
    """Open the page. It has its pictures inside; what it still asks for is a local file that a style in the document names (served for a PDF)
    or a problem. `lost`: what own_styles did not find."""
    def plain(address):
        return unquote(urljoin(f'{ORIGIN}/', address).split('#')[0])
    known = {plain(m) for m in missing}
    problems += [f'picture not found or not local: {m}' for m in missing]

    def serve(route):
        url = route.request.url
        if url == f'{ORIGIN}/':
            return route.fulfill(body=html, content_type='text/html; charset=utf-8')
        told = (lost or {}).get(url)
        file = local_file(url.removeprefix(ORIGIN), folder, {**MIME, **FONTS}) if url.startswith(f'{ORIGIN}/') and not told else None
        if file and not single_file:
            return route.fulfill(body=file.read_bytes(), content_type={**MIME, **FONTS}[file.suffix.lower()])
        if plain(url) not in known and not url.endswith('/favicon.ico'):
            known.add(plain(url))
            what = WHAT.get(route.request.resource_type, 'file')
            why = 'not found or not local' if not file else 'not put into the file, use <img>' if what == 'picture' else 'not put into the file, write it as a data: address'
            problems.append(f"{what} {why}: {told or unquote(url.removeprefix(f'{ORIGIN}/'))}")
        return route.abort()

    page.route('**/*', serve)
    page.goto(f'{ORIGIN}/', wait_until='load')
    page.evaluate('Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))])')


def read_css(path: Path) -> str:
    try:
        return path.read_text(encoding='utf-8-sig')
    except (OSError, UnicodeDecodeError) as error:
        raise SystemExit(f'{path} cannot be read: {getattr(error, "strerror", None) or "it is not UTF-8"}')


def read_input(path: Path, what: str) -> dict:
    try:
        value = json.loads(path.read_text(encoding='utf-8-sig'))
    except OSError as error:
        raise SystemExit(f'{path} cannot be read: {error.strerror}')
    except ValueError as error:
        raise SystemExit(f'{path} is not JSON in UTF-8: {error}')
    return value if isinstance(value, dict) else sys.exit(f'{what} refused: input must be an object')


def save(path: Path, data: bytes) -> None:
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    except OSError as error:
        raise SystemExit(f'{path} cannot be written ({error.strerror}): is it open in another program?')


def lay_out(html: str, missing: list[str], folder: Path, size: str, landscape: bool, single_file: bool, lost: dict[str, str] | None = None) -> dict:
    """Lay `html` out as pages and return {'pdf', 'pages', 'problems'}."""
    from playwright.sync_api import sync_playwright
    problems = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 794, 'height': 1123})

        serve_page(page, html, folder, missing, problems, single_file, lost)
        page.emulate_media(media='print')
        # The page number stands outside the sheet: it knows only what :root says, and no typeface is loaded for it.
        page.evaluate("""() => { const face = getComputedStyle(document.querySelector('.kp')).fontFamily; document.documentElement.style.setProperty('--kp-font', face);
          return Promise.all([document.fonts.load(`8pt ${face}`).catch(() => {}), document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]); }""")
        if not any(p.startswith('typeface') for p in problems):
            problems += page.evaluate("[...new Set([...document.fonts].filter((f) => f.status === 'error').map((f) => `typeface that the browser cannot read: ${f.family}`))]")
        # Measured at the width of the page's text: what is wider is cut off on paper, a figure or row that is taller is cut in two.
        width, height = {'A4': (210, 297), 'Letter': (215.9, 279.4), 'A3': (297, 420), 'Tabloid': (279.4, 431.8)}[size][::-1 if landscape else 1]
        page.set_viewport_size({'width': round((width - 36) / 25.4 * 96), 'height': 1000})
        problems += page.evaluate("""(height) => {
          const right = document.querySelector('.kp').getBoundingClientRect().right + 1; const all = [...document.querySelectorAll('.kp *')];
          const name = (e) => `${e.tagName.toLowerCase()} "${(e.textContent.trim() || e.querySelector('img')?.alt || '').slice(0, 40)}"`;
          return [...all.filter((e) => e.getBoundingClientRect().right > right).map((e) => `wider than the page: ${name(e)}`).slice(0, 5),
            ...all.filter((e) => e.matches('figure, tr, .kp-note') && e.getBoundingClientRect().height > height).map((e) => `taller than the page, so it is cut in two: ${name(e)}`).slice(0, 5)]; }""", (height - 38) / 25.4 * 96)
        pdf = page.pdf(prefer_css_page_size=True, print_background=True, tagged=True, outline=True)
        browser.close()
    pages = [int(n) for n in re.findall(rb'/Type\s*/Pages\b[^>]*?/Count\s+(\d+)', pdf)] or [int(n) for n in re.findall(rb'/Count\s+(\d+)[^>]*?/Type\s*/Pages\b', pdf)]
    return {'pdf': pdf, 'pages': max(pages) if pages else None, 'problems': problems}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--input', type=Path, help='JSON file')
    source.add_argument('--example', choices=['letter', 'report', 'one-pager'])
    parser.add_argument('--out', type=Path, required=True, help='.pdf or .html')
    parser.add_argument('--css', type=Path, help='your stylesheet, for example page.css of the report recipe: it comes after those of the kits')
    parser.add_argument('--title', help='title of the file; default: the title or subject of the document')
    parser.add_argument('--lang', default='en')
    parser.add_argument('--footer', help='text at the bottom left of every page')
    parser.add_argument('--no-page-numbers', action='store_true')
    parser.add_argument('--allow-overflow', action='store_true', help='a one-pager may take more than one page')
    args = parser.parse_args()
    if args.out.suffix.lower() not in ('.pdf', '.html'):
        parser.error('--out must end in .pdf or .html')
    single_file = args.out.suffix.lower() == '.html'
    document = read_input(args.input, 'document') if args.input else None
    folder = args.input.resolve().parent if args.input else KIT
    html = standalone(document, args.example, pdf=not single_file, title=args.title, lang=args.lang, footer=args.footer, page_numbers=not args.no_page_numbers)
    lost = {}
    html, missing = with_pictures(with_kit_styles(html, own_styles(args.css, folder, lost) if args.css else ''), folder)
    kind, size, landscape = re.search(r'class="kp kp--([\w-]+)" data-size="(\w+)"( data-landscape)?', html).groups()
    result = lay_out(html, missing, folder, size, bool(landscape), single_file, lost)
    problems = result['problems']
    if kind == 'one-pager' and result['pages'] != 1 and not args.allow_overflow:
        problems.append(f"the one-pager takes {result['pages']} pages: shorten it, or pass --allow-overflow")
    save(args.out, html.encode('utf-8') if single_file else result['pdf'])
    print(f"wrote {args.out}: {result['pages']} page(s){' when printed' if single_file else ''}, {args.out.stat().st_size} bytes")
    for problem in problems:
        print(f'PROBLEM: {problem}', file=sys.stderr)
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
