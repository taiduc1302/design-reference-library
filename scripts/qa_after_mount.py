#!/usr/bin/env python3
"""Browser checks of what happens after a mount: focus, keys, reduced motion, several items on one page, destroy().

    python scripts/qa_after_mount.py                      # all parts, about two minutes
    python scripts/qa_after_mount.py --only gallery,city  # see PARTS for the names

The port comparisons look at pictures of one mounted item. This script looks at what a picture does not show:
  destroy   every mount function of the ports and the concept: mounted, used with mouse and keyboard, destroyed; then no
            listener on window, document, the host or a media query, no timer, frame or observer of it may be left;
  repeat    the Assisted Report, the City report and the tutorials, 20 times each and destroyed in the middle of their
            movement: the same count directly afterwards, no WebGL context and no nodes kept (a page may hold about 16
            contexts, then the browser takes the oldest away);
  motion    a reader who wants less motion gets no port that moves by itself, in its styles, its drawings or its pictures;
  city      keyboard focus after a view switch, after new data and inside an iframe; two tutorials; a tutorial shown
            without focus leaves the page's keys alone; Alt+Left stays the browser's own; the button that opened a
            tutorial gets the focus back although new data has redrawn it, a guide with new content keeps it;
  report    Assisted Report: Tab reaches the chart panels, a section link moves the reading position, the option
            reducedMotion stops the shader, the browser voice survives pause and stop, a refused microphone is said;
  repairs   Assisted Report: without options it is the author's page, flaws included; `repairSource` hides the pointer dot
            until the pointer moves, shows headlines with whole letters and fits the large section words to their column,
            and moves nothing else; `labels` reach the briefing's controls and the browser voice, as text only, and a
            long unit leaves the bars of the segments their room on a phone;
  gallery   the page can be used by keyboard from the top; a broken catalogue entry is named and hides no other;
  demos     a state in the address that no fixture has opens the default state;
  scale     words in the drawn frame of a report page stand where the layout says, at 1920 px and after the window changed.
Nothing leaves the local server. No upstream checkout is needed.
"""
from __future__ import annotations

import argparse
import io
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import known_names, serve, ROOT  # noqa: E402

OUT = ROOT / '.qa-output' / 'after-mount'
FIX = '/components/fidelity'

# Counts what is alive outside the mounted markup. `host` is the element the item was mounted into.
WATCH = """(() => {
  const live = window.__live = { listeners: [], frames: new Set(), timers: new Set(), observers: new Map(), host: null };
  const outside = (t) => t === window || t === document || t === live.host || (window.MediaQueryList && t instanceof MediaQueryList);
  const name = (t) => (t === window ? 'window' : t === document ? 'document' : t === live.host ? 'host' : 'media query');
  const capture = (o) => Boolean(typeof o === 'object' && o ? o.capture : o);
  const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype;
  EventTarget.prototype.addEventListener = function (type, fn, o) {
    if (outside(this) && fn && !live.listeners.some((l) => l.t === this && l.type === type && l.fn === fn && l.capture === capture(o))) live.listeners.push({ t: this, type, fn, capture: capture(o), at: name(this) });
    return add.call(this, type, fn, o);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, o) {
    live.listeners = live.listeners.filter((l) => !(l.t === this && l.type === type && l.fn === fn && l.capture === capture(o)));
    return remove.call(this, type, fn, o);
  };
  const pair = (set, start, stop, once) => {
    const from = window[start].bind(window), to = window[stop].bind(window);
    window[start] = (fn, ...rest) => { const id = from((...a) => { if (once) set.delete(id); return fn(...a); }, ...rest); set.add(id); return id; };
    window[stop] = (id) => { set.delete(id); to(id); };
  };
  pair(live.frames, 'requestAnimationFrame', 'cancelAnimationFrame', true);
  pair(live.timers, 'setTimeout', 'clearTimeout', true);
  pair(live.timers, 'setInterval', 'clearInterval', false);
  for (const kind of ['ResizeObserver', 'IntersectionObserver', 'MutationObserver']) {
    const Base = window[kind];
    window[kind] = class extends Base {
      // on the list only while it watches something: the list itself must not keep a destroyed item in memory
      #on = new Set();
      observe(t, ...a) { this.#on.add(t); live.observers.set(this, kind); return super.observe(t, ...a); }
      unobserve(t) { this.#on.delete(t); if (!this.#on.size) live.observers.delete(this); return super.unobserve(t); }
      disconnect() { this.#on.clear(); live.observers.delete(this); return super.disconnect(); }
    };
  }
  /* what is alive now; without the entries of an earlier list, if one is given */
  window.__left = (before = []) => { const was = [...before]; return [...live.listeners.map((l) => `${l.type} listener on ${l.at}`), ...[...live.frames].map(() => 'animation frame'), ...[...live.timers].map(() => 'timer'),
    ...live.observers.values()].sort().filter((x) => { const i = was.indexOf(x); if (i >= 0) was.splice(i, 1); return i < 0; }); };
})();"""

