#!/usr/bin/env python3
"""Browser QA for the dashboard kit (components/kit/dashboard/).

1. Equivalence: every case of components/kit/dashboard/qa/equivalence.mjs renders the SOURCE REPORT'S
   content with the fidelity port (port stylesheets only) and through the kit's generic API (kit
   stylesheet only), at the port's reference size, DPR 2. Required: 0.00 % differing pixels at the
   suite's threshold (max channel difference > 24) AND a maximum channel difference of 0 (bit-identical).
   Disclosures are also compared in their hover state.
2. Generality: components/kit/dashboard/examples/items.html (fictional Harbourline Ferry Network data
   with stress states) and examples/ferry-dashboard.html at 1440/1024/768/390/320 x reduced motion:
   no horizontal page overflow, no content outside its item, no console errors, no non-local requests. A
   named, focusable region that scrolls sideways may hold wider content; every run first proves on a page that
   overflows on purpose (self_check) that nothing else is let through. Then the same for every item with one
   word of 100 characters in every text field, at 1440 and 320.
3. Interaction: hover / keyboard focus / Esc / tap on every disclosure; shell navigation callbacks; the filter
   panel by keyboard (values, summary, Clear, Apply, events) and as the pane of the shell at 1440 and 390 px;
   the notification panel's scrolling list and its pane; the data table (sort by click and keyboard, filter,
   pages, selection, sticky first column, cards at 390 px).
4. Hostile host CSS: the items page must not change.
5. Contrast: with `contrast: 'aa'` every text of every item reaches 4.5:1 against what is painted behind it (a
   screenshot with the text made transparent), at rest, with explanations open, scrolled, and under the pointer; the
   focus mark of every kind of control reaches 3:1; nothing of the page shows through the filter pane.

Usage:
    python scripts/qa_kit_dashboard.py [--only stat-card,page-header,...] [--evidence]

The kit is compared with the ports in this repository, so no upstream checkout is needed. The ports'
own QA scripts (qa_fidelity_city_dashboard.py, ...) compare them with the pinned upstream.
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import compare as _compare, known_names, serve, ROOT  # noqa: E402

OUT = ROOT / '.qa-output' / 'kit-dashboard'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'kit-dashboard'
EVIDENCE_IMAGES = [  # port, kit and difference in one picture; then the example pages
    'eq-report-shell-executive-summary--base', 'eq-report-shell-executive-summary--ranking', 'eq-stat-card-livability--base-hover',
    'eq-page-header-executive-summary--base', 'eq-chart-header-line--base',
    'items-1440', 'items-390', 'ferry-dashboard-1440', 'ferry-dashboard-390', 'aa-ferry-dashboard-1440', 'blocks-shell-1440', 'blocks-shell-390',
]
KIT = '/components/kit/dashboard'
HARNESS = f'{KIT}/qa/harness.html'
WIDTHS = (1440, 1024, 768, 390, 320)


def slug(text: str) -> str:
    return ''.join(ch if ch.isalnum() else '-' for ch in text).strip('-')


def compare(a: Path, b: Path, out: Path):
    stats = _compare(a, b, out)
    return round(100 * stats['changed_pixel_ratio'], 2), stats['max_diff']


_PAGES = {}


def shot(browser, url, size, path, *, motion='reduce', settle=150, action=None, dpr=2):
    # One page per motion/DPR pair: the modules and stylesheets stay in the HTTP cache between cases. Every case
    # still loads its own document. Hover and focus variants get a page of their own, so that a resting pointer
    # never reaches the next case.
    if action or (motion, dpr) not in _PAGES:
        page = browser.new_page(device_scale_factor=dpr, reduced_motion=motion)
        if not action:
            _PAGES[motion, dpr] = page
    else:
        page = _PAGES[motion, dpr]
    errors = []
    on_error, on_console = (lambda e: errors.append(str(e))), (lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', on_error)
    page.on('console', on_console)
    page.set_viewport_size({'width': math.ceil(size[0]), 'height': math.ceil(size[1])})
    page.goto(url)  # the harness sets data-ready after its stylesheets, modules and fonts are in
    page.wait_for_selector('body[data-ready="1"]')
    if action:
        action(page)
    page.wait_for_timeout(settle)
    page.screenshot(path=str(path))
    page.remove_listener('pageerror', on_error)
    page.remove_listener('console', on_console)
    if action:
        page.close()
    return errors


def equivalence(browser, base, report, only):
    fail = report['failures']
    page = browser.new_page()
    page.goto(f'{base}{HARNESS}?case=stat-card/livability&state=base&side=kit', wait_until='networkidle')
    cases = page.evaluate(f"""async () => {{
        const {{ CASES }} = await import('{KIT}/qa/equivalence.mjs');
        return Object.entries(CASES).filter(([, c]) => !c.kitOnly).map(([id, c]) => ({{ id, item: c.item, size: c.size, states: c.states, disclose: c.disclose ?? null, focus: c.focus ?? null,
            settle: c.settle ?? 150, settleFor: c.settleFor ?? {{}}, motion: c.motion ?? 'reduce', dpr: c.dpr ?? 2 }}));
    }}""")
    page.close()
    for case in cases:
        if only and case['item'] not in only:
            continue
        variants = [('', None)]
        if case['disclose']:
            sel = case['disclose']
            variants.append(('-hover', lambda p, sel=sel: (p.hover(sel, position={'x': 60, 'y': 60}), p.wait_for_timeout(650))))
        if case['focus']:
            sel = case['focus']
            variants.append(('-focus', lambda p, sel=sel: (p.focus(sel), p.keyboard.press('Shift+Tab'), p.keyboard.press('Tab'), p.wait_for_timeout(650))))
        for state in case['states']:
            for suffix, action in variants:
                if suffix and state != case['states'][0]:
                    continue
                name = f"{slug(case['id'])}--{slug(state)}{suffix}"
                paths = {side: OUT / f'{side}-{name}.png' for side in ('port', 'kit')}
                for _ in range(3):  # WebKit draws the edges of a few letters in two ways: a pair that differs by shades alone is drawn again
                    for side in ('port', 'kit'):
                        errs = shot(browser, f"{base}{HARNESS}?case={case['id']}&state={state}&side={side}", case['size'], paths[side],
                                    motion=case['motion'], settle=case['settleFor'].get(state, case['settle']), action=action, dpr=case['dpr'])
                        if errs:
                            fail.append(f'{name} ({side}): console errors {errs[:2]}')
                    pct, max_diff = compare(paths['port'], paths['kit'], OUT / f'eq-{name}.png')
                    if pct > 0 or max_diff == 0:
                        break
                report['equivalence'].append({'case': case['id'], 'item': case['item'], 'state': state + suffix, 'size': case['size'], 'diff_pct': pct, 'max_channel_diff': max_diff})
                print(f"eq {case['id']:34} {state + suffix:18} diff {pct:5.2f} %  max {max_diff}", flush=True)
                if pct > 0 or max_diff > 0:  # strict: not one pixel may differ, even below the suite's threshold
                    fail.append(f'equivalence {name}: {pct} % of pixels differ (max channel difference {max_diff})')


OVERFLOW_JS = """(sel) => {
    // Element boxes that leave their demo host horizontally (also when an ancestor would clip them).
    // One exemption: what a reader can bring into view inside a deliberate sideways scroll region. Such a region
    // is written as one (a named `role=region` that is a Tab stop, with overflow-x auto or scroll), fits its host
    // itself, and holds the content to its right, not to its left. A box that only clips, or that scrolls
    // sideways as a by-product of `overflow-y: auto`, is no scroll region. self_check() proves both sides.
    const out = [];
    const region = (el, host, box) => {
        const s = el.closest('[role="region"][tabindex="0"]:is([aria-label], [aria-labelledby])');
        if (!s || s === el || !host.contains(s) || !['auto', 'scroll'].includes(getComputedStyle(s).overflowX)) return null;
        const b = s.getBoundingClientRect();
        return b.left >= box.left - 0.6 && b.right <= box.right + 0.6 ? { left: b.left - s.scrollLeft, right: b.left - s.scrollLeft + s.scrollWidth } : null;
    };
    for (const host of document.querySelectorAll(sel)) {
        const box = host.getBoundingClientRect();
        for (const el of host.querySelectorAll('*')) {
            if (el.ownerSVGElement) continue;
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            // Inline text cut by an ellipsis box that itself fits is the kit's documented handling of long titles.
            const cut = el.parentElement.closest('div, span, li, p, h3');
            if (getComputedStyle(el).display === 'inline' && cut && host.contains(cut) && getComputedStyle(cut).textOverflow === 'ellipsis'
                && getComputedStyle(cut).overflowX !== 'visible' && cut.getBoundingClientRect().right <= box.right + 0.6) { window.__cut = (window.__cut ?? 0) + 1; continue; }
            // Padding of an unpainted box shows nothing: measure what it holds (the kit's ellipsis boxes keep 2 px
            // of padding, pulled back by a negative margin, so that a clip edge never shaves a glyph).
            const cs = getComputedStyle(el);
            const bare = cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.backgroundImage === 'none' && parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) === 0;
            const left = r.left + (bare ? parseFloat(cs.paddingLeft) : 0);
            const right = r.right - (bare ? parseFloat(cs.paddingRight) : 0);
            if (right > box.right + 0.6 || left < box.left - 0.6) {
                const scroll = region(el, host, box);
                if (scroll && left >= scroll.left - 0.6 && right <= scroll.right + 0.6) { window.__scrolled = (window.__scrolled ?? 0) + 1; continue; }
                const name = (typeof el.className === 'string' && el.className) || el.tagName.toLowerCase();
                out.push((host.closest('[data-variant]')?.dataset.variant ?? host.dataset.visual ?? '') + ': ' + name + ' ' + Math.round(r.left - box.left) + '..' + Math.round(r.right - box.left) + ' of ' + Math.round(box.width));
            }
        }
    }
    return [...new Set(out)];
}"""


# ---------------------------------------------------------------- contrast of every text, on what is painted behind it
# Every run of text (text nodes, SVG text, ::before / ::after wording, form fields and their placeholder) with its
# colour, the opacity of its ancestors and the part of its boxes that no clipping ancestor hides.
TEXTS_JS = """(scope) => {
    const root = scope ? document.querySelector(scope) : document.body;
    const ids = window.__kdIds ??= new Map();
    const idOf = (key, sub) => { let m = ids.get(key); if (!m) ids.set(key, m = {}); return m[sub] ??= ids.size + '/' + sub; };
    const clips = new Map();
    const clipOf = (el) => { // what the ancestors of `el`, itself included, leave visible
        if (!el || el === document.documentElement) return { l: -1e6, t: -1e6, r: 1e6, b: 1e6 };
        if (clips.has(el)) return clips.get(el);
        const up = clipOf(el.parentElement);
        const s = getComputedStyle(el);
        const b = el.getBoundingClientRect();
        const x = s.overflowX !== 'visible' && !el.ownerSVGElement, y = s.overflowY !== 'visible' && !el.ownerSVGElement;
        const edge = (side) => parseFloat(s[`border${side}Width`]) || 0; // what is cut ends inside the border: its line is no ground of the text
        const c = { l: x ? Math.max(up.l, b.left + edge('Left')) : up.l, r: x ? Math.min(up.r, b.right - edge('Right')) : up.r, t: y ? Math.max(up.t, b.top + edge('Top')) : up.t, b: y ? Math.min(up.b, b.bottom - edge('Bottom')) : up.b };
        clips.set(el, c);
        return c;
    };
    const srOnly = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const b = e.getBoundingClientRect(); if (getComputedStyle(e).overflowX !== 'visible' && b.width <= 2 && b.height <= 2) return true; } return false; };
    const opacity = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; };
    const out = [];
    const add = (id, el, text, colour, fillOpacity, boxes) => {
        if (!el.checkVisibility({ visibilityProperty: true }) || srOnly(el)) return;
        const c = { ...clipOf(el) };
        // A table's fixed columns cover what scrolls under them (with the 1 px line they draw at their right).
        const own = el.closest('th, td');
        for (const cell of own?.parentElement?.children ?? []) if (cell !== own && getComputedStyle(cell).position === 'sticky') c.l = Math.max(c.l, cell.getBoundingClientRect().right + 1.5);
        const parts = boxes.map((b) => ({ l: Math.max(b.left, c.l), t: Math.max(b.top, c.t), r: Math.min(b.right, c.r), b: Math.min(b.bottom, c.b), h: b.bottom - b.top, y: b.top }))
            .filter((b) => b.r - b.l >= 2 && b.b - b.t >= 2).map((b) => {
                const pad = b.h * 0.18; // the glyphs, not the ascent and descent around them
                return [b.l + scrollX, Math.max(b.t, b.y + pad) + scrollY, b.r + scrollX, Math.min(b.b, b.y + b.h - pad) + scrollY]; }).filter((b) => b[3] - b[1] >= 1);
        const cell = el.closest('[data-variant]') ?? el.closest('[data-kd-id], [data-visual]');
        const cls = el.getAttribute('class') || (el.getAttribute('style') ?? '').slice(0, 60) || el.tagName.toLowerCase();
        out.push({ id, text: text.trim().slice(0, 40), where: (cell?.dataset.variant ?? cell?.dataset.kdId ?? cell?.dataset.visual ?? '') + ' ' + cls, colour, alpha: opacity(el) * fillOpacity, boxes: parts });
    };
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
        const node = walk.currentNode, el = node.parentElement;
        if (!node.data.trim() || el.closest('script, style, option, template, title, defs') || (el.closest('figcaption, body > header, h2') && !el.closest('.kd, .cty'))) continue;
        const s = getComputedStyle(el);
        const range = document.createRange();
        range.selectNodeContents(node);
        add(idOf(node, 't'), el, node.data, el.ownerSVGElement ? s.fill : s.color, el.ownerSVGElement ? Number(s.fillOpacity) : 1, [...range.getClientRects()]);
    }
    for (const el of root.querySelectorAll('*')) {
        if (!el.closest('.kd, .cty, [data-measure]')) continue;
        for (const pseudo of ['::before', '::after']) {
            const s = getComputedStyle(el, pseudo);
            if (/^"\\s*"$|^none$|^normal$/.test(s.content) || s.display === 'none' || !/[\\p{L}\\p{N}]/u.test(s.content)) continue;
            const b = el.getBoundingClientRect(); // a pseudo-element has no box of its own to ask for: the element's box
            add(idOf(el, pseudo), el, s.content, s.color, 1, [b]);
        }
        if (el.matches('select, input:is([type=search], [type=text])')) {
            const b = el.getBoundingClientRect(); // without the arrow or the clear button at the right
            const empty = el.tagName === 'INPUT' && !el.value;
            const s = empty ? getComputedStyle(el, '::placeholder') : getComputedStyle(el);
            const shown = empty ? el.placeholder : el.tagName === 'SELECT' ? el.selectedOptions[0]?.label ?? '' : el.value;
            if (shown.trim()) add(idOf(el, empty ? 'placeholder' : 'value'), el, shown, s.color, empty ? Number(s.opacity) : 1,
                [{ left: b.left + 8, right: b.left + b.width * 0.7, top: b.top + b.height * 0.2, bottom: b.bottom - b.height * 0.2 }]);
        }
    }
    return out;
}"""
HIDE_TEXT = """*, *::before, *::after, *::placeholder { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; transition: none !important; }
svg text, svg tspan { fill: transparent !important; }"""
# Moves every scrolling box to its k-th position, so that text outside its window is measured too.
SCROLL_JS = """([scope, k]) => { let more = false;
    for (const el of (scope ? document.querySelector(scope) : document.body).querySelectorAll('*')) {
        const s = getComputedStyle(el);
        for (const [axis, full, seen, pos, part] of [['overflowX', 'scrollWidth', 'clientWidth', 'scrollLeft', 0.25], ['overflowY', 'scrollHeight', 'clientHeight', 'scrollTop', 0.6]]) {
            if (!/auto|scroll/.test(s[axis]) || el[full] <= el[seen] + 1) continue;
            const step = el[seen] * part; // sideways in small steps: a fixed first column covers part of the window
            el[pos] = k * step;
            if (k * step < el[full] - el[seen]) more = true;
        }
    }
    return more; }"""


def luminance(rgb):
    import numpy as np
    c = np.asarray(rgb, dtype=float) / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return c @ np.array([0.2126, 0.7152, 0.0722])


def text_contrast(page, scope='', shot_path=None):
    """{id: {ratio, where, text}} for all text below `scope`: the lowest contrast of the text's colour with any
    pixel painted behind it (a screenshot with the text made transparent), and the ids no pass could see."""
    import io
    import re
    import numpy as np
    from PIL import Image
    seen, lowest = {}, {}
    k = 0
    while True:
        more = page.evaluate(SCROLL_JS, [scope, k])
        texts = page.evaluate(TEXTS_JS, scope)
        style = page.add_style_tag(content=HIDE_TEXT)
        img = np.asarray(Image.open(io.BytesIO(page.screenshot(full_page=True, path=str(shot_path) if shot_path and k == 0 else None))).convert('RGB'))
        style.evaluate('(el) => el.remove()')
        for t in texts:
            seen[t['id']] = t
            m = re.match(r'rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)', t['colour'])
            if not m:
                lowest[t['id']] = {**t, 'ratio': 0, 'why': f"colour {t['colour']} not understood"}
                continue
            colour = np.array([float(v) for v in m.groups()[:3]])
            alpha = float(m.group(4) or 1) * t['alpha']
            for x0, y0, x1, y1 in t['boxes']:
                area = img[max(0, round(y0)):max(round(y1), round(y0) + 1), max(0, round(x0)):max(round(x1), round(x0) + 1)]
                if not area.size:
                    continue
                back = np.unique(area.reshape(-1, 3), axis=0).astype(float)
                a, b = luminance(alpha * colour + (1 - alpha) * back), luminance(back)
                ratios = (np.maximum(a, b) + 0.05) / (np.minimum(a, b) + 0.05)
                at = int(ratios.argmin())
                if ratios[at] < lowest.get(t['id'], {'ratio': 99})['ratio']:
                    lowest[t['id']] = {'ratio': float(ratios[at]), 'where': t['where'], 'text': t['text'], 'colour': t['colour'], 'behind': [int(v) for v in back[at]], 'box': [round(v) for v in (x0, y0, x1, y1)]}
        if not more or k > 40:
            break
        k += 1
    page.evaluate(SCROLL_JS, [scope, 0])
    return lowest, [t for i, t in seen.items() if i not in lowest]


RING_JS = """(scope) => {  // one control of every kind and state below `scope`: what it is, and the element that carries its focus mark
    const kinds = new Map();
    for (const el of (scope ? document.querySelector(scope) : document.body).querySelectorAll('a[href], button, input, select, summary, [tabindex="0"]')) {
        if (!el.checkVisibility({ visibilityProperty: true }) || el.closest('[inert]') || (!scope && el.closest('.kd-panel') === null && document.querySelector('.kd-panel'))) continue;
        const item = el.closest('[data-kd-item], [data-kd-type]');
        const kind = [item?.dataset.kdItem ?? item?.dataset.kdType ?? el.closest('.kd-panel, .kd-shell')?.classList[0] ?? '', el.tagName.toLowerCase(), el.classList[0] ?? el.type ?? '', el.getAttribute('aria-pressed') ?? el.getAttribute('aria-checked') ?? el.getAttribute('aria-current') ?? '', el.dataset.action ?? ''].join(' ');
        if (!kinds.has(kind)) { el.dataset.ring = kinds.size; kinds.set(kind, kind); }
    }
    return [...kinds.keys()]; }"""
RING_BOX_JS = """(i) => { const el = document.querySelector(`[data-ring="${i}"]`); el.blur(); const face = el.matches('.kd-check input') ? el.nextElementSibling : el;
    face.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); const r = face.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; }"""


def focus_rings(page, scope=''):
    """[(kind, seen, best)]: for one control of every kind, how much of its edge visibly changes with keyboard focus. Two
    pictures, without and with focus; a pixel counts within 5 px outside and 4 px inside the edge, when it changes by 3:1
    or more (WCAG 1.4.11); `seen` is the number of such pixels per pixel of the edge (a full 2 px ring gives about 2)."""
    import io
    import numpy as np
    from PIL import Image
    out = []
    picture = lambda clip: np.asarray(Image.open(io.BytesIO(page.screenshot(clip=clip, animations='disabled'))).convert('RGB')).astype(float)
    for i, kind in enumerate(page.evaluate(RING_JS, scope)):
        left, top, right, bottom, width, height = page.evaluate(RING_BOX_JS, i)
        x0, y0 = max(0, math.floor(left - 8)), max(0, math.floor(top - 8))
        clip = {'x': x0, 'y': y0, 'width': min(width, math.ceil(right + 8)) - x0, 'height': min(height, math.ceil(bottom + 8)) - y0}
        plain = picture(clip)
        page.evaluate("(i) => { const el = document.querySelector(`[data-ring='${i}']`); el.focus({ preventScroll: true, focusVisible: true }); }", i)
        page.wait_for_timeout(30)
        focused = picture(clip)
        page.evaluate("void document.activeElement.blur()")
        a, b = luminance(plain), luminance(focused)
        ratio = (np.maximum(a, b) + 0.05) / (np.minimum(a, b) + 0.05)
        ys, xs = np.mgrid[y0:y0 + ratio.shape[0], x0:x0 + ratio.shape[1]] + 0.5
        inside = np.minimum.reduce([xs - left, right - xs, ys - top, bottom - ys])  # px from the edge, negative outside
        band = ratio[(inside > -5) & (inside < 4)]
        out.append((kind, float((band >= 3).sum()) / (2 * (right - left + bottom - top)), float(band.max())))
    return out


def pane_shades(path):
    """The largest difference between two pixels of a picture, in any channel."""
    import numpy as np
    from PIL import Image
    img = np.asarray(Image.open(path).convert('RGB')).astype(int).reshape(-1, 3)
    return int((img.max(axis=0) - img.min(axis=0)).max())


def aa(browser, base, report, only):
    """`contrast: 'aa'`: every text of every item reaches 4.5:1 — at rest, with its explanation open, in every
    scroll position and under the pointer — and the focus mark of every kind of control 3:1. At 390 px the attribute is
    set once on the page instead of per item."""
    fail = report['failures']
    item = f'&item={next(iter(only))}' if len(only) == 1 else ''
    items, page_url = f'{KIT}/examples/items.html', f'{KIT}/examples/ferry-dashboard.html'
    targets = [('items', f'{items}?contrast=aa{item}', '', 1440), ('items', f'{items}?contrast=page{item}', '', 390)]
    for name, query, scope in (('ferry-dashboard', '', '#page'), ('ferry-dashboard-filter-pane', '&panel=filter', '.kd-panel'), ('ferry-dashboard-notification-pane', '&panel=notifications', '.kd-panel')):
        if not only or 'report-shell' in only or (scope == '.kd-panel' and f"{query.split('=')[1].rstrip('s')}-panel" in only):
            targets += [(name, f'{page_url}?contrast=aa{query}', scope, w) for w in (1440, 390)]
    hovers = ['.cty-toggle__btn[aria-pressed=false]', '.cty-tile[aria-checked=false]', '.kd-check', '.kd-filter__btn', '.kd-table tbody tr:not([data-selected])', '.kd-table tbody tr[data-selected]',
              '.kd-table__sort', '.kd-table__btn', '.cty-nav__item:not([aria-current])', '.cty-tutorial']
    unseen, everywhere = {}, set()
    for name, path, scope, width in targets:
        page = open_page(browser, base + path, width, 'reduce')
        page.wait_for_timeout(150)
        lowest, missed = text_contrast(page, scope)
        if page.evaluate("(s) => { const c = (s ? document.querySelector(s) : document).querySelectorAll('.cty-card'); for (const e of c) e.setAttribute('data-open', 'true'); return c.length; }", scope):
            page.wait_for_timeout(50)
            opened, _ = text_contrast(page, scope)
            lowest = {i: min((r for r in (lowest.get(i), opened.get(i)) if r), key=lambda r: r['ratio']) for i in {*lowest, *opened}}
            page.evaluate("for (const e of document.querySelectorAll('.cty-card')) e.removeAttribute('data-open')")
        everywhere |= {(name, t['where'], t['text']) for t in lowest.values()}
        unseen.update({(name, t['where'], t['text']): t for t in missed if t['id'] not in lowest})
        texts = len(lowest)
        hovered = 0
        for sel in hovers if width == 1440 else []:
            spot = page.locator(f'{scope} {sel}'.strip()).first
            if spot.count():
                spot.hover()
                spot.evaluate("(el) => { document.querySelector('[data-measure]')?.removeAttribute('data-measure'); el.setAttribute('data-measure', ''); }")
                under, _ = text_contrast(page, '[data-measure]')
                lowest.update({f'hover {sel} {i}': {**r, 'where': f"under the pointer: {r['where']}"} for i, r in under.items()})
                hovered += 1
        low = sorted((r for r in lowest.values() if r['ratio'] < 4.5), key=lambda r: r['ratio'])
        least = min(lowest.values(), key=lambda r: r['ratio'])
        report['contrast_aa'].append({'page': name, 'width': width, 'texts': texts, 'hovered_controls': hovered, 'lowest': round(least['ratio'], 2), 'lowest_text': f"{least['where']}: {least['text']}", 'below_4_5': low})
        print(f"aa {name:34} {width:5} {texts:4} texts, {hovered} under the pointer, lowest {least['ratio']:.2f}:1 ({least['where'][:40]}: {least['text'][:24]}): {'PASS' if not low else 'FAIL'}", flush=True)
        for r in low:
            print(f"     {r['ratio']:.2f}:1 {r['where']} | {r['text']} | {r['colour']} on {r.get('behind')} at {r.get('box')}")
        fail.extend(f"contrast aa, {name} {width}px: {r['ratio']:.2f}:1 {r['where']}: {r['text']}" for r in low)
        if page.errors:
            fail.append(f'contrast aa, {name} {width}px: console errors {page.errors[:2]}')
        page.mouse.move(1, 1)
        page.screenshot(path=str(OUT / f'aa-{name}-{width}.png'), full_page=True)
        rings = focus_rings(page, scope)
        weak = [f'{kind.strip()} ({seen:.2f} px per px of its edge, best {best:.2f}:1)' for kind, seen, best in rings if seen < 1]
        report['focus_aa'].append({'page': name, 'width': width, 'controls': len(rings), 'weakest': min((round(best, 2) for _, _, best in rings), default=None), 'weak': weak})
        print(f"aa {name:34} {width:5} {len(rings):4} kinds of control, weakest focus mark {min((best for _, _, best in rings), default=0):.2f}:1: {'PASS' if rings and not weak else 'FAIL'}", flush=True)
        for w in weak:
            print(f'     {w}')
        fail.extend(f'contrast aa, {name} {width}px: focus mark below 3:1: {w}' for w in weak)
        if not rings:
            fail.append(f'contrast aa, {name} {width}px: no control found to focus')
        if name == 'ferry-dashboard-filter-pane' and width == 1440:
            page.add_style_tag(content='.kd-panel .kd-sheet .cty-v:not([data-visual=backdrop]) { visibility: hidden !important; }')
            b = page.evaluate("(() => { const r = document.querySelector('.cty-panel__backdrop').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()")
            page.screenshot(path=str(OUT / 'aa-pane-surface.png'), clip={'x': b[0] + 2, 'y': b[1] + 50, 'width': b[2] - b[0] - 5, 'height': b[3] - b[1] - 100})  # without the round corners
            shades = pane_shades(OUT / 'aa-pane-surface.png')
            report['contrast_aa'][-1]['pane_shades'] = shades
            print(f"aa the filter pane is one colour, nothing of the page shows through it: {'PASS' if shades <= 2 else 'FAIL'} (largest difference {shades} of 255)")
            if shades > 2:
                fail.append(f'contrast aa: the page shows through the filter pane (largest difference {shades} of 255)')
        page.close()
    never = [k for k in unseen if k not in everywhere]  # cut by an ellipsis at one width is fine, seen at no width is not
    print(f"aa texts that were visible at no width: {never or 'none'}: {'PASS' if not never else 'FAIL'}")
    fail.extend(f'contrast aa: never visible, not measured: {k}' for k in never)
    if not only or 'stat-card' in only:  # the same measurement finds the author's known low colours without the option
        page = open_page(browser, f'{base}{items}?item=stat-card', 1440, 'reduce')
        lowest, _ = text_contrast(page)
        low = [r['ratio'] for r in lowest.values() if r['ratio'] < 4.5]
        ok = bool(low) and round(min(low), 2) == 2.85
        print(f"aa without the option the stat cards keep the author's colours: {len(low)} of {len(lowest)} texts below 4.5:1, lowest {min(low or [0]):.2f}:1: {'PASS' if ok else 'FAIL'}")
        if not ok:
            fail.append("contrast: the author's look no longer measures 2.85:1 on the stat card labels")
        page.close()


def self_check(browser, report):
    """The measuring functions on pages that are wrong on purpose: overflow, low contrast and a weak focus mark must be found."""
    def check(name, ok, detail=''):
        report['self_check'].append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"self {name}: {'PASS' if ok else 'FAIL'} {detail}", flush=True)
        if not ok:
            report['failures'].append(f'self-check {name} {detail}')

    wide = "<i style='display:block;width:300px;height:9px;background:red'></i>"
    named = "role='region' tabindex='0' aria-label='Wide'"
    cases = {  # host 200 px wide: name -> (markup, must be reported)
        'plain': (wide, True),
        'clipped': (f"<div style='overflow:hidden'>{wide}</div>", True),
        'by-product-of-overflow-y': (f"<div tabindex='0' aria-label='List' style='overflow-y:auto;height:40px'>{wide}</div>", True),
        'region-without-a-name': (f"<div role='region' tabindex='0' style='overflow-x:auto'>{wide}</div>", True),
        'region-without-a-tab-stop': (f"<div role='region' aria-label='Wide' style='overflow-x:auto'>{wide}</div>", True),
        'region-that-only-clips': (f"<div {named} style='overflow-x:hidden'>{wide}</div>", True),
        'region-wider-than-its-host': (f"<div {named} style='overflow-x:auto;width:260px'>{wide}</div>", True),
        'content-left-of-the-region': (f"<div {named} style='overflow-x:auto'><i style='display:block;margin-left:-40px;width:120px;height:9px;background:red'></i></div>", True),
        'beside-a-region': (f"<div {named} style='overflow-x:auto'>{wide}</div>{wide}", True),
        'scroll-region': (f"<div {named} style='overflow-x:auto'>{wide}</div>", False),
        'scrolled-region': (f"<div {named} style='overflow-x:auto' data-scroll='80'>{wide}</div>", False),
        'fits': ("<i style='display:block;width:200px;height:9px;background:green'></i>", False),
    }
    page = browser.new_page(viewport={'width': 900, 'height': 900})
    page.set_content("<!doctype html><title>x</title>" + ''.join(f"<div data-variant='{k}'><div class='host' style='width:200px'>{m}</div></div>" for k, (m, _) in cases.items()))
    page.evaluate("for (const el of document.querySelectorAll('[data-scroll]')) el.scrollLeft = Number(el.dataset.scroll)")
    found = {line.split(':')[0] for line in page.evaluate(OVERFLOW_JS, '.host')}
    expected = {k for k, (_, bad) in cases.items() if bad}
    check('overflow: every box that overflows on purpose is reported, a deliberate scroll region is not', found == expected, f'missed {sorted(expected - found)}, wrongly reported {sorted(found - expected)}')
    page.close()

    texts = {  # name -> (markup, expected ratio)
        'grey on white': ("<p style='color:#999999'>text</p>", 2.85),
        'black on white': ("<p style='color:#000'>text</p>", 21),
        'white on the author\'s red': ("<p style='background:rgb(199,91,91);color:#fff'>text</p>", 4.14),
        'half-transparent white on black': ("<p style='background:#000;color:rgba(255,255,255,.5)'>text</p>", 5.32),
        'opacity of an ancestor': ("<div style='background:#000'><p style='opacity:.5;color:#fff'>text</p></div>", 5.32),
        'on a sibling drawing': ("<svg width='90' height='30' style='position:absolute;left:0;top:0'><rect width='90' height='30' fill='#001E3F'/></svg><p style='position:relative;color:#fff'>text</p>", 16.7),
        'svg text': ("<svg width='90' height='30'><text x='5' y='20' fill='#999999'>text</text></svg>", 2.85),
        'scrolled out of sight': ("<div style='height:20px;overflow:auto'><p>black</p><p style='color:#999999'>grey</p></div>", 2.85),
    }
    page = browser.new_page(viewport={'width': 900, 'height': 900})
    page.set_content("<!doctype html><title>x</title><style>body{background:#fff;font:14px sans-serif} p{margin:0;line-height:20px}</style>" + ''.join(f"<div data-variant=\"{k}\" style='position:relative;margin:4px'>{m}</div>" for k, (m, _) in texts.items()))
    lowest, hidden = text_contrast(page)
    got = {}
    for v in lowest.values():
        name = next(k for k in texts if v['where'].startswith(k))
        got[name] = min(got.get(name, 99), round(v['ratio'], 2))
    wrong = {k: (got.get(k), want) for k, (_, want) in texts.items() if abs((got.get(k) or 0) - want) > 0.06}
    check('contrast: known colour pairs are measured as they are', not wrong and not hidden, f'{wrong or got}')
    page.close()

    page = browser.new_page(viewport={'width': 600, 'height': 300})
    page.set_content("<!doctype html><title>x</title><style>p{width:80px}</style><div class='word' data-variant='x'>" + ''.join(f"<p class='{name}' style='{css}'><b>{'x' * 40}</b></p>" for name, css in (('runs-out', ''), ('cut', 'overflow:hidden;text-overflow:ellipsis'), ('breaks', 'overflow-wrap:anywhere'))) + '</div>')
    runs = page.evaluate(RUNS_OUT_JS, '.word')
    check('long word: text that runs out of its box is reported, text that is cut or breaks is not', len(runs) == 1 and 'text of runs-out' in runs[0], runs)
    page.close()

    marks = {  # name -> (focus style of a white button on white, is it a visible mark)
        'none': ('outline:none', False), 'pale': ('outline:2px solid #04A8D1', False), 'dot': ('outline:none;box-shadow:inset 6px 0 0 -3px #000', False),
        'dark': ('outline:2px solid #0066CC', True), 'inset': ('outline:none;box-shadow:0 0 0 2px #0066CC inset', True), 'gap': ('outline:2px solid #0066CC;outline-offset:2px', True),
    }
    page = browser.new_page(viewport={'width': 900, 'height': 300})
    page.set_content("<!doctype html><title>x</title><style>body{background:#fff;margin:40px} button{width:90px;height:30px;margin:12px;border:0;background:#fff}" + ''.join(f'.{k}:focus{{{css}}}' for k, (css, _) in marks.items()) + '</style>' + ''.join(f"<button class='{k}'>text</button>" for k in marks))
    seen = {kind.split()[1]: (round(share, 2), round(best, 2)) for kind, share, best in focus_rings(page)}
    check('focus: a missing, a pale and a partial mark are told from a visible one', {k: seen[k][0] >= 1 for k in marks} == {k: ok for k, (_, ok) in marks.items()} and abs(seen['pale'][1] - 2.78) < 0.03, seen)
    page.close()


_CONTEXTS = {}


def open_page(browser, url, width, motion='no-preference', height=900):
    # One context per motion setting keeps the modules in the HTTP cache; every call still opens a fresh page.
    if motion not in _CONTEXTS:
        _CONTEXTS[motion] = browser.new_context(reduced_motion=motion)
    page = _CONTEXTS[motion].new_page()
    page.set_viewport_size({'width': width, 'height': height})
    page.errors, page.foreign = [], []
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    page.on('console', lambda m: page.errors.append(m.text) if m.type == 'error' else None)
    base = url.split('/components/')[0]
    page.on('request', lambda r: page.foreign.append(r.url) if not r.url.startswith(base) and not r.url.startswith('data:') else None)
    page.goto(url)
    page.wait_for_selector('body[data-ready="1"]')
    return page


def generality(browser, base, report, only):
    """Fictional ferry content, stress states included, at five widths x reduced motion."""
    fail = report['failures']
    targets = [('items', f'{KIT}/examples/items.html' + (f"?item={next(iter(only))}" if len(only) == 1 else ''), '.demo-host'),
               ('ferry-dashboard', f'{KIT}/examples/ferry-dashboard.html', '.cty'),
               ('ferry-dashboard-8-pages-long', f'{KIT}/examples/ferry-dashboard.html?pages=8&actions=3&long=1', '.cty'),
               ('ferry-dashboard-2-pages', f'{KIT}/examples/ferry-dashboard.html?pages=2&actions=0', '.cty'),
               ('ferry-dashboard-filter-pane', f'{KIT}/examples/ferry-dashboard.html?panel=filter', '.cty'),
               ('ferry-dashboard-notification-pane', f'{KIT}/examples/ferry-dashboard.html?panel=notifications', '.cty')]
    for name, path, host in targets:
        for width in WIDTHS:
            for motion in ('no-preference', 'reduce'):
                page = open_page(browser, base + path, width, motion)
                page.wait_for_timeout(900 if motion == 'no-preference' else 100)  # the 0.8 s entrance settles
                res = {
                    'page': name, 'width': width, 'motion': motion,
                    'page_overflow_x': page.evaluate('document.documentElement.scrollWidth - innerWidth'),
                    'outside_host': page.evaluate(OVERFLOW_JS, host),
                    'ellipsised_spans': page.evaluate('window.__cut ?? 0'),
                    'in_scroll_region': page.evaluate('window.__scrolled ?? 0'),
                    'items': page.locator('.demo-host > *').count() if name == 'items' else page.locator('.cty-v').count(),
                    'transitions': page.evaluate("[...new Set([...document.querySelectorAll('.cty-flip__face, .wop-ov, .wtt-tip, .cdc-overlay, .cpk-overlay')].map((e) => getComputedStyle(e).transitionDuration))]"),
                    'errors': page.errors[:3], 'external_requests': page.foreign[:3],
                }
                problems = []
                if res['page_overflow_x'] > 0:
                    problems.append(f"horizontal page overflow {res['page_overflow_x']} px")
                if res['outside_host']:
                    problems.append(f"content outside its item: {res['outside_host'][:4]}")
                if res['items'] == 0:
                    problems.append('nothing rendered')
                if page.errors:
                    problems.append(f'console errors {page.errors[:2]}')
                if page.foreign:
                    problems.append(f'non-local requests {page.foreign[:2]}')
                if motion == 'reduce' and any(t not in ('0s', '0s, 0s') for t in res['transitions']):
                    problems.append(f"transitions not removed under reduced motion: {res['transitions']}")
                res['pass'] = not problems
                report['generality'].append(res)
                print(f"gen {name:30} {width:5} {motion:13} {'PASS' if not problems else 'FAIL ' + '; '.join(problems)}", flush=True)
                fail.extend(f'{name} {width}px {motion}: {pr}' for pr in problems)
                if motion == 'no-preference':
                    page.screenshot(path=str(OUT / f'{name}-{width}.png'), full_page=True)
                page.close()


# Every text field of every item set to one word of 100 characters: nothing a browser may break unless the style says so.
UNBROKEN_JS = """async ([kit, only]) => {
    const K = await import(kit + '/index.mjs');
    const W = 'Rindfleischetikettierungsueberwachungsaufgabenuebertragungsgesetz'.padEnd(100, 'x'), one = { id: 'a', label: W }, two = { id: 'b', label: W };
    const table = { caption: W, columns: [{ key: 'n', label: W }, { key: 'v', label: W, format: { suffix: ' kWh/m²/yr' } }, { key: 't', label: W }], rows: [1, 2, 3].map((i) => ({ id: i, n: W, v: 1e9 * i, t: W })), features: { selection: true }, state: { pageSize: 2, selected: ['1'] }, labels: { selectPage: W, sortBy: W, next: W, previous: W, clearFilter: W, noMatchTitle: W } };
    const list = {
        'stat-card': [{ icon: 'users', value: W, label: W, rows: [{ label: W, value: W }, { label: W, value: W, tone: 'bad' }], explanation: { title: W, body: [W, { strong: W }], notes: [{ term: W, text: W }], footnote: W } }],
        'page-header': [{ title: W, context: [{ label: W, value: W }, { label: W, value: W }] }], 'chart-header': [{ pill: { text: W }, title: W, headline: W, sub: W }],
        toggle: [{ options: [one, two] }], 'tile-slicer': [{ title: W, subtitle: W, tiles: [one, two].map((t) => ({ ...t, colors: ['#8A97A6', '#8A97A6'] })), active: 'a' }],
        'filter-panel': [{ title: W, subtitle: W, groups: [{ id: 'g', label: W, hint: W, options: [one, two], value: 'a' }, { id: 'm', type: 'multiple', label: W, hint: W, options: [one, two], value: ['a'] }], summary: { label: W }, footnote: { label: W, value: W }, actions: { clear: W, apply: W, close: W } }],
        'data-table': [table, { ...table, state: { filter: W } }, { caption: W, columns: table.columns, rows: [], empty: { title: W, text: W } }],
        'notification-panel': [{ title: W, subtitle: W, badge: W, items: [{ title: W, label: W, meta: W, body: [W, { value: W }, { strong: W }] }], footer: { title: W, label: W, body: W } }, { title: W, items: [], empty: W }],
        'insight-panel': [{ title: W, body: [W, { value: W }, { strong: W }], explanation: W }],
        'bar-list': [{ title: W, nameLabel: W, valueLabel: W, items: [{ label: W, value: 3, note: W, display: W.slice(0, 60), href: '#a' }, { label: W, value: 1 }, { label: W, value: 0 }], limit: 2, more: W }, { title: W, items: [], empty: W }],
        'status-dot': [{ label: W, detail: W }, { title: W, items: [{ label: W, detail: W }, { label: W }] }], tracker: [{ title: W, display: W.slice(0, 40), words: { good: W, bad: W }, notes: W, from: W, to: W, items: [{ label: W, tone: 'good' }, { label: W, tone: 'bad', detail: W }] }], 'progress-ring': ['stack', 'row'].map((layout) => ({ label: W, value: 1, target: 50, targetLabel: W, caption: W, layout })),
        timeline: [{ title: W, items: [{ time: W.slice(0, 40), title: W, body: [W, { strong: W }], group: W, current: true, href: '#b' }, { time: '1', title: W, group: W }], currentLabel: W.slice(0, 24) }],
        'empty-state': [{ title: W, text: W, actions: [one, two] }, { title: W, text: W, actions: [{ ...one, href: '#a' }] }], skeleton: [{ item: 'bar-list', label: W, input: { title: W, items: [{ label: W, value: 1 }] } }, { item: 'empty-state', input: { title: W, actions: [one] } }],
    };
    document.body.replaceChildren(); document.body.style.cssText = 'margin:0;padding:8px;max-width:none';
    let n = 0;
    for (const [type, inputs] of Object.entries(list)) if (!only.length || only.includes(type)) for (const [i, input] of inputs.entries()) for (const contrast of ['author', 'aa']) {
        const cell = Object.assign(document.createElement('div'), { className: 'word' }); cell.dataset.variant = `${type} ${i + 1} ${contrast}`; document.body.append(cell); n += 1;
        if (type === 'data-table') K.mountDataTable(cell, input, { contrast }); else cell.innerHTML = K.renderKitItem(type, input, { contrast }); // the mounted table makes its scroll region a Tab stop
        for (const card of cell.querySelectorAll('.cty-card')) card.setAttribute('data-open', 'true');
    }
    return { n, missing: Object.keys(K.KIT_RENDERERS).filter((k) => !(k in list)) }; }"""


# Text that runs out of its own box, although nothing says that it is cut there (no overflow rule, no ellipsis).
RUNS_OUT_JS = """(sel) => {
    const out = new Set();
    for (const host of document.querySelectorAll(sel)) {
        const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
        for (let node = walk.nextNode(); node; node = walk.nextNode()) {
            let box = node.parentElement;
            if (!node.data.trim() || box.ownerSVGElement || box.closest('option')) continue;
            while (getComputedStyle(box).display === 'inline') box = box.parentElement;
            if (getComputedStyle(box).overflowX !== 'visible') continue;
            const range = document.createRange(); range.selectNodeContents(node);
            const b = box.getBoundingClientRect(), wide = [...range.getClientRects()].reduce((most, r) => Math.max(most, r.right - b.right, b.left - r.left), 0);
            if (b.width && wide > 1) out.add(`${host.dataset.variant}: text of ${box.classList[0] ?? box.tagName.toLowerCase()} ${Math.round(wide)} px out of its box`);
        }
    }
    return [...out]; }"""


def unbroken_words(browser, base, report, only):
    """One long word in every text field: it breaks or is cut, but it never leaves its box or widens the page."""
    for width in (1440, 320):
        page = open_page(browser, f'{base}{KIT}/examples/items.html?item=toggle', width, 'reduce')
        drawn = page.evaluate(UNBROKEN_JS, [KIT, sorted(only)])
        out, wide = page.evaluate(OVERFLOW_JS, '.word') + page.evaluate(RUNS_OUT_JS, '.word'), page.evaluate('document.documentElement.scrollWidth - innerWidth')
        ok = not out and wide <= 0 and not drawn['missing'] and not page.errors
        report['generality'].append({'page': 'one-long-word', 'width': width, 'motion': 'reduce', 'page_overflow_x': wide, 'outside_host': out, 'items': drawn['n'], 'errors': page.errors[:3], 'pass': ok})
        print(f"gen {'one-long-word':30} {width:5} {'reduce':13} {'PASS' if ok else 'FAIL'} {drawn['n']} drawings, page {wide} px too wide, outside: {out or 'none'} {drawn['missing'] or ''} {page.errors[:2] or ''}", flush=True)
        if not ok:
            report['failures'].append(f"one long word, {width}px: page {wide} px too wide, outside its box: {out[:6]} {drawn['missing'] or ''} {page.errors[:2] or ''}")
        page.screenshot(path=str(OUT / f'one-long-word-{width}.png'), full_page=True)
        page.close()


def safari(page):
    return page.context.browser.browser_type.name == 'webkit'


def choose(page, selector):
    """With the mouse; in Safari's engine, which gives a button or a link no focus from the mouse, with the keyboard."""
    if safari(page):
        page.focus(selector)
        page.keyboard.press('Enter')
    else:
        page.click(selector)


