#!/usr/bin/env python3
"""Build the vendored Inter subsets of components/kit/type.

Input is the variable TTF from google/fonts at the pinned commit; download it
yourself, this script does no network access:

    ofl/inter/Inter[opsz,wght].ttf     git blob 047c92f6e2212473dc436020afed689527076d44
    -> components/kit/type/inter-latin-400-700.woff2
    -> components/kit/type/inter-cyrillic-400-700.woff2

Weights 400 to 700; the optical size axis stays, so headings are drawn tighter
than small text by the browser itself. Kept layout features: kerning and marks,
tabular figures, slashed zero, case-sensitive punctuation, fractions.

Requires fontTools and brotli. Usage:
    python scripts/build_kit_type.py --inter PATH
"""
import argparse
import hashlib
import io
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'components' / 'kit' / 'type'
GOOGLE_FONTS_COMMIT = '1179807583d55291a13604e30b6affd988d08bb4'
TTF_BLOB = '047c92f6e2212473dc436020afed689527076d44'
# The same ranges stand as unicode-range in type.css.
RANGES = {
    'latin': ('U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2190-2193,'
              'U+2212,U+2215,U+2248,U+2260,U+2264-2265'),
    'cyrillic': 'U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
}
FEATURES = ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'calt', 'tnum', 'zero', 'case', 'frac']


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--inter', type=Path, required=True, help='Inter[opsz,wght].ttf from google/fonts')
    args = parser.parse_args()
    raw = args.inter.read_bytes()
    blob = hashlib.sha1(b'blob %d\0' % len(raw) + raw).hexdigest()
    if blob != TTF_BLOB:
        raise SystemExit(f'{args.inter.name}: git blob {blob}, expected {TTF_BLOB} (google/fonts@{GOOGLE_FONTS_COMMIT})')
    for name, unicodes in RANGES.items():
        buffer = io.BytesIO()
        instancer.instantiateVariableFont(TTFont(io.BytesIO(raw), recalcTimestamp=False), {'wght': (400, 700)}).save(buffer)
        font = TTFont(buffer, recalcTimestamp=False)
        options = subset.Options()
        options.flavor, options.layout_features, options.name_IDs, options.notdef_outline = 'woff2', FEATURES, ['*'], True
        options.recalc_timestamp = False
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=subset.parse_unicodes(unicodes))
        subsetter.subset(font)
        font.flavor = 'woff2'
        target = OUT / f'inter-{name}-400-700.woff2'
        font.save(target)
        print(f'{target.relative_to(ROOT).as_posix()}: {target.stat().st_size} bytes')
    print(f'source: google/fonts@{GOOGLE_FONTS_COMMIT} ofl/inter/Inter[opsz,wght].ttf (blob {TTF_BLOB})')


if __name__ == '__main__':
    main()