PAGE = """<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1'><title>after mount</title>
{css}<style>html,body{{margin:0}} #t{{position:relative;min-height:720px}}</style></head><body><a id='before' href='#before'>before</a><div id='t'></div><button id='after' type='button'>after</button>
<script type='module'>
const at = '{fix}/';
const f = (path) => import(at + path);
window.__items = {{
  'assisted-report': async (t) => (await f('assisted-report/assisted-report.mjs')).mountAssistedReport(t, (await f('assisted-report/fixtures.mjs')).REPORT, window.__options ?? {{}}),
  'city-executive-summary': async (t) => (await f('city-dashboard/city-dashboard.mjs')).mountExecutiveSummary(t, (await f('city-dashboard/fixtures.mjs')).BASE),
  'city-report': async (t) => (await f('city-dashboard/city-report.mjs')).mountCityReport(t, {{ ...(await f('city-dashboard/report-fixtures.mjs')).REPORT_STATES.temporal, ...(window.__state ?? {{}}) }}),
  'city-tutorial': async (t) => (await f('city-tutorial/city-tutorial.mjs')).mountTutorial(t, {{ page: 'temporal-analysis', step: 3 }}),
  'city-dimension-card': async (t) => (await f('city-dimension-card/city-dimension-card.mjs')).mountDimensionCard(t, (await f('city-dimension-card/fixtures.mjs')).BASE_CARDS[0]),
  'city-peak-card': async (t) => (await f('city-peak-card/city-peak-card.mjs')).mountPeakCard(t, (await f('city-peak-card/fixtures.mjs')).BASE_PEAK_CARDS[0]),
  'city-rank-card': async (t) => (await f('city-rank-card/city-rank-card.mjs')).mountRankCard(t, (await f('city-rank-card/fixtures.mjs')).BASE_RANK_CARDS[0]),
  'city-radar': async (t) => (await f('city-radar/city-radar.mjs')).mountRadar(t, (await f('city-radar/fixtures.mjs')).BASE_RADAR),
  'city-notifications-panel': async (t) => (await f('city-notifications-panel/city-notifications-panel.mjs')).mountInsightsPanel(t, (await f('city-notifications-panel/fixtures.mjs')).INSIGHTS_STATES.three),
  'city-performance-insight': async (t) => (await f('city-performance-insight/city-performance-insight.mjs')).mountPerformanceInsight(t, (await f('city-performance-insight/fixtures.mjs')).BASE_INSIGHT),
  'city-ranking-cells': async (t) => (await f('city-ranking-cells/city-ranking-cells.mjs')).mountRankingCell(t, 'sparkline', (await f('city-ranking-cells/fixtures.mjs')).RANKING_ROWS[0]),
  'city-trend-sparkline': async (t) => (await f('city-trend-sparkline/city-trend-sparkline.mjs')).mountSparkline(t, (await f('city-trend-sparkline/fixtures.mjs')).SPARK_ROWS[0]),
  'city-yoy-pill': async (t) => (await f('city-yoy-pill/city-yoy-pill.mjs')).mountYoyPill(t, (await f('city-yoy-pill/fixtures.mjs')).PILL_STATES.good),
  'peaches-report': async (t) => (await f('peaches-dashboard/peaches-dashboard.mjs')).mountPeachesDashboard(t, (await f('peaches-dashboard/fixtures.mjs')).BASE),
  'peaches-kpi-row': async (t) => (await f('peaches-kpi-row/peaches-kpi-row.mjs')).mountPeachesKpiRow(t, (await f('peaches-kpi-row/fixtures.mjs')).BASE_INPUT),
  'peaches-trade-tower': async (t) => (await f('peaches-trade-tower/peaches-trade-tower.mjs')).mountTradeTower(t, (await f('peaches-trade-tower/fixtures.mjs')).BASE_TOWER),
  'peaches-test-donut': async (t) => (await f('peaches-test-donut/peaches-test-donut.mjs')).mountTestDonut(t, (await f('peaches-test-donut/fixtures.mjs')).DONUT_BASE),
  'peaches-tutorial': async (t) => (await f('peaches-tutorial/peaches-tutorial.mjs')).mountTutorialGuide(t, 'overview', {{ open: true }}),
  'with-without-toggle': async (t) => (await import('/components/concepts/with-without-toggle/with-without-toggle.mjs')).mountWithWithoutToggle(t, (await import('/components/concepts/with-without-toggle/fixtures.mjs')).BASE_INPUT),
}};
document.body.dataset.ready = '1';
</script></body></html>"""


class Run:
    """One page per check; a check that throws is a failure of that check, not the end of the run."""

    def __init__(self, browser, base):
        self.browser, self.base, self.results = browser, base, []

    def check(self, name, ok, detail=''):
        self.results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name} {detail}", flush=True)

    def open(self, url='/.qa-output/after-mount/page.html', width=1440, height=900, init=None, routes=(), **context):
        page = self.browser.new_page(viewport={'width': width, 'height': height}, **context)
        page.log = {'errors': [], 'foreign': []}
        page.on('pageerror', lambda e: page.log['errors'].append(str(e)))
        page.on('console', lambda m: page.log['errors'].append(m.text) if m.type == 'error' else None)
        page.on('request', lambda r: page.log['foreign'].append(r.url) if not r.url.startswith((self.base, 'data:', 'blob:')) else None)
        for script in init or ():
            page.add_init_script(script)
        for pattern, handler in routes:
            page.route(pattern, handler)
        page.goto(self.base + url, wait_until='load')
        if 'after-mount/page.html' in url:
            page.wait_for_selector('body[data-ready="1"]')
        return page

    def close(self, page, name):
        self.check(f'{name}: no console errors, nothing from outside', not page.log['errors'] and not page.log['foreign'], page.log if page.log['errors'] or page.log['foreign'] else '')
        page.close()


ACTIVE = """() => { const a = document.activeElement; return a && a !== document.body ? (a.id || a.dataset.view || a.dataset.page || a.dataset.kind || a.getAttribute('class') || a.tagName) : 'nothing'; }"""


# ---------------------------------------------------------------- destroy()
def part_destroy(run: Run, only=None):
    page = run.open(init=[WATCH])
    names = page.evaluate('Object.keys(window.__items)')
    mounts = sorted(set(re.findall(r'^export function (mount[A-Z]\w+)', '\n'.join(
        p.read_text(encoding='utf-8') for d in ('fidelity', 'concepts') for p in (ROOT / 'components' / d).glob('*/*.mjs')), re.M)))
    page_text = (OUT / 'page.html').read_text(encoding='utf-8')
    missing = [m for m in mounts if m not in page_text and m not in ('mountChart', 'mountVoice')]  # those two belong to mountAssistedReport
    run.check('destroy: every mount function of the ports is on the list', not missing and len(names) >= 19, missing or f'{len(names)} items')
    for name in names:
        page.evaluate("""async (name) => {
            window.__live.host = document.querySelector('#t');
            window.__before = window.__left();
            window.__handle = await window.__items[name](window.__live.host); }""", name)
        page.wait_for_timeout(150)
        filled = page.evaluate("document.querySelector('#t').childElementCount")
        for x, y in ((300, 200), (640, 360), (900, 420)):
            page.mouse.move(x, y)
        page.mouse.wheel(0, 300)
        page.mouse.click(640, 300)
        for key in ('Tab', 'Tab', 'Enter', 'ArrowRight'):
            page.keyboard.press(key)
        page.wait_for_timeout(100)
        left = page.evaluate("""async () => {
            window.__handle.destroy();
            return { extra: window.__left(window.__before), children: document.querySelector('#t').childElementCount, inert: document.querySelectorAll('[inert]').length }; }""")
        run.check(f'destroy: {name} leaves nothing behind', filled and not left['extra'] and not left['children'] and not left['inert'], left if left['extra'] or left['children'] or left['inert'] else '')
        page.evaluate("window.scrollTo(0, 0); document.activeElement.blur(); document.querySelector('#t').replaceChildren()")
    run.close(page, 'destroy')


# ---------------------------------------------------------------- a reader who wants less motion
# What moves by itself after a mount: running animations of the styles, animations in a drawing, and pictures with one inside, which no style can stop.
MOVES = """async () => {
  const out = {}, t = document.querySelector('#t');
  for (const name of Object.keys(window.__items)) {
    const item = await window.__items[name](t); if (name === 'city-executive-summary') item.update({ view: 'Ranking' });
    await new Promise((ok) => setTimeout(ok, 80));
    out[name] = document.getAnimations().filter((a) => a.playState === 'running' && t.contains(a.effect?.target) && a.effect.getComputedTiming().activeDuration > 20).length + t.querySelectorAll('animate, animateTransform, animateMotion').length
      + [...t.querySelectorAll('img')].filter((i) => i.src.startsWith('data:image/svg') && decodeURIComponent(i.src).includes('<animate')).length;
    item.destroy(); t.replaceChildren(); }
  return out; }"""