def interaction(browser, base, report, only):
    fail = report['failures']

    def check(name, ok, detail=''):
        report['interaction'].append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"act {name}: {'PASS' if ok else 'FAIL'} {detail}")
        if not ok:
            fail.append(f'{name} {detail}')

    demos_page = open_page(browser, f'{base}{KIT}/examples/items.html', 1280)
    disclosures = demos_page.evaluate(f"""async () => {{
        const {{ DEMOS }} = await import('{KIT}/examples/demos.mjs');
        return DEMOS.filter((d) => d.disclose).map((d) => ({{ item: d.item, disclose: d.disclose, reveal: d.reveal }}));
    }}""")
    demos_page.close()
    # A disclosure counts as revealed when its panel covers the tile (centre of the tile hits the panel).
    revealed = """([tileSel, panelSel]) => { const tile = document.querySelector(tileSel); const panel = tile.querySelector(panelSel); const t = tile.getBoundingClientRect(); const p = panel.getBoundingClientRect();
        const visible = Number(getComputedStyle(panel).opacity) > 0.5 && getComputedStyle(panel).visibility !== 'hidden';
        return visible && p.top <= t.top + t.height / 2 && p.bottom >= t.top + t.height / 2 && p.left <= t.left + t.width / 2 && p.right >= t.left + t.width / 2; }"""
    for d in disclosures:
        if only and d['item'] not in only:
            continue
        tile = f"[data-item='{d['item']}'] .demo-cell:first-child {d['disclose']}"
        url = f"{base}{KIT}/examples/items.html?item={d['item']}"
        page = open_page(browser, url, 1280)
        check(f"{d['item']}: explanation hidden at rest", not page.evaluate(revealed, [tile, d['reveal']]))
        page.hover(tile)
        page.wait_for_timeout(700)
        check(f"{d['item']}: hover reveals the explanation", page.evaluate(revealed, [tile, d['reveal']]))
        page.keyboard.press('Escape')
        page.wait_for_timeout(700)
        check(f"{d['item']}: Esc hides the explanation opened by the mouse", not page.evaluate(revealed, [tile, d['reveal']]))
        page.mouse.move(2, 2)
        page.wait_for_timeout(700)
        page.keyboard.press('Tab')
        focused = page.evaluate(f"document.activeElement === document.querySelector(`{tile}`)")
        page.wait_for_timeout(700)
        check(f"{d['item']}: first Tab stop is the tile and focus reveals the explanation", focused and page.evaluate(revealed, [tile, d['reveal']]))
        outline = page.evaluate("(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' || s.boxShadow !== 'none'; })()")
        check(f"{d['item']}: visible focus indicator", outline)
        page.keyboard.press('Escape')
        page.wait_for_timeout(700)
        check(f"{d['item']}: Esc hides the explanation", not page.evaluate(revealed, [tile, d['reveal']]))
        check(f"{d['item']}: no console errors", not page.errors, page.errors[:2])
        page.close()
        touch = browser.new_context(viewport={'width': 1280, 'height': 900}, has_touch=True)
        tp = touch.new_page()
        tp.goto(url, wait_until='networkidle')
        tp.wait_for_selector('body[data-ready="1"]')
        tp.tap(tile)
        tp.wait_for_timeout(700)
        check(f"{d['item']}: tap reveals the explanation", tp.evaluate(revealed, [tile, d['reveal']]))
        tp.tap(tile)
        tp.wait_for_timeout(700)
        check(f"{d['item']}: second tap hides it", not tp.evaluate(revealed, [tile, d['reveal']]))
        touch.close()

    if not only or 'stat-card' in only:
        page = browser.new_context(viewport={'width': 1280, 'height': 900}, has_touch=True, reduced_motion='reduce').new_page()
        page.goto(f'{base}{KIT}/examples/items.html?item=stat-card')
        page.wait_for_selector('body[data-ready="1"]')
        # The same card in the same place, first with its explanation, then updated without it.
        plain = "[data-variant='punctuality'] .kd-box"
        def pair(name):
            page.locator(plain).screenshot(path=str(OUT / f'card-{name}-plain.png'))
            return compare(OUT / 'card-rest-full.png', OUT / f'card-{name}-plain.png', OUT / f'card-{name}.png')
        page.locator(plain).screenshot(path=str(OUT / 'card-rest-full.png'))
        stops = page.locator(f'{plain} [tabindex="0"]').count()
        page.evaluate(f"import('{KIT}/examples/ferry.mjs').then((F) => window.__handles['stat-card/punctuality'].update(F.FERRY_STAT_CARD_STRESS.noExplanation))")
        check('stat card without explanation: the same picture as the card at rest with one', pair('rest') == (0, 0), pair('rest'))
        page.hover(plain)
        page.wait_for_timeout(100)
        check('stat card without explanation: nothing moves under the pointer', pair('hover') == (0, 0), pair('hover'))
        page.tap(plain)
        page.wait_for_timeout(100)
        check('stat card without explanation: nothing moves on a tap, and it is no Tab stop', pair('tap') == (0, 0) and stops == 1 and page.locator(f'{plain} [tabindex]').count() == 0, pair('tap'))
        page.context.close()
    if not only or 'filter-panel' in only:
        filter_panel(browser, base, check)
    if not only or 'notification-panel' in only:
        notification_panel(browser, base, check)
    if not only or {'filter-panel', 'notification-panel'} & only:
        long_panel_titles(browser, base, check)
    if not only or 'data-table' in only:
        data_table(browser, base, check)
    blocks(browser, base, check, only)
    if not only or 'report-shell' in only or only & {'bar-list', 'status-dot', 'tracker', 'progress-ring', 'timeline', 'empty-state', 'skeleton'}:
        blocks_in_shell(browser, base, check)

    if not only or only & {'toggle', 'tile-slicer', 'report-shell'}:
        page = open_page(browser, f'{base}{KIT}/examples/items.html', 1280)
        page.click("[data-item='toggle'] .demo-cell:first-child .cty-toggle__btn[data-view='routes']")
        check('toggle: click moves aria-pressed', page.get_attribute("[data-item='toggle'] .demo-cell:first-child [data-view='routes']", 'aria-pressed') == 'true'
              and page.get_attribute("[data-item='toggle'] .demo-cell:first-child [data-view='trend']", 'aria-pressed') == 'false')
        page.focus("[data-item='tile-slicer'] .demo-cell:first-child .cty-tile[data-order='m0']")
        page.keyboard.press('ArrowRight')
        check('tile slicer: arrow key moves selection and focus', page.get_attribute("[data-item='tile-slicer'] .demo-cell:first-child [data-order='m1']", 'aria-checked') == 'true'
              and page.evaluate('document.activeElement.dataset.order') == 'm1')
        page.close()

        page = open_page(browser, f'{base}{KIT}/examples/ferry-dashboard.html', 1440)
        page.wait_for_timeout(400)
        # Chromium paints SVG text at a stale scale after an ancestor transform changes; the kit's fit lays it out again.
        page.screenshot(path=str(OUT / 'ferry-dashboard-viewport-1440.png'))
        from PIL import Image
        import numpy as np
        rect = page.evaluate("(() => { const t = [...document.querySelectorAll('.cty__frame text')].find((e) => e.textContent === 'SUPPORT'); const b = t.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })()")
        img = np.asarray(Image.open(OUT / 'ferry-dashboard-viewport-1440.png').convert('RGB')).astype(int)
        strip = img[int(rect[1]) - 70:int(rect[3]) + 20, int(rect[0]) - 4:int(rect[2]) + 4]
        ys = np.nonzero((strip.min(axis=2) > 200).any(axis=1))[0]
        painted = (int(ys.min()) + int(rect[1]) - 70, int(ys.max()) + int(rect[1]) - 70) if len(ys) else None
        check('report shell: scaled canvas paints the sidebar label where layout puts it', painted is not None and painted[0] >= rect[1] - 2 and painted[1] <= rect[3] + 2, f'layout {round(rect[1])}..{round(rect[3])}, painted {painted}')
        page.keyboard.press('Tab')
        check('report shell: first Tab stop is the navigation', page.evaluate("document.activeElement.classList.contains('cty-nav__item')"))
        choose(page, ".cty-nav__item[data-page='routes']")
        check('report shell: navigation calls onNavigate and the active page moves', page.get_attribute(".cty-nav__item[data-page='routes']", 'aria-current') == 'page' and 'routes' in page.inner_text('#log'))
        check('report shell: focus stays on the chosen page link after the update', page.evaluate("document.activeElement.dataset.page") == 'routes')
        choose(page, ".cty-toggle__btn[data-view='routes']")
        check('report shell: toggle calls onSelect and the pane changes', 'Ridership' in page.inner_text('.cty-viewpane') and page.get_attribute(".cty-toggle__btn[data-view='routes']", 'aria-pressed') == 'true'
              and page.evaluate("document.activeElement.dataset.view") == 'routes')
        page.click(".cty-tile[data-order='m2']")
        check('report shell: tile calls onSelect', 'm2' in page.inner_text('#log') and page.get_attribute(".cty-tile[data-order='m2']", 'aria-checked') == 'true')
        page.click("[data-action='filter']")
        check('report shell: header action calls onAction', 'filter' in page.inner_text('#log'))
        check('report shell: the open filter pane covers the page', page.locator(".kd-panel[data-panel='filter']").count() == 1 and page.evaluate("!!document.activeElement.closest('.kd-panel')"))
        page.click('.kd-panel .cty-close')
        check('report shell: the close button closes the pane and focus returns to the filter button', page.locator('.kd-panel').count() == 0 and 'close' in page.inner_text('#log')
              and page.evaluate("document.activeElement.dataset.action") == 'filter' and page.get_attribute("[data-action='filter']", 'aria-expanded') == 'false')
        page.click("[data-action='guide']")
        check('report shell: sidebar action calls onAction', 'guide' in page.inner_text('#log'))
        page.hover("[data-kd-id='card-punctuality'] .cty-card")
        page.wait_for_timeout(700)
        check('report shell: card hover reveals the explanation', page.evaluate(revealed, ["[data-kd-id='card-punctuality'] .cty-card", '.cty-flip__tip']))
        check('report shell: no console errors, no non-local requests', not page.errors and not page.foreign, (page.errors + page.foreign)[:2])
        page.close()


