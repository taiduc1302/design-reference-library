#!/usr/bin/env python3
"""Refuse a consumer report that leaves a point out, unanswered or contradicted by a measurement.

    python scripts/check_consumer_report.py --help

The script itself is skill/design-reference-library/scripts/check_consumer_report.py: it travels with the
consumer skill and with every export, so that it runs in a project that has no checkout of this library.
This file only starts it from the usual scripts/ folder.
"""
import runpy
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / 'skill' / 'design-reference-library' / 'scripts' / 'check_consumer_report.py'

if __name__ == '__main__':
    sys.argv[0] = str(SCRIPT)
    runpy.run_path(str(SCRIPT), run_name='__main__')