def part_motion(run: Run, only=None):
    for wish in ('reduce', 'no-preference'):
        page = run.open(width=1280, reduced_motion=wish)
        moves = {name: n for name, n in page.evaluate(MOVES).items() if n}
        if wish == 'reduce':
            run.check('motion: with reduced motion no port moves by itself', not moves, moves)
        else:
            run.check('motion: without that wish the ranking of the summary draws its lines', moves.get('city-executive-summary', 0) > 5, moves)
        run.close(page, f'motion ({wish})')


# ---------------------------------------------------------------- the same, twenty times
REPEAT = """async () => {
  const f = (path) => import('/components/fidelity/' + path);
  const t = document.querySelector('#t'), over = t.parentNode.appendChild(document.createElement('div'));
  over.style.cssText = 'position:absolute;left:0;top:0;width:1280px;height:720px;pointer-events:none';
  const own = document.createElement('canvas'); document.body.append(own);
  window.__own = own.getContext('webgl'); // a canvas of the page around the item
  const { mountAssistedReport } = await f('assisted-report/assisted-report.mjs'), { REPORT } = await f('assisted-report/fixtures.mjs');
  const { mountCityReport } = await f('city-dashboard/city-report.mjs'), { REPORT_STATES } = await f('city-dashboard/report-fixtures.mjs');
  const { createReportTutorial } = await f('city-dashboard/city-report-tutorial.mjs');
  const { mountTutorial } = await f('city-tutorial/city-tutorial.mjs'), { mountTutorialGuide } = await f('peaches-tutorial/peaches-tutorial.mjs');
  const states = ['executive', 'performance', 'overview', 'filterOpen', 'notificationsOpen'].map((k) => REPORT_STATES[k]); // five, so that the first count has all their pictures
  window.__repeat = { // [mount, use, end]: `end` runs in the middle of what `use` has started
    'assisted-report': (i) => { const v = mountAssistedReport(t, REPORT, { reducedMotion: i % 5 === 4 ? true : undefined });
      return [() => { v.engine.start(); if (i % 2) v.engine.pick(i % 3 ? 'full' : '2'); if (i % 4 === 3) v.engine.togglePause(); scrollTo(0, 400 * (i % 6)); }, () => v.destroy()]; },
    'city-report': (i) => { const v = mountCityReport(t, states[i % states.length]);
      return [() => { t.querySelector("[data-action='filter']")?.click(); if (i % 2) v.update({ panel: null }); }, () => v.destroy()]; },
    'city-report with its tutorial': (i) => { const g = createReportTutorial(t, over), v = mountCityReport(t, REPORT_STATES.temporal, { onAction: g.onAction });
      return [() => { t.querySelector("[data-action='tutorial']").click(); if (i % 2) v.update({ periodYear: 2020 }); }, () => { if (i % 3) g.destroy(); else g.close(); v.destroy(); }]; },
    'city-tutorial': (i) => { const v = mountTutorial(t, { page: 'temporal-analysis', step: 1 + i % 5, focus: i % 3 !== 0, targetsFor: () => own }); return [() => v.next(), () => (i % 2 ? v.close() : v.destroy())]; },
    'peaches-tutorial': (i) => { const v = mountTutorialGuide(t, 'overview', { open: i % 2 === 0 }); return [() => v.toggle(), () => v.destroy()]; },
  };
  return Object.keys(window.__repeat); }"""


def part_repeat(run: Run, only=None):
    page = run.open(init=[WATCH], width=1000, height=420)  # the shaders are drawn by the processor: a large window takes minutes
    names = page.evaluate(REPEAT)
    cdp = page.context.new_cdp_session(page)
    cdp.send('Performance.enable')

    def nodes():
        for _ in range(3):
            cdp.send('HeapProfiler.collectGarbage')
        return next(int(m['value']) for m in cdp.send('Performance.getMetrics')['metrics'] if m['name'] == 'Nodes')

    def left_over(enough):
        """The count when `enough(before, now)`; a busy computer gives nodes back late, so up to five seconds are waited for that, and
        the browser keeps the item that lay under the mouse until the mouse moves again. What is kept for good stays."""
        now = nodes()
        for turn in range(16):
            page.mouse.move(500 + turn % 2, 250)
            page.wait_for_timeout(300)
            before, now = now, nodes()
            if enough(before, now):
                break
        return now

    for name in names:
        page.evaluate("window.__live.host = document.querySelector('#t'); window.__before = window.__left()")
        left, kept = [], {}
        for i in range(20):
            page.evaluate('([name, i]) => { window.__now = window.__repeat[name](i); }', [name, i])
            page.wait_for_timeout(40 if i % 2 else 160)
            for x, y in ((300, 100), (640, 200), (900, 300)):
                page.mouse.move(x, y)
            page.evaluate('window.__now[0]()')
            page.mouse.move(500, 250)
            left.append(page.evaluate("""() => { const gl = [...document.querySelectorAll('#t canvas')].map((c) => c.getContext('webgl2') ?? c.getContext('webgl')).filter(Boolean);
                window.__now[1](); window.__now = null; return [...window.__left(window.__before), ...gl.filter((g) => !g.isContextLost()).map(() => 'WebGL context')]; }"""))
            if i in (4, 19):  # after a round of five the browser has every SVG picture; their nodes stay in its cache
                kept[i] = left_over((lambda before, now: before == now) if i == 4 else (lambda before, now: now <= kept[4] + 50))
        worst = max(left, key=len)
        run.check(f'repeat: {name}, nothing is left directly after any of 20 destroys', not worst, f'{len(worst)}: {sorted(set(worst))}' if worst else '')
        run.check(f'repeat: {name} keeps no nodes', kept[19] <= kept[4] + 50 and page.evaluate("document.querySelector('#t').childElementCount") == 0, f'{kept[4]} after 5, {kept[19]} after 20')
        page.evaluate('scrollTo(0, 0)')
    run.check("repeat: the page's own WebGL canvas still draws", page.evaluate('window.__own ? !window.__own.isContextLost() : false'))
    run.close(page, 'repeat')