def long_panel_titles(browser, base, check):
    """A title that fills its line ends before the close button: in both panes of the shell and in a filter panel of its own."""
    places = [(f'{panel} pane', f'ferry-dashboard.html?panel={query}', width) for panel, query in (('filter', 'filter'), ('notification', 'notifications')) for width in (1440, 390)]
    for name, path, width in [*places, ('filter panel', 'items.html?item=toggle', 390)]:
        page = open_page(browser, f'{base}{KIT}/examples/{path}', width, 'reduce')
        got = page.evaluate("""async ([kit, own]) => {
            if (own) {
                const { renderFilterPanel } = await import(kit + '/filter-panel.mjs'), d = document.createElement('div'); d.style.width = '280px'; d.className = 'kd-panel-alone'; document.body.prepend(d);
                d.innerHTML = renderFilterPanel({ title: 'T', groups: [{ id: 'g', label: 'G', options: [{ id: 'a', label: 'A' }] }], actions: { close: 'Close' } });
            }
            const root = document.querySelector(own ? '.kd-panel-alone' : '.kd-panel'), title = root.querySelector(".kd-filter [role='heading'], .cnp-h"), x = root.querySelector('.cty-close').getBoundingClientRect();
            title.textContent = 'x'.repeat(100);
            const range = document.createRange(); range.selectNodeContents(title); const lines = [...range.getClientRects()];
            return { lines: lines.length, space: Math.round(x.left - Math.max(...lines.filter((r) => r.bottom > x.top && r.top < x.bottom).map((r) => r.right))) }; }""", [KIT, name == 'filter panel'])
        check(f'{name} {width}: a long title breaks before the close button', got['lines'] > 1 and got['space'] >= 0 and not page.errors, f"{got} {page.errors[:2] or ''}")
        page.close()


