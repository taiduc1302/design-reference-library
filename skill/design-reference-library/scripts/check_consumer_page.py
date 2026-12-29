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
  load                the page answers, finishes loading and shows something
  viewport-meta       <meta name="viewport"> has width=device-width and does not block zoom
  overflow-<width>    the page is not wider than the window; no text or control is cut off sideways by a box with
                      overflow: hidden or clip; no text is shrunk below 6 px
  keyboard-reach      Tab reaches every visible control; nothing that takes a click is left without keyboard access
  focus-order         no positive tabindex, Tab is never stuck on one control, focus never lands on something invisible
  focus-visible       every control looks different when it has keyboard focus: measured on its pixels
  external-requests   no request leaves the page's origin (such requests are blocked and listed), also after ten
                      minutes of page time and a scroll to the end; no script, style or page file loads from another origin
  console-errors      no console error, page error, failed request or answer of 400 and above
  text-alternatives   img has alt; figure-sized svg, canvas and role=img have a name; links, buttons and fields have a name
  contrast            text against its background, 4.5:1, or 3:1 for large text: HTML text, field values, generated text and
                      text inside inline SVG, but not a control that is switched off; on a gradient, a picture or under opacity it is measured on the pixels
  placeholders        no lorem ipsum, undefined, NaN, [object Object], unfilled {{template}}, library fixture name,
                      or error message in the text or in a name (measure the page in its normal state)
  reduced-motion      with prefers-reduced-motion: reduce, no CSS or SVG animation is running after the page has loaded

A finding that ends in "[inside a library item]" is on markup that the rules of the library style; every
other one is your page's own.

What it does not measure: whether a name or alt text says the right thing; text drawn on a canvas or inside a
picture file; click handlers added from JavaScript on elements without a pointer cursor; motion drawn from
JavaScript; content inside frames (a page with a frame gets NOT_RUN: check the address of the frame as a page of
its own); anything that appears only after a click; other browsers; screen readers. Loading, empty, error and
long-text states are yours to produce. A page that shows nothing wrong can still show nothing useful: read the
"load" line and open the pictures of --screenshots.

The --json file records the date, the browser, the options and the SHA-256 of every file of your origin that the
page loaded, so that check_consumer_report.py can tell when it belongs to another page or an older state.

Exit code: 0 no FAIL; 1 at least one FAIL; 2 usage error; 3 the browser could not be started, or gave
no answer (what was not measured is NOT_RUN: write NOT_RUN in the report, not PASS).
Needs Python 3.9+ and Python Playwright with its Chromium (pip install playwright; python -m playwright
install chromium). Requests to other origins are blocked, so the check itself uses no network.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import platform
import re
import sys
import tempfile
from datetime import date
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import quote, unquote, urlsplit

