#!/usr/bin/env python3
"""Runs one of the browser scripts in Firefox or in WebKit (the engine of Safari) instead of Chromium.

    python scripts/qa_in_browser.py firefox qa_kit_forms.py
    python scripts/qa_in_browser.py webkit qa_recipes.py

The scripts are written for headless Chromium. Here every `chromium.launch()` of the script starts the other browser. Install it
with `python -m playwright install firefox webkit`, or name a program in QA_FIREFOX / QA_WEBKIT.

What only Chromium has is left out and counted as "not in this browser", never as passed: printing to PDF, sessions of the
developer tools (CDP) and starting options. A page that needs the clipboard gets one of its own, which holds what the page wrote.
Everything else of the script runs as it stands, so a FAIL needs a look: it is a fault of the library in that browser, or a check
that expects something of Chromium's own (its scrollbars, its order of the Tab key).
"""
from __future__ import annotations

import os
import runpy
import sys
from pathlib import Path

from playwright.sync_api import _generated as api

HERE = Path(__file__).resolve().parent


class NotHere(RuntimeError):
    """The script asked for something that only Chromium has."""


class Other:
    """Stands in for playwright.chromium: launches the chosen browser without Chromium's own options."""

    def __init__(self, kind, name: str):
        self._kind, self.name = kind, name

    def launch(self, **options):
        if 'ignore_default_args' in options:
            raise NotHere('not in this browser: a starting option of Chromium')
        own = {k: v for k, v in options.items() if k in ('headless', 'timeout', 'slow_mo', 'env', 'downloads_path')}
        program = os.environ.get(f'QA_{self.name.upper()}')
        if program:
            own['executable_path'] = program
        return self._kind.launch(**own)

    def __getattr__(self, key):
        return getattr(self._kind, key)


def refuse(what: str):
    def call(*args, **kwargs):
        raise NotHere(f'not in this browser: {what}')
    return call


def main() -> int:
    if len(sys.argv) < 3 or sys.argv[1] not in ('firefox', 'webkit'):
        print(__doc__)
        return 2
    name, script, *rest = sys.argv[1:]
    path = HERE / script
    if not path.is_file():
        print(f'no such script: scripts/{script}')
        return 2
    kind = getattr(api.Playwright, name)
    api.Playwright.chromium = property(lambda self: Other(kind.fget(self), name))
    api.Page.pdf = refuse('Page.pdf')
    api.BrowserContext.new_cdp_session = refuse('a CDP session')
    api.Browser.new_browser_cdp_session = refuse('a CDP session')
    listen, leave, heard = api.Page.on, api.Page.remove_listener, {}

    def on(self, event, handler):  # a notice about sizes that every browser gives to window.onerror; Playwright passes it on as an error only here
        if event != 'pageerror':
            return listen(self, event, handler)
        heard[handler] = lambda e: None if 'ResizeObserver loop' in str(e) else handler(e)
        return listen(self, event, heard[handler])
    api.Page.on = on
    api.Page.remove_listener = lambda self, event, handler: leave(self, event, heard.get(handler, handler) if event == 'pageerror' else handler)
    take = api.Page.screenshot

    def screenshot(self, **options):
        try:
            return take(self, **options)
        except api.Error as error:
            if 'larger than' not in str(error) or not options.pop('full_page', False):
                raise
            print(f'     {name} draws no picture that high: only the window is taken')
            return take(self, **options)
    api.Page.screenshot = screenshot
    context = api.Browser.new_context

    def new_context(self, **options):  # only Chromium lets a script read the clipboard: here a page that needs it gets one of its own
        wanted = options.pop('permissions', None) or []
        made = context(self, **options)
        if 'clipboard-read' in wanted:
            made.add_init_script("{ let held = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { held = String(t); }, readText: async () => held } }); }")
        return made
    api.Browser.new_context = new_context
    sys.argv = [str(path), *rest]
    sys.path.insert(0, str(HERE))
    evidence = [p for p in (HERE.parent / 'docs' / 'evidence').rglob('*') if p.is_file()]
    before = {p: (p.stat().st_mtime_ns, p.read_bytes()) for p in evidence}
    try:
        runpy.run_path(str(path), run_name='__main__')
    except NotHere as stop:
        print(f'STOPPED {script} in {name}: {stop}')
        return 3
    except SystemExit as end:
        return end.code if isinstance(end.code, int) else (0 if end.code is None else 1)
    finally:  # the kept evidence speaks of Chromium
        for p, (time, content) in before.items():
            if not p.is_file() or (p.stat().st_mtime_ns != time and p.read_bytes() != content):
                p.write_bytes(content)
    return 0


if __name__ == '__main__':
    sys.exit(main())