def filter_panel(browser, base, check):
    """The filter panel by keyboard, and as the pane of the report shell."""
    page = open_page(browser, f'{base}{KIT}/examples/items.html?item=filter-panel', 1280)
    page.evaluate("window.__ev = []; for (const n of ['kd-filter-change', 'kd-filter-apply', 'kd-filter-close']) document.addEventListener(n, (e) => window.__ev.push([n, e.detail]))")
    cell = "[data-item='filter-panel'] [data-variant='base']"
    summary = lambda group, c=cell: page.inner_text(f"{c} [data-filter-summary='{group}']")
    events = lambda name: page.evaluate(f"window.__ev.filter((e) => e[0] === '{name}').map((e) => e[1])")
    page.focus(f'{cell} select')
    page.keyboard.press('ArrowDown')
    ev = events('kd-filter-apply')
    check('filter panel: an arrow key on the select changes the choice and reports the values', len(ev) == 1 and ev[0]['values'] == {'season': 'winter-2025', 'route': ['kestrel', 'tidewater']}, ev[-1:])
    check('filter panel: the summary follows the select', summary('season') == 'Winter 2025–26', summary('season'))
    page.keyboard.press('Tab')
    if page.context.browser.browser_type.name == 'firefox' and page.evaluate("(() => { const e = document.activeElement; return e.matches('.kd-filter__list') && e.scrollHeight > e.clientHeight; })()"):
        page.keyboard.press('Tab')  # Firefox stops at a list that scrolls, so that the arrow keys can move it
    first = page.evaluate("[document.activeElement.type, document.activeElement.value, document.activeElement.checked]")
    ring = page.evaluate("getComputedStyle(document.activeElement.nextElementSibling).outlineStyle")
    check('filter panel: Tab moves to the first checkbox, which shows a focus ring', first == ['checkbox', 'kestrel', True] and ring != 'none', f'{first} {ring}')
    page.keyboard.press('Space')
    ev = events('kd-filter-apply')
    check('filter panel: Space clears the checkbox; values, summary and count follow', ev[-1]['values']['route'] == ['tidewater'] and summary('route') == 'Tidewater Loop'
          and page.inner_text(f"{cell} [data-filter-count='route']") == '(1)', ev[-1:])
    page.focus(f"{cell} [data-filter-action='clear']")
    page.keyboard.press('Enter')
    ev = events('kd-filter-change')
    check('filter panel: Clear by keyboard empties every group and says so', ev[-1]['reason'] == 'clear' and ev[-1]['values'] == {'season': None, 'route': []} and summary('route') == 'All routes' and summary('season') == 'All seasons'
          and page.get_attribute(f"{cell} [data-filter-action='clear']", 'aria-disabled') == 'true' and page.locator(f'{cell} input:checked').count() == 0, ev[-1:])
    staged = "[data-item='filter-panel'] [data-variant='withApply']"
    before = len(events('kd-filter-apply'))
    page.focus(f"{staged} input[value='kestrel']")
    page.keyboard.press('Space')
    check('filter panel with Apply: a change waits (no values reported, summary unchanged, Apply enabled)', len(events('kd-filter-apply')) == before and summary('route', staged) == '3 selected'
          and page.get_attribute(f"{staged} [data-filter-action='apply']", 'aria-disabled') == 'false')
    page.focus(f"{staged} [data-filter-action='apply']")
    page.keyboard.press('Enter')
    ev = events('kd-filter-apply')
    check('filter panel with Apply: Apply reports the values and updates the summary', len(ev) == before + 1 and len(ev[-1]['values']['route']) == 4 and summary('route', staged) == '4 selected'
          and page.get_attribute(f"{staged} [data-filter-action='apply']", 'aria-disabled') == 'true', ev[-1:])
    page.keyboard.press('Escape')
    check('filter panel with a close button: Esc asks to close', len(events('kd-filter-close')) == 1)
    page.evaluate(f"window.__handles['filter-panel/base'].update({{ title: 'Filters', groups: [{{ id: 'season', label: 'Season', options: [{{ id: 'a', label: 'A' }}] }}] }})")
    check('filter panel: update() draws the new input', page.locator(f'{cell} [data-filter-group]').count() == 1)
    check('filter panel: no console errors', not page.errors, page.errors[:2])
    page.close()

    for width in (1440, 390):
        page = open_page(browser, f'{base}{KIT}/examples/ferry-dashboard.html', width)
        page.wait_for_timeout(300)
        page.focus("[data-action='filter']")
        page.keyboard.press('Enter')
        inside = page.evaluate("!!document.activeElement.closest('.kd-panel')")
        check(f'report shell {width}: the filter button opens the pane as a dialog and focus moves into it', page.locator(".kd-panel[role='dialog'][aria-modal='true']").count() == 1 and inside
              and page.get_attribute("[data-action='filter']", 'aria-expanded') == 'true')
        box = page.evaluate("(() => { const r = document.querySelector('.kd-panel [data-visual=panel]').getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom, innerWidth, document.documentElement.scrollWidth]; })()")
        check(f'report shell {width}: the pane is inside the window and the page does not scroll sideways', box[0] >= -0.5 and box[1] <= box[4] + 0.5 and box[5] <= box[4], [round(v) for v in box])
        page.keyboard.press('Shift+Tab')
        check(f'report shell {width}: Tab stays inside the pane', page.evaluate("!!document.activeElement.closest('.kd-panel')"))
        page.focus(".kd-panel input[value='marrow']")
        page.keyboard.press('Space')
        check(f'report shell {width}: a choice reaches onFilter, the page updates and focus stays on the control', 'marrow' in page.inner_text('#log') and 'Marrow Point' in page.inner_text("[data-visual='header']")
              and page.evaluate("document.activeElement.value") == 'marrow' and page.evaluate("document.activeElement.checked") is True, page.inner_text('#log'))
        page.screenshot(path=str(OUT / f'ferry-dashboard-filter-pane-open-{width}.png'))
        page.keyboard.press('Escape')
        check(f'report shell {width}: Esc closes the pane and focus returns to the filter button', page.locator('.kd-panel').count() == 0 and page.evaluate("document.activeElement.dataset.action") == 'filter')
        page.click("[data-action='filter']")
        page.mouse.click(width - 20, 300)
        check(f'report shell {width}: a click on the dimmed page closes the pane', page.locator('.kd-panel').count() == 0)
        check(f'report shell {width}: no console errors, no non-local requests', not page.errors and not page.foreign, (page.errors + page.foreign)[:2])
        page.close()


