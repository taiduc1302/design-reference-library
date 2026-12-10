#!/usr/bin/env python3
"""Rebuild the vendored OFL web fonts used by source-faithful ports.

Inputs are the variable TTFs from google/fonts at a pinned commit (download them
yourself; this script does no network access):

    ofl/jost/Jost[wght].ttf                          -> jost-latin-300-600.woff2
    ofl/cormorantgaramond/CormorantGaramond[wght].ttf -> cormorant-garamond-latin-700.woff2

Why these axes: the upstream report requests `Jost:wght@300;400;500;600` and
`Cormorant Garamond:wght@700` from Google Fonts. Keeping Cormorant at a single
700 instance reproduces the upstream rendering, where `font-weight:400` falls
back to the only loaded face (700).

Requires fontTools and brotli. Usage:
    python scripts/build_fidelity_fonts.py --jost PATH --cormorant PATH
"""
import argparse
import io
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'components' / 'fidelity' / 'fonts'
GOOGLE_FONTS_COMMIT = '1179807583d55291a13604e30b6affd988d08bb4'
LATIN = ('U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,'
         'U+2000-206F,U+20AC,U+2122,U+2190-2193,U+2212,U+2215')


def build(source: Path, target: Path, limits):
    font = instancer.instantiateVariableFont(TTFont(source), limits)
    buffer = io.BytesIO()
    font.save(buffer)
    buffer.seek(0)
    font = TTFont(buffer)
    options = subset.Options()
    options.flavor = 'woff2'
    options.layout_features = ['*']
    options.name_IDs = ['*']
    options.notdef_outline = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=subset.parse_unicodes(LATIN))
    subsetter.subset(font)
    font.flavor = 'woff2'
    font.save(target)
    print(f'{target.relative_to(ROOT)}: {target.stat().st_size} bytes')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--jost', type=Path, required=True)
    parser.add_argument('--cormorant', type=Path, required=True)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    build(args.jost, OUT / 'jost-latin-300-600.woff2', {'wght': (300, 600)})
    build(args.cormorant, OUT / 'cormorant-garamond-latin-700.woff2', {'wght': 700})
    print(f'source: google/fonts@{GOOGLE_FONTS_COMMIT}')


if __name__ == '__main__':
    main()
