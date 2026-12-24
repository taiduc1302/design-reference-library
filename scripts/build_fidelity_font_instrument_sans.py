#!/usr/bin/env python3
"""Build the vendored Instrument Sans subset used by the Assisted Report port (VF-06).

Sibling of scripts/build_fidelity_fonts.py (same Latin range, same subsetter
settings via its build() helper). Input is the variable TTF from google/fonts at
the pinned commit; download it yourself, this script does no network access:

    ofl/instrumentsans/InstrumentSans[wdth,wght].ttf
        git blob 3589b81b22d3defc725dfdcdf16b5da7c9adc691
    -> components/fidelity/fonts/instrument-sans-latin-400-700.woff2

Why these axes: the upstream page requests
`Instrument+Sans:ital,wght@0,400..700;1,400..700` from Google Fonts, which
serves the variable font at the default width (wdth 100) with weights 400-700.
The width axis is pinned to 100 and the weight axis kept as a 400-700 range.
The italic is not vendored: no element of the page renders italic (every <em>
and <i> in the source sets font-style: normal).

Requires fontTools and brotli. Usage:
    python scripts/build_fidelity_font_instrument_sans.py --instrument PATH
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_fidelity_fonts import GOOGLE_FONTS_COMMIT, OUT, build  # noqa: E402

TTF_BLOB = '3589b81b22d3defc725dfdcdf16b5da7c9adc691'


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--instrument', type=Path, required=True, help='InstrumentSans[wdth,wght].ttf from google/fonts')
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    build(args.instrument, OUT / 'instrument-sans-latin-400-700.woff2', {'wght': (400, 700), 'wdth': 100})
    print(f'source: google/fonts@{GOOGLE_FONTS_COMMIT} ofl/instrumentsans/InstrumentSans[wdth,wght].ttf (blob {TTF_BLOB})')


if __name__ == '__main__':
    main()