def notification_panel(browser, base, check):
    """The notification panel: a long list scrolls by keyboard; as the pane of the report shell."""
    page = open_page(browser, f'{base}{KIT}/examples/items.html?item=notification-panel', 1280, 'reduce')
    lst = "[data-item='notification-panel'] [data-variant='six'] .cnp-cards"
    sizes = page.evaluate(f"(() => {{ const l = document.querySelector(`{lst}`); const c = [...l.children].map((e) => e.getBoundingClientRect().height); return [l.scrollHeight, l.clientHeight, Math.min(...c)]; }})()")
    check('notification panel: six cards keep their height and the list scrolls', sizes[0] > sizes[1] and sizes[2] > 50, sizes)
    page.focus(lst)
    page.keyboard.press('End')
    page.wait_for_timeout(400)
    check('notification panel: the list is a Tab stop and the End key scrolls it', page.evaluate(f"document.querySelector(`{lst}`).scrollTop") > 0)
    auto = page.evaluate("(() => { const p = document.querySelector(\"[data-variant='autoHeight'] .cnp-panel\"); return [p.getBoundingClientRect().height, p.scrollHeight]; })()")
    check('notification panel: height auto is as tall as the content', auto[0] < 400 and auto[1] <= auto[0] + 1, auto)
    check('notification panel: no console errors', not page.errors, page.errors[:2])
    page.close()
    for width in (1440, 390):
        page = open_page(browser, f'{base}{KIT}/examples/ferry-dashboard.html', width, 'reduce')
        page.wait_for_timeout(300)
        page.focus("[data-action='notifications']")
        page.keyboard.press('Enter')
        box = page.evaluate("(() => { const r = document.querySelector('.kd-panel .cnp').getBoundingClientRect(); return [r.left, r.right, innerWidth, document.documentElement.scrollWidth]; })()")
        check(f'report shell {width}: the bell opens the notification pane as a dialog, inside the window, focus on its close button',
              page.locator(".kd-panel[data-panel='notifications'][role='dialog'] .cnp-card").count() == 4 and box[0] >= -0.5 and box[1] <= box[2] + 0.5 and box[3] <= box[2]
              and page.evaluate("document.activeElement.classList.contains('cty-close')"), [round(v) for v in box])
        page.screenshot(path=str(OUT / f'ferry-dashboard-notification-pane-open-{width}.png'))
        page.keyboard.press('Tab')
        check(f'report shell {width}: Tab stays inside the notification pane', page.evaluate("!!document.activeElement.closest('.kd-panel')"))
        page.keyboard.press('Escape')
        check(f'report shell {width}: Esc closes the notification pane and focus returns to the bell', page.locator('.kd-panel').count() == 0 and page.evaluate("document.activeElement.dataset.action") == 'notifications')
        check(f'report shell {width}: notification pane without console errors', not page.errors, page.errors[:2])
        page.close()