# ---------------------------------------------------------------- City
def part_city(run: Run, only=None):
    page = run.open()
    page.evaluate("window.__state = { page: 'Executive Summary', view: 'Trend' }")
    page.evaluate("async () => { window.h = await window.__items['city-report'](document.querySelector('#t')); }")
    for item, start in (('City report', None), ('Executive Summary', 'city-executive-summary')):
        if start:
            page.evaluate("async (name) => { window.h.destroy(); window.h = await window.__items[name](document.querySelector('#t')); }", start)
        page.focus("button[data-view='Compare']")
        page.keyboard.press('Enter')
        got = page.evaluate("() => ({ view: window.h.state.view, on: document.activeElement.tagName + ' ' + (document.activeElement.dataset.view ?? '') })")
        run.check(f'city: {item}, the view toggle keeps the focus', got == {'view': 'Compare', 'on': 'BUTTON Compare'}, got)
    page.evaluate("async () => { window.h.destroy(); window.__state = { page: 'Performance' }; window.h = await window.__items['city-report'](document.querySelector('#t')); }")
    nav = "[data-visual='nav'] [data-page='Performance']"
    page.evaluate(f"document.querySelector(`{nav}`).focus()")
    before = page.evaluate(f"document.activeElement === document.querySelector(`{nav}`)")
    page.evaluate('window.h.update({ year: 2020 })')
    run.check('city: new data keeps the focus on the link of the open page', before and page.evaluate(f"document.activeElement === document.querySelector(`{nav}`)"), page.evaluate(ACTIVE))
    page.evaluate('window.h.destroy()')
    # the page script mounts into an iframe of the same site: focus and Escape belong to the iframe's document
    for item in ('city-executive-summary', 'city-report'):
        got = page.evaluate("""async (item) => {
            window.__state = { page: 'Executive Summary', view: 'Trend' };
            const frame = document.createElement('iframe'); frame.style.cssText = 'width:1300px;height:760px'; document.querySelector('#t').append(frame);
            const doc = frame.contentDocument, host = doc.body.appendChild(doc.createElement('div'));
            const h = await window.__items[item](host);
            const b = doc.querySelector("button[data-view='Compare']"); b.focus(); b.click();
            const now = doc.activeElement; const out = { view: h.state.view, on: now.tagName + ' ' + (now.dataset.view ?? '') };
            h.destroy(); frame.remove(); return out; }""", item)
        run.check(f'city: {item} inside an iframe keeps the focus after a redraw', got == {'view': 'Compare', 'on': 'BUTTON Compare'}, got)

    # tutorial: shown without focus, it must not take over the keys and the focus of the page
    page.evaluate("""async () => { const m = await import('/components/fidelity/city-tutorial/city-tutorial.mjs'); window.m = m; window.steps = [];
        document.querySelector('#t').style.minHeight = '2400px';
        window.h = m.mountTutorial(document.querySelector('#t'), { page: 'temporal-analysis', step: 3, focus: false, layout: 'canvas', onStep: (s) => window.steps.push(s.step) }); }""")
    page.keyboard.press('PageDown')
    page.wait_for_timeout(300)
    got = page.evaluate('({ step: window.h.step, scrolled: scrollY > 0 })')
    run.check('city: a tutorial shown without focus leaves Page Down to the page', got == {'step': 3, 'scrolled': True}, got)
    page.evaluate('scrollTo(0, 0)')
    page.focus('#before')
    got = page.evaluate("""() => { window.h.goTo(5); const turned = document.activeElement.id; window.h.goTo(3); document.querySelector('#after').focus();
        const other = window.m.mountTutorial(document.querySelector('#t'), { page: 'ranking', focus: false, trigger: document.querySelector('#before') }); other.close(); return [turned, document.activeElement.id]; }""")
    run.check('city: turning and closing a tutorial shown without focus leaves the focus to the page', got == ['before', 'after'], got)
    where = []
    for place in ('#before', '#after'):
        page.focus(place)
        where.append(page.evaluate(ACTIVE))
    run.check('city: a tutorial shown without focus leaves the focus to the page', where == ['before', 'after'], where)
    modal = "document.querySelector('.ctu-dialog').getAttribute('aria-modal')"
    shown = page.evaluate(modal)
    page.click(".ctu-btn[data-kind='next']")
    page.focus('#before')
    got = page.evaluate("({ step: window.h.step, inside: !!document.activeElement.closest('.ctu') })")
    run.check('city: once used, that tutorial keeps the focus like any dialog', got == {'step': 4, 'inside': True}, got)
    run.check('city: it is announced as modal only while it is', [shown, page.evaluate(modal)] == ['false', 'true'], [shown, page.evaluate(modal)])
    got = page.evaluate("""() => { const press = (key, more) => { const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }); document.activeElement.dispatchEvent(e); return e.defaultPrevented; };
        return { back: press('ArrowLeft', { altKey: true }), step: window.h.step, plain: press('ArrowLeft'), then: window.h.step }; }""")
    run.check('city: Alt+Left in the tutorial stays the way back of the browser', got == {'back': False, 'step': 4, 'plain': True, 'then': 3}, got)
    got = page.evaluate("""() => { const other = document.createElement('div'); document.body.append(other);
        window.h2 = window.m.mountTutorial(other, { page: 'ranking', layout: 'canvas' });
        const inSecond = window.h2.element.contains(document.activeElement); window.h2.close(); const out = { inSecond, open: window.h.isOpen, second: window.h2.isOpen }; window.h.destroy(); other.remove(); return out; }""")
    run.check('city: a second open tutorial takes the focus without an endless exchange', got == {'inSecond': True, 'open': True, 'second': False} and not page.log['errors'], got)
    # the report is redrawn under its open tutorial, for example by new data
    got = page.evaluate("""async () => { const { createReportTutorial } = await import('/components/fidelity/city-dashboard/city-report-tutorial.mjs');
        const { mountCityReport } = await import('/components/fidelity/city-dashboard/city-report.mjs'), { REPORT_STATES } = await import('/components/fidelity/city-dashboard/report-fixtures.mjs');
        const t = document.querySelector('#t'), over = document.createElement('div'); document.body.append(over);
        const g = createReportTutorial(t, over), v = mountCityReport(t, REPORT_STATES.temporal, { onAction: g.onAction });
        const button = t.querySelector("[data-action='tutorial']"); button.focus(); button.click(); const open = over.contains(document.activeElement);
        v.update({ periodYear: 2020 }); g.close(); const now = document.activeElement;
        const out = { open, redrawn: !button.isConnected, on: now.dataset.action ?? now.tagName }; v.destroy(); over.remove(); return out; }""")
    run.check('city: the tutorial button has the focus again although the report was redrawn meanwhile', got == {'open': True, 'redrawn': True, 'on': 'tutorial'}, got)
    got = page.evaluate("""async () => { const { mountTutorialGuide } = await import('/components/fidelity/peaches-tutorial/peaches-tutorial.mjs'); const t = document.querySelector('#t');
        const g = mountTutorialGuide(t, 'overview', { open: true }); const close = () => document.activeElement === t.querySelector('[data-wpt-close]'); const out = [close()]; g.update('trade'); out.push(close());
        g.close(); document.querySelector('#before').focus(); g.update('overview'); out.push(document.activeElement.id); g.destroy(); return out; }""")
    run.check('city: the other tutorial keeps the focus when its content is replaced, and takes none while closed', got == [True, True, 'before'], got)
    run.close(page, 'city')


# ---------------------------------------------------------------- Assisted Report
COUNT_DRAWS = """(() => { window.__draws = 0; const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...a) { const c = get.apply(this, a);
    if (c && c.drawArrays && !c.__counted) { c.__counted = true; const draw = c.drawArrays.bind(c); c.drawArrays = (...b) => { window.__draws++; return draw(...b); }; } return c; }; })();"""