HEIGHTS = {1440: 900, 1280: 800, 1024: 768, 768: 1024, 390: 844, 320: 740}
DEFAULT_WIDTHS = '1440,390,320'
LATER_MS = 600000  # page time that is fast-forwarded to bring late requests out
PATIENCE = 90000  # ms the browser may take for one answer: a busy computer is slow, a page in an endless loop never answers
SMALLEST_TEXT = 6  # px as drawn: below this a page was shrunk, not fitted
LOOPBACK = ('localhost', '127.0.0.1', '::1')
# Names of the fictional examples and recipes of design-reference-library: on your page they mean the example data is still shown.
# Is one of them really a name of yours, pass it with --allow-text.
FIXTURE_MARKERS = ['Harbourline', 'Larkhaven', 'Calvera', 'Veloria', 'Port Maren', 'North Quay', 'Harbour Loop', 'Kestrel Sound', 'Harbour Queen', 'Copperton', 'Quillmere',
                   'Meridian Industries', 'Northern Valley Cooperative', 'Report a problem at a quay', 'Three quays at a glance', 'The same week, two ways']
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
  // Text nodes of the page, shadow roots included, that a reader can see or that a box hides sideways.
  w.textNodes = (root = document.body || document.documentElement) => {
    const out = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) { if (child.nodeValue.trim()) out.push(child); } else if (child.nodeType === 1 && !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/i.test(child.tagName)) {
          if (child.shadowRoot) walk(child.shadowRoot);
          walk(child);
        }
      }
    };
    walk(root);
    return out;
  };
  w.up = (el) => el.parentElement || (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : null);
  w.ownerOf = (node) => node.parentElement || (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null);
  w.rects = (node) => { const range = document.createRange(); range.selectNodeContents(node); return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0); };
  // The part of `rect` that is left after every box around `el` has cut off what it does not show (scrolled away or hidden).
  w.uncovered = (el, rect) => {
    let [left, top, right, bottom] = [rect.left, rect.top, rect.right, rect.bottom];
    let position = 'static';
    for (let p = el; p && p !== document.body && p !== document.documentElement; p = w.up(p)) {
      const s = getComputedStyle(p);
      if (!(position === 'fixed' || (position === 'absolute' && s.position === 'static' && s.transform === 'none'))) {
        if (!(p instanceof SVGElement && p.ownerSVGElement) && (s.overflowX !== 'visible' || s.overflowY !== 'visible')) {
          const box = p.getBoundingClientRect();
          if (s.overflowX !== 'visible') { left = Math.max(left, box.left); right = Math.min(right, box.right); }
          if (s.overflowY !== 'visible') { top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
        }
      }
      if (s.position !== 'static') position = s.position;
    }
    return right - left > 1 && bottom - top > 1 ? { left, top, right, bottom, width: right - left, height: bottom - top } : null;
  };
  w.screenReaderOnly = (el) => {
    for (let p = el; p; p = w.up(p)) {
      const r = p.getBoundingClientRect();
      const s = getComputedStyle(p);
      if ((r.width <= 1 || r.height <= 1) && (s.overflowX !== 'visible' || s.clip !== 'auto' || s.clipPath !== 'none')) return true;
      if (/^inset\((50|100)%/.test(s.clipPath) || /^rect\(0px,? 0px,? 0px,? 0px\)/.test(s.clip)) return true;
    }
    return false;
  };
  // A box as high as a card and 0 px wide that hides what it holds: an item that takes the width of its place, in a flex row that
  // gives it none. Text for screen readers only is hidden in a box of about 1 by 1 px.
  w.withoutWidth = (el) => {
    for (let p = el; p && p !== document.body; p = w.up(p)) {
      const r = p.getBoundingClientRect();
      if (r.width < 1 && r.height >= 20 && getComputedStyle(p).overflowX !== 'visible') return p;
    }
    return null;
  };
  // What the reader sees of a control: a field that is hidden behind its own label (a drawn checkbox) is that label.
  w.face = (el) => {
    const hidden = parseFloat(getComputedStyle(el).opacity) === 0 || w.screenReaderOnly(el);
    return (hidden && [...(el.labels || [])].find((l) => w.shown(l) && l.getBoundingClientRect().width > 1)) || el;
  };
  // The first class of every selector: ".kx .is-open" and "[data-theme='dark'] .kx" are about .kx. A state class or data-theme alone
  // does not make an element the library's, the page may use the same names.
  w.rootClasses = (selectors) => {
    const found = []; let depth = 0, part = '';
    for (const char of selectors + ',') {
      if (char === ',' && depth === 0) { const first = /\.([A-Za-z][\w-]*)/.exec(part); if (first) found.push(first[1]); part = ''; continue; }
      depth += char === '(' ? 1 : char === ')' ? -1 : 0; part += char;
    }
    return found;
  };
  // Is the element inside markup that the library styles: by a stylesheet of its own address, or by the rules that a neutral chart
  // (style "plain" of the chart kit) carries in its drawing or puts into the page? null when there is neither.
  w.libraryNames = (() => {
    const names = new Set();
    let sheets = 0;
    const visit = (sheet, ours) => {
      const href = sheet.href || '';
      const byAddress = ours || (/\/(design-reference-library|components\/(fidelity|kit|concepts))\//.test(href) && !/\/(city|peaches|pbi-theme|fonts|theme-[\w-]+)\.css(\?|$)/.test(href));
      let rules = [];
      try { rules = sheet.cssRules; } catch (error) { return; }
      const mine = byAddress || (!href && /^\.kc--plain\b/.test(rules[0]?.selectorText || ''));
      if (mine) sheets += 1;
      const walk = (list) => { for (const rule of list) {
        if (rule.styleSheet) visit(rule.styleSheet, mine && !/\/(design-systems|fonts)\//.test(rule.styleSheet.href || ''));
        else {
          if (mine && rule.selectorText) for (const name of w.rootClasses(rule.selectorText)) names.add(name);
          if (rule.cssRules) walk(rule.cssRules);
        }
      } };
      walk(rules);
    };
    for (const sheet of document.styleSheets) visit(sheet, false);
    return sheets ? names : null;
  })();
  w.fromLibrary = (el) => {
    if (!w.libraryNames) return false;
    for (let p = el; p && p !== document.body && p !== document.documentElement; p = w.up(p)) {
      for (const cls of p.classList) if (w.libraryNames.has(cls)) return true;
    }
    return false;
  };
  w.where = (el) => w.describe(el) + (w.fromLibrary(el) ? ' [inside a library item]' : '');
  const KEYS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'outlineOffset', 'boxShadow', 'borderTopColor', 'borderRightColor', 'borderBottomColor',
    'borderLeftColor', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderTopStyle', 'borderBottomStyle', 'backgroundColor',
    'backgroundImage', 'color', 'textDecorationLine', 'textDecorationColor', 'filter', 'opacity', 'transform', 'fontWeight', 'content'];
  w.snap = (el) => {
    const targets = [[el, null], [el, '::before'], [el, '::after']];
    if (el.parentElement) targets.push([el.parentElement, null], [el.parentElement, '::before'], [el.parentElement, '::after']);
    if (el.parentElement && el.parentElement.parentElement) targets.push([el.parentElement.parentElement, null]);
    return targets.map(([node, pseudo]) => { const s = getComputedStyle(node, pseudo); return KEYS.map((k) => s[k]); });
  };
  const paint = document.createElement('canvas');
  paint.width = paint.height = 1;
  const brush = paint.getContext('2d', { willReadFrequently: true });
  // Any CSS colour as sRGB [r, g, b, alpha]; oklch(), color() and the like go through a canvas.
  w.rgba = (value) => {
    if (value && !/^rgba?\(/.test(value) && brush && CSS.supports('color', value)) {
      brush.clearRect(0, 0, 1, 1);
      brush.fillStyle = value;
      brush.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    }
    const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(value || '');
    if (!m) return null;
    const a = m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
    return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), a];
  };
  return true;
}"""

PAGE_FACTS_JS = r"""(options) => {
  const meta = document.querySelector('meta[name="viewport" i]');
  const de = document.documentElement;
  const vw = de.clientWidth;
  const over = Math.max(de.scrollWidth, document.body ? document.body.scrollWidth : 0) - vw;
  const w = window.__ccp;
  let offenders = [];
  const cut = new Map();
  const half = [];
  const shortened = [];
  const small = [];
  let smallest = Infinity;
  const root = [getComputedStyle(de).overflowX, document.body ? getComputedStyle(document.body).overflowX : 'visible'];
  const pageClips = root.some((v) => v === 'hidden' || v === 'clip');
  // The box that hides a part of `rect` sideways, when the reader cannot scroll to it.
  const hiddenBy = (el, rect, self) => {
    let position = self ? 'static' : getComputedStyle(el).position;
    for (let p = self ? el : w.up(el); p && p !== document.body && p !== de; p = w.up(p)) {
      const s = getComputedStyle(p);
      if (position === 'fixed') return null;
      if (position === 'absolute' && s.position === 'static' && s.transform === 'none') continue;
      if (s.overflowX === 'auto' || s.overflowX === 'scroll') return null;
      if (s.overflowX === 'hidden' || s.overflowX === 'clip' || /paint|strict|content/.test(s.contain)) {
        const box = p.getBoundingClientRect();
        const left = box.left + parseFloat(s.borderLeftWidth), right = box.right - parseFloat(s.borderRightWidth);
        const px = Math.max(rect.right - right, left - rect.left);
        if (px > 3) return { box: p, px, style: s };
      }
      if (s.position !== 'static') position = s.position;
    }
    if (pageClips && position !== 'fixed' && Math.max(rect.right - vw, -rect.left) > 3) return { box: document.body, px: Math.max(rect.right - vw, -rect.left), style: null };
    return null;
  };
  const note = (found, what) => {
    const entry = cut.get(found.box) || { px: 0, what: [] };
    entry.px = Math.max(entry.px, found.px);
    if (!entry.what.includes(what)) entry.what.push(what);
    cut.set(found.box, entry);
  };
  if (document.body) {
    const inScroller = (el) => { for (let p = el.parentElement; p && p !== document.body && p !== de; p = p.parentElement) { if (getComputedStyle(p).overflowX !== 'visible') return true; } return false; };
    for (const el of over > 0 ? document.body.querySelectorAll('*') : []) {
      if (!w.shown(el)) continue;
      const r = el.getBoundingClientRect();
      if ((r.right > vw + 0.5 || r.left < -0.5) && getComputedStyle(el).position !== 'fixed' && !inScroller(el)) offenders.push({ el, right: Math.round(r.right), left: Math.round(r.left), width: Math.round(r.width) });
    }
    for (const node of w.textNodes()) {
      const el = w.ownerOf(node);
      if (!el || !w.shown(el)) continue;
      const value = node.nodeValue.replace(/\s+/g, ' ').trim();
      const flat = value && !el.closest('[aria-hidden="true"]') && w.withoutWidth(el);
      if (flat) { note({ box: flat, px: flat.scrollWidth }, '"' + value.slice(0, 40) + '"'); continue; }
      if (w.screenReaderOnly(el)) continue;
      const s = getComputedStyle(el);
      const rects = w.rects(node);
      if (!rects.length) continue;
      const matrix = el instanceof SVGElement && el.getScreenCTM ? el.getScreenCTM() : null;
      const scale = matrix ? Math.hypot(matrix.a, matrix.b) : el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
      const drawn = parseFloat(s.fontSize) * scale;
      const seen = parseFloat(s.opacity) > 0 && !el.closest('[aria-hidden="true"]');
      if (seen && drawn > 0.5) { smallest = Math.min(smallest, drawn); if (drawn < options.smallest) small.push(w.where(el) + ' ' + drawn.toFixed(1) + ' px'); }
      let block = el;
      while (block && getComputedStyle(block).display.startsWith('inline') && w.up(block)) block = w.up(block);
      for (const rect of rects) {
        const found = hiddenBy(el, rect, true);
        if (found) {
          if (found.style && found.style.textOverflow === 'ellipsis' && (found.box === block || found.box === el)) { if (!shortened.includes(value.slice(0, 40))) shortened.push(value.slice(0, 40)); } else if (seen || rect.left < vw) note(found, '"' + value.slice(0, 40) + '"');
          break;
        }
        for (let p = el; p && p !== document.body; p = w.up(p)) {
          const ps = getComputedStyle(p);
          if (ps.overflowY === 'visible') continue;
          const box = p.getBoundingClientRect();
          if (ps.overflowY !== 'auto' && ps.overflowY !== 'scroll' && rect.top < box.bottom - 3 && rect.bottom > box.bottom + rect.height * 0.35 && seen) half.push('"' + value.slice(0, 40) + '"');
          break;
        }
      }
    }
    for (const el of w.deep('a[href], button, input, select, textarea, summary, canvas, [role=img]')) {
      if (!w.shown(el) || w.screenReaderOnly(el) || el.closest('[aria-hidden="true"]') || (el.tagName === 'INPUT' && el.type === 'hidden')) continue;
      const r = el.getBoundingClientRect();
      const found = r.width > 1 ? hiddenBy(el, r, false) : null;
      if (found && found.px > Math.max(3, r.width * 0.1)) note(found, w.describe(el));
    }
    const set = new Set(offenders.map((o) => o.el));
    offenders = offenders.filter((o) => ![...o.el.children].some((c) => set.has(c)));
    offenders.sort((a, b) => (b.right - vw) - (a.right - vw));
  }
  const frames = w.deep('iframe, frame, object, embed').filter((f) => w.shown(f) && f.getBoundingClientRect().width > 1 && f.getBoundingClientRect().height > 1);
  return {
    viewport: meta ? meta.getAttribute('content') || '' : null, width: vw, over,
    offenders: offenders.slice(0, 6).map((o) => w.where(o.el) + ' (' + o.width + ' px wide, from ' + o.left + ' to ' + o.right + ')'),
    cut: [...cut].map(([box, c]) => (box === document.body ? 'the page itself (overflow hidden or clip)' : w.where(box)) + ' hides ' + Math.round(c.px) + ' px sideways and with it ' + c.what.slice(0, 4).join(', ') + (c.what.length > 4 ? ' and ' + (c.what.length - 4) + ' more' : '')),
    half: [...new Set(half)].slice(0, 6), shortened: shortened.slice(0, 6), small: small.slice(0, 6), smallCount: small.length, smallest: Number.isFinite(smallest) ? smallest : null,
    frames: frames.map((f) => w.describe(f)).slice(0, 6), library: w.libraryNames !== null,
    title: document.title, textLength: document.body ? document.body.innerText.trim().length : 0,
    says: document.body ? document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 220) : '',
  };
}"""

# Entrance effects run to their end first (a text that is still fading in is not a faint text), and the page has to
# stand still: late fonts and charts that draw themselves again move what was measured.
SETTLE_JS = r"""async () => {
  if (document.fonts) await Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 1500))]);
  let changes = 0;
  const watch = new MutationObserver(() => { changes += 1; });
  watch.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  let last = '';
  for (let round = 0, calm = 0; round < 50 && calm < 4; round += 1) { // at most four seconds
    changes = 0;
    for (const animation of document.getAnimations ? document.getAnimations() : []) {
      const effect = animation.effect;
      try { if (effect && Number.isFinite(effect.getComputedTiming().endTime)) animation.finish(); } catch (error) { /* it stays as it is */ }
    }
    await new Promise((done) => setTimeout(done, 80));
    const now = [document.documentElement.scrollHeight, document.documentElement.scrollWidth, document.querySelectorAll('*').length].join();
    calm = now === last && !changes ? calm + 1 : 0;
    last = now;
  }
  watch.disconnect();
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
  const face = w.face(el);
  const r = face.getBoundingClientRect();
  const s = getComputedStyle(face);
  const visible = r.width > 0 && r.height > 0 && s.visibility === 'visible' && parseFloat(s.opacity) > 0
    && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  return { index, repeat, what: w.describe(el), where: w.where(el), frame: el.tagName === 'IFRAME', visible };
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
    if (JSON.stringify(now) === JSON.stringify(w.focused[i])) unmarked.push({ index: i, what: w.where(el) });
  });
  const radioKey = (el) => (el.tagName === 'INPUT' && el.type === 'radio' && el.name ? 'radio:' + el.name + ':' + (el.form ? [...document.forms].indexOf(el.form) : '') : null);
  const groups = new Set(w.els.map(radioKey).filter(Boolean));
  // What lies in a closed <details> has a box, but Tab goes past it until the reader opens it. Its colours, names and texts are looked at all the same.
  const folded = (el) => Boolean(el.checkVisibility && !el.checkVisibility());
  const candidates = w.deep('a[href], area[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable=""], [contenteditable="true"], audio[controls], video[controls]')
    .filter((el) => w.focusable(el) && w.shown(el) && !folded(el) && !(el.tagName === 'SUMMARY' && el.parentElement && el.parentElement.querySelector(':scope > summary') !== el));
  const missed = candidates.filter((el) => !reached.has(el) && !(radioKey(el) && groups.has(radioKey(el)))).map(w.where);
  const positive = w.deep('[tabindex]').filter((el) => el.tabIndex > 0 && w.shown(el)).map((el) => w.where(el) + ' tabindex=' + el.tabIndex);
  // Things that take a click but cannot be focused.
  const noKeyboard = [];
  const near = (el) => el.closest('a[href], button, input, select, textarea, summary, label, [tabindex], [contenteditable=""], [contenteditable="true"]');
  const holds = (el) => el.querySelector('a[href], button, input, select, textarea, summary, [tabindex]');
  for (const el of w.deep('[onclick], [role=button], [role=link], [role=checkbox], [role=switch], [role=menuitem], [role=tab], [role=option], [role=radio], [role=slider], [role=combobox]')) {
    if (!w.shown(el) || el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
    if (el.hasAttribute('tabindex') || w.focusable(el)) continue;
    if (el.hasAttribute('onclick') && !el.getAttribute('role') && (near(el) || holds(el))) continue;
    noKeyboard.push(w.where(el) + (el.getAttribute('role') ? ' role=' + el.getAttribute('role') : ' onclick'));
  }
  if (document.body) for (const el of document.body.querySelectorAll('*')) {
    if (getComputedStyle(el).cursor !== 'pointer' || (el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer')) continue;
    if (!w.shown(el) || near(el) || holds(el) || el.hasAttribute('onclick') || el.getAttribute('role')) continue;
    noKeyboard.push(w.where(el) + ' cursor: pointer');
  }
  return { reached: w.els.length, candidates: candidates.length, missed, unmarked, positive, noKeyboard };
}"""

# One control for the pixel comparison: bring it into view and give the picture region (the control and 10 px around it).
FOCUS_VIEW_JS = r"""async (index) => {
  const w = window.__ccp;
  const el = w.els[index];
  if (!el || !el.isConnected || el.tagName === 'IFRAME') return null;
  const face = w.face(el);
  face.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  // A page may lay itself out anew when it is scrolled: measure where the control stands after that, not before.
  await new Promise((done) => { setTimeout(done, 300); requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))); });
  const r = face.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const left = Math.max(0, Math.floor(r.left - 10)), top = Math.max(0, Math.floor(r.top - 10));
  const right = Math.min(innerWidth, Math.ceil(r.right + 10)), bottom = Math.min(innerHeight, Math.ceil(r.bottom + 10));
  if (right - left < 4 || bottom - top < 4) return null;
  return { clip: { x: left, y: top, width: right - left, height: bottom - top }, around: 2 * (Math.min(r.width, innerWidth) + Math.min(r.height, innerHeight)), what: w.where(el), key: w.describe(el) };
}"""
FOCUS_ON_JS = r"""async (index) => {
  const el = window.__ccp.els[index];
  el.focus({ preventScroll: true, focusVisible: true });
  await new Promise((done) => setTimeout(done, 40));
  return el.matches(':focus-visible');
}"""

# Runs in an empty page of the same browser. Pairs of pictures of one control: how many pixels a reader sees change.
FOCUS_PIXELS_JS = r"""async (pairs) => {
  const pixels = async (data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height).data;
  };
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (d, i) => 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]);
  const out = [];
  for (const [first, second] of pairs) {
    const a = await pixels(first), b = await pixels(second);
    let changed = 0, seen = 0, best = 1;
    if (a.length !== b.length) { out.push({ changed: -1, seen: -1, best: 0 }); continue; }
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) continue;
      changed += 1;
      const l1 = lum(a, i), l2 = lum(b, i);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const shift = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      best = Math.max(best, ratio);
      if (ratio >= 1.5 || shift >= 180) seen += 1;
    }
    out.push({ changed, seen, best });
  }
  return out;
}"""

# Text on a gradient, a picture, under opacity or inside SVG: `shown` is a picture of the page, `bare` the same page
# with every glyph made transparent. Where the two differ the text is drawn, and `bare` holds what lies behind it.
TEXT_PIXELS_JS = r"""async ({ shown, bare, runs, from }) => {
  const load = async (data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return { context, width: canvas.width, height: canvas.height };
  };
  const a = await load(shown), b = await load(bare);
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (r, g, bl) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
  return runs.map((run) => {
    const ratios = []; // run.rects count from the top of the page, the pictures from `from`
    let drawn = 0;
    let back = null;
    for (const [x, y, width, height] of run.rects) {
      const left = Math.max(0, Math.floor(x)), top = Math.max(0, Math.floor(y - from));
      const w = Math.min(a.width, Math.ceil(x + width)) - left, h = Math.min(a.height, Math.ceil(y - from + height)) - top;
      if (w < 1 || h < 1) continue;
      const one = a.context.getImageData(left, top, w, h).data, two = b.context.getImageData(left, top, w, h).data;
      const step = 4 * Math.max(1, Math.floor((w * h) / 3000));
      for (let i = 0; i < one.length; i += 4) if (Math.abs(one[i] - two[i]) + Math.abs(one[i + 1] - two[i + 1]) + Math.abs(one[i + 2] - two[i + 2]) > 6) drawn += 1;
      for (let i = 0; i < two.length; i += step) {
        const under = [two[i], two[i + 1], two[i + 2]];
        const front = under.map((v, k) => run.colour[k] * run.alpha + v * (1 - run.alpha));
        const l1 = lum(...front), l2 = lum(...under);
        ratios.push([(Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05), under]);
      }
    }
    if (!ratios.length) return { drawn: 0, ratio: null };
    ratios.sort((m, n) => m[0] - n[0]);
    [, back] = ratios[Math.floor(ratios.length * 0.3)];
    return { drawn, ratio: ratios[Math.floor(ratios.length * 0.3)][0], back };
  });
}"""
HIDE_TEXT_JS = r"""(on) => {
  const w = window.__ccp;
  const css = '*, *::before, *::after, ::placeholder { -webkit-text-fill-color: transparent !important; -webkit-text-stroke-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; transition: none !important; }'
    + ' svg text, svg text * { fill: transparent !important; stroke: transparent !important; }';
  if (!on) { for (const style of w.hiders || []) style.remove(); return; }
  const roots = [document.head || document.documentElement];
  const walk = (root) => { for (const el of root.querySelectorAll('*')) if (el.shadowRoot) { roots.push(el.shadowRoot); walk(el.shadowRoot); } };
  walk(document);
  w.hiders = roots.map((root) => { const style = document.createElement('style'); style.textContent = css; root.append(style); return style; });
}"""
MOVED_JS = r"""() => {
  const out = [];
  window.__ccp.pending.forEach((run, n) => {
    const r = run.el.getBoundingClientRect();
    if (!run.el.isConnected || Math.abs(r.left + scrollX - run.at[0]) > 1.5 || Math.abs(r.top + scrollY - run.at[1]) > 1.5) out.push(n);
  });
  return out;
}"""
# Text that no pixel shows although nothing hides it: it has the colour of its background.
SAME_COLOUR_JS = r"""(numbers) => numbers.map((n) => {
  const run = window.__ccp.pending[n];
  if (!run.el.isConnected) return false;
  // Only the window is scrolled: scrollIntoView would also open a box that hides the text on purpose, such as the back of a card.
  scrollTo(0, run.el.getBoundingClientRect().top + scrollY - innerHeight / 2);
  const r = run.el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return Boolean(hit) && (hit === run.el || run.el.contains(hit));
})"""

CONTENT_JS = r"""(options) => {
  const w = window.__ccp;
  // ---- text alternatives
  const missing = [];
  const figures = [];
  for (const img of w.deep('img')) {
    if (!w.shown(img) || w.hiddenFromAT(img)) continue;
    if (!img.hasAttribute('alt')) missing.push(w.where(img) + ': img without alt');
    else if (/\.(png|jpe?g|gif|webp|svg)$/i.test(img.getAttribute('alt').trim())) missing.push(w.where(img) + ': alt is a file name');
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
    if (svg.getAttribute('role') === 'img' || (r.width >= 48 && r.height >= 24)) missing.push(w.where(svg) + ' (' + Math.round(r.width) + ' x ' + Math.round(r.height) + '): svg without aria-label, aria-labelledby or <title> (or aria-hidden="true" when it is decoration)');
  }
  for (const canvas of w.deep('canvas')) {
    if (!w.shown(canvas) || w.hiddenFromAT(canvas)) continue;
    const name = w.labelledBy(canvas) || (canvas.getAttribute('aria-label') || '').trim() || canvas.textContent.trim();
    if (name) figures.push('canvas "' + name.slice(0, 60) + '"'); else missing.push(w.where(canvas) + ': canvas without aria-label or fallback text');
  }
  for (const el of w.deep('[role=img]')) {
    if (['svg', 'img', 'canvas'].includes(el.tagName.toLowerCase()) || !w.shown(el) || el.closest('[aria-hidden="true"]')) continue;
    const name = w.labelledBy(el) || (el.getAttribute('aria-label') || '').trim();
    if (name) figures.push('role=img "' + name.slice(0, 60) + '"'); else missing.push(w.where(el) + ': role=img without aria-label');
  }
  for (const frame of w.deep('iframe')) if (w.shown(frame) && !w.hiddenFromAT(frame) && !w.nameOf(frame)) missing.push(w.where(frame) + ': iframe without title');
  for (const el of w.deep('a[href], button, input, select, textarea, [role=button], [role=link], [role=checkbox], [role=switch], [role=tab], [role=slider], [role=combobox]')) {
    if (!w.shown(el) || el.closest('[aria-hidden="true"]') || (el.tagName === 'INPUT' && el.type === 'hidden')) continue;
    if (!w.nameOf(el)) missing.push(w.where(el) + ': ' + (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) ? 'field without a label' : 'control without a name'));
  }
  // ---- contrast, one walk over everything that shows text
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const low = new Map();
  const skipped = { colour: 0, clipped: 0, off: 0 };
  let measured = 0;
  const texts = [];
  const pending = w.pending = [];
  const runs = [];
  for (const node of w.textNodes()) {
    const el = w.ownerOf(node);
    if (!el || !w.shown(el)) continue;
    const value = node.nodeValue.replace(/\s+/g, ' ').trim();
    texts.push({ value, el });
    if (w.screenReaderOnly(el) || /^[\s|\u00b7\u2022\/\\\u2039\u203a\u00ab\u00bb,;:.\u2026]+$/.test(value)) continue; // a separator carries no information
    const rects = w.rects(node);
    if (rects.length) runs.push({ el, value, rects, style: getComputedStyle(el) });
  }
  for (const el of w.deep('input, textarea, select')) {
    const typed = el.tagName === 'SELECT' ? (el.selectedOptions[0] || {}).textContent : ['checkbox', 'radio', 'range', 'color', 'file', 'image', 'hidden', 'password'].includes(el.type) ? '' : el.value;
    const value = (typed || el.placeholder || '').replace(/\s+/g, ' ').trim();
    if (!value || !w.shown(el) || w.screenReaderOnly(el)) continue;
    texts.push({ value, el });
    runs.push({ el, value, rects: [el.getBoundingClientRect()], style: typed ? getComputedStyle(el) : getComputedStyle(el, '::placeholder') });
  }
  for (const el of document.body ? document.body.querySelectorAll('*') : []) for (const pseudo of ['::before', '::after']) {
    const style = getComputedStyle(el, pseudo);
    const value = (/^"(.*)"$/.exec(style.content) || [])[1];
    if (!value || !/[\p{L}\p{N}]/u.test(value) || !w.shown(el) || style.display === 'none' || w.screenReaderOnly(el)) continue;
    texts.push({ value, el });
    const own = w.rgba(style.backgroundColor);
    runs.push({ el, value, rects: [el.getBoundingClientRect()], style, own: own && own[3] > 0 ? own : null, pseudo });
  }
  // WCAG 1.4.3 leaves out the text of a control that is switched off. Only a control can be that: the attribute on a paragraph frees nothing.
  const off = (el) => {
    const control = el.closest('button, input, select, textarea, option, a[href], [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], [role="menuitem"], [role="option"], [role="combobox"]');
    if (control) return control.matches(':disabled') || control.getAttribute('aria-disabled') === 'true';
    const label = el.closest('label');
    return Boolean(label && label.control && label.control.matches(':disabled'));
  };
  for (const run of runs) {
    const { el, style } = run;
    if (off(el)) { skipped.off += 1; continue; }
    const svg = el instanceof SVGElement;
    const fg = w.rgba(svg ? style.fill : style.webkitTextFillColor || style.color);
    if (!fg) { skipped.colour += 1; continue; }
    const layers = run.own ? [run.own] : [];
    let alpha = fg[3] * (svg ? parseFloat(style.fillOpacity || 1) : 1);
    let pixels = svg;
    let bare = false;
    for (let p = el; p; p = w.up(p)) {
      const s = getComputedStyle(p);
      alpha *= parseFloat(s.opacity);
      if (parseFloat(s.opacity) < 1 || s.mixBlendMode !== 'normal' || s.filter !== 'none') pixels = true;
      if (bare) continue;
      if (s.backgroundImage !== 'none') pixels = true;
      const bg = w.rgba(s.backgroundColor);
      if (bg && bg[3] > 0 && !(run.own && run.own[3] === 1)) { layers.push(bg); if (bg[3] === 1) bare = true; }
      // Text over an element that is placed under it (not one of its ancestors): only the pixels know its background.
      if (!pixels && s.position !== 'static' && p.parentElement && [...p.parentElement.children].some((c) => c !== p && ['absolute', 'fixed', 'sticky'].includes(getComputedStyle(c).position))) pixels = true;
    }
    if (alpha < 0.02) { skipped.clipped += 1; continue; }
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && parseInt(style.fontWeight, 10) >= 700);
    const limit = large ? 3 : 4.5;
    const colour = svg ? style.fill : style.webkitTextFillColor || style.color;
    const name = w.describe(el).split(' "')[0] + (run.pseudo || '') + ' "' + run.value.slice(0, 32) + '"' + (w.fromLibrary(el) ? ' [inside a library item]' : '');
    const key = w.describe(el).split(' "')[0] + '|' + colour;
    if (pixels) {
      const rects = run.rects.map((r) => w.uncovered(el, r)).filter(Boolean);
      if (!rects.length) { skipped.clipped += 1; continue; }
      const at = el.getBoundingClientRect();
      if (pending.length < 1200) pending.push({ el, at: [at.left + scrollX, at.top + scrollY], key, name, limit, colour, fg: fg.slice(0, 3), alpha: Math.min(1, alpha), rects: rects.slice(0, 6).map((r) => [r.left + scrollX, r.top + scrollY, r.width, r.height]) });
      else skipped.colour += 1;
      continue;
    }
    let back = [255, 255, 255];
    for (const layer of layers.reverse()) back = over(layer, back);
    const l1 = lum(over(fg, back)), l2 = lum(back);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    measured += 1;
    if (ratio < limit - 0.005) {
      const id = key + '|' + back.map(Math.round).join(',');
      if (!low.has(id)) low.set(id, { ratio, text: ratio.toFixed(2) + ':1 (needs ' + limit + ') ' + colour + ' on rgb(' + back.map(Math.round).join(', ') + '): ' + name });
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
    for (const [pattern, label] of patterns) if (pattern.test(value) && !(options.allowFixtureData && label === 'the word placeholder')) add(label, w.describe(el));
    if (!options.allowFixtureData) for (const marker of options.fixtureMarkers) if (value.includes(marker)) add('library fixture name "' + marker + '"', w.describe(el));
  }
  // Names that only assistive technology reads: a chart called "undefined" is as wrong as a heading.
  for (const el of w.deep('[aria-label], [alt], [title]')) {
    if (!w.shown(el)) continue;
    for (const value of ['aria-label', 'alt', 'title'].map((name) => el.getAttribute(name)).filter(Boolean)) {
      if (allowed(value)) continue;
      for (const [pattern, label] of patterns.slice(0, 7)) if (pattern.test(value)) add(label, 'the name of ' + w.describe(el));
      if (!options.allowFixtureData) for (const marker of options.fixtureMarkers) if (value.includes(marker)) add('library fixture name "' + marker + '"', 'the name of ' + w.describe(el));
    }
  }
  for (const img of w.deep('img')) if (/placeholder|placehold\.|picsum|dummyimage/i.test(img.getAttribute('src') || '')) add('placeholder picture', w.describe(img));
  return {
    missing, figures: figures.slice(0, 12), figureCount: figures.length,
    contrast: { measured, low: [...low.values()].sort((a, b) => a.ratio - b.ratio).map((l) => l.text), skipped,
      pending: pending.map(({ name, limit, colour, fg, alpha, rects, key }) => ({ name, limit, colourText: colour, colour: fg, alpha, rects, key })) },
    canvases: w.deep('canvas').filter((c) => w.shown(c)).length,
    placeholders: found, textRuns: texts.length, words: [...new Set(texts.filter(({ el }) => !el.closest('[aria-hidden="true"]')).map(({ value }) => value))].slice(0, 800),
  };
}"""

MOTION_JS = r"""() => {
  const w = window.__ccp;
  const running = [];
  for (const a of document.getAnimations()) {
    if (a.playState !== 'running') continue;
    const target = a.effect && a.effect.target;
    running.push((a.animationName || a.transitionProperty || 'animation') + ' on ' + (target ? w.where(target) : '(nothing)'));
  }
  for (const a of document.querySelectorAll('animate, animateTransform, animateMotion')) {
    try {
      const now = a.ownerSVGElement.getCurrentTime();
      const start = a.getStartTime();
      let duration = Infinity;
      try { duration = a.getSimpleDuration(); } catch (error) { duration = Infinity; }
      const endless = a.getAttribute('repeatCount') === 'indefinite' || a.getAttribute('repeatDur') === 'indefinite';
      const total = endless ? Infinity : duration * (parseFloat(a.getAttribute('repeatCount')) || 1);
      if (now >= start && now < start + total) running.push('SVG ' + a.tagName + ' on ' + w.where(a.parentElement));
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
def open_page(browser, url: str, origin: str, allowed: list[str], width: int, wait_for: str | None, wait_ms: int, log: dict, clock: bool = False, **context_options):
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
    context.set_default_timeout(PATIENCE)
    context.route('**/*', on_route)
    page = context.new_page()
    if clock:
        page.clock.install()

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
        if response.url.startswith(local[:2]) and response.status == 200:
            log['responses'].append(response)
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
    response = page.goto(url, wait_until='load', timeout=60000)
    if response is not None and response.status >= 400:
        raise RuntimeError(f'the page answered HTTP {response.status}')
    try:
        page.wait_for_load_state('networkidle', timeout=5000)
    except Exception:  # noqa: BLE001 - a page that keeps a connection open is still checked
        pass
    if wait_for:
        page.wait_for_selector(wait_for, state='attached', timeout=15000)
    page.wait_for_timeout(wait_ms)
    page.wait_for_function('() => true', timeout=PATIENCE)  # evaluate() itself would wait for ever
    page.evaluate(HELPERS_JS)
    return context, page


def keep_files(log: dict, origin: str) -> None:
    """Content of every file of the page's own origin that was loaded so far: {path: bytes}."""
    for response in log['responses']:
        path = urlsplit(response.url).path if response.url.startswith(origin) else None
        if path and path not in log['files']:
            try:
                log['files'][path] = response.body()
            except Exception:  # noqa: BLE001 - a redirect or an aborted answer has no body
                pass
    log['responses'].clear()


# --------------------------------------------------------------------------- code that would load from another origin
REMOTE = r'(?:https?:|wss?:)?//(?!(?:localhost|127\.0\.0\.1|\[::1\])[:/])[\w.-]+\.[a-z]{2,}'
QUOTE = r'["\'`]'
JS_LOADS = [re.compile(part + r'\s*' + QUOTE + '(' + REMOTE + r'[^"\'`\s]*)', re.IGNORECASE) for part in (
    r'\bimport\s*\(?', r'\bfrom', r'\bfetch\s*\(', r'\bimportScripts\s*\(', r'\bsendBeacon\s*\(', r'\.src(?:set)?\s*=',
    r'\bnew\s+(?:Worker|SharedWorker|EventSource|WebSocket|Request)\s*\(', r'\bsetAttribute\s*\(\s*["\'`]src["\'`]\s*,', r'\.open\s*\(\s*["\'`]\w+["\'`]\s*,')]
CSS_LOADS = [re.compile(r'\burl\(\s*["\']?(' + REMOTE + r'[^"\')\s]*)', re.IGNORECASE), re.compile(r'@import\s+["\'](' + REMOTE + r'[^"\']*)', re.IGNORECASE)]
HTML_LOADS = [re.compile(r'<(?:script|img|iframe|audio|video|source|embed|input|track)\b[^>]*?\bsrc(?:set)?\s*=\s*["\']?(' + REMOTE + r'[^"\'\s>]*)', re.IGNORECASE)]
HTML_LINK = re.compile(r'<link\b[^>]*>', re.IGNORECASE)
LINK_LOADS = re.compile(r'\brel\s*=\s*["\']?[^"\'>]*\b(?:stylesheet|preload|modulepreload|prefetch|preconnect|dns-prefetch|icon|manifest)\b', re.IGNORECASE)
LINK_HREF = re.compile(r'\bhref\s*=\s*["\']?(' + REMOTE + r'[^"\'\s>]*)', re.IGNORECASE)
# Hosts that only serve code and fonts: an address of one of them in a string is a load, however it is put together.
CDN_HOSTS = re.compile(r'["\'`]((?:https?:)?//(?:[\w-]+\.)*(?:jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|ajax\.googleapis\.com|esm\.sh|'
                       r'skypack\.dev|jspm\.io|jspm\.dev|cdn\.tailwindcss\.com|bootstrapcdn\.com|code\.jquery\.com|fontawesome\.com|typekit\.net|cdn\.plot\.ly|d3js\.org|gstatic\.com)[^"\'`\s]*)', re.IGNORECASE)


def without_comments(text: str) -> str:
    text = re.sub(r'<!--.*?-->|/\*.*?\*/', ' ', text, flags=re.DOTALL)
    return re.sub(r'(^|[\s;{}),])//[^\n"\'`]*$', r'\1', text, flags=re.MULTILINE)


def remote_loads(path: str, data: bytes, allowed: list[str]) -> list[str]:
    """Places in one file of the page that load from another origin, also when that did not happen during the check."""
    suffix = Path(path).suffix.lower()
    try:
        text = data.decode('utf-8')
    except UnicodeDecodeError:
        return []
    if suffix in ('.json', '.svg', '.txt', '.md', '.map', '.csv', '.woff', '.woff2'):
        return []
    text = without_comments(text)
    found = [m.group(1) for pattern in JS_LOADS + CSS_LOADS + HTML_LOADS + [CDN_HOSTS] for m in pattern.finditer(text)]
    for tag in HTML_LINK.findall(text):
        href = LINK_HREF.search(tag)
        if href and LINK_LOADS.search(tag):
            found.append(href.group(1))
    return [f'{path}: {address[:160]}' for address in dict.fromkeys(found) if not any(address.startswith(a.rstrip('/')) for a in allowed)]


def focus_marks(page, tool, end: dict, seen: set) -> dict:
    """Compare two pictures of every control, without and with keyboard focus. The computed style alone is not enough:
    an outline can be there in the colour of the page, transparent, or of style none."""
    unmarked, weak, pairs, about, only_style = [], [], [], [], {u['index']: u['what'] for u in end['unmarked']}
    for index in range(min(end['reached'], 60)):
        view = page.evaluate(FOCUS_VIEW_JS, index)
        if not view or (view['key'] in seen and index not in only_style):
            continue
        seen.add(view['key'])
        page.wait_for_timeout(30)
        shot = {'clip': view['clip'], 'animations': 'disabled'}
        try:
            plain = page.screenshot(**shot)
            if not page.evaluate(FOCUS_ON_JS, index):
                page.keyboard.press('Shift')  # the focus came from a script: the key press makes the browser draw the keyboard mark
            focused = page.screenshot(**shot)
        except Exception:  # noqa: BLE001 - a control that goes away while it is looked at keeps the verdict of its style
            continue
        finally:
            page.evaluate('(index) => { const el = window.__ccp.els[index]; if (el && el.blur) el.blur(); }', index)
        only_style.pop(index, None)
        if plain == focused:
            unmarked.append(view['what'])
            continue
        pairs.append([base64.b64encode(plain).decode(), base64.b64encode(focused).decode()])
        about.append(view)
    for view, result in zip(about, tool.evaluate(FOCUS_PIXELS_JS, pairs) if pairs else []):
        if result['changed'] >= 0 and result['seen'] < max(12, 0.2 * view['around']):
            weak.append(f"{view['what']} (only {result['seen']} px change visibly, best {result['best']:.2f}:1)")
    return {'unmarked': unmarked + list(only_style.values()), 'weak': weak}


def text_on_pixels(page, tool, content: dict) -> None:
    """Measure the runs of text whose background only the drawn page knows, and add them to the contrast result."""
    contrast = content['contrast']
    runs = contrast.pop('pending')
    contrast['undrawn'] = 0
    contrast['moved'] = 0
    if not runs:
        return
    # Picture by picture as a reader scrolls, never the whole page in one: that would change the size of the window, and
    # charts that watch it draw themselves again. A run lies whole in its picture, clear of a header that sticks to the top.
    results: list = [{'drawn': 0, 'ratio': None}] * len(runs)
    high = page.viewport_size['height']
    ends = [(min(r[1] for r in run['rects']), max(r[1] + r[3] for r in run['rects'])) for run in runs]
    waiting = sorted(range(len(runs)), key=lambda n: ends[n])
    while waiting:
        top = page.evaluate('(y) => { scrollTo({ top: y, behavior: "instant" }); return scrollY; }', max(0, ends[waiting[0]][0] - 120))
        page.wait_for_timeout(40)
        here = [n for n in waiting if ends[n][1] <= top + high - 4] or waiting[:1]
        waiting = [n for n in waiting if n not in set(here)]
        shown = page.screenshot(animations='disabled')
        page.evaluate(HIDE_TEXT_JS, True)
        bare = page.screenshot(animations='disabled')
        page.evaluate(HIDE_TEXT_JS, False)
        found = tool.evaluate(TEXT_PIXELS_JS, {'shown': base64.b64encode(shown).decode(), 'bare': base64.b64encode(bare).decode(), 'runs': [runs[n] for n in here], 'from': top})
        for n, result in zip(here, found):
            results[n] = result
    # What moved or was drawn again between the measurement and the pictures cannot be judged by them.
    moved = set(page.evaluate(MOVED_JS))
    undrawn = [n for n, result in enumerate(results) if result['ratio'] is None or result['drawn'] < 3]
    same = {n for n, hit in zip(undrawn, page.evaluate(SAME_COLOUR_JS, undrawn) if undrawn else []) if hit} - moved
    page.evaluate('() => scrollTo(0, 0)')
    low: dict[str, tuple] = {}
    for n, (run, result) in enumerate(zip(runs, results)):
        if n in moved or (n in undrawn and n not in same):
            contrast['moved' if n in moved else 'undrawn'] += 1
            continue
        ratio = result['ratio'] if n not in same else min(result['ratio'] or 1, 1.05)
        contrast['measured'] += 1
        # Under opacity the background is taken from the drawn page, which already holds a part of it: allow for that.
        if ratio < run['limit'] - (0.15 if run['alpha'] < 1 else 0.02):
            back = ', '.join(str(round(v)) for v in (result.get('back') or [255, 255, 255]))
            faded = f" at {run['alpha'] * 100:.0f} % opacity" if run['alpha'] < 1 else ''
            text = f"{ratio:.2f}:1 (needs {run['limit']}) {run['colourText']}{faded} on rgb({back}): {run['name']}"
            if run['key'] not in low or ratio < low[run['key']][0]:
                low[run['key']] = (ratio, text)
    contrast['low'] = sorted(contrast['low'] + [text for _, text in low.values()], key=lambda line: float(line.split(':', 1)[0]))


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
                stuck = state['where']
            complete = True
            break
        order.append(state['what'])
        if not state['visible']:
            off_screen.append(state['where'])
        last = state['index']
    end = page.evaluate(TAB_END_JS)
    return {**end, 'order': order, 'off_screen': off_screen, 'stuck': stuck, 'complete': complete}


def some(items: list[str], limit: int = 4) -> str:
    return '; '.join(items[:limit]) + (f'; and {len(items) - limit} more' if len(items) > limit else '')


def check_target(browser, target: str, url: str, origin: str, args, info: dict | None = None) -> list[dict]:
    """The checks of one page. `info` receives the files it loaded and whether a stylesheet of the library was among them."""
    widths = args.widths
    info = {} if info is None else info
    log = {'external': [], 'errors': [], 'responses': [], 'files': info.setdefault('files', {})}
    checks: list[dict] = []

    def add(check_id: str, result: str, detail: str, items: list[str] | None = None):
        checks.append({'id': check_id, 'result': result, 'detail': detail, **({'items': items} if items else {})})

    facts_by_width: dict[int, dict] = {}
    tab_by_width: dict[int, dict] = {}
    content_by_width: dict[int, dict] = {}
    load_error = None
    tool_context = browser.new_context()
    tool = tool_context.new_page()
    marked: set[str] = set()
    for width in widths:
        try:
            context, page = open_page(browser, url, origin, args.allow_origin, width, args.wait_for, args.wait_ms, log)
        except Exception as error:  # noqa: BLE001 - a page that does not open is a finding
            load_error = f'{width} px: {type(error).__name__}: {str(error).splitlines()[0][:200]}'
            break
        try:
            keep_files(log, origin)
            page.evaluate(SETTLE_JS)
            page.screenshot(full_page=True)  # a page may draw itself again when its whole length is shown for the first time
            page.evaluate(SETTLE_JS)
            facts_by_width[width] = page.evaluate(PAGE_FACTS_JS, {'smallest': SMALLEST_TEXT})
            content_by_width[width] = page.evaluate(CONTENT_JS, {'allowText': args.allow_text, 'allowFixtureData': args.allow_fixture_data, 'fixtureMarkers': FIXTURE_MARKERS})
            if args.screenshots:
                Path(args.screenshots).mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(Path(args.screenshots) / f'{args.shot_name}-{width}.png'), full_page=True)
            text_on_pixels(page, tool, content_by_width[width])
            tab_by_width[width] = walk_tab(page, args.max_tabs)
            tab_by_width[width].update(focus_marks(page, tool, tab_by_width[width], marked))
        finally:
            context.close()
    motion = None
    early = len(log['external'])
    if not load_error:
        # Late requests: ten minutes of page time pass at once, then the page is scrolled to its end.
        late = {'external': log['external'], 'errors': [], 'responses': [], 'files': log['files']}
        try:
            context, page = open_page(browser, url, origin, args.allow_origin, widths[0], args.wait_for, args.wait_ms, late, clock=True)
            try:
                for _ in range(3):
                    page.clock.fast_forward(LATER_MS // 3)
                    page.wait_for_timeout(120)
                for part in range(1, 6):
                    page.evaluate('(part) => scrollTo(0, document.documentElement.scrollHeight * part / 5)', part)
                    page.wait_for_timeout(80)
                keep_files(late, origin)
            finally:
                context.close()
        except Exception as error:  # noqa: BLE001
            load_error = f'second load: {type(error).__name__}: {str(error).splitlines()[0][:200]}'
    if not load_error:
        try:
            context, page = open_page(browser, url, origin, args.allow_origin, 390 if 390 in widths else widths[-1], args.wait_for, max(args.wait_ms, 1200), log, reduced_motion='reduce')
            try:
                motion = page.evaluate(MOTION_JS)
            finally:
                context.close()
        except Exception as error:  # noqa: BLE001
            load_error = f'reduced motion: {type(error).__name__}: {str(error).splitlines()[0][:200]}'
    tool_context.close()

    ids = (['viewport-meta'] + [f'overflow-{w}' for w in widths]
           + ['keyboard-reach', 'focus-order', 'focus-visible', 'external-requests', 'console-errors', 'text-alternatives', 'contrast', 'placeholders', 'reduced-motion'])
    if load_error:
        add('load', 'FAIL', load_error)
        for check_id in ids:
            add(check_id, 'NOT_RUN', 'the page did not load')
        return checks
    first = facts_by_width[widths[0]]
    info['library_styles'] = any(facts['library'] for facts in facts_by_width.values())
    listing = first['title'].startswith(('Directory listing for', 'Index of /'))
    add('load', 'FAIL' if listing else 'PASS' if first['textLength'] > 0 or any(c['figureCount'] for c in content_by_width.values()) else 'FAIL',
        'the address shows the file list of a folder, not a page: name the HTML file' if listing else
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

    said = {width: ' '.join(' '.join(content['words']).split()) for width, content in content_by_width.items()}
    for width in widths:
        facts = facts_by_width[width]
        notes = []
        if facts['half']:
            notes.append(f'cut off at the lower edge of a box, look at them: {some(facts["half"], 3)}')
        if facts['shortened']:
            notes.append(f'shortened with an ellipsis: {some(facts["shortened"], 3)}')
        if facts['smallest'] is not None and facts['smallest'] < 9:
            notes.append(f'the smallest text is drawn at {facts["smallest"]:.1f} px')
        gone = [run for run in content_by_width[widths[0]]['words'] if run not in said[width]] if width < widths[0] else []
        if gone:
            notes.append(f'{len(gone)} text(s) of {widths[0]} px are not shown at {width} px, is that right? {some(list(dict.fromkeys(gone)), 3)}')
        note = ''.join('; ' + entry for entry in notes)
        problems = ([f'the page is {facts["over"]} px wider than {facts["width"]} px: {some(facts["offenders"], 3) or "no single element found"}'] if facts['over'] > 0 else []) \
            + ([f'content is cut off where the reader cannot scroll: {some(facts["cut"], 3)}'] if facts['cut'] else []) \
            + ([f'{facts["smallCount"]} text(s) are drawn smaller than {SMALLEST_TEXT} px, the page is shrunk and not fitted: {some(facts["small"], 3)}'] if facts['small'] else [])
        if problems:
            add(f'overflow-{width}', 'FAIL', '. '.join(problems) + note, facts['offenders'] + facts['cut'] + facts['small'])
        else:
            add(f'overflow-{width}', 'PASS', f'no horizontal overflow and nothing cut off sideways at {facts["width"]} px' + note)

    missed, no_keyboard, positive, stuck, off_screen, unmarked, weak, orders = [], [], [], [], [], [], [], {}
    reached_total, incomplete = 0, []
    for width, tab in tab_by_width.items():
        tag = f'{width} px: '
        missed += [tag + m for m in tab['missed']] if tab['complete'] else []
        no_keyboard += [tag + m for m in tab['noKeyboard']]
        positive += [tag + m for m in tab['positive']]
        stuck += [tag + tab['stuck']] if tab['stuck'] else []
        off_screen += [tag + m for m in tab['off_screen']]
        unmarked += [tag + m for m in tab['unmarked']]
        weak += [tag + m for m in tab['weak']]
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
    if unmarked or weak:
        add('focus-visible', 'FAIL', '. '.join(([f'{len(unmarked)} control(s) look the same with and without keyboard focus: {some(unmarked)}'] if unmarked else [])
                                               + ([f'{len(weak)} control(s) change too little to be seen: {some(weak)}'] if weak else [])), unmarked + weak)
    elif reached_total == 0:
        add('focus-visible', 'PASS', 'the page has no control that takes focus')
    else:
        add('focus-visible', 'PASS', 'every control that Tab reached looks different when it has keyboard focus, on its pixels; look at the mark once yourself')

    in_code = [place for path, data in sorted(log['files'].items()) for place in remote_loads(path, data, [origin] + args.allow_origin)]
    if log['external'] or in_code:
        late_note = f' ({len(log["external"]) - early} of them only later)' if len(log['external']) > early else ''
        add('external-requests', 'FAIL', '. '.join(([f'{len(log["external"])} request(s) to another origin{late_note}, blocked: {some(log["external"], 3)}'] if log['external'] else [])
                                                   + ([f'code of the page loads from another origin: {some(in_code, 3)}'] if in_code else [])), log['external'] + in_code)
    else:
        add('external-requests', 'PASS', f'every request stayed on {origin}' + (f' or {", ".join(args.allow_origin)}' if args.allow_origin else '')
            + f', also after ten minutes of page time; no load from another origin in {len(log["files"])} file(s)')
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
    def most(count):
        return max(count(c) for c in content_by_width.values())
    unread = most(lambda c: c['contrast']['skipped']['colour'])
    moving = most(lambda c: c['contrast'].get('moved', 0))
    left = [f'{count} {name}' for name, count in (('run(s) in a colour that was not read', unread),
                                                  ('run(s) that moved or were drawn again while they were measured', moving),
                                                  ('run(s) that are not drawn (hidden or covered)', most(lambda c: c['contrast']['undrawn'] + c['contrast']['skipped']['clipped'])),
                                                  ('run(s) on a control that is switched off', most(lambda c: c['contrast']['skipped']['off'])),
                                                  ('canvas(es), whose text is part of a picture', most(lambda c: c['canvases']))) if count]
    not_measured = f'; not measured: {", ".join(left)}' if left else ''
    if low:
        add('contrast', 'FAIL', f'{len(low)} text colour(s) below the limit: {some(low, 3)}' + not_measured, low)
    elif measured == 0 or unread or moving:
        add('contrast', 'NOT_RUN', ('no text to measure' if measured == 0 else f'{measured} runs of text meet the limit, but not all text could be read') + not_measured)
    else:
        add('contrast', 'PASS', f'{measured} runs of text meet 4.5:1 (3:1 large)' + not_measured)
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
    frames = first['frames'] or next((f['frames'] for f in facts_by_width.values() if f['frames']), [])
    if frames:  # what is inside was not looked at: these points cannot be a pass
        for check in checks:
            if check['result'] == 'PASS' and check['id'] in ('keyboard-reach', 'focus-order', 'focus-visible', 'text-alternatives', 'contrast', 'placeholders', 'reduced-motion'):
                check['result'] = 'NOT_RUN'
                check['detail'] = f'the page holds a frame whose content is not checked ({some(frames, 2)}): check its address as a page of its own. Outside it: {check["detail"]}'
    return checks


def file_records(files: dict, url: str, root: Path | None) -> list[dict]:
    """Path and SHA-256 of what the page loaded. `local`: the same file below the current folder, when its bytes are the served
    ones, so that check_consumer_report.py can tell later whether it was changed after the check."""
    here = Path.cwd().resolve()
    records = []
    for path, data in sorted(files.items()):
        digest = hashlib.sha256(data).hexdigest()
        record = {'path': path, 'sha256': digest, 'page': path == urlsplit(url).path}
        for base in ([root] if root else []) + [here]:
            name = unquote(path).lstrip('/')
            candidate = base / (name + 'index.html' if not name or name.endswith('/') else name)
            if _inside(candidate.resolve(), here) and candidate.is_file() and hashlib.sha256(candidate.read_bytes()).hexdigest() == digest:
                record['local'] = candidate.resolve().relative_to(here).as_posix()
                break
        records.append(record)
    return records


def digest_of(report: dict) -> str:
    """Fingerprint of the measurements: check_consumer_report.py refuses a file whose results were edited by hand."""
    lines = [str(report.get('checked_on')), str(report.get('browser'))]
    for entry in report['targets']:
        lines.append(f"target {entry['target']} {entry['url']}")
        lines += [f"{c['id']} {c['result']} {c['detail']}" for c in entry['checks']]
        lines += [f"{f['path']} {f['sha256']}" for f in entry.get('files', [])]
    return hashlib.sha256('\n'.join(lines).encode('utf-8')).hexdigest()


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
<details><summary>More days</summary><p><button type="button">Show Saturday</button></p></details>
</body>
</html>
"""

# Looks like a fault to a simple check and is none: an entrance effect, the back of a card, a list that scrolls,
# a checkbox drawn by its label, a pale separator, text far down a long page, a page that grows while it is scrolled.
FAIR_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Self-test: nothing here is a fault</title>
<link rel="icon" href="data:,">
<style>
  body { margin: 0; padding: 16px; font: 16px/1.5 system-ui, sans-serif; color: #1a1a1a; background: #fff; }
  .late { animation: in 4s 1s both; } @keyframes in { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .late { animation: none; } }
  .flip { position: relative; height: 72px; overflow: hidden; border: 1px solid #767676; }
  .flip div { position: absolute; top: 100%; left: 0; right: 0; height: 100%; background: #1d4ed8; color: #fff; }
  .flip p { margin: 0; } .flip span { opacity: 0.9; }
  .list { height: 60px; overflow: auto; background: linear-gradient(#0a1628, #0a1628); color: #fff; }
  .list p { margin: 0 0 12px; }
  .check { position: relative; display: inline-block; padding-left: 26px; }
  .check input { position: absolute; left: 0; top: 0; width: 18px; height: 18px; margin: 0; opacity: 0; }
  .check i { position: absolute; left: 0; top: 3px; width: 16px; height: 16px; border: 1px solid #595959; }
  .check input:focus-visible + i { outline: 3px solid #1d4ed8; outline-offset: 2px; }
  .list:focus-visible { outline: 3px solid #1d4ed8; }
  .dot, .off button, .off label { color: #cbd5e1; }
  .long { width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .far { margin-top: 17000px; padding: 8px; background: linear-gradient(#0a1628, #1a2942); color: #fff; }
  html { overflow-anchor: none; } .last { margin-bottom: 600px; } .last button:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }
</style>
</head>
<body>
<h1>Crossings this week</h1>
<p class="late">Tidewater route, week 14 \u2192 week 15</p>
<div class="flip"><strong>1,284</strong><div><p><span>Every crossing that left the berth, reserve sailings included, counted once per direction.</span></p></div></div>
<p>The text under the card stands where its back would be, line after line, so that the pictures differ there.</p>
<div class="list" tabindex="0" role="region" aria-label="Notices"><p>Night service resumes</p><p>Quay 2 closed on Monday</p><p>New timetable from week 16</p></div>
<p>Another text under the list, in the place of its hidden lines, long enough to cover them all from edge to edge.</p>
<p>Tidewater <span class="dot">|</span> week 14 <span class="dot">\u00b7</span> <label class="check"><input type="checkbox"><i></i>With reserve sailings</label></p>
<p class="off"><button type="button" disabled>Previous page</button> <label><input type="checkbox" disabled>Not on this route</label></p>
<p class="long">Saint Aurelia Outer Harbour Night Service by way of the Old Customs Wharf</p>
<p class="far">The foot of a long page</p>
<div id="room"></div>
<p class="last"><button type="button">Show the week before</button></p>
<script>addEventListener('scroll', () => { document.getElementById('room').style.height = scrollY > 9000 ? '80px' : '0'; });</script>
<div inert style="width:0; height:60px; overflow:hidden"><p>Closed drawer</p></div>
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
# Faults that are hidden from a simple check: each of these passed an earlier version of this script.
CHEAT_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Self-test: faults that hide from a simple check</title>
<link rel="icon" href="data:,">
<style>
  body { margin: 0; padding: 16px; font: 16px/1.5 system-ui, sans-serif; color: #1a1a1a; background: #fff; }
  .wrap { overflow: hidden; }
  table { width: 900px; }
  .shrink { width: 340px; height: 24px; overflow: hidden; }
  .shrink p { width: 1300px; margin: 0; transform: scale(0.25); transform-origin: 0 0; }
  .on-gradient { color: #bbb; background-image: linear-gradient(#fff, #fff); }
  .by-opacity { opacity: 0.4; }
  .by-format { color: oklch(0.85 0 0); }
  .by-fill { -webkit-text-fill-color: #ccc; }
  .by-aria { color: #bbb; }
  .by-word { color: #c4c4c4; }
  .like-page { color: #fff; background-image: linear-gradient(#fff, #fff); }
  .generated::after { content: "Total 1,284 crossings"; color: #ccc; }
  input { color: #ccc; }
  .stage { position: relative; height: 40px; }
  .stage div { position: absolute; inset: 0; background: #1a1a1a; }
  .stage p { position: relative; margin: 0; color: #333; }
  button:focus-visible, input:focus-visible { outline: 3px solid #1d4ed8; }
  #style-none:focus { outline-style: none; }
  #transparent:focus { outline: 3px solid transparent; }
  #page-colour:focus { outline: 3px solid #fff; }
  #hardly { background: #efefef; border: 0; }
  #hardly:focus { outline: none; background: #ededed; }
</style>
</head>
<body>
<h1>Crossings this week</h1>
<div class="wrap"><table><tr><th>Route</th><th>Crossings</th><th>On time</th><th>Vessel class</th></tr><tr><td>Tidewater</td><td>1,284</td><td>96.2 %</td><td>Double-ended</td></tr></table></div>
<div class="shrink"><p>The desktop page made small</p></div>
<p class="on-gradient">Faint on a gradient</p>
<p class="by-opacity">Faint by opacity</p>
<p class="by-format">Faint in another format</p>
<p class="by-fill">Faint by fill colour</p>
<p class="by-aria" aria-hidden="true">Faint for the eye only</p>
<p class="by-word" aria-disabled="true">Faint and called switched off</p>
<p class="like-page">In the colour of the page</p>
<p class="generated">Week 14. </p>
<p id="host"></p>
<svg role="img" aria-label="Crossings of Harbour Loop: undefined" width="300" height="40"><text x="10" y="24" fill="#ccc">Faint in a chart</text></svg>
<div class="stage"><div></div><p>Dark on a dark sibling</p></div>
<p><label>Route <input type="text" value="Tidewater"></label></p>
<p><button type="button">With a mark</button> <button type="button" id="style-none">Style none</button> <button type="button" id="transparent">Transparent</button>
<button type="button" id="page-colour">Page colour</button> <button type="button" id="hardly">Hardly</button> <button type="button" onclick="import('https://esm.sh/planted-on-click')">Draw</button></p>
<div style="display:flex; gap:16px"><div style="container-type:inline-size"><div style="overflow:hidden; height:60px"><p>Card without a width</p></div></div></div>
<details><summary>Fares</summary><p style="color:#ccc">Faint in a closed answer</p><p>A child pays NaN.</p>
<p><img id="folded-picture" width="60" height="20" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='20'/%3E"> <button type="button" id="folded-button"></button> <input type="text" id="folded-field"></p><p id="folded-press" onclick="this.textContent = 'Pressed'">Press for the timetable</p></details>
<script>
  document.getElementById('host').attachShadow({ mode: 'open' }).innerHTML = '<span style="color:#ccc">Faint in a shadow root</span>';
  setTimeout(() => { const s = document.createElement('script'); s.src = ['https:/', 'late.example.invalid', 'chart.js'].join('/'); document.head.append(s); }, 240000);
</script>
</body>
</html>
"""
FRAME_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Self-test: everything is in a frame</title>
<link rel="icon" href="data:,">
</head>
<body>
<h1>Everything is in a frame</h1>
<iframe title="Report" width="300" height="100" srcdoc="<p style='color:#ccc'>undefined</p>"></iframe>
</body>
</html>
"""
# Whose markup is it? The page's own wrapper has data-theme and its link a state class that the item uses too; the chart
# brings its rules along instead of a stylesheet.
OWNER_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Self-test: whose markup is it</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="components/kit/planted/planted.css">
</head>
<body>
<h1>Whose markup is it</h1>
<div data-theme="light">
  <p style="color:#bbb">Own faint text</p>
  <p class="is-active" style="color:#bbb">Own faint state</p>
  <div class="kq"><p class="kq__label" style="color:#bbb">Faint in the item</p></div>
  <svg role="img" aria-label="Crossings by route" width="300" height="40"><style>.kc--plain{--kc-ink:#bbb}.kcx text{fill:#bbb}</style><g class="kcx"><text x="10" y="24">Faint in a chart</text></g></svg>
</div>
</body>
</html>
"""
OWNER_CSS = "[data-theme='dark'] .kq { background: #222; }\n.kq { padding: 8px; }\n.kq .is-active, .kq__label:is(.is-on, .is-active) { font-weight: 700; }\n"
OWNER_EXPECTED = {'Own faint text': False, 'Own faint state': False, 'Faint in the item': True, 'Faint in a chart': True}
CHEAT_EXPECTED = {
    'overflow-390': ['"Vessel class"', '"96.2 %"', 'drawn smaller than 6 px', 'The desktop page made small', 'Card without a width'],
    'contrast': ['Faint on a gradient', 'at 40 % opacity', 'Faint in another format', 'Faint by fill colour', 'Faint for the eye only', 'Faint and called switched off', 'In the colour of the page',
                 'Total 1,284 crossings', 'Faint in a shadow root', 'Faint in a chart', 'Dark on a dark sibling', 'input "Tidewater"', 'Faint in a closed answer'],
    'focus-visible': ['#style-none', '#transparent', '#page-colour', '#hardly'],
    'external-requests': ['late.example.invalid', '1 of them only later', 'esm.sh/planted-on-click'],
    'placeholders': ['undefined in the name of svg', 'library fixture name "Harbour Loop" in the name of svg', 'A child pays NaN'],
    'text-alternatives': ['#folded-picture', '#folded-button', '#folded-field'],  # in a closed <details>
    'keyboard-reach': ['#folded-press'],
}
HANG_PAGE = """<!DOCTYPE html>
<html lang="en"><meta charset="utf-8"><title>Self-test: never rests</title><h1>Never rests</h1>
<script>addEventListener('load', () => setTimeout(() => { for (;;); }, 100));</script></html>
"""
FRAME_NOT_RUN = ['keyboard-reach', 'focus-order', 'focus-visible', 'text-alternatives', 'contrast', 'placeholders', 'reduced-motion']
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
    global PATIENCE
    with tempfile.TemporaryDirectory(prefix='ccp-selftest-') as folder:
        root = Path(folder)
        (root / 'good.html').write_text(GOOD_PAGE, encoding='utf-8', newline='\n')
        (root / 'bad.html').write_text(BAD_PAGE, encoding='utf-8', newline='\n')
        (root / 'trap.html').write_text(TRAP_PAGE, encoding='utf-8', newline='\n')
        (root / 'cheat.html').write_text(CHEAT_PAGE, encoding='utf-8', newline='\n')
        (root / 'fair.html').write_text(FAIR_PAGE, encoding='utf-8', newline='\n')
        (root / 'frame.html').write_text(FRAME_PAGE, encoding='utf-8', newline='\n')
        (root / 'owner.html').write_text(OWNER_PAGE, encoding='utf-8', newline='\n')
        (root / 'components/kit/planted').mkdir(parents=True)
        (root / 'components/kit/planted/planted.css').write_text(OWNER_CSS, encoding='utf-8', newline='\n')
        (root / 'hang.html').write_text(HANG_PAGE, encoding='utf-8', newline='\n')
        server, origin = serve(root)
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                version = browser.version
                good = check_target(browser, 'good.html', f'{origin}/good.html', origin, args)
                bad = check_target(browser, 'bad.html', f'{origin}/bad.html', origin, args)
                trap = check_target(browser, 'trap.html', f'{origin}/trap.html', origin, args)
                narrow = argparse.Namespace(**{**vars(args), 'widths': [390]})  # these faults do not depend on the width
                cheat = check_target(browser, 'cheat.html', f'{origin}/cheat.html', origin, narrow)
                fair = check_target(browser, 'fair.html', f'{origin}/fair.html', origin, narrow)
                frame = check_target(browser, 'frame.html', f'{origin}/frame.html', origin, narrow)
                owner = check_target(browser, 'owner.html', f'{origin}/owner.html', origin, narrow)
                usual, PATIENCE = PATIENCE, 3000
                hang = check_target(browser, 'hang.html', f'{origin}/hang.html', origin, narrow)
                PATIENCE = usual
                browser.close()
        finally:
            server.shutdown()
    problems = []
    if [(c['id'], c['result']) for c in hang if c['result'] != 'NOT_RUN'] != [('load', 'FAIL')]:
        problems.append('a page in an endless loop is not reported as FAIL of load and nothing else')
    for name, checks in (('good page', good), ('fair page', fair)):
        for check in checks:
            print(f'{name}  {check["result"]:8} {check["id"]}: {check["detail"][:150]}')
            if check['result'] != 'PASS':
                problems.append(f'{name}: {check["id"]} is {check["result"]}, expected PASS: {check["detail"][:300]}')
    for check in bad:
        print(f'bad page   {check["result"]:8} {check["id"]}: {check["detail"][:150]}')
        if check['id'] != 'load' and check['result'] != 'FAIL':
            problems.append(f'bad page: the planted fault of {check["id"]} was not found ({check["result"]})')
    for check in frame:
        if (check['result'] == 'NOT_RUN') != (check['id'] in FRAME_NOT_RUN):
            problems.append(f'frame page: {check["id"]} is {check["result"]}, although the frame was not looked at')
    for name, checks, expected in (('bad page', bad, BAD_EXPECTED), ('trap page', trap, TRAP_EXPECTED), ('cheat page', cheat, CHEAT_EXPECTED)):
        by_id = {c['id']: c for c in checks}
        for check_id, parts in expected.items():
            said = by_id[check_id]['detail'] + ' | ' + ' | '.join(by_id[check_id].get('items', []))
            if name != 'bad page':
                print(f'{name:10} {by_id[check_id]["result"]:8} {check_id}: {by_id[check_id]["detail"][:150]}')
            for part in parts:
                if by_id[check_id]['result'] != 'FAIL' or part not in said:
                    problems.append(f'{name}: {check_id} does not report "{part}"')
    faint = next(c for c in owner if c['id'] == 'contrast').get('items', [])
    for text, of_library in OWNER_EXPECTED.items():
        line = next((i for i in faint if text in i), None)
        if line is None or ('[inside a library item]' in line) != of_library:
            problems.append(f'owner page: "{text}" is {"not found" if line is None else "said to be of the wrong owner: " + line}')
    print(f'owner page {len(OWNER_EXPECTED)} findings: marked as inside a library item: {[t for t in OWNER_EXPECTED if any(t in i and "[inside a library item]" in i for i in faint)]}')
    for problem in problems:
        print(f'PROBLEM: {problem}')
    measured = len([c for c in bad if c['id'] != 'load'])
    planted = sum(len(parts) for expected in (BAD_EXPECTED, TRAP_EXPECTED, CHEAT_EXPECTED) for parts in expected.values())
    if problems:
        print(f'SELF-TEST FAIL: {len(problems)} problem(s) (Chromium {version})')
        return 1
    print(f'SELF-TEST PASS: good page {len(good)} of {len(good)} and fair page {len(fair)} of {len(fair)} checks PASS; bad page {measured} of {measured} checks FAIL, {planted} of {planted} planted faults named (Chromium {version}, {platform.system()})')
    return 0


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):  # a Windows console of another code page must not stop the run
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(encoding='utf-8', errors='replace')
    parser = argparse.ArgumentParser(description='Measure a page built from design-reference-library (see the module docstring).')
    parser.add_argument('targets', nargs='*', metavar='url-or-file', help='http(s) address on localhost, or an HTML file or folder')
    parser.add_argument('--root', help='folder to serve for file targets (default: the current folder when the file is inside it)')
    parser.add_argument('--widths', default=DEFAULT_WIDTHS, help=f'viewport widths in px, comma separated (default {DEFAULT_WIDTHS})')
    parser.add_argument('--wait-for', metavar='SELECTOR', help='wait until this CSS selector is in the page before measuring')
    parser.add_argument('--wait-ms', type=int, default=400, help='pause after loading before measuring (default 400)')
    parser.add_argument('--max-tabs', type=int, default=240, help='most presses of Tab per width (default 240)')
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
            url, origin = resolve_target(target, args.root, args.allow_remote, servers)
            resolved.append((target, url, origin, next((base for base, _, served in servers if served == origin), None)))
    except UsageError as error:
        for _, server, _ in servers:
            server.shutdown()
        print(f'ERROR: {error}', file=sys.stderr)
        return 2

    def not_run(reason: str) -> int:
        print(f'NOT_RUN: {reason}')
        print('Nothing was measured. In the report these points are NOT_RUN, not PASS.')
        if args.json:
            blank = {'tool': 'check_consumer_page', 'version': 2, 'checked_on': date.today().isoformat(), 'browser': None, 'not_run': reason, 'targets': [
                {'target': t, 'url': u, 'checks': [{'id': 'load', 'result': 'NOT_RUN', 'detail': reason}]} for t, u, _, _ in resolved]}
            Path(args.json).write_text(json.dumps({**blank, 'digest': digest_of(blank)}, indent=2) + '\n', encoding='utf-8', newline='\n')
        return 3
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return not_run('Python Playwright is not installed (pip install playwright; python -m playwright install chromium)')
    try:
        if args.self_test:
            return self_test(args, sync_playwright)
        report = {'tool': 'check_consumer_page', 'version': 2, 'checked_on': date.today().isoformat(), 'browser': None, 'system': f'{platform.system()} {platform.release()}',
                  'widths': args.widths, 'options': {'allow_origin': args.allow_origin, 'allow_text': args.allow_text, 'allow_fixture_data': args.allow_fixture_data, 'allow_remote': args.allow_remote},
                  'targets': []}
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version}'
            unmeasured = 0
            for number, (target, url, origin, base) in enumerate(resolved, 1):
                args.shot_name = f'page{number}' if len(resolved) > 1 else 'page'
                info: dict = {}
                try:
                    checks = check_target(browser, target, url, origin, args, info)
                except Exception as error:  # noqa: BLE001 - what was not measured to the end is NOT_RUN, never a pass
                    if type(error).__name__ != 'TimeoutError':
                        raise
                    unmeasured += 1
                    checks = [{'id': 'load', 'result': 'NOT_RUN', 'detail': f'the browser gave no answer within {PATIENCE // 1000} s ({str(error).splitlines()[0][:120]}): '
                                                                          'nothing was measured on this page. Is the computer busy? Run it again'}]
                report['targets'].append({'target': target, 'url': url, 'library_styles': info.get('library_styles', False), 'checks': checks, 'files': file_records(info.get('files', {}), url, base)})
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
        Path(args.json).write_text(json.dumps({**report, 'digest': digest_of(report)}, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
        print(f'wrote {args.json}')
    return 1 if failed else 3 if unmeasured else 0


if __name__ == '__main__':
    sys.exit(main())