def data_table(browser, base, check):
    """The data table by mouse and keyboard at 1280 px, and as cards at 390 px."""
    url = f'{base}{KIT}/examples/items.html?item=data-table'
    page = open_page(browser, url, 1280)
    page.evaluate("window.__ev = []; document.addEventListener('kd-table-change', (e) => window.__ev.push(e.detail))")
    t = "[data-item='data-table'] [data-variant='base']"
    first = lambda sel=t: page.evaluate(f"[...document.querySelectorAll(`{sel} tbody tr`)].map((r) => r.dataset.row)")
    status = lambda sel=t: page.inner_text(f'{sel} .kd-table__status')
    check('data table: starts sorted as the state says, five rows of nine', first() == ['saltmarsh', 'marrow', 'kestrel', 'lantern', 'circular'] and status() == '2 selected · 1–5 of 9 rows', f'{first()} {status()}')
    page.click(f"{t} [data-table-sort='riders']")
    if safari(page):
        page.focus(f"{t} [data-table-sort='riders']")  # Safari gives a button no focus from the mouse
    check('data table: a click on a header sorts ascending and moves aria-sort', first()[0] == 'outer' and page.get_attribute(f"{t} th:has([data-table-sort='riders'])", 'aria-sort') == 'ascending'
          and page.get_attribute(f"{t} th:has([data-table-sort='punctuality'])", 'aria-sort') == 'none' and page.evaluate("document.activeElement.dataset.tableSort") == 'riders', first())
    page.keyboard.press('Enter')
    check('data table: Enter on the focused header sorts descending', first()[0] == 'circular' and page.get_attribute(f"{t} th:has([data-table-sort='riders'])", 'aria-sort') == 'descending', first())
    page.keyboard.press('Space')
    check('data table: Space again returns to the original order', first()[0] == 'kestrel' and page.get_attribute(f"{t} th:has([data-table-sort='riders'])", 'aria-sort') == 'none', first())
    num = page.evaluate(f"(() => {{ const c = document.querySelector(`{t} tbody td[data-num]`); const s = getComputedStyle(c); return [s.textAlign, s.fontVariantNumeric]; }})()")
    check('data table: numbers are right-aligned with tabular figures', num[0] == 'right' and 'tabular-nums' in num[1], num)
    page.focus(f'{t} [data-table-filter]')
    page.keyboard.type('cat')
    check('data table: typing filters the rows, the field keeps the focus and its text', len(first()) == 5 and status() == '2 selected · 1–5 of 5 matching rows (9 in all)'
          and page.evaluate("document.activeElement.value") == 'cat' and page.locator(f'{t} .kd-table__pager').count() == 0, status())
    told = lambda: page.evaluate(f"(() => {{ const s = document.querySelector(`{t} .kd-table__status`); return [getComputedStyle(document.querySelector(`{t} .kd-table__search`)).display, getComputedStyle(s, '::after').content.replace('attr(data-filter)', s.dataset.filter ?? '')]; }})()")
    screen = told()
    page.emulate_media(media='print')
    paper = told()
    page.emulate_media(media='screen')
    page.focus(f'{t} [data-table-filter]')  # what is not there has no focus
    check('data table: on paper the field is gone and its words stand in the line that counts the rows', screen[0] != 'none' and screen[1] == 'none' and paper[0] == 'none' and 'cat' in paper[1], (screen, paper))
    page.keyboard.type('zz')
    check('data table: no match shows the empty state with a way out', page.locator(f'{t} .kd-table__empty').count() == 1 and status().endswith('0 rows'), status())
    page.focus(f'{t} [data-table-clear]')
    page.keyboard.press('Enter')
    check('data table: Clear filter brings the rows back and focus goes to the filter field', len(first()) == 5 and page.input_value(f'{t} [data-table-filter]') == ''
          and page.evaluate("document.activeElement.hasAttribute('data-table-filter')"))
    page.focus(f"{t} [data-table-page='next']")
    page.keyboard.press('Enter')
    check('data table: Next by keyboard shows the second page and stays focused', page.inner_text(f'{t} .kd-table__page') == 'Page 2 of 2' and len(first()) == 4 and status() == '2 selected · 6–9 of 9 rows'
          and page.evaluate("document.activeElement.dataset.tablePage") == 'next' and page.get_attribute(f"{t} [data-table-page='next']", 'aria-disabled') == 'true', status())
    page.focus(f"{t} [data-table-select='outer']")
    page.keyboard.press('Space')
    check('data table: Space on a row checkbox selects it; the count follows and focus stays', status().startswith('3 selected') and page.evaluate("document.activeElement.dataset.tableSelect") == 'outer'
          and page.evaluate("document.activeElement.checked") is True and page.locator(f"{t} tr[data-row='outer'][data-selected]").count() == 1, status())
    head = page.evaluate(f"[...document.querySelectorAll(`{t} thead th`)].map((c) => c.innerText.trim())")
    check('data table: in the header row the box for the page stands without its words', head[0] == '' and len(head) == 6, head)
    page.check(f'{t} [data-table-select-page]')
    # Page 2 of the original order is saltmarsh, gullrock, circular, outer; saltmarsh was chosen before, kestrel is on page 1.
    check('data table: the header checkbox selects the page', status().startswith('5 selected') and page.locator(f'{t} tbody input:checked').count() == 4, status())
    ev = page.evaluate('window.__ev')
    check('data table: every change is reported with its reason and the state', [e['reason'] for e in ev][:4] == ['sort', 'sort', 'sort', 'filter'] and ev[-1]['reason'] == 'select' and sorted(ev[-1]['state']['selected']) == ['circular', 'gullrock', 'kestrel', 'outer', 'saltmarsh'], [e['reason'] for e in ev])
    wide = "[data-item='data-table'] [data-variant='wide']"
    sticky = page.evaluate(f"""(() => {{ const s = document.querySelector(`{wide} .kd-table__scroll`); const cell = s.querySelector('tbody th'); const last = s.querySelector('tbody td:last-child');
        const before = [cell.getBoundingClientRect().left, last.getBoundingClientRect().left]; s.scrollLeft = 300;
        return [s.scrollWidth > s.clientWidth, s.getAttribute('tabindex'), before[0] - cell.getBoundingClientRect().left, before[1] - last.getBoundingClientRect().left, getComputedStyle(cell).backgroundColor]; }})()""")
    check('data table: a wide table scrolls under its first column, and the scrolling region is a Tab stop', sticky[0] and sticky[1] == '0' and abs(sticky[2]) < 1 and sticky[3] > 250 and sticky[4] != 'rgba(0, 0, 0, 0)', sticky)
    # How much of the button that has the focus lies in the region and beside the column that stays, in per cent.
    free = """() => { const a = document.activeElement, s = a.closest('.kd-table__scroll').getBoundingClientRect(), stays = a.closest('.kd-table__first') ? s.left : a.closest('table').querySelector('thead .kd-table__first').getBoundingClientRect().right, r = a.getBoundingClientRect();
        return Math.round(100 * Math.max(0, Math.min(r.right, s.right) - Math.max(r.left, stays)) / r.width); }"""

    def beside():
        for _ in range(10):  # WebKit scrolls a moment after the focus: hidden is what is still hidden after a second
            part = page.evaluate(free)
            if part:
                break
            page.wait_for_timeout(100)
        return part
    page.locator(f'{wide} thead [data-table-sort]').last.focus()
    along = [beside()]
    for key in ('Shift+Tab', 'Tab'):
        for _ in range(page.locator(f'{wide} thead [data-table-sort]').count() - 1):
            page.keyboard.press(key)
            along.append(beside())
    check('data table: a button of the header that gets the focus is never hidden under the first column', len(along) > 15 and min(along) > 0, along)
    # The browser scrolls to what is wholly hidden and leaves a button that shows 7 % where it is; the kit brings the whole button out, for the keyboard only: under a mouse nothing may move away.
    page.evaluate("""async (kit) => { const { mountDataTable } = await import(kit + '/data-table.mjs'); const d = document.createElement('div'); d.className = 'cty'; d.id = 'months'; d.style.width = '788px'; document.body.append(d);
        const more = Array.from({ length: 12 }, (_, i) => `m${i}`); mountDataTable(d, { caption: 'T', columns: [{ key: 'n', label: 'Route' }, ...more.map((key, i) => ({ key, label: `Month number ${i + 1}`, format: { decimals: 0 } }))], rows: [1, 2, 3].map((r) => ({ id: `r${r}`, n: `Line ${r}`, ...Object.fromEntries(more.map((k, i) => [k, r * i])) })), features: { selection: true } }); }""", KIT)
    page.locator('#months [data-table-sort]').first.focus()
    page.keyboard.press('Shift+Tab')
    whole = []
    for key in ['Tab'] * 13 + ['Shift+Tab'] * 12:
        page.keyboard.press(key)
        page.wait_for_timeout(120)
        whole.append(page.evaluate(free))
    check('data table: a button of the header that the keyboard reaches is seen whole beside the first column', min(whole) >= 99, whole)
    still = page.evaluate("""() => { const s = document.querySelector('#months .kd-table__scroll'), stays = s.querySelector('thead .kd-table__first').getBoundingClientRect().right, b = s.querySelectorAll('[data-table-sort]')[4]; s.scrollLeft = 0; const r = b.getBoundingClientRect(); s.scrollLeft = r.left - stays + r.width / 2; return [s.scrollLeft, b.getBoundingClientRect().right - 12, r.top + r.height / 2]; }""")
    page.mouse.click(still[1], page.evaluate("(() => { const r = document.querySelector('#months [data-table-sort]').getBoundingClientRect(); return r.top + r.height / 2; })()"))
    after = page.evaluate("[document.querySelector('#months .kd-table__scroll').scrollLeft, document.querySelector('#months th[aria-sort=ascending], #months th[aria-sort=descending]')?.innerText.trim()]")
    check('data table: a click on a button that is half hidden sorts by it and moves no column', abs(after[0] - still[0]) < 1 and after[1].lower() == 'month number 4', (still, after))
    page.evaluate("document.querySelector('#months').remove()")
    place = page.evaluate("""async (kit) => { const { mountDataTable } = await import(kit + '/data-table.mjs'); const d = document.createElement('div'); d.className = 'cty'; d.style.width = '640px'; document.body.append(d);
        const more = Array.from({ length: 9 }, (_, i) => `m${i}`), input = { caption: 'T', columns: [{ key: 'n', label: 'Name' }, ...more.map((key) => ({ key, label: `Measure number ${key}` }))], rows: [1, 2, 3].map((r) => ({ id: `r${r}`, n: `Route ${r}`, ...Object.fromEntries(more.map((k, i) => [k, r * i])) })), features: { selection: true } };
        const table = mountDataTable(d, input), region = () => d.querySelector('.kd-table__scroll'), out = [];
        for (const act of [() => d.querySelector("[data-table-select='r2']").click(), () => table.update(input)]) { region().scrollLeft = 300; act(); out.push(Math.round(region().scrollLeft)); }
        d.remove(); return out; }""", KIT)
    check('data table: the columns the reader scrolled to stay in view after a click and after update()', place == [300, 300], place)
    kept = page.evaluate("""async (kit) => { const { mountDataTable } = await import(kit + '/data-table.mjs'); const d = document.createElement('div'); document.body.append(d);
        const columns = [{ key: 'n', label: 'Name' }, { key: 'v', label: 'Value' }], rows = [{ id: 'a', n: 'A', v: -3 }, { id: 'b', n: 'B', v: -10 }], order = () => [...d.querySelectorAll('tbody tr')].map((r) => r.dataset.row).join('');
        const table = mountDataTable(d, { caption: 'T', columns, rows }); d.querySelector("[data-table-sort='v']").click(); const out = [order()];
        table.update({ caption: 'T', columns, rows: [...rows, { id: 'c', n: 'C', v: -7 }] }); out.push(order());
        try { table.update({ caption: 'T', columns: columns.slice(0, 1), rows }); out.push(order(), table.state().sort); } catch (e) { out.push(e.message); }
        d.remove(); return out; }""", KIT)
    check('data table: update() keeps the reader\'s sort, and drops it with its column', kept == ['ba', 'bca', 'ab', None], kept)
    check('data table: no console errors', not page.errors, page.errors[:2])
    page.close()

    page = open_page(browser, url, 390)
    cards = page.evaluate(f"""(() => {{ const root = document.querySelector(`{t}`); const rows = [...root.querySelectorAll('tbody tr')]; const td = root.querySelector('tbody td[data-num]');
        const r = rows.map((e) => e.getBoundingClientRect()); const sc = root.querySelector('.kd-table__scroll');
        return {{ display: getComputedStyle(rows[0]).display, head: [...root.querySelectorAll('thead th')].filter((e) => e.checkVisibility()).map((e) => e.innerText.trim()), stacked: r.every((b, i) => i === 0 || b.top >= r[i - 1].bottom), inside: r.every((b) => b.left >= 0 && b.right <= innerWidth),
            label: getComputedStyle(td, '::before').content, sideways: sc.scrollWidth - sc.clientWidth, page: document.documentElement.scrollWidth - innerWidth, sortby: getComputedStyle(root.querySelector('.kd-table__sortby')).display, sticky: getComputedStyle(root.querySelector('tbody th')).position }}; }})()""")
    check('data table 390: every row is a card with labelled values and nothing scrolls sideways', cards['display'] == 'block' and cards['head'] == ['Select all rows on this page'] and cards['stacked'] and cards['inside'] and cards['label'] == '"On time"'
          and cards['sideways'] <= 0 and cards['page'] <= 0 and cards['sticky'] == 'static', cards)
    page.select_option(f'{t} [data-table-sortby]', 'riders:desc')
    check('data table 390: "Sort by" stands in for the hidden header row', cards['sortby'] != 'none' and first()[0] == 'circular', first())
    box = page.evaluate(f"(() => {{ const b = document.querySelector(`{t} tbody .kd-table__sel`).getBoundingClientRect(); return [b.width, b.height]; }})()")
    page.click(f"{t} [data-table-select='circular']")
    check('data table 390: a card is selected by its checkbox (32 px target) and the count follows', min(box) >= 24 and status().startswith('3 selected'), f'{box} {status()}')
    page.screenshot(path=str(OUT / 'data-table-cards-390.png'), full_page=False)
    boxes = lambda: page.evaluate(f"""(() => {{ const root = document.querySelector(`{t}`); const all = root.querySelector('[data-table-select-page]'); const r = (e) => e.getBoundingClientRect(); const area = r(all.closest('label'));
        return {{ indeterminate: all.indeterminate, checked: all.checked, area: [area.width, area.height], above: area.bottom <= r(root.querySelector('tbody tr')).top, inLine: Math.abs(r(all).right - r(root.querySelector('tbody input')).right), rows: [...root.querySelectorAll('tbody input')].filter((e) => e.checked).length }}; }})()""")
    before = boxes()
    check('data table 390: the box for the whole page stands above the cards, in line with their boxes, and shows that a part is chosen', before['indeterminate'] and before['above'] and before['inLine'] < 0.6 and before['area'][1] >= 24, before)
    page.click(f"{t} .kd-table__all span")
    after = boxes()
    # Three rows are selected, two of them on this page: the third, on the other page, is not touched.
    check('data table 390: a click on its words selects every card of the page', before['rows'] == 2 and after['checked'] and not after['indeterminate'] and after['rows'] == 5 and status().startswith('6 selected'), f'{after} {status()}')
    page.focus(f'{t} [data-table-select-page]')
    page.keyboard.press('Space')
    none = boxes()
    check('data table 390: Space clears them again and the focus stays', none['rows'] == 0 and status().startswith('1 selected') and page.evaluate("document.activeElement.hasAttribute('data-table-select-page')"), f'{none} {status()}')
    page.fill(f'{t} [data-table-filter]', 'zzz')
    gone = page.evaluate(f"[document.querySelector(`{t} thead`).checkVisibility(), document.querySelector(`[data-variant='plain'] thead`).checkVisibility()]")
    check('data table 390: without a card, and without selection, there is no box for the page', gone == [False, False], gone)
    check('data table 390: no console errors', not page.errors, page.errors[:2])
    page.close()


