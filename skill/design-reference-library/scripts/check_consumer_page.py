#!/usr/bin/env python3
"""Measure a page you built: overflow, keyboard, focus mark, requests, text alternatives, contrast, placeholders.

    python check_consumer_page.py http://localhost:8000/report.html
    python check_consumer_page.py app/report.html --root . --json page-check.json --screenshots shots
    python check_consumer_page.py --self-test

A file is served from --root (default: the current folder when the file is inside it, else the file's folder)
on 127.0.0.1 with a free port, because ES modules do not load from file://; a query may follow the file name
(app/page.html?state=empty). The page is opened in headless Chromium at each width of --widths (default 1440,
390 and 320 px) and once more with reduced motion.

Checks (each PASS, FAIL or NOT_RUN; the ids are what check_consumer_report.py compares a report with):
  load                the page answers and finishes loading
  viewport-meta       <meta name="viewport"> has width=device-width and does not block zoom
  overflow-<width>    no horizontal overflow of the page at that width; the elements that stick out are named
  keyboard-reach      Tab reaches every visible control; nothing that takes a click is left without keyboard access
  focus-order         no positive tabindex, Tab is never stuck on one control, focus never lands on something invisible
  focus-visible       every control looks different when it has keyboard focus (outline, shadow, border, background, colour)
  external-requests   no request leaves the page's origin (such requests are blocked and listed)
  console-errors      no console error, page error, failed request or answer of 400 and above
  text-alternatives   img has alt; figure-sized svg, canvas and role=img have a name; links, buttons and fields have a name
  contrast            HTML text against its background colour: 4.5:1, or 3:1 for large text
  placeholders        no lorem ipsum, undefined, NaN, [object Object], unfilled {{template}}, library fixture name,
                      or error message in the text (measure the page in its normal state)
  reduced-motion      with prefers-reduced-motion: reduce, no CSS or SVG animation is running after the page has loaded

What it does not measure: whether a name or alt text says the right thing; contrast of text inside SVG or
canvas, on pictures and gradients, or under opacity; click handlers added from JavaScript on elements without
a pointer cursor; motion drawn from JavaScript; content inside frames; anything that appears only after a
click; other browsers; screen readers. Loading, empty, error and long-text states are yours to produce.
A page that shows nothing wrong can still show nothing useful: read the "load" line and open the pictures
of --screenshots.

Exit code: 0 no FAIL; 1 at least one FAIL; 2 usage error; 3 the browser could not be started (every check
is NOT_RUN: write NOT_RUN in the report, not PASS).
Needs Python 3.9+ and Python Playwright with its Chromium (pip install playwright; python -m playwright
install chromium). Requests to other origins are blocked, so the check itself uses no network.
"""
from __future__ import annotations

import argparse
import json
import platform
import sys
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import quote, urlsplit

HEIGHTS = {1440: 900, 1280: 800, 1024: 768, 768: 1024, 390: 844, 320: 740}
DEFAULT_WIDTHS = '1440,390,320'
LOOPBACK = ('localhost', '127.0.0.1', '::1')
# Names that only occur in the fictional fixtures of design-reference-library: on your page they mean the example data is still shown.
FIXTURE_MARKERS = ['Harbourline', 'Larkhaven', 'Calvera', 'Veloria', 'Port Maren']
MIME = {'.html': 'text/html', '.htm': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
        '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png',
        '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon'}

# --------------------------------------------------------------------------- code that runs in the page
HELPERS_JS = r"""() => {
  const w = window.__ccp = { els: [], focused: [] };
  w.deep = (selector, root = document) => {
    const out = [...root.querySelectorAll(selector)];
    for (const host of root.querySelectorAll('*')) if (host.shadowRoot) out.push(...w.deep(selector, host.shadowRoot));
    return out;
  };
  w.describe = (el) => {
    if (!el || !el.tagName) return '(nothing)';
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => '.' + c).join('') : '';
    const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('alt') || el.getAttribute('title') || el.getAttribute('src') || '').replace(/\s+/g, ' ').trim().slice(0, 32);
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : cls) + (text ? ' "' + text + '"' : '');
  };
  w.shown = (el) => {
    if (!el.isConnected || el.getClientRects().length === 0) return false;
    const s = getComputedStyle(el);
    if (s.visibility !== 'visible') return false;
    return !el.closest('[inert]');
  };
  w.focusable = (el) => {
    if (el.disabled || el.tabIndex < 0) return false;
    if (el.tagName === 'INPUT' && el.type === 'hidden') return false;
    return el.matches('a[href], area[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable=""], [contenteditable="true"], audio[controls], video[controls]');
  };
  w.hiddenFromAT = (el) => !!el.closest('[aria-hidden="true"]') || ['presentation', 'none'].includes(el.getAttribute('role'));
  w.labelledBy = (el) => (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
    .map((id) => (el.getRootNode().getElementById ? el.getRootNode().getElementById(id) : document.getElementById(id)))
    .filter(Boolean).map((n) => n.textContent.trim()).join(' ').trim();
  w.textOf = (el) => {
    let text = '';
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) text += child.nodeValue;
        else if (child.nodeType === 1 && child.getAttribute('aria-hidden') !== 'true') {
          if (child.tagName === 'IMG') text += ' ' + (child.getAttribute('alt') || '');
          else if (child.tagName.toLowerCase() === 'svg') text += ' ' + (child.getAttribute('aria-label') || (child.querySelector(':scope > title') || {}).textContent || '');
          else if (child.getAttribute('aria-label')) text += ' ' + child.getAttribute('aria-label');
          else walk(child);
        }
      }
    };
    walk(el);
    return text.replace(/\s+/g, ' ').trim();
  };
  w.nameOf = (el) => {
    const direct = w.labelledBy(el) || (el.getAttribute('aria-label') || '').trim();
    if (direct) return direct;
    const tag = el.tagName.toLowerCase();
    if (tag === 'img' || (tag === 'input' && el.type === 'image')) return (el.getAttribute('alt') || el.getAttribute('title') || '').trim();
    if (tag === 'svg') return ((el.querySelector(':scope > title') || {}).textContent || '').trim();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') {
      if (['submit', 'button', 'reset'].includes(el.type)) return (el.value || el.getAttribute('title') || (el.type === 'button' ? '' : el.type)).trim();
      const labels = el.labels ? [...el.labels].map((l) => w.textOf(l)).join(' ').trim() : '';
      return labels || (el.getAttribute('title') || '').trim();
    }
    if (tag === 'canvas') return '';
    if (tag === 'iframe') return (el.getAttribute('title') || '').trim();
    return w.textOf(el) || (el.getAttribute('title') || '').trim();
  };
  const KEYS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'outlineOffset', 'boxShadow', 'borderTopColor', 'borderRightColor', 'borderBottomColor',
    'borderLeftColor', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderTopStyle', 'borderBottomStyle', 'backgroundColor',
    'backgroundImage', 'color', 'textDecorationLine', 'textDecorationColor', 'filter', 'opacity', 'transform', 'fontWeight', 'content'];
  w.snap = (el) => {
    const targets = [[el, null], [el, '::before'], [el, '::after']];
    if (el.parentElement) targets.push([el.parentElement, null], [el.parentElement, '::before'], [el.parentElement, '::after']);
    if (el.parentElement && el.parentElement.parentElement) targets.push([el.parentElement.parentElement, null]);
    return targets.map(([node, pseudo]) => { const s = getComputedStyle(node, pseudo); return KEYS.map((k) => s[k]); });
  };
  w.rgba = (value) => {
    const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(value || '');
    if (!m) return null;
    const a = m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
    return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), a];
  };
  return true;
}"""