# A voice that behaves as the Web Speech API says: cancel() empties the queue and does not touch the paused state.
VOICE = """(() => { const voice = window.__voice = { said: [], queue: [], paused: false, speaking: false, lang: [] };
  const go = () => { if (!voice.paused && !voice.speaking && voice.queue.length) { voice.speaking = true; voice.said.push(voice.queue.shift()); } };
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  Object.defineProperty(window, 'speechSynthesis', { value: { speak(u) { voice.queue.push(u.text); voice.lang.push(u.lang); go(); }, cancel() { voice.queue = []; voice.speaking = false; }, pause() { voice.paused = true; }, resume() { voice.paused = false; go(); },
    get speaking() { return voice.speaking; }, get paused() { return voice.paused; } } });
  window.webkitSpeechRecognition = undefined;
  window.SpeechRecognition = class { start() { window.__mic = this; } stop() {} }; })();"""


def part_report(run: Run, only=None):
    mount = "async (o) => { window.__options = o ?? {}; window.h = await window.__items['assisted-report'](document.querySelector('#t')); }"
    page = run.open(init=[COUNT_DRAWS, VOICE])
    page.evaluate(mount)
    page.wait_for_timeout(900)
    passed = []
    page.focus('#before')
    for _ in range(40):
        page.keyboard.press('Tab')
        passed.append(page.evaluate(ACTIVE))
        if passed[-1] in ('after', 'ar-vo-orb'):
            break
    page.wait_for_timeout(1600)
    charts = page.evaluate("[...document.querySelectorAll('.ar-chart-panel')].map((e) => e.id)")
    run.check('report: Tab reaches every chart panel', len(charts) == 7 and [p for p in passed if p in charts] == charts, f'{len([p for p in passed if p in charts])} of {len(charts)}')
    page.evaluate("document.querySelector('#ar-chart-aging').focus()")
    page.wait_for_timeout(1900)
    seen = page.evaluate("(() => { const e = document.querySelector('#ar-chart-aging'), r = e.getBoundingClientRect(); return { opacity: getComputedStyle(e).opacity, inView: r.top < innerHeight && r.bottom > 0 }; })()")
    run.check('report: a chart panel with the focus is in view and drawn', seen['inView'] and float(seen['opacity']) > 0.99, seen)
    page.evaluate("scrollTo(0, 0)")
    page.focus(".ar-nav-links a[href='#ar-segments']")
    page.keyboard.press('Enter')
    page.wait_for_timeout(1900)
    page.keyboard.press('Tab')
    got = page.evaluate("(() => { const a = document.activeElement; return { on: a.id || a.className || a.tagName, past: !!(document.querySelector('#ar-segments').compareDocumentPosition(a) & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY)) }; })()")
    run.check('report: after a section link, Tab goes on from that section', got['past'], got)
    page.evaluate("document.activeElement.blur()")

    # the browser voice: paused, stopped, started again
    label = "window.h.voice.elements.menu.querySelector('[data-optin=speak]').click()"
    page.evaluate(f"window.h.engine.start(); {label}; window.h.engine.pick('1'); window.h.engine.togglePause(); window.h.engine.stop()")
    got = page.evaluate("(() => { const paused = window.__voice.paused; window.__voice.said = []; window.h.engine.start(); return { pausedAfterStop: paused, said: window.__voice.said.length }; })()")
    run.check('report: the browser voice speaks again after a stop during a pause', got == {'pausedAfterStop': False, 'said': 1}, got)
    page.evaluate("window.h.voice.elements.menu.querySelector('[data-optin=listen]').click()")
    listen = "(() => { const b = window.h.voice.elements.menu.querySelector('[data-optin=listen]'); return [b.getAttribute('aria-pressed'), b.textContent]; })()"
    on = page.evaluate(listen)
    page.evaluate("window.__mic.onerror({ error: 'not-allowed' })")
    off = page.evaluate(listen)
    run.check('report: a refused microphone is said, the button does not claim to listen', on[0] == 'true' and off[0] == 'false' and 'Listening' not in off[1] and off[1] != 'Answer by voice', [on, off])
    # a click on the panel's own ground takes the focus off the buttons; Escape must still return it
    page.evaluate("window.h.engine.stop()")
    page.focus('.ar-btn-voice')
    page.keyboard.press('Enter')
    page.wait_for_timeout(700)
    page.click('.ar-vo-menu-eyebrow')
    page.keyboard.press('Escape')
    run.check('report: Escape after a click on the menu returns the focus to the opener', page.evaluate(ACTIVE) == 'ar-btn-voice', page.evaluate(ACTIVE))
    page.evaluate('window.h.destroy()')

    page.evaluate(mount, {'reducedMotion': True})
    page.wait_for_timeout(300)
    page.evaluate('window.__draws = 0')
    page.wait_for_timeout(700)
    draws = page.evaluate('window.__draws')
    run.check('report: the option reducedMotion stops the shader without the system setting', draws == 0, f'{draws} frames in 0.7 s')
    endless = "[...new Set(document.getAnimations().filter((a) => a.effect.getTiming().iterations === Infinity).map((a) => a.animationName))]"
    still = page.evaluate(endless)
    run.check('report: the option reducedMotion stops the animations of the stylesheet too', still == [], still)
    page.evaluate('window.h.destroy()')
    page.evaluate(mount, {})
    page.wait_for_timeout(300)
    moving = page.evaluate(endless)
    run.check('report: without the option the same animations run', 'ar-grain' in moving, moving)
    page.evaluate('window.__draws = 0')
    try:  # a busy computer draws two frames in 0.7 s
        page.wait_for_function('window.__draws > 2', timeout=15000)
    except Exception:
        pass
    run.check('report: without the option the shader moves', page.evaluate('window.__draws') > 2, f"{page.evaluate('window.__draws')} frames")
    page.evaluate('window.h.destroy()')
    run.close(page, 'report')