def blocks(browser, base, check, only):
    """The original blocks: what they draw is measured on the page, not read from their markup."""
    wanted = lambda item: not only or item in only
    if wanted('bar-list'):
        for width in (1280, 320):
            page = open_page(browser, f'{base}{KIT}/examples/items.html?item=bar-list', width)
            lists = page.evaluate(f"""async () => {{
                const {{ barListRows }} = await import('{KIT}/bar-list.mjs'); const {{ FERRY_BAR_LISTS }} = await import('{KIT}/examples/ferry.mjs');
                return Object.entries(FERRY_BAR_LISTS).filter(([, i]) => i.items.length).map(([name, input]) => {{
                    const cells = [...document.querySelectorAll(`[data-variant="${{name}}"] .kd-bars__cell`)];
                    const {{ rows, max }} = barListRows(input);
                    return {{ name, rows: rows.length, cells: cells.length, widths: [...new Set(cells.map((c) => Math.round(c.getBoundingClientRect().width * 10) / 10))],
                        off: Math.max(...rows.map((r, i) => {{ const bar = cells[i].querySelector('.kd-bars__bar'); const want = (r.value ?? 0) / max * cells[i].getBoundingClientRect().width; return Math.abs((bar?.getBoundingClientRect().width ?? 0) - want); }})),
                        order: rows.every((r, i) => cells[i].textContent.startsWith(r.label)) }};
                }}); }}""")
            check(f'bar list {width}: every bar has the length of its value on one common scale (within 0.1 px)', len(lists) == 4 and all(i['off'] <= 0.1 and len(i['widths']) == 1 and i['cells'] == i['rows'] and i['order'] for i in lists), lists)
            if width == 1280:
                if safari(page):
                    print('NOT_RUN bar list: a link by Tab: Tab leaves out links in this browser')
                    page.focus('.kd-bars__row a')
                else:
                    page.keyboard.press('Tab')
                check(f"bar list: a name with a link {'' if safari(page) else 'is reached with Tab and '}shows its focus", page.evaluate("(() => { const a = document.activeElement; return a.matches('.kd-bars__row a') && a.getAttribute('href') === '#routes' && getComputedStyle(a).outlineStyle !== 'none'; })()"))
            check(f'bar list {width}: no console errors', not page.errors, page.errors[:2])
            page.close()
    if wanted('status-dot'):
        page = open_page(browser, f'{base}{KIT}/examples/items.html?item=status-dot', 1280)
        dots = page.evaluate("""(() => { const all = [...document.querySelectorAll("[data-variant='list'] .kd-status")];
            return { shapes: new Set(all.map((e) => e.querySelector('svg').innerHTML)).size, tones: new Set(all.map((e) => e.dataset.tone)).size, colours: new Set(all.map((e) => getComputedStyle(e.querySelector('svg')).fill)).size,
                words: all.every((e) => e.innerText.trim().length > 3), pulsing: document.querySelector('[data-pulse] .kd-status__mark').getAnimations({ subtree: true }).length,
                hidden: [...document.querySelectorAll("[data-variant='marksOnly'] .kd-status")].map((e) => [e.title, e.querySelector('.cty-sr').textContent, e.querySelector('.cty-sr').getBoundingClientRect().width]) }; })()""")
        check('status dot: five tones, each with its own shape, its own colour and words', dots['shapes'] == dots['tones'] == dots['colours'] == 5 and dots['words'], dots)
        check('status dot: hidden words stay for screen readers and as a tooltip', len(dots['hidden']) == 3 and all(t == s and w <= 1 for t, s, w in dots['hidden']), dots['hidden'])
        check('status dot: a pulse moves', dots['pulsing'] == 1)
        page.close()
        page = open_page(browser, f'{base}{KIT}/examples/items.html?item=status-dot', 1280, 'reduce')
        check('status dot: with reduced motion nothing pulses', page.evaluate("document.getAnimations().length") == 0)
        page.close()
    if wanted('tracker'):
        for width in (1280, 390):
            page = open_page(browser, f'{base}{KIT}/examples/items.html?item=tracker', width)
            marks = page.evaluate("""(() => [...document.querySelectorAll('.kd-track')].map((t) => { const cells = [...t.querySelectorAll('.kd-track__list > li')]; const box = cells.map((e) => e.getBoundingClientRect()); const list = t.querySelector('.kd-track__list').getBoundingClientRect();
                const looks = new Map([...t.querySelectorAll('.kd-track__cell')].map((e) => { const s = getComputedStyle(e); return [e.dataset.tone, [s.backgroundImage, s.backgroundSize, s.backgroundPosition, s.borderTopWidth].join()]; }));
                const shapes = new Set([...t.querySelectorAll('.kd-track__cell')].map((e) => { const s = getComputedStyle(e); return [e.dataset.tone, s.backgroundSize, s.backgroundPosition, s.borderTopWidth].join('|'); }));
                return { n: cells.length, narrowest: Math.min(...box.map((b) => b.width)), sameWidth: Math.max(...box.map((b) => b.width)) - Math.min(...box.map((b) => b.width)) < 0.6, inside: box.every((b) => b.left >= list.left - 0.5 && b.right <= list.right + 0.5), filled: Math.abs(Math.max(...box.map((b) => b.right)) - list.right) < 1.5,
                    order: box.every((b, i) => !i || b.top > box[i - 1].top || b.left > box[i - 1].left), tones: looks.size, looks: new Set([...looks.values()].map((v) => v.replace(/rgb[^)]*\\)/g, ''))).size, shapes: shapes.size }; }))()""")
            check(f'tracker {width}: marks of one width fill the row in the order of time, none under 6 px, every state has its own shape', [m['n'] for m in marks] == [30, 90, 3, 1, 14] and all(m['sameWidth'] and m['inside'] and m['filled'] and m['order'] and m['narrowest'] >= 5.9 and m['looks'] == m['tones'] == m['shapes'] for m in marks), marks)
            page.locator("[data-variant='base'] summary").focus()
            page.keyboard.press('Enter')
            said = page.locator("[data-variant='base'] details li").all_inner_texts()
            check(f'tracker {width}: the keyboard opens the details', said == ['4 June Open with delays: fog until 9:20', '11 June Closed: east wind, 19 m/s', '12 June Closed: east wind, 17 m/s', '13 June Open with delays: one ramp in use'], said)
            check(f'tracker {width}: no console errors', not page.errors, page.errors[:2])
            page.close()
    if wanted('progress-ring'):
        page = open_page(browser, f'{base}{KIT}/examples/items.html?item=progress-ring', 1280, 'reduce')
        rings = page.evaluate(f"""async () => {{
            const {{ FERRY_RINGS }} = await import('{KIT}/examples/ferry.mjs');
            // 720 points on the ring's middle line, clockwise from the top: which of them does the arc's stroke cover?
            return Object.entries(FERRY_RINGS).map(([name, input]) => {{
                const ring = document.querySelector(`[data-variant="${{name}}"] .kd-ring`); const svg = ring.querySelector('svg'); const arc = ring.querySelector('.kd-ring__arc'); const mark = ring.querySelector('.kd-ring__mark');
                let hit = 0; const n = 720;
                for (let i = 0; i < n; i++) {{ const a = (i + 0.5) / n * 2 * Math.PI; const p = svg.createSVGPoint(); p.x = 50 + 43 * Math.sin(a); p.y = 50 - 43 * Math.cos(a);
                    if (arc) {{ const q = p.matrixTransform(svg.getScreenCTM()).matrixTransform(arc.getScreenCTM().inverse()); if (arc.isPointInStroke(q)) hit += 1; }} }}
                const m = mark && (() => {{ const b = mark.getBBox(); const c = svg.createSVGPoint(); c.x = 50; c.y = 7; const at = c.matrixTransform(mark.getScreenCTM()); const o = svg.createSVGPoint(); o.x = 50; o.y = 50; const mid = o.matrixTransform(svg.getScreenCTM()); /* Firefox leaves the scale of the viewBox out of the getCTM of the svg itself */ return (Math.atan2(at.x - mid.x, mid.y - at.y) / (2 * Math.PI) + 1) % 1; }})();
                const v = ring.querySelector('.kd-ring__value'); const range = document.createRange(); range.selectNodeContents(v); const w = range.getBoundingClientRect().width; const inner = svg.getBoundingClientRect().width * 0.74;
                return {{ name, painted: hit / n, want: Math.min(1, (input.value ?? 0) / (input.max ?? 100)), target: m, wantTarget: input.target == null ? null : input.target / (input.max ?? 100), text: v.textContent, fits: w <= inner }};
            }}); }}""")
        near = lambda a, b: (a is None and b is None) or (a is not None and b is not None and abs(a - b) < 0.004)
        check('progress ring: the painted arc is the share, the mark stands at the target, the figure fits inside', len(rings) == 7 and all(near(r['painted'], r['want']) and near(r['target'], r['wantTarget']) and r['fits'] for r in rings), rings)
        check('progress ring: 99.7 of 100 is not called 100%, 124% fills the ring and is still said', [r['text'] for r in rings if r['name'] in ('almost', 'over')] == ['124%', '>99%'], [r['text'] for r in rings])
        page.close()
    if wanted('timeline'):
        for width in (1440, 390):
            page = open_page(browser, f'{base}{KIT}/examples/items.html?item=timeline', width)
            tl = page.evaluate("""(() => { const items = [...document.querySelectorAll("[data-variant='base'] .kd-tl__item")]; const r = (e) => e.getBoundingClientRect();
                const marks = items.map((e) => r(e.querySelector('.kd-tl__mark'))); const lines = items.map((e) => { const s = getComputedStyle(e, '::after'); const b = r(e); return s.content === 'none' || s.content === 'normal' ? null : { x: b.left + parseFloat(s.left) + 1, top: b.top + parseFloat(s.top), bottom: b.bottom - parseFloat(s.bottom) }; });
                return { n: items.length, joined: lines.slice(0, -1).every((l, i) => l && Math.abs(l.x - (marks[i].left + marks[i].width / 2)) <= 1 && l.top >= marks[i].top && l.top <= marks[i].bottom && l.bottom >= marks[i + 1].top && l.bottom <= marks[i + 1].bottom), last: lines[lines.length - 1],
                    above: items.every((e) => r(e.querySelector('time')).bottom <= r(e.querySelector('.kd-tl__title')).top + 1), beside: items.every((e) => r(e.querySelector('time')).right < r(e.querySelector('.kd-tl__title')).left),
                    current: items.map((e) => e.getAttribute('aria-current')), now: document.querySelector("[data-variant='base'] [aria-current] .kd-tl__now")?.textContent }; })()""")
            check(f'timeline {width}: the line joins one mark to the next and ends at the last', tl['n'] == 4 and tl['joined'] and tl['last'] is None, tl)
            check(f"timeline {width}: the time stands {'beside' if width > 420 else 'above'} the event; the current one is marked in words", tl['beside' if width > 420 else 'above'] and tl['current'] == [None, None, 'true', None] and tl['now'] == 'Now')
            check(f'timeline {width}: no console errors', not page.errors, page.errors[:2])
            page.close()
    if wanted('empty-state'):
        page = open_page(browser, f'{base}{KIT}/examples/items.html?item=empty-state', 1280)
        page.evaluate(f"""async () => {{ const {{ mountEmptyState, EXAMPLE_EMPTY_STATE }} = await import('{KIT}/empty-state.mjs'); const d = document.createElement('div'); d.id = 'es'; d.style.width = '340px'; document.querySelector('#demos').prepend(d);
            window.__ids = []; window.__es = mountEmptyState(d, EXAMPLE_EMPTY_STATE, {{ onAction: (id) => window.__ids.push(id) }}); }}""")
        page.keyboard.press('Tab')
        page.keyboard.press('Enter')
        choose(page, "#es [data-action='all']")
        role = page.evaluate("['#es', \"[data-variant='empty']\"].map((s) => document.querySelector(`${s} .kd-empty`).getAttribute('role'))")
        page.evaluate("window.__es.update({ title: 'Loaded', actions: [{ id: 'all', label: 'Show all' }] })")
        focus = page.evaluate("document.activeElement.dataset.action")
        page.evaluate("window.__es.destroy()")
        check('empty state: both buttons report their id, by keyboard and by mouse; an update keeps the focus; destroy empties the element', page.evaluate('window.__ids') == ['clear', 'all'] and focus == 'all' and page.evaluate("document.querySelector('#es').childElementCount") == 0, f"{page.evaluate('window.__ids')} {focus}")
        check('empty state: a filter without a match is announced, an empty list is not', role == ['status', None], role)
        check('empty state: no console errors', not page.errors, page.errors[:2])
        page.close()
    if wanted('skeleton'):
        for motion in ('no-preference', 'reduce'):
            page = open_page(browser, f'{base}{KIT}/examples/items.html?item=skeleton', 1280, motion)
            if motion == 'reduce':
                check('skeleton: with reduced motion nothing moves', page.evaluate("document.getAnimations().length") == 0)
                sizes = page.evaluate(f"""async () => {{
                    const {{ renderSkeleton }} = await import('{KIT}/skeleton.mjs'); const {{ renderKitItem, KIT_RENDERERS }} = await import('{KIT}/items.mjs'); const {{ FERRY_SKELETONS }} = await import('{KIT}/examples/ferry.mjs');
                    const out = {{ items: Object.keys(KIT_RENDERERS).filter((k) => k !== 'skeleton' && !(k in FERRY_SKELETONS)), off: [], leaks: [], n: 0 }};
                    for (const width of [900, 620, 340]) for (const [item, input] of Object.entries(FERRY_SKELETONS)) {{
                        const d = document.createElement('div'); d.style.width = `${{width}}px`; document.body.append(d);
                        const size = (html) => {{ d.innerHTML = html; const b = [...d.querySelectorAll('.kd-box')].pop().getBoundingClientRect(); return [b.width, b.height]; }};
                        const real = size(renderKitItem(item, input)), bones = size(renderSkeleton({{ item, input }}));
                        out.n += 1; if (Math.abs(real[0] - bones[0]) > 1 || Math.abs(real[1] - bones[1]) > 1) out.off.push([item, width, real, bones]);
                        const words = d.querySelector('.kd-skel__shape').textContent.replace(/\\s/g, ''); if (words) out.leaks.push([item, words.slice(0, 30)]);
                        d.remove();
                    }}
                    return out; }}""")
                check('skeleton: as wide and as high as the item with the same content, at 900, 620 and 340 px (within 1 px)', sizes['n'] == 45 and not sizes['items'] and not sizes['off'], sizes)
                check('skeleton: no letter or digit of the content is on the page', not sizes['leaks'], sizes['leaks'])
            else:
                check('skeleton: it pulses', page.evaluate("document.getAnimations().length") >= 14)
                page.keyboard.press('Tab')
                check('skeleton: nothing in it takes the focus or the pointer', page.evaluate("document.activeElement === document.body && !document.elementFromPoint(...(() => { const b = document.querySelector('.kd-skel__shape select').getBoundingClientRect(); return [b.left + 5, b.top + 5]; })())?.closest('.kd-skel__shape')"))
                tree = page.locator("[data-variant='data-table'] .demo-host").aria_snapshot()
                check('skeleton: assistive technology gets one status and nothing of the drawing', tree.strip() == '- status: Loading', tree)
                tall = page.evaluate("document.querySelector(\"[data-variant='block'] .kd-skel__block\").getBoundingClientRect().height")
                check('skeleton: a block has the height it is given', tall == 225, tall)
            check(f'skeleton ({motion}): no console errors', not page.errors, page.errors[:2])
            page.close()