PAGE_FACTS_JS = r"""() => {
  const meta = document.querySelector('meta[name="viewport" i]');
  const de = document.documentElement;
  const vw = de.clientWidth;
  const over = Math.max(de.scrollWidth, document.body ? document.body.scrollWidth : 0) - vw;
  const w = window.__ccp;
  let offenders = [];
  const clipped = [];
  if (document.body) {
    const inScroller = (el) => { for (let p = el.parentElement; p && p !== document.body && p !== de; p = p.parentElement) { if (getComputedStyle(p).overflowX !== 'visible') return true; } return false; };
    for (const el of document.body.querySelectorAll('*')) {
      if (!w.shown(el)) continue;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (over > 0 && (r.right > vw + 0.5 || r.left < -0.5) && s.position !== 'fixed' && !inScroller(el)) offenders.push({ el, right: Math.round(r.right), left: Math.round(r.left), width: Math.round(r.width) });
      if (['hidden', 'clip'].includes(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && s.textOverflow !== 'ellipsis' && el.clientWidth > 0) clipped.push(w.describe(el) + ' hides ' + (el.scrollWidth - el.clientWidth) + ' px');
    }
    const set = new Set(offenders.map((o) => o.el));
    offenders = offenders.filter((o) => ![...o.el.children].some((c) => set.has(c)));
    offenders.sort((a, b) => (b.right - vw) - (a.right - vw));
  }
  return {
    viewport: meta ? meta.getAttribute('content') || '' : null, width: vw, over,
    offenders: offenders.slice(0, 6).map((o) => w.describe(o.el) + ' (' + o.width + ' px wide, from ' + o.left + ' to ' + o.right + ')'),
    clipped: clipped.slice(0, 6), title: document.title, textLength: document.body ? document.body.innerText.trim().length : 0,
    says: document.body ? document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 220) : '',
  };
}"""

TAB_STEP_JS = r"""async () => {
  const w = window.__ccp;
  await new Promise((done) => setTimeout(done, 70));
  let el = document.activeElement;
  while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  let index = w.els.indexOf(el);
  const repeat = index !== -1;
  if (!repeat) { index = w.els.push(el) - 1; w.focused.push(w.snap(el)); }
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  const visible = r.width > 0 && r.height > 0 && s.visibility === 'visible' && parseFloat(s.opacity) > 0
    && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  return { index, repeat, what: w.describe(el), frame: el.tagName === 'IFRAME', visible };
}"""

TAB_END_JS = r"""async () => {
  const w = window.__ccp;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  await new Promise((done) => setTimeout(done, 450));
  const reached = new Set(w.els);
  const unmarked = [];
  w.els.forEach((el, i) => {
    if (el.tagName === 'IFRAME' || !el.isConnected) return;
    const now = w.snap(el);
    if (JSON.stringify(now) === JSON.stringify(w.focused[i])) unmarked.push(w.describe(el));
  });
  const radioKey = (el) => (el.tagName === 'INPUT' && el.type === 'radio' && el.name ? 'radio:' + el.name + ':' + (el.form ? [...document.forms].indexOf(el.form) : '') : null);
  const groups = new Set(w.els.map(radioKey).filter(Boolean));
  const candidates = w.deep('a[href], area[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable=""], [contenteditable="true"], audio[controls], video[controls]')
    .filter((el) => w.focusable(el) && w.shown(el) && !(el.tagName === 'SUMMARY' && el.parentElement && el.parentElement.querySelector(':scope > summary') !== el));
  const missed = candidates.filter((el) => !reached.has(el) && !(radioKey(el) && groups.has(radioKey(el)))).map(w.describe);
  const positive = w.deep('[tabindex]').filter((el) => el.tabIndex > 0 && w.shown(el)).map((el) => w.describe(el) + ' tabindex=' + el.tabIndex);
  // Things that take a click but cannot be focused.
  const noKeyboard = [];
  const near = (el) => el.closest('a[href], button, input, select, textarea, summary, label, [tabindex], [contenteditable=""], [contenteditable="true"]');
  const holds = (el) => el.querySelector('a[href], button, input, select, textarea, summary, [tabindex]');
  for (const el of w.deep('[onclick], [role=button], [role=link], [role=checkbox], [role=switch], [role=menuitem], [role=tab], [role=option], [role=radio], [role=slider], [role=combobox]')) {
    if (!w.shown(el) || el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
    if (el.hasAttribute('tabindex') || w.focusable(el)) continue;
    if (el.hasAttribute('onclick') && !el.getAttribute('role') && (near(el) || holds(el))) continue;
    noKeyboard.push(w.describe(el) + (el.getAttribute('role') ? ' role=' + el.getAttribute('role') : ' onclick'));
  }
  if (document.body) for (const el of document.body.querySelectorAll('*')) {
    if (getComputedStyle(el).cursor !== 'pointer' || (el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer')) continue;
    if (!w.shown(el) || near(el) || holds(el) || el.hasAttribute('onclick') || el.getAttribute('role')) continue;
    noKeyboard.push(w.describe(el) + ' cursor: pointer');
  }
  return { reached: w.els.length, candidates: candidates.length, missed, unmarked, positive, noKeyboard };
}"""