def part_repairs(run: Run, only=None):
    """The options repairSource and labels. Whether a headline is cut is read from the picture: its letters in one colour as the
    page clips them, against the same letters without any clipping."""
    from PIL import Image, ImageChops
    mount = """async ([options, texts]) => { const at = '/components/fidelity/assisted-report/';
      const { REPORT } = await import(at + 'fixtures.mjs'), r = JSON.parse(JSON.stringify(REPORT));
      const { hero, closing, headline, words } = texts ?? {};
      if (hero) r.copy.hero.display = hero; if (closing) r.copy.closing.headline = closing; if (headline) r.copy.growth.headline = headline;
      if (words) [r.copy.growth.divider, r.copy.segments.divider] = words;
      window.h?.destroy(); document.querySelector('#t').replaceChildren();
      window.h = (await import(at + 'assisted-report.mjs')).mountAssistedReport(document.querySelector('#t'), r, { shaders: false, paperWarp: false, ...options });
      await document.fonts.ready; await new Promise((f) => setTimeout(f, 250)); }"""
    pointer = """() => { const at = (s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return getComputedStyle(e).display === 'none' ? null : [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; };
      return { dot: at('.ar-cur-dot'), ring: at('.ar-cur-ring'), cursor: getComputedStyle(document.querySelector('.ar-root')).cursor }; }"""
    hidden = {'dot': None, 'ring': None}
    shown = lambda got: {k: got[k] for k in hidden}
    near = lambda at, x, y: at is not None and abs(at[0] - x) <= 2 and abs(at[1] - y) <= 2

    page = run.open()
    page.evaluate(mount, [{}, None])
    got = page.evaluate(pointer)
    run.check('repairs: without the option the dot and the ring wait in the corner, as in the source', got == {'dot': [0, 0], 'ring': [0, 0], 'cursor': 'none'}, got)
    page.evaluate(mount, [{'repairSource': True}, None])
    got = page.evaluate(pointer)
    run.check('repairs: no dot and no ring before the pointer moves, and the system pointer is there', shown(got) == hidden and got['cursor'] != 'none', got)
    page.mouse.move(700, 400)
    page.wait_for_timeout(60)
    got = page.evaluate(pointer)
    run.check('repairs: with the first movement both stand at the pointer, not on their way from the corner', near(got['dot'], 700, 400) and near(got['ring'], 700, 400) and got['cursor'] == 'none', got)
    page.mouse.move(300, 300)
    page.wait_for_timeout(1200)
    got = page.evaluate(pointer)
    run.check('repairs: then they follow it', near(got['dot'], 300, 300) and near(got['ring'], 300, 300), got)
    page.evaluate(mount, [{'repairSource': True, 'reducedMotion': True}, None])
    page.mouse.move(500, 420)
    page.wait_for_timeout(100)
    run.check('repairs: under the option reducedMotion they never show', shown(page.evaluate(pointer)) == hidden, page.evaluate(pointer))
    page.evaluate('window.h.destroy()')
    run.close(page, 'repairs, pointer')
    page = run.open(reduced_motion='reduce')
    page.evaluate(mount, [{'repairSource': True}, None])
    page.mouse.move(500, 420)
    page.wait_for_timeout(100)
    run.check('repairs: under the system setting for reduced motion neither', shown(page.evaluate(pointer)) == hidden, page.evaluate(pointer))
    page.close()
    page = run.open(forced_colors='active')
    page.evaluate(mount, [{'repairSource': True}, None])
    page.mouse.move(500, 420)
    page.wait_for_timeout(100)
    got = page.evaluate(pointer)
    run.check('repairs: in forced colours, where the dot is hidden, the system pointer stays', got['cursor'] != 'none' and got['dot'] is None, got)
    # The browser lays a plate of the ground's colour under each word there: the line below must not cover the tails of the one above.
    page.evaluate(mount, [{'repairSource': True, 'reducedMotion': True}, {'headline': 'jgpqy jgpqy jgpqy jgpqy jgpqy'}])
    grey = lambda: Image.open(io.BytesIO(page.screenshot(clip=clip))).convert('L')
    clip = page.evaluate("""() => { const h = document.querySelector('#ar-growth .ar-section-head h2'); h.scrollIntoView({ block: 'center' }); const r = h.getBoundingClientRect(); return { x: r.x - 9, y: r.y - 9, width: r.width + 18, height: r.height + 18 }; }""")
    page.wait_for_timeout(100)
    together = grey()
    lines = page.evaluate("""() => { const words = [...document.querySelectorAll('#ar-growth .ar-section-head h2 .ar-gl-word')], first = words[0].getBoundingClientRect().top; const below = words.filter((w) => w.getBoundingClientRect().top > first + 9); below.forEach((w) => { w.style.visibility = 'hidden'; }); return below.length; }""")
    gone = ImageChops.multiply(grey().point(lambda v: 255 if v < 60 else 0), together.point(lambda v: 255 if v > 150 else 0)).histogram()[255]
    run.check('repairs: in forced colours the second line of a section headline leaves the tails of the first', lines > 0 and gone == 0, f'{lines} words below, {gone} px covered')
    page.close()

    # headlines and section words
    colour = """([sel, free]) => { const e = document.querySelector(sel); document.querySelectorAll('.ar-nav, .ar-vo, .ar-cur-dot, .ar-cur-ring, .ar-grain, .ar-orbit, .ar-hero-face').forEach((x) => { x.style.display = 'none'; });
      for (const x of [e, ...e.querySelectorAll('*')]) { const put = (k, v) => x.style.setProperty(k, v, 'important');
        if (free) { put('background', 'none'); put('-webkit-text-fill-color', '#f0f'); put('overflow', 'visible'); put('clip-path', 'none'); }
        else if (getComputedStyle(x).backgroundImage !== 'none') put('background-image', 'linear-gradient(#f0f, #f0f)'); else if (x !== e || !e.querySelector('*')) put('-webkit-text-fill-color', '#f0f'); }
      e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), more = 0.4 * parseFloat(getComputedStyle(e).fontSize);
      return { x: 0, y: Math.max(0, Math.floor(r.y - more)), width: innerWidth, height: Math.ceil(r.height + 2 * more) }; }"""
    letters = {'hero': 'jÉgpqyÎ', 'closing': 'jÉgpqyÎ', 'headline': 'jÉgpqyÎ', 'words': ['Services', 'Dienstleistungsgesellschaft']}
    heads = {'opening': '.ar-hero-display', 'closing': '.ar-closing h2', 'section': '#ar-growth .ar-section-head h2'}

    def ink(page, clip):
        red, green, blue = Image.open(io.BytesIO(page.screenshot(clip=clip))).convert('RGB').split()
        return ImageChops.multiply(ImageChops.multiply(red.point(lambda v: 255 if v > 190 else 0), green.point(lambda v: 255 if v < 90 else 0)), blue.point(lambda v: 255 if v > 190 else 0))

    def lost(page):
        """How many pixels, three to a CSS pixel, the letters are cut at the left, the top, the right and the bottom, per headline.
        One is the difference between the two ways of drawing the edge of a letter."""
        out = {}
        for name, sel in heads.items():
            seen = ink(page, page.evaluate(colour, [sel, False])).getbbox()
            whole = ink(page, page.evaluate(colour, [sel, True])).getbbox()
            out[name] = [seen[0] - whole[0], seen[1] - whole[1], whole[2] - seen[2], whole[3] - seen[3]] if seen and whole else [9999] * 4
        return out

    words = """() => [...document.querySelectorAll('.ar-divider-word')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return [Math.round(g.getBoundingClientRect().width * 10) / 10, Math.round(e.getBoundingClientRect().width * 10) / 10]; })"""
    places = """() => [...document.querySelectorAll('.ar-root section, .ar-root p, .ar-root h2, .ar-root .ar-btn, .ar-root .ar-chart-panel, .ar-root .ar-kpi, .ar-root footer')].filter((e) => !e.closest('.ar-vo') && !e.matches('.ar-closing h2')).map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height]; })"""
    for width, height in ((1440, 900), (390, 844), (320, 740)):
        page = run.open(width=width, height=height, reduced_motion='reduce')
        page.evaluate(mount, [{}, None])
        before = page.evaluate(places)
        page.evaluate(mount, [{'repairSource': True}, None])
        after = page.evaluate(places)
        moved = max((abs(a - b) for x, y in zip(before, after) for a, b in zip(x, y)), default=0)
        if width >= 390:  # at 320 px the section words of the author's report are set smaller, and the page is shorter
            run.check(f'repairs: at {width} px nothing of the page moves', len(before) == len(after) > 30 and moved < 0.2, f'{len(after)} places, at most {moved:.3f} px')
        page.close()
        page = run.open(width=width, height=height, reduced_motion='reduce', device_scale_factor=3)
        page.evaluate(mount, [{}, letters])
        source = lost(page)
        run.check(f'repairs: at {width} px without the option the letters are cut as in the source, the hook of a j too', all(min(cut[1], cut[3]) > 1 for cut in source.values()) and min(source['opening'][0], source['section'][0], source['section'][2]) > 1, source)
        page.evaluate(mount, [{'repairSource': True}, letters])
        repaired = lost(page)
        run.check(f'repairs: at {width} px no headline loses a tail, an accent or the hook of a j', all(max(cut) <= 1 for cut in repaired.values()), repaired)
        page.evaluate(mount, [{'repairSource': True}, letters])
        got = page.evaluate(words)
        run.check(f'repairs: at {width} px the section words fit their column, a long one too', all(0 < w <= room for w, room in got) and got[1][0] > 0.95 * got[1][1], got)
        page.evaluate('window.h.destroy()')
        run.close(page, f'repairs, {width} px')
    page = run.open(reduced_motion='reduce')
    page.evaluate(mount, [{'repairSource': True}, None])
    page.set_viewport_size({'width': 320, 'height': 740})
    page.wait_for_timeout(300)
    small = page.evaluate(words)
    page.set_viewport_size({'width': 1440, 'height': 900})
    page.wait_for_timeout(300)
    sizes = page.evaluate("[...document.querySelectorAll('.ar-divider-word')].map((e) => e.style.fontSize)")
    run.check('repairs: the section words follow a new window size, and are the source\'s again where they fit', small[0][1] < 300 and all(w <= room for w, room in small) and sizes == ['', ''], [small, sizes])
    page.close()

    # labels: the controls of the briefing and the browser voice
    page = run.open(init=[VOICE])
    texts = "() => { const q = (s) => document.querySelector(s); return { round: q('.ar-vo-orb').getAttribute('aria-label'), state: (window.h.voice.elements.menu.textContent + ' ' + q('.ar-vo').textContent).replace(/\\s+/g, ' '), html: q('#t').innerHTML }; }"
    own = {'start': 'Führung beginnen', 'stateIdle': 'Führung', 'menu': '<b id=evil>Bericht</b>', 'full': 'Gesamter Bericht', 'answer': 'Per Stimme antworten',
           'listening': 'Ich höre · {examples}', 'readAloud': 'Vorlesen', 'noMicrophone': '<img src=x onerror=alert(1)>', 'stop': 'Beenden', 'lang': 'de-DE'}
    page.evaluate(mount, [{'labels': own}, None])
    round_button = page.evaluate(texts)['round']
    page.evaluate("window.h.voice.elements.menu.querySelector('[data-optin=speak]').click(); window.h.engine.start()")
    page.evaluate("window.h.voice.elements.menu.querySelector('[data-optin=listen]').click()")
    got = page.evaluate(texts)
    langs = page.evaluate("[window.__voice.lang, window.__mic?.lang]")
    run.check('repairs: labels stand in the briefing', round_button == 'Führung beginnen' and got['round'] == 'Beenden' and all(own[k] in got['state'] for k in ('menu', 'full', 'readAloud')) and 'Ich höre · ' in got['state'] and not any(left in got['state'] for left in ('The Briefing', 'Full briefing', 'Read aloud', 'Listening')), [round_button, got['round'], got['state'][:200]])
    run.check('repairs: the browser voice and the microphone get the language', langs[0] and set(langs[0]) == {'de-DE'} and langs[1] == 'de-DE', langs)
    page.evaluate("window.__mic.onerror({ error: 'not-allowed' })")
    got = page.evaluate(texts)
    run.check('repairs: a label is text, not markup', own['noMicrophone'] in got['state'] and page.evaluate("!document.querySelector('#evil, #t img[src=x]')"), got['state'][:260])
    page.evaluate('window.h.destroy()')
    run.close(page, 'repairs, labels')

    # a unit longer than the source's "B" beside the bars of the segments
    bars = """() => { const box = document.querySelector('[data-chart=segment-bars]'), room = box.getBoundingClientRect(), texts = [...box.querySelectorAll('text')].map((e) => e.getBoundingClientRect());
      const drawn = [...box.querySelectorAll('path[fill="#20252E"], path[fill="#12b76a"]')].map((e) => e.getBoundingClientRect());
      return { bars: drawn.map((r) => Math.round(r.width)), outside: texts.filter((t) => t.left < room.left - 1 || t.right > room.right + 1).length,
        over: drawn.filter((r) => texts.some((t) => t.right > r.left + 1 && t.left < r.right - 1 && t.bottom > r.top + 1 && t.top < r.bottom - 1)).length }; }"""
    for width in (390, 320):
        page = run.open(width=width, height=740, reduced_motion='reduce')
        for unit in (' Mrd. €', ' Mrd. EUR', ' billion €', ' Milliarden €'):
            page.evaluate(mount, [{'fitLabels': True, 'labels': {'currency': '', 'billions': unit}}, None])
            got = page.evaluate(bars)
            run.check(f'repairs: at {width} px the segments keep their bars with amounts in "{unit.strip()}"', len(got['bars']) == 4 and min(got['bars']) >= 15 and got['outside'] == got['over'] == 0, got)
        page.evaluate('window.h.destroy()')
        run.close(page, f'repairs, units at {width} px')


