#!/usr/bin/env python3
"""Measure a page built from this library: overflow, keyboard, focus mark, requests, text alternatives, contrast.

    python scripts/check_consumer_page.py --help

The script itself is skill/design-reference-library/scripts/check_consumer_page.py: it travels with the
consumer skill and with every export, so that it runs in a project that has no checkout of this library.
This file only starts it from the usual scripts/ folder.
"""
import runpy
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / 'skill' / 'design-reference-library' / 'scripts' / 'check_consumer_page.py'

if __name__ == '__main__':
    sys.argv[0] = str(SCRIPT)
    runpy.run_path(str(SCRIPT), run_name='__main__')