CONTENT_JS = r"""(options) => {
  const w = window.__ccp;
  // ---- text alternatives
  const missing = [];
  const figures = [];
  for (const img of w.deep('img')) {
    if (!w.shown(img) || w.hiddenFromAT(img)) continue;
    if (!img.hasAttribute('alt')) missing.push(w.describe(img) + ': img without alt');
    else if (/\.(png|jpe?g|gif|webp|svg)$/i.test(img.getAttribute('alt').trim())) missing.push(w.describe(img) + ': alt is a file name');
    else if (img.getAttribute('alt').trim()) figures.push('img "' + img.getAttribute('alt').trim().slice(0, 60) + '"');
  }
  for (const svg of w.deep('svg')) {
    if (svg.parentElement && svg.parentElement.closest('svg')) continue;
    if (!w.shown(svg) || w.hiddenFromAT(svg)) continue;
    const name = w.nameOf(svg);
    const r = svg.getBoundingClientRect();
    const owner = svg.parentElement && svg.parentElement.closest('a[href], button, [role=button], [role=link], [role=img], label, summary');
    if (name) { if (r.width >= 48 && r.height >= 24) figures.push('svg "' + name.slice(0, 60) + '"'); continue; }
    if (owner) continue;
    if (svg.getAttribute('role') === 'img' || (r.width >= 48 && r.height >= 24)) missing.push(w.describe(svg) + ' (' + Math.round(r.width) + ' x ' + Math.round(r.height) + '): svg without aria-label, aria-labelledby or <title> (or aria-hidden="true" when it is decoration)');
  }
  for (const canvas of w.deep('canvas')) {
    if (!w.shown(canvas) || w.hiddenFromAT(canvas)) continue;
    const name = w.labelledBy(canvas) || (canvas.getAttribute('aria-label') || '').trim() || canvas.textContent.trim();
    if (name) figures.push('canvas "' + name.slice(0, 60) + '"'); else missing.push(w.describe(canvas) + ': canvas without aria-label or fallback text');
  }
  for (const el of w.deep('[role=img]')) {
    if (['svg', 'img', 'canvas'].includes(el.tagName.toLowerCase()) || !w.shown(el) || el.closest('[aria-hidden="true"]')) continue;
    const name = w.labelledBy(el) || (el.getAttribute('aria-label') || '').trim();
    if (name) figures.push('role=img "' + name.slice(0, 60) + '"'); else missing.push(w.describe(el) + ': role=img without aria-label');
  }
  for (const frame of w.deep('iframe')) if (w.shown(frame) && !w.hiddenFromAT(frame) && !w.nameOf(frame)) missing.push(w.describe(frame) + ': iframe without title');
  for (const el of w.deep('a[href], button, input, select, textarea, [role=button], [role=link], [role=checkbox], [role=switch], [role=tab], [role=slider], [role=combobox]')) {
    if (!w.shown(el) || el.closest('[aria-hidden="true"]') || (el.tagName === 'INPUT' && el.type === 'hidden')) continue;
    if (!w.nameOf(el)) missing.push(w.describe(el) + ': ' + (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) ? 'field without a label' : 'control without a name'));
  }
  // ---- contrast of HTML text and placeholder text, one walk over the text nodes
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const dark = /dark/.test(getComputedStyle(document.documentElement).colorScheme || '') && matchMedia('(prefers-color-scheme: dark)').matches;
  const low = new Map();
  const skipped = { svg: 0, picture: 0, opacity: 0, colour: 0 };
  let measured = 0;
  const texts = [];
  const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue.replace(/\s+/g, ' ').trim();
    const el = node.parentElement;
    if (!value || !el || el.closest('script, style, noscript, template, option, [aria-hidden="true"]') || !w.shown(el)) continue;
    const box = el.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1) continue;
    texts.push({ value, el });
    if (el.closest('svg')) { skipped.svg += 1; continue; }
    const style = getComputedStyle(el);
    const fg = w.rgba(style.color);
    if (!fg) { skipped.colour += 1; continue; }
    let reason = dark ? 'colour' : null;
    const layers = [];
    for (let p = el; p && !reason; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (parseFloat(s.opacity) < 1) reason = 'opacity';
      else if (s.backgroundImage !== 'none') reason = 'picture';
      else {
        const bg = w.rgba(s.backgroundColor);
        if (!bg) reason = 'colour';
        else if (bg[3] > 0) { layers.push(bg); if (bg[3] === 1) break; }
      }
    }
    if (reason) { skipped[reason] += 1; continue; }
    let back = [255, 255, 255];
    for (const layer of layers.reverse()) back = over(layer, back);
    const front = over(fg, back);
    const l1 = lum(front), l2 = lum(back);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && parseInt(style.fontWeight, 10) >= 700);
    measured += 1;
    if (ratio < (large ? 3 : 4.5) - 0.005) {
      const key = w.describe(el).split(' "')[0] + '|' + style.color + '|' + back.map(Math.round).join(',');
      if (!low.has(key)) low.set(key, { ratio, text: ratio.toFixed(2) + ':1 (needs ' + (large ? '3' : '4.5') + ') ' + style.color + ' on rgb(' + back.map(Math.round).join(', ') + '): ' + w.describe(el) });
    }
  }
  // ---- placeholders
  const found = [];
  const add = (what, where) => { if (found.length < 40 && !found.some((f) => f.startsWith(what + ' '))) found.push(what + ' in ' + where); };
  const allowed = (value) => options.allowText.some((phrase) => value.toLowerCase().includes(phrase.toLowerCase()));
  const patterns = [
    [/lorem ipsum|dolor sit amet/i, 'lorem ipsum'], [/\[object Object\]/, '[object Object]'], [/\bundefined\b/, 'undefined'], [/\bNaN\b/, 'NaN'],
    [/\{\{[^{}]*\}\}/, 'unfilled {{template}}'], [/\$\{[^{}]*\}/, 'unfilled ${template}'], [/\b(TODO|TBD|FIXME)\b/, 'TODO/TBD'],
    [/\bplaceholder\b/i, 'the word placeholder'], [/\b(John|Jane) Doe\b/, 'John/Jane Doe'], [/\bexample\.(com|org|net)\b/i, 'example.com'],
    // The page was measured while it shows a failure instead of its content.
    [/\b(Type|Reference|Syntax|Range)Error\b|\bmust be an? (object|array|string|number|finite number|boolean|function)\b|\bis not (a function|defined|iterable)\b|\bUnexpected token\b|\b(cannot|could not|can't) be (shown|loaded|displayed)\b|\bfailed to (load|fetch)\b|\bsomething went wrong\b/i, 'error message'],
  ];
  for (const { value, el } of texts) {
    if (allowed(value)) continue;
    if (value === 'null') add('null', w.describe(el));
    for (const [pattern, label] of patterns) if (pattern.test(value)) add(label, w.describe(el));
    if (!options.allowFixtureData) for (const marker of options.fixtureMarkers) if (value.includes(marker)) add('library fixture name "' + marker + '"', w.describe(el));
  }
  for (const img of w.deep('img')) if (/placeholder|placehold\.|picsum|dummyimage/i.test(img.getAttribute('src') || '')) add('placeholder picture', w.describe(img));
  return {
    missing, figures: figures.slice(0, 12), figureCount: figures.length,
    contrast: { measured, low: [...low.values()].sort((a, b) => a.ratio - b.ratio).map((l) => l.text), skipped },
    placeholders: found, textRuns: texts.length,
  };
}"""