def blocks_in_shell(browser, base, check):
    """The blocks as visuals of a report page: scaled at 1440 px, stacked at 390 px."""
    for width in (1440, 390):
        page = open_page(browser, f'{base}{KIT}/examples/items.html?item=toggle', width, 'reduce')
        page.evaluate(f"""async () => {{
            const K = await import('{KIT}/index.mjs');
            const frame = (id, x, y, w, h, type, input) => ({{ id, x, y, w, h, item: {{ type, input }} }});
            document.body.replaceChildren(Object.assign(document.createElement('div'), {{ id: 'shell' }})); document.body.style.cssText = 'margin:0;padding:0;max-width:none'; window.__act = [];
            K.mountReportShell(document.querySelector('#shell'), {{ nav: {{ pages: [{{ id: 'a', label: 'Overview' }}] }}, header: {{ title: 'Blocks in a report page' }}, visuals: [
                frame('bars', 236, 98, 330, 262, 'bar-list', K.EXAMPLE_BAR_LIST), frame('line', 580, 98, 440, 270, 'timeline', K.EXAMPLE_TIMELINE), frame('ring', 1040, 98, 220, 200, 'progress-ring', K.EXAMPLE_PROGRESS_RING),
                frame('dots', 1040, 310, 220, 160, 'status-dot', K.EXAMPLE_STATUS_DOT), frame('none', 236, 390, 330, 200, 'empty-state', K.EXAMPLE_EMPTY_STATE), frame('wait', 580, 390, 440, 260, 'skeleton', {{ item: 'bar-list' }}), frame('low', 1040, 490, 220, 160, 'bar-list', K.EXAMPLE_BAR_LIST) ] }}, {{ onAction: (id) => window.__act.push(id) }});
            await document.fonts.ready; }}""")
        page.wait_for_timeout(100)
        res = page.evaluate("""[...document.querySelectorAll('[data-kd-id]')].filter((v) => ['bars', 'line', 'ring', 'dots', 'none', 'wait'].includes(v.dataset.kdId)).map((v) => { const b = v.getBoundingClientRect();
            const out = [...v.querySelectorAll('*')].filter((e) => !e.closest('svg *, .cty-sr')).filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > b.right + 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1); }).length;
            return { id: v.dataset.kdId, out, w: Math.round(b.width), h: Math.round(b.height) }; })""")
        page.screenshot(path=str(OUT / f'blocks-shell-{width}.png'), full_page=True)
        page.click("[data-kd-id='none'] [data-action='clear']")
        check(f'blocks in a report shell {width}: every block stays inside its frame, the page does not scroll sideways, a button reports through the shell', len(res) == 6 and all(r['out'] == 0 for r in res)
              and page.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0 and page.evaluate('window.__act') == ['clear'] and not page.errors, f"{res} {page.errors[:2]}")
        page.set_viewport_size({'width': width, 'height': 900})
        moved = page.evaluate(f"""async () => {{
            const {{ renderReportShell }} = await import('{KIT}/index.mjs'); const {{ FERRY_SKELETONS }} = await import('{KIT}/examples/ferry.mjs');
            const d = document.createElement('div'); document.body.append(d); const off = []; let n = 0;
            for (const [item, input] of Object.entries(FERRY_SKELETONS)) {{
                const size = (visual) => {{ d.innerHTML = renderReportShell({{ nav: {{ pages: [{{ id: 'a', label: 'A' }}] }}, header: {{ title: 'T' }}, visuals: [{{ id: 'v', x: 236, y: 98, w: 470, h: 330, item: visual }}] }}); const b = d.querySelector("[data-kd-id='v']").getBoundingClientRect(); return [b.width, b.height]; }};
                const real = size({{ type: item, input }}), bones = size({{ type: 'skeleton', input: {{ item, input }} }}); n += 1;
                // Bars are as wide as an average letter: the insight panel's paragraph may wrap one line (19.5 px) earlier or later.
                if (Math.abs(real[0] - bones[0]) > 1 || Math.abs(real[1] - bones[1]) > (item === 'insight-panel' ? 20 : 1)) off.push([item, real, bones]);
            }}
            d.remove(); return {{ n, off }}; }}""")
        check(f'skeleton in a report shell {width}: its frame has the size the item gets there (within 1 px, the insight panel within one line)', moved['n'] == 15 and not moved['off'], moved)
        low = page.evaluate("""(() => { const v = document.querySelector("[data-kd-id='low']"); const b = v.querySelector('.kd-bars'); b.scrollTop = 1e4; const last = [...v.querySelectorAll('.kd-bars__row')].pop().getBoundingClientRect(); const f = v.getBoundingClientRect();
            return { scrolls: b.scrollHeight > b.clientHeight + 1, last: last.top >= f.top && last.bottom <= f.bottom + 1 }; })()""")
        check(f"blocks in a report shell {width}: {'a frame that is too low scrolls to the last row' if width == 1440 else 'stacked, the same block is as high as it needs'}", low == {'scrolls': width == 1440, 'last': True}, low)
        page.close()


def hostile(browser, base, report, only):
    """Host-page CSS must not change a kit item: first state of every equivalence case, kit side, plain vs hostile."""
    fail = report['failures']
    page = browser.new_page()
    page.goto(f'{base}{HARNESS}?case=stat-card/livability&state=base&side=kit', wait_until='networkidle')
    cases = page.evaluate(f"""async () => {{
        const {{ CASES }} = await import('{KIT}/qa/equivalence.mjs');
        return Object.entries(CASES).map(([id, c]) => ({{ id, item: c.item, size: c.size, state: c.states[0], settle: c.settle ?? 150, motion: c.motion ?? 'reduce' }}));
    }}""")
    page.close()
    for case in cases:
        if only and case['item'] not in only:
            continue
        name = slug(case['id'])
        paths = {}
        # Firefox now and then draws the same page with other shades (also twice without the stylesheet), so there a pair that differs
        # is taken again, twice at most: what the stylesheet changes differs in every pair.
        for again in range(3 if browser.browser_type.name == 'firefox' else 1):
            for side, q in (('plain', ''), ('hostile', '&hostile=1')):
                paths[side] = OUT / f'hostile-{name}-{side}.png'
                shot(browser, f"{base}{HARNESS}?case={case['id']}&state={case['state']}&side=kit{q}", case['size'], paths[side], motion=case['motion'], settle=case['settle'], dpr=1)
            pct, max_diff = compare(paths['plain'], paths['hostile'], OUT / f'hostile-{name}.png')
            if pct == 0 and max_diff == 0:
                break
            print(f"host {case['id']:34} pair {again + 1} differs: {pct:.2f} %, max {max_diff}")
        report['hostile_css'].append({'case': case['id'], 'diff_pct': pct, 'max_channel_diff': max_diff})
        print(f"host {case['id']:34} diff {pct:5.2f} %  max {max_diff}")
        if pct > 0 or max_diff > 0:
            fail.append(f'hostile host CSS changes {name}: {pct} % (max channel difference {max_diff})')




def copy_evidence():
    """report.json and a small set of the pictures of a full run."""
    from PIL import Image
    if EVIDENCE.exists():
        for old in EVIDENCE.glob('*.png'):
            old.unlink()
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    for name in EVIDENCE_IMAGES:
        im = Image.open(OUT / f'{name}.png').convert('RGB')
        if im.width > 1280:
            im = im.resize((1280, round(im.height * 1280 / im.width)), Image.LANCZOS)
        im.save(EVIDENCE / f'{name}.png', optimize=True)  # full colour: a small palette turns red into brown
    shutil.copy(OUT / 'report.json', EVIDENCE / 'report.json')
    print(f'evidence copied to {EVIDENCE.relative_to(ROOT).as_posix()}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--only', default='', help='comma-separated kit item ids')
    ap.add_argument('--steps', default='eq,gen,aa,act,host', help='which parts to run: eq (equivalence), gen (generality), aa (contrast of the option), act (interaction), host (hostile CSS)')
    ap.add_argument('--evidence', action='store_true', help='copy the evidence set to docs/evidence/kit-dashboard (full run only)')
    args = ap.parse_args()
    if args.evidence and (args.only or args.steps != ap.get_default('steps')):
        ap.error('--evidence needs the full run: leave out --only and --steps')
    only = {s for s in args.only.split(',') if s}
    steps = set(known_names(ap, '--steps', args.steps, ap.get_default('steps').split(',')))
    if not steps:
        ap.error('--steps: name at least one part')
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'compared_with': 'components/fidelity (ports in this repository)', 'threshold': 'max channel difference > 24 counts as a differing pixel',
              'self_check': [], 'contrast_aa': [], 'focus_aa': [], 'equivalence': [], 'generality': [], 'interaction': [], 'hostile_css': [], 'failures': []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            if only:
                page = browser.new_page()
                page.goto(f'{base}{KIT}/examples/items.html')
                items = page.evaluate(f"Promise.all([import('{KIT}/examples/demos.mjs'), import('{KIT}/qa/equivalence.mjs')]).then(([d, q]) => [...d.DEMOS, ...Object.values(q.CASES)].map((x) => x.item))")
                page.close()
                known_names(ap, '--only', args.only, sorted(set(items)))
            self_check(browser, report)
            if 'eq' in steps:
                equivalence(browser, base, report, only)
            if 'gen' in steps:
                generality(browser, base, report, only)
                if only != {'report-shell'}:
                    unbroken_words(browser, base, report, only)
            if 'aa' in steps:
                aa(browser, base, report, only)
            if 'act' in steps:
                interaction(browser, base, report, only)
            if 'host' in steps:
                hostile(browser, base, report, only)
            browser.close()
    finally:
        server.shutdown()

    (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(f"{len(report['failures'])} failure(s)")
    for f in report['failures']:
        print('  -', f)
    if args.evidence:
        copy_evidence()
    sys.exit(1 if report['failures'] else 0)


if __name__ == '__main__':
    main()
