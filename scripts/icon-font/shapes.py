"""Tiny drawing DSL for the game's icon font.

Every icon is drawn on a 24x24 grid (SVG coordinates, y pointing down) as a
list of layers: (colour, [contour, ...]). Each contour is an SVG path string
holding exactly ONE closed contour, so every layer glyph has a single contour
and winding never punches unwanted holes.
"""
import math

# Palette: the game's own colours.
BRASS = '#e8b04a'
GOLD = '#ffcc4d'
PARCH = '#f2e8cf'
PARCH_D = '#c9b48a'
STEEL = '#9ba4b8'
STEEL_L = '#d6dde8'
STEEL_D = '#4a505c'
DARK = '#1e2739'
INK = '#0e1320'
WOOD = '#a0703c'
WOOD_D = '#6b4423'
RED = '#ef5a44'
RED_D = '#a8322a'
GREEN = '#3fd68f'
GREEN_D = '#2ea67d'
BLUE = '#4fb3ff'
BLUE_D = '#2c6fa8'
PURPLE = '#c08cff'
ORANGE = '#ff8f3a'
TEAL = '#2fd4bf'
WHITE = '#f8f4ea'
SKIN = '#e9c9a0'


def f(v):
    return f'{v:.3f}'.rstrip('0').rstrip('.')


def poly(*pts):
    """Closed polygon through the given (x, y) points."""
    return 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + ' Z'


def circ(cx, cy, r):
    return f'M{f(cx - r)},{f(cy)} A{f(r)},{f(r)} 0 1,0 {f(cx + r)},{f(cy)} A{f(r)},{f(r)} 0 1,0 {f(cx - r)},{f(cy)} Z'


def ell(cx, cy, rx, ry):
    return f'M{f(cx - rx)},{f(cy)} A{f(rx)},{f(ry)} 0 1,0 {f(cx + rx)},{f(cy)} A{f(rx)},{f(ry)} 0 1,0 {f(cx - rx)},{f(cy)} Z'


def rect(x, y, w, h, r=0.0):
    if r <= 0:
        return poly((x, y), (x + w, y), (x + w, y + h), (x, y + h))
    r = min(r, w / 2, h / 2)
    return (
        f'M{f(x + r)},{f(y)} L{f(x + w - r)},{f(y)} A{f(r)},{f(r)} 0 0,1 {f(x + w)},{f(y + r)} '
        f'L{f(x + w)},{f(y + h - r)} A{f(r)},{f(r)} 0 0,1 {f(x + w - r)},{f(y + h)} '
        f'L{f(x + r)},{f(y + h)} A{f(r)},{f(r)} 0 0,1 {f(x)},{f(y + h - r)} '
        f'L{f(x)},{f(y + r)} A{f(r)},{f(r)} 0 0,1 {f(x + r)},{f(y)} Z'
    )


def ring(cx, cy, r, w):
    """Circle outline as a single slit contour (outer one way, inner the other)."""
    ri = r - w
    return (
        f'M{f(cx + r)},{f(cy)} A{f(r)},{f(r)} 0 1,1 {f(cx - r)},{f(cy)} A{f(r)},{f(r)} 0 1,1 {f(cx + r)},{f(cy)} '
        f'L{f(cx + ri)},{f(cy)} A{f(ri)},{f(ri)} 0 1,0 {f(cx - ri)},{f(cy)} A{f(ri)},{f(ri)} 0 1,0 {f(cx + ri)},{f(cy)} Z'
    )


def seg(x1, y1, x2, y2, w):
    """Thick straight stroke between two points (square ends)."""
    dx, dy = x2 - x1, y2 - y1
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L * w / 2, dx / L * w / 2
    return poly((x1 + nx, y1 + ny), (x2 + nx, y2 + ny), (x2 - nx, y2 - ny), (x1 - nx, y1 - ny))


def stroke(pts, w, caps=True):
    """Thick polyline: one contour per segment, round joints/caps as circles."""
    out = []
    for (a, b) in zip(pts, pts[1:]):
        out.append(seg(a[0], a[1], b[0], b[1], w))
    if caps:
        for p in pts:
            out.append(circ(p[0], p[1], w / 2))
    return out


def arcpts(cx, cy, r, a0, a1, n=18):
    """Points on an arc, angles in degrees (0 = east, 90 = south)."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def arcband(cx, cy, r, w, a0, a1, n=18):
    """Thick arc as one polygon."""
    outer = arcpts(cx, cy, r + w / 2, a0, a1, n)
    inner = arcpts(cx, cy, r - w / 2, a1, a0, n)
    return poly(*(outer + inner))


def star(cx, cy, ro, ri, n=5, rot=-90):
    pts = []
    for i in range(n * 2):
        r = ro if i % 2 == 0 else ri
        a = math.radians(rot + i * 180 / n)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return poly(*pts)


def regular(cx, cy, r, n, rot=-90):
    return poly(*[(cx + r * math.cos(math.radians(rot + i * 360 / n)), cy + r * math.sin(math.radians(rot + i * 360 / n))) for i in range(n)])


def gear(cx, cy, r, teeth=8, depth=2.2):
    pts = []
    for i in range(teeth * 4):
        a = math.radians(i * 360 / (teeth * 4))
        rr = r if (i % 4) in (0, 1) else r - depth
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return poly(*pts)


def heart(cx, cy, s):
    return (
        f'M{f(cx)},{f(cy + 7 * s)} C{f(cx - 9 * s)},{f(cy + 1 * s)} {f(cx - 8 * s)},{f(cy - 7 * s)} {f(cx - 3.5 * s)},{f(cy - 7 * s)} '
        f'C{f(cx - 1.5 * s)},{f(cy - 7 * s)} {f(cx)},{f(cy - 5.5 * s)} {f(cx)},{f(cy - 4 * s)} '
        f'C{f(cx)},{f(cy - 5.5 * s)} {f(cx + 1.5 * s)},{f(cy - 7 * s)} {f(cx + 3.5 * s)},{f(cy - 7 * s)} '
        f'C{f(cx + 8 * s)},{f(cy - 7 * s)} {f(cx + 9 * s)},{f(cy + 1 * s)} {f(cx)},{f(cy + 7 * s)} Z'
    )