MOTION_JS = r"""() => {
  const w = window.__ccp;
  const running = [];
  for (const a of document.getAnimations()) {
    if (a.playState !== 'running') continue;
    const target = a.effect && a.effect.target;
    running.push((a.animationName || a.transitionProperty || 'animation') + ' on ' + w.describe(target));
  }
  for (const a of document.querySelectorAll('animate, animateTransform, animateMotion')) {
    try {
      const now = a.ownerSVGElement.getCurrentTime();
      const start = a.getStartTime();
      let duration = Infinity;
      try { duration = a.getSimpleDuration(); } catch (error) { duration = Infinity; }
      const endless = a.getAttribute('repeatCount') === 'indefinite' || a.getAttribute('repeatDur') === 'indefinite';
      const total = endless ? Infinity : duration * (parseFloat(a.getAttribute('repeatCount')) || 1);
      if (now >= start && now < start + total) running.push('SVG ' + a.tagName + ' on ' + w.describe(a.parentElement));
    } catch (error) { /* an animation that never starts has no start time */ }
  }
  return { running: [...new Set(running)], smooth: getComputedStyle(document.documentElement).scrollBehavior === 'smooth' };
}"""


# --------------------------------------------------------------------------- serving and targets
class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, **MIME}

    def log_message(self, *args):
        pass


class UsageError(Exception):
    pass


def serve(directory: Path):
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(directory)))
    Thread(target=server.serve_forever, daemon=True).start()
    return server, f'http://127.0.0.1:{server.server_port}'


def resolve_target(target: str, root: str | None, allow_remote: bool, servers: list) -> tuple[str, str]:
    """(url to open, origin prefix that counts as the page's own)."""
    parts = urlsplit(target)
    if parts.scheme in ('http', 'https') and parts.netloc:
        host = (parts.hostname or '').lower()
        if not (host in LOOPBACK or host.endswith('.localhost')) and not allow_remote:
            raise UsageError(f'{target}: not a local address. Serve the page on localhost, or pass --allow-remote to open a page on another host.')
        return target, f'{parts.scheme}://{parts.netloc}'
    if parts.scheme == 'file':
        raise UsageError(f'{target}: give the file path, not a file:// address (ES modules do not load from file://; the file is served locally)')
    name, mark, query = target.partition('?')  # app/page.html?state=empty opens the file with that query
    path = Path(name).expanduser()
    if path.is_dir():
        path = path / 'index.html'
    if not path.is_file():
        raise UsageError(f'{target}: no such file, and not an http(s) address')
    path = path.resolve()
    base = Path(root).resolve() if root else (Path.cwd().resolve() if _inside(path, Path.cwd().resolve()) else path.parent)
    if not base.is_dir() or not _inside(path, base):
        raise UsageError(f'{target}: the file is not inside --root {base}')
    for known_base, server, origin in servers:
        if known_base == base:
            break
    else:
        server, origin = serve(base)
        servers.append((base, server, origin))
    return f'{origin}/{quote(path.relative_to(base).as_posix())}{mark}{query}', origin


def _inside(child: Path, parent: Path) -> bool:
    try:
        child.relative_to(parent)
        return True
    except ValueError:
        return False


# --------------------------------------------------------------------------- the checks
def open_page(browser, url: str, origin: str, allowed: list[str], width: int, wait_for: str | None, wait_ms: int, log: dict, **context_options):
    context = browser.new_context(viewport={'width': width, 'height': HEIGHTS.get(width, 800)}, **context_options)
    local = tuple([origin + '/', origin + '?', 'data:', 'blob:', 'about:'] + [a.rstrip('/') + '/' for a in allowed])
    blocked: set[str] = set()

    def on_route(route):
        request_url = route.request.url
        if request_url == origin or request_url.startswith(local):
            route.continue_()
        else:
            blocked.add(request_url)
            if request_url[:300] not in log['external']:
                log['external'].append(request_url[:300])
            route.abort()
    context.route('**/*', on_route)
    page = context.new_page()

    def on_console(message):
        if message.type != 'error':
            return
        where = (message.location or {}).get('url') or ''
        if where in blocked or where.endswith('/favicon.ico') or any(b in message.text for b in blocked):
            return
        if message.text.startswith('Failed to load resource'):
            return  # the request itself is reported by the response and requestfailed handlers
        text = f'console: {message.text[:240]}' + (f' ({where.replace(origin, "")[:120]})' if where and where != url else '')
        if text not in log['errors']:
            log['errors'].append(text)

    def on_response(response):
        if response.status >= 400 and not response.url.endswith('/favicon.ico') and response.url not in blocked:
            text = f'HTTP {response.status} {response.url.replace(origin, "")[:200]}'
            if text not in log['errors']:
                log['errors'].append(text)

    def on_failed(request):
        if request.url in blocked or request.url.endswith('/favicon.ico'):
            return
        text = f'request failed: {request.url.replace(origin, "")[:200]}'
        if text not in log['errors']:
            log['errors'].append(text)
    page.on('console', on_console)
    page.on('pageerror', lambda error: log['errors'].append(f'page error: {str(error)[:240]}') if f'page error: {str(error)[:240]}' not in log['errors'] else None)
    page.on('response', on_response)
    page.on('requestfailed', on_failed)
    response = page.goto(url, wait_until='load', timeout=30000)
    if response is not None and response.status >= 400:
        raise RuntimeError(f'the page answered HTTP {response.status}')
    try:
        page.wait_for_load_state('networkidle', timeout=5000)
    except Exception:  # noqa: BLE001 - a page that keeps a connection open is still checked
        pass
    if wait_for:
        page.wait_for_selector(wait_for, state='attached', timeout=15000)
    page.wait_for_timeout(wait_ms)
    page.evaluate(HELPERS_JS)
    return context, page


