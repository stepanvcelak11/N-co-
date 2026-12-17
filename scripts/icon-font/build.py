"""Build the game's colour icon font (COLRv0/CPAL) from icons.py.

  python3 scripts/icon-font/build.py

Writes src/fonts/boi-icons.ttf and src/fonts/icon-range.txt (the unicode-range
for the @font-face rule). Needs fontTools.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from fontTools.fontBuilder import FontBuilder  # noqa: E402
from fontTools.pens.cu2quPen import Cu2QuPen  # noqa: E402
from fontTools.pens.transformPen import TransformPen  # noqa: E402
from fontTools.pens.ttGlyphPen import TTGlyphPen  # noqa: E402
from fontTools.svgLib.path import parse_path  # noqa: E402

from icons import ICONS  # noqa: E402

UPM = 1000
S = UPM / 24.0
ASC, DESC = 900, -150
# Icon box: 24 grid -> from y=-110 (bottom) to 890 (top), centred on the x-height.
TOP = 870
ADV = int(UPM * 1.12)
SIDE = (ADV - UPM) / 2


def draw(path_d):
    pen = TTGlyphPen(None)
    qpen = Cu2QuPen(pen, max_err=1.0, reverse_direction=False)
    tpen = TransformPen(qpen, (S, 0, 0, -S, SIDE, TOP))
    parse_path(path_d, tpen)
    return pen.glyph()


def main():
    root = os.path.join(os.path.dirname(__file__), '..', '..')
    out_dir = os.path.join(root, 'src', 'fonts')
    os.makedirs(out_dir, exist_ok=True)
    glyph_order = ['.notdef', 'vs16']
    glyphs = {'.notdef': TTGlyphPen(None).glyph(), 'vs16': TTGlyphPen(None).glyph()}
    metrics = {'.notdef': (ADV, 0), 'vs16': (0, 0)}
    cmap = {0xFE0F: 'vs16'}
    palette = []
    colr = {}
    for ch, layers in sorted(ICONS.items(), key=lambda kv: ord(kv[0])):
        cp = ord(ch)
        base = f'u{cp:04X}'
        glyph_order.append(base)
        cmap[cp] = base
        metrics[base] = (ADV, 0)
        layer_list = []
        first = None
        n = 0
        for color, contours in layers:
            if color not in palette:
                palette.append(color)
            for c in contours:
                name = f'{base}.l{n}'
                n += 1
                g = draw(c)
                glyph_order.append(name)
                glyphs[name] = g
                metrics[name] = (ADV, 0)
                layer_list.append((name, palette.index(color)))
                if first is None:
                    first = c
        # Plain (non-colour) fallback: the first layer's outline.
        glyphs[base] = draw(first)
        colr[base] = layer_list
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    glyf = fb.font['glyf']
    for name in glyph_order:
        g = glyf[name]
        g.recalcBounds(glyf)
        metrics[name] = (metrics[name][0], getattr(g, 'xMin', 0) if g.numberOfContours else 0)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ASC, descent=DESC)
    fb.setupNameTable({'familyName': 'BoI Icons', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=ASC, sTypoDescender=DESC, usWinAscent=ASC, usWinDescent=-DESC)
    fb.setupPost()

    def rgba(h):
        h = h.lstrip('#')
        return (int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255, 1.0)

    fb.setupCPAL([[rgba(c) for c in palette]])
    fb.setupCOLR(colr, version=0)
    path = os.path.join(out_dir, 'boi-icons.ttf')
    fb.save(path)
    cps = sorted(cmap)
    rng = ', '.join(f'U+{cp:04X}' for cp in cps)
    with open(os.path.join(out_dir, 'icon-range.txt'), 'w') as fh:
        fh.write(rng + '\n')
    print(f'{len(ICONS)} icons, {len(glyph_order)} glyphs, {len(palette)} colours -> {path} ({os.path.getsize(path)} bytes)')


if __name__ == '__main__':
    main()