# ---------------------------------------------------------------- gallery
def part_gallery(run: Run, only=None):
    catalog = json.loads((ROOT / 'catalog/visual-fidelity/patterns.json').read_text(encoding='utf-8'))
    ports = [e for e in catalog['entries'] if e['fidelity_status'] != 'LEGACY_GENERIC']
    ready = "document.querySelector('#status').textContent && !document.querySelector('#status').textContent.startsWith('Loading')"
    for width in (1440, 390):
        page = run.open('/gallery/fidelity.html', width=width)
        page.wait_for_function(ready, timeout=30000)
        page.wait_for_selector('.ctu')
        order = []
        for _ in range(3):
            page.keyboard.press('Tab')
            order.append(page.evaluate("(() => { const a = document.activeElement; return a.closest('.ctu') ? 'tutorial' : a.tagName; })()"))
        run.check(f'gallery {width}: Tab from the top walks the page, not into the tutorial', len(order) == 3 and not {'tutorial', 'BODY'} & set(order), order)  # links in Chromium and Firefox; Safari's Tab leaves links out
        page.evaluate('document.activeElement.blur(); scrollTo(0, 0)')
        page.keyboard.press('PageDown')
        page.wait_for_timeout(400)
        run.check(f'gallery {width}: Page Down scrolls the page', page.evaluate('scrollY') > 100, f"{page.evaluate('scrollY')} px")
        run.close(page, f'gallery {width}')

    # one entry without its commit, one with a status nobody knows
    broken = json.loads(json.dumps(catalog))
    first, second = [e for e in broken['entries'] if e['id'] in (ports[0]['id'], ports[1]['id'])]
    del first['source']['commit']
    second['fidelity_status'] = 'NEARLY_FAITHFUL'
    page = run.open('/gallery/fidelity.html', routes=[('**/catalog/visual-fidelity/patterns.json', lambda r: r.fulfill(json=broken))])
    page.wait_for_function(ready, timeout=30000)
    got = page.evaluate("({ status: document.querySelector('#status').textContent, errors: document.querySelector('#errors').textContent, ids: [...document.querySelectorAll('article.port')].map((a) => a.getAttribute('aria-labelledby').replace('port-', '')) })")
    others = {e['id'] for e in ports[2:]}
    run.check('gallery: a broken entry hides no other entry', others <= set(got['ids']), f"{len(others & set(got['ids']))} of {len(others)} drawn; {got['status']}")
    run.check('gallery: the message names the broken entries and does not blame the server', first['id'] in got['errors'] and second['id'] in got['errors'] and 'Serve the repository' not in got['errors'], got['errors'][:260])
    counted = re.match(r'(\d+) source-based', got['status'])
    run.check('gallery: the count is the number of entries drawn', bool(counted) and int(counted[1]) == len(got['ids']), f"{got['status'][:60]}; {len(got['ids'])} drawn")
    page.close()

    leads = json.loads((ROOT / 'catalog/chanmeng666-opportunity-matrix.json').read_text(encoding='utf-8'))
    leads['targets'] = [*leads['targets'], None]
    page = run.open('/gallery/opportunities.html', routes=[('**/catalog/chanmeng666-opportunity-matrix.json', lambda r: r.fulfill(json=leads))])
    page.wait_for_function("document.querySelector('#rows tr')")
    text = page.inner_text('#rows')
    run.check('gallery: research leads, a file with wrong content is not reported as unreadable', 'http.server' not in text and 'content' in text, text[:160])
    page.close()