def walk_tab(page, max_tabs: int) -> dict:
    order, off_screen, stuck = [], [], None
    bodies = 0
    complete = False
    last = None
    same = 0
    for _ in range(max_tabs):
        page.keyboard.press('Tab')
        state = page.evaluate(TAB_STEP_JS)
        if state is None:
            bodies += 1
            last = None
            if bodies >= 2 or order:
                complete = True
                break
            continue
        if state['frame']:
            same = same + 1 if last == state['index'] else 0
            last = state['index']
            if not state['repeat']:
                order.append(state['what'] + ' (frame: its content is not checked)')
            if same > 30:
                complete = True
                break
            continue
        if state['repeat']:
            if last == state['index']:
                stuck = state['what']
            complete = True
            break
        order.append(state['what'])
        if not state['visible']:
            off_screen.append(state['what'])
        last = state['index']
    end = page.evaluate(TAB_END_JS)
    return {**end, 'order': order, 'off_screen': off_screen, 'stuck': stuck, 'complete': complete}


def some(items: list[str], limit: int = 4) -> str:
    return '; '.join(items[:limit]) + (f'; and {len(items) - limit} more' if len(items) > limit else '')


def check_target(browser, target: str, url: str, origin: str, args) -> list[dict]:
    widths = args.widths
    log = {'external': [], 'errors': []}
    checks: list[dict] = []

    def add(check_id: str, result: str, detail: str, items: list[str] | None = None):
        checks.append({'id': check_id, 'result': result, 'detail': detail, **({'items': items} if items else {})})

    facts_by_width: dict[int, dict] = {}
    tab_by_width: dict[int, dict] = {}
    content_by_width: dict[int, dict] = {}
    load_error = None
    for width in widths:
        try:
            context, page = open_page(browser, url, origin, args.allow_origin, width, args.wait_for, args.wait_ms, log)
        except Exception as error:  # noqa: BLE001 - a page that does not open is a finding
            load_error = f'{width} px: {type(error).__name__}: {str(error).splitlines()[0][:200]}'
            break
        try:
            facts_by_width[width] = page.evaluate(PAGE_FACTS_JS)
            content_by_width[width] = page.evaluate(CONTENT_JS, {'allowText': args.allow_text, 'allowFixtureData': args.allow_fixture_data, 'fixtureMarkers': FIXTURE_MARKERS})
            if args.screenshots:
                Path(args.screenshots).mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(Path(args.screenshots) / f'{args.shot_name}-{width}.png'), full_page=True)
            tab_by_width[width] = walk_tab(page, args.max_tabs)
        finally:
            context.close()
    motion = None
    if not load_error:
        try:
            context, page = open_page(browser, url, origin, args.allow_origin, 390 if 390 in widths else widths[-1], args.wait_for, max(args.wait_ms, 1200), log, reduced_motion='reduce')
            try:
                motion = page.evaluate(MOTION_JS)
            finally:
                context.close()
        except Exception as error:  # noqa: BLE001
            load_error = f'reduced motion: {type(error).__name__}: {str(error).splitlines()[0][:200]}'

    ids = (['viewport-meta'] + [f'overflow-{w}' for w in widths]
           + ['keyboard-reach', 'focus-order', 'focus-visible', 'external-requests', 'console-errors', 'text-alternatives', 'contrast', 'placeholders', 'reduced-motion'])
    if load_error:
        add('load', 'FAIL', load_error)
        for check_id in ids:
            add(check_id, 'NOT_RUN', 'the page did not load')
        return checks
    first = facts_by_width[widths[0]]
    add('load', 'PASS' if first['textLength'] > 0 or any(c['figureCount'] for c in content_by_width.values()) else 'FAIL',
        f'title "{first["title"][:60]}", {first["textLength"]} characters of text; it begins: "{first["says"]}"' if first['textLength']
        else 'the page shows no text and no figure: nothing was drawn')

    viewport = first['viewport']
    if viewport is None:
        add('viewport-meta', 'FAIL', 'no <meta name="viewport">: a phone draws the page 980 px wide and shrinks it')
    else:
        compact = viewport.replace(' ', '').lower()
        zoom_blocked = 'user-scalable=no' in compact or 'user-scalable=0' in compact or 'maximum-scale=1' in compact.replace('maximum-scale=1.0', 'maximum-scale=1')
        if 'width=device-width' not in compact:
            add('viewport-meta', 'FAIL', f'content="{viewport}" has no width=device-width')
        elif zoom_blocked:
            add('viewport-meta', 'FAIL', f'content="{viewport}" stops the reader from zooming')
        else:
            add('viewport-meta', 'PASS', f'content="{viewport}"')

    for width in widths:
        facts = facts_by_width[width]
        note = f'; {len(facts["clipped"])} box(es) hide content sideways, look at them: {some(facts["clipped"], 3)}' if facts['clipped'] else ''
        if facts['over'] > 0:
            add(f'overflow-{width}', 'FAIL', f'the page is {facts["over"]} px wider than {facts["width"]} px: {some(facts["offenders"], 3) or "no single element found"}' + note,
                facts['offenders'] + facts['clipped'])
        else:
            add(f'overflow-{width}', 'PASS', f'no horizontal overflow at {facts["width"]} px' + note, facts['clipped'])

    missed, no_keyboard, positive, stuck, off_screen, unmarked, orders = [], [], [], [], [], [], {}
    reached_total, incomplete = 0, []
    for width, tab in tab_by_width.items():
        tag = f'{width} px: '
        missed += [tag + m for m in tab['missed']] if tab['complete'] else []
        no_keyboard += [tag + m for m in tab['noKeyboard']]
        positive += [tag + m for m in tab['positive']]
        stuck += [tag + tab['stuck']] if tab['stuck'] else []
        off_screen += [tag + m for m in tab['off_screen']]
        unmarked += [tag + m for m in tab['unmarked']]
        orders[width] = tab['order']
        reached_total += tab['reached']
        if not tab['complete']:
            incomplete.append(f'{width} px: stopped after {args.max_tabs} presses of Tab, {len(tab["missed"])} control(s) not reached yet (raise --max-tabs)')
    order_text = '; '.join(f'{width} px: ' + ' > '.join(order[:12]) + (' ...' if len(order) > 12 else '') for width, order in orders.items() if order)
    order_items = [f'{width} px, Tab order: ' + ' > '.join(order) for width, order in orders.items()]
    if missed or no_keyboard:
        add('keyboard-reach', 'FAIL', (f'Tab does not reach: {some(missed)}. ' if missed else '') + (f'Takes a click but has no keyboard access: {some(no_keyboard)}' if no_keyboard else ''),
            missed + no_keyboard)
    elif incomplete:
        add('keyboard-reach', 'NOT_RUN', some(incomplete))
    else:
        counts = ', '.join(str(tab['reached']) + f' at {width} px' for width, tab in tab_by_width.items())
        add('keyboard-reach', 'PASS', f'Tab reached every visible control ({counts})' + ('' if reached_total else ': the page has no control'), order_items)
    order_problems = ([f'positive tabindex: {some(positive)}'] if positive else []) + ([f'Tab does not leave {some(stuck)}'] if stuck else []) \
        + ([f'focus lands on something that is not visible: {some(off_screen)}'] if off_screen else [])
    if order_problems:
        add('focus-order', 'FAIL', '. '.join(order_problems), positive + stuck + off_screen + order_items)
    else:
        add('focus-order', 'PASS', ('read the order and judge it: ' + order_text) if order_text else 'the page has no control', order_items)
    if unmarked:
        add('focus-visible', 'FAIL', f'{len(unmarked)} control(s) look the same with and without keyboard focus: {some(unmarked)}', unmarked)
    elif reached_total == 0:
        add('focus-visible', 'PASS', 'the page has no control that takes focus')
    else:
        add('focus-visible', 'PASS', 'every control that Tab reached changes its look when focused; whether the mark is strong enough is yours to judge')

    if log['external']:
        add('external-requests', 'FAIL', f'{len(log["external"])} request(s) to another origin (blocked): {some(log["external"], 3)}', log['external'])
    else:
        add('external-requests', 'PASS', f'every request stayed on {origin}' + (f' or {", ".join(args.allow_origin)}' if args.allow_origin else ''))
    if log['errors']:
        add('console-errors', 'FAIL', f'{len(log["errors"])}: {some(log["errors"], 3)}', log['errors'])
    else:
        add('console-errors', 'PASS', f'no console error, page error or failed request in {len(widths) + 1} loads')

    def union(key):
        seen: dict[str, None] = {}
        for width, content in content_by_width.items():
            for entry in key(content):
                seen.setdefault(entry, None)
        return list(seen)
    missing = union(lambda c: c['missing'])
    figures = union(lambda c: c['figures'])
    if missing:
        add('text-alternatives', 'FAIL', f'{len(missing)}: {some(missing)}', missing)
    else:
        add('text-alternatives', 'PASS', (f'{len(figures)} named figure(s); read the names, they must state what is shown: {some(figures, 5)}' if figures
                                          else 'no picture, chart or unnamed control found; a chart drawn with CSS or as a background is not seen by this check'), figures)
    low = union(lambda c: c['contrast']['low'])
    measured = max(c['contrast']['measured'] for c in content_by_width.values())
    skipped = max(content_by_width.values(), key=lambda c: sum(c['contrast']['skipped'].values()))['contrast']['skipped']
    skipped_text = ', '.join(f'{count} {name}' for name, count in (('inside SVG', skipped['svg']), ('on a picture or gradient', skipped['picture']),
                                                                   ('under opacity', skipped['opacity']), ('in a colour format not read', skipped['colour'])) if count)
    not_measured = f'; not measured: {skipped_text}' if skipped_text else ''
    if low:
        add('contrast', 'FAIL', f'{len(low)} text colour(s) below the limit: {some(low, 3)}' + not_measured, low)
    elif measured == 0:
        add('contrast', 'NOT_RUN', 'no HTML text on a plain background colour to measure' + not_measured)
    else:
        add('contrast', 'PASS', f'{measured} runs of HTML text meet 4.5:1 (3:1 large)' + not_measured)
    found = union(lambda c: c['placeholders'])
    if found:
        add('placeholders', 'FAIL', f'{some(found)}', found)
    else:
        add('placeholders', 'PASS', 'no placeholder marker, library fixture name or error message in the text; this does not prove that the numbers are the real ones')
    smooth = '; note: scroll-behavior is smooth under reduced motion' if motion['smooth'] else ''
    if motion['running']:
        add('reduced-motion', 'FAIL', f'still running with prefers-reduced-motion: reduce: {some(motion["running"])}' + smooth, motion['running'])
    else:
        add('reduced-motion', 'PASS', 'no CSS or SVG animation is running with prefers-reduced-motion: reduce; motion drawn from JavaScript is not seen' + smooth)
    return checks


# --------------------------------------------------------------------------- self-test pages
GOOD_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Self-test: a page that should pass</title>
<link rel="icon" href="data:,">
<style>
  body { margin: 0; padding: 16px; font: 16px/1.5 system-ui, sans-serif; color: #1a1a1a; background: #fff; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }
  .card { border: 1px solid #767676; border-radius: 8px; padding: 12px; min-width: 0; overflow-wrap: anywhere; }
  .muted { color: #595959; }
  button, a, input { font: inherit; }
  button:focus-visible, a:focus-visible, input:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }
  .bar { fill: #1d4ed8; }
  .pulse { animation: pulse 1.2s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: 0.6; } }
  @media (prefers-reduced-motion: reduce) { .pulse { animation: none; } }
  svg { max-width: 100%; height: auto; }
</style>
</head>
<body>
<h1>Crossings this week</h1>
<p class="muted">Tidewater route, week 14. Figures are invented for this self-test.</p>
<div class="grid">
  <div class="card"><strong>1,284</strong><br>crossings</div>
  <div class="card"><strong>96.2 %</strong><br>on time</div>
  <div class="card"><strong class="pulse">Live</strong><br>updated a minute ago</div>
</div>
<svg role="img" aria-labelledby="chart-title" viewBox="0 0 300 120" width="300" height="120">
  <title id="chart-title">Crossings per day: lowest on Monday (150), highest on Friday (230)</title>
  <rect class="bar" x="10" y="60" width="40" height="50"></rect><rect class="bar" x="70" y="40" width="40" height="70"></rect>
  <rect class="bar" x="130" y="50" width="40" height="60"></rect><rect class="bar" x="190" y="45" width="40" height="65"></rect>
  <rect class="bar" x="250" y="30" width="40" height="80"></rect>
</svg>
<p><img alt="Route map: the Tidewater route joins three quays" width="120" height="40" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='40'%3E%3Crect width='120' height='40' fill='%23e5e7eb'/%3E%3C/svg%3E"></p>
<p><label for="day">Day <input id="day" type="text" value="Friday"></label>
<button type="button">Show table</button>
<button type="button" aria-label="Close"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" fill="none"/></svg></button>
<a href="#top">Back to top</a></p>
</body>
</html>
"""

# Every check has one planted fault in this page.
BAD_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Self-test: a page with one planted fault per check</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="https://cdn.example.invalid/font.css">
<style>
  body { margin: 0; padding: 16px; font: 16px/1.5 system-ui, sans-serif; color: #1a1a1a; background: #fff; }
  .wide { width: 1800px; background: #e5e7eb; }
  .faint { color: #bbbbbb; }
  button:focus, a:focus { outline: none; }
  .tile { cursor: pointer; border: 1px solid #767676; padding: 8px; width: 120px; }
  .spin { display: inline-block; animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
</head>
<body>
<h1>Lorem ipsum dolor sit amet</h1>
<p class="faint">Total: undefined, share NaN %, city Larkhaven</p>
<p>The chart cannot be shown: input.series must be an array</p>
<div class="wide">A fixed width of 1800 px</div>
<svg viewBox="0 0 300 120" width="300" height="120"><rect x="10" y="60" width="40" height="50"></rect></svg>
<canvas width="200" height="80"></canvas>
<p><img width="120" height="40" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='40'%3E%3C/svg%3E">
<input type="text" value="no label">
<button type="button"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 3l10 10"/></svg></button>
<button type="button">No focus mark</button>
<a href="#x" tabindex="3">Jumps the queue</a></p>
<div class="tile" id="tile">Opens details on click</div>
<span role="button">Not a real button</span>
<span class="spin">*</span>
<script>
  document.getElementById('tile').addEventListener('click', () => {});
  console.error('planted console error');
</script>
<script src="./missing-script.js"></script>
</body>
</html>
"""

# Tab is caught by the first button, so the second is never reached.
TRAP_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Self-test: Tab is caught</title>
<link rel="icon" href="data:,">
</head>
<body>
<h1>Tab is caught by the first button</h1>
<button type="button" id="first">First</button>
<button type="button" id="second">Second</button>
<script>
  document.getElementById('first').addEventListener('keydown', (event) => { if (event.key === 'Tab') event.preventDefault(); });
</script>
</body>
</html>
"""
# What the planted faults must be reported as (a part of one reported line).
BAD_EXPECTED = {
    'keyboard-reach': ['cursor: pointer', 'role=button'],
    'focus-order': ['tabindex=3'],
    'focus-visible': ['No focus mark'],
    'external-requests': ['cdn.example.invalid'],
    'console-errors': ['planted console error', 'HTTP 404 /missing-script.js'],
    'text-alternatives': ['img without alt', 'svg without', 'canvas without', 'field without a label', 'control without a name'],
    'contrast': ['1.92:1'],
    'placeholders': ['lorem ipsum', 'undefined', 'NaN', 'library fixture name "Larkhaven"', 'error message'],
    'reduced-motion': ['spin on'],
}
TRAP_EXPECTED = {'focus-order': ['Tab does not leave'], 'keyboard-reach': ['Tab does not reach', 'button#second']}


def self_test(args, sync_playwright) -> int:
    with tempfile.TemporaryDirectory(prefix='ccp-selftest-') as folder:
        root = Path(folder)
        (root / 'good.html').write_text(GOOD_PAGE, encoding='utf-8', newline='\n')
        (root / 'bad.html').write_text(BAD_PAGE, encoding='utf-8', newline='\n')
        (root / 'trap.html').write_text(TRAP_PAGE, encoding='utf-8', newline='\n')
        server, origin = serve(root)
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                version = browser.version
                good = check_target(browser, 'good.html', f'{origin}/good.html', origin, args)
                bad = check_target(browser, 'bad.html', f'{origin}/bad.html', origin, args)
                trap = check_target(browser, 'trap.html', f'{origin}/trap.html', origin, args)
                browser.close()
        finally:
            server.shutdown()
    problems = []
    for check in good:
        print(f'good page  {check["result"]:8} {check["id"]}: {check["detail"][:150]}')
        if check['result'] != 'PASS':
            problems.append(f'good page: {check["id"]} is {check["result"]}, expected PASS')
    for check in bad:
        print(f'bad page   {check["result"]:8} {check["id"]}: {check["detail"][:150]}')
        if check['id'] != 'load' and check['result'] != 'FAIL':
            problems.append(f'bad page: the planted fault of {check["id"]} was not found ({check["result"]})')
    for name, checks, expected in (('bad page', bad, BAD_EXPECTED), ('trap page', trap, TRAP_EXPECTED)):
        by_id = {c['id']: c for c in checks}
        for check_id, parts in expected.items():
            said = by_id[check_id]['detail'] + ' | ' + ' | '.join(by_id[check_id].get('items', []))
            if name == 'trap page':
                print(f'trap page  {by_id[check_id]["result"]:8} {check_id}: {by_id[check_id]["detail"][:150]}')
            for part in parts:
                if by_id[check_id]['result'] != 'FAIL' or part not in said:
                    problems.append(f'{name}: {check_id} does not report "{part}"')
    for problem in problems:
        print(f'PROBLEM: {problem}')
    measured = len([c for c in bad if c['id'] != 'load'])
    planted = sum(len(parts) for parts in BAD_EXPECTED.values()) + sum(len(parts) for parts in TRAP_EXPECTED.values())
    if problems:
        print(f'SELF-TEST FAIL: {len(problems)} problem(s) (Chromium {version})')
        return 1
    print(f'SELF-TEST PASS: good page {len(good)} of {len(good)} checks PASS; bad page {measured} of {measured} checks FAIL, {planted} of {planted} planted faults named (Chromium {version}, {platform.system()})')
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description='Measure a page built from design-reference-library (see the module docstring).')
    parser.add_argument('targets', nargs='*', metavar='url-or-file', help='http(s) address on localhost, or an HTML file or folder')
    parser.add_argument('--root', help='folder to serve for file targets (default: the current folder when the file is inside it)')
    parser.add_argument('--widths', default=DEFAULT_WIDTHS, help=f'viewport widths in px, comma separated (default {DEFAULT_WIDTHS})')
    parser.add_argument('--wait-for', metavar='SELECTOR', help='wait until this CSS selector is in the page before measuring')
    parser.add_argument('--wait-ms', type=int, default=400, help='pause after loading before measuring (default 400)')
    parser.add_argument('--max-tabs', type=int, default=120, help='most presses of Tab per width (default 120)')
    parser.add_argument('--allow-origin', action='append', default=[], metavar='ORIGIN', help='another origin the page may call, e.g. http://localhost:3000 (repeatable)')
    parser.add_argument('--allow-remote', action='store_true', help='open a page that is not on localhost')
    parser.add_argument('--allow-text', action='append', default=[], metavar='PHRASE', help='text that is not a placeholder on this page (repeatable)')
    parser.add_argument('--allow-fixture-data', action='store_true', help='the page is a demo that shows the library fixtures on purpose')
    parser.add_argument('--json', metavar='FILE', help='write the results as JSON (input of check_consumer_report.py --page-results)')
    parser.add_argument('--screenshots', metavar='DIR', help='save a full-page picture per width')
    parser.add_argument('--self-test', action='store_true', help='check this script against a good page and a page with planted faults')
    args = parser.parse_args(argv)
    try:
        args.widths = [int(w) for w in str(args.widths).split(',') if w.strip()]
        if not args.widths or any(w < 200 or w > 4000 for w in args.widths):
            raise ValueError
    except ValueError:
        parser.error('--widths takes numbers between 200 and 4000, for example 1440,390,320')
    if not args.self_test and not args.targets:
        parser.error('give a page (http://localhost:... or a file), or --self-test')
    args.shot_name = 'page'
    servers: list = []
    resolved = []
    try:
        for target in ([] if args.self_test else args.targets):
            resolved.append((target, *resolve_target(target, args.root, args.allow_remote, servers)))
    except UsageError as error:
        for _, server, _ in servers:
            server.shutdown()
        print(f'ERROR: {error}', file=sys.stderr)
        return 2

    def not_run(reason: str) -> int:
        print(f'NOT_RUN: {reason}')
        print('Nothing was measured. In the report these points are NOT_RUN, not PASS.')
        if args.json:
            Path(args.json).write_text(json.dumps({'tool': 'check_consumer_page', 'version': 1, 'browser': None, 'not_run': reason, 'targets': [
                {'target': t, 'url': u, 'checks': [{'id': 'load', 'result': 'NOT_RUN', 'detail': reason}]} for t, u, _ in resolved]}, indent=2) + '\n', encoding='utf-8', newline='\n')
        return 3
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return not_run('Python Playwright is not installed (pip install playwright; python -m playwright install chromium)')
    try:
        if args.self_test:
            return self_test(args, sync_playwright)
        report = {'tool': 'check_consumer_page', 'version': 1, 'browser': None, 'system': f'{platform.system()} {platform.release()}', 'widths': args.widths, 'targets': []}
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version}'
            for number, (target, url, origin) in enumerate(resolved, 1):
                args.shot_name = f'page{number}' if len(resolved) > 1 else 'page'
                checks = check_target(browser, target, url, origin, args)
                report['targets'].append({'target': target, 'url': url, 'checks': checks})
            browser.close()
    except Exception as error:  # noqa: BLE001 - a browser that cannot start is NOT_RUN, never a pass
        if type(error).__name__ in ('Error', 'TargetClosedError') or 'Executable doesn' in str(error):
            return not_run(f'Chromium could not be started ({str(error).splitlines()[0][:200]})')
        raise
    finally:
        for _, server, _ in servers:
            server.shutdown()
    failed = 0
    for entry in report['targets']:
        counts = {r: sum(1 for c in entry['checks'] if c['result'] == r) for r in ('PASS', 'FAIL', 'NOT_RUN')}
        failed += counts['FAIL']
        for check in entry['checks']:
            print(f'{check["result"]:8} {check["id"]}: {check["detail"]}')
        print(f'RESULT {entry["target"]}: {counts["PASS"]} PASS, {counts["FAIL"]} FAIL, {counts["NOT_RUN"]} NOT_RUN '
              f'({report["browser"]}, {report["system"]}, widths {"/".join(str(w) for w in args.widths)})')
    report['summary'] = {r: sum(1 for e in report['targets'] for c in e['checks'] if c['result'] == r) for r in ('PASS', 'FAIL', 'NOT_RUN')}
    if args.json:
        Path(args.json).parent.mkdir(parents=True, exist_ok=True)
        Path(args.json).write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
        print(f'wrote {args.json}')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