# ---------------------------------------------------------------- demos
def part_demos(run: Run, only=None):
    for path, name in (('city-dashboard/demo.html', 'state'), ('city-dashboard/report-demo.html', 'state'), ('peaches-dashboard/demo.html', 'state'), ('city-tutorial/demo.html', 'page')):
        seen = []
        for value in ('', 'constructor'):
            page = run.open(f'{FIX}/{path}?{name}={value}')
            page.wait_for_timeout(300)
            chosen = page.evaluate("[...document.querySelectorAll('select')].map((s) => s.value)")
            seen.append({'text': page.inner_text('body'), 'chosen': chosen, 'errors': page.log['errors']})
            page.close()
        run.check(f'demos: {path}?{name}=constructor opens the default state', seen[0] == seen[1] and not seen[0]['errors'] and len(seen[0]['text']) > 100, seen[1]['errors'][:1] or seen[1]['chosen'])


# ---------------------------------------------------------------- SVG text in a scaled canvas
def part_scale(run: Run, only=None):
    """Chromium keeps the size and place of SVG text from the layout before the scale was set; getBoundingClientRect does not
    show it. So only the words are drawn, black on white: every box of the layout must hold ink, and no ink may lie outside. The style stands there
    before the mount: a style that comes later makes the browser lay the words out again, and the fault is gone."""
    if run.browser.browser_type.name != 'chromium':
        print('     scale: a fault of Chromium alone, not looked for in this browser')
        return
    from PIL import Image, ImageChops
    only_words = "html, body { background: #fff !important } body * { visibility: hidden !important } #t svg text { visibility: visible !important; fill: #000 !important } :is(mask, clipPath) * { visibility: visible !important }"
    boxes = "() => [...document.querySelectorAll('#t .cty__canvas svg text, #t .wopd__canvas svg text')].map((t) => { const b = t.getBoundingClientRect(); return [b.x, b.y, b.right, b.bottom, t.textContent.trim()]; }).filter((b) => b[4] && b[2] > b[0] && b[0] >= 0 && b[3] < innerHeight)"
    for name in ('city-executive-summary', 'city-report', 'peaches-report'):
        page = run.open(width=1920, height=1100, reduced_motion='reduce')
        page.evaluate('Promise.all([...document.fonts].map((f) => f.load()))')  # as on the page of somebody who has the fonts already
        page.add_style_tag(content=only_words)
        page.evaluate("async (name) => { await window.__items[name](document.querySelector('#t')); }", name)
        for width in (1920, 1040):
            page.set_viewport_size({'width': width, 'height': 1100})
            page.wait_for_timeout(400)
            ink = ImageChops.invert(Image.open(io.BytesIO(page.screenshot())).convert('L')).point(lambda v: 255 if v > 110 else 0)
            words = page.evaluate(boxes)
            empty = [w[4] for w in words if not ink.crop([round(v) for v in w[:4]]).getbbox()]
            for w in words:
                ink.paste(0, (max(0, round(w[0]) - 3), max(0, round(w[1]) - 3), round(w[2]) + 3, round(w[3]) + 3))
            outside = sum(ink.histogram()[128:])
            run.check(f'scale: {name} at {width} px draws the words of its frame where the layout has them', len(words) >= 5 and not empty and outside < 5, f'{len(words)} words, without ink: {empty[:4]}, ink outside: {outside} px')
        page.close()


PARTS = {'scale': part_scale, 'destroy': part_destroy, 'motion': part_motion, 'repeat': part_repeat, 'city': part_city, 'report': part_report, 'repairs': part_repairs, 'gallery': part_gallery, 'demos': part_demos}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--only', help='comma-separated parts: ' + ', '.join(PARTS))
    args = ap.parse_args()
    parts = known_names(ap, '--only', args.only, PARTS) or list(PARTS)
    OUT.mkdir(parents=True, exist_ok=True)
    css = ''.join(f"<link rel='stylesheet' href='/{p.relative_to(ROOT).as_posix()}'>" for p in
                  [ROOT / 'components/fidelity/fonts/fonts.css', *sorted((ROOT / 'components/fidelity').glob('*/*.css')), *sorted((ROOT / 'components/concepts').glob('*/*.css'))]
                  if p.parent.name != 'design-systems')
    (OUT / 'page.html').write_text(PAGE.format(css=css, fix=FIX), encoding='utf-8')
    from playwright.sync_api import sync_playwright
    server, base = serve()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            run = Run(browser, base)
            for name in parts:
                start = time.time()
                try:
                    PARTS[name](run)
                except Exception as error:  # a part that stops early has checks that did not run
                    if 'not in this browser' in str(error):  # said by qa_in_browser.py: only Chromium can be asked
                        print(f'NOT_RUN {name}: {error}')
                    else:
                        run.check(f'{name}: the part ran to its end', False, str(error).split('\n')[0][:300])
                print(f'     {name}: {time.time() - start:.0f} s', flush=True)
            version = browser.version
            browser.close()
    finally:
        server.shutdown()
    failed = [r for r in run.results if not r['pass']]
    (OUT / 'report.json').write_text(json.dumps({'browser': f'Chromium {version}', 'parts': parts, 'checks': run.results}, indent=2), encoding='utf-8')
    print(f'{len(run.results) - len(failed)} of {len(run.results)} checks passed (Chromium {version})')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
