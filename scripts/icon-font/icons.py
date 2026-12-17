"""The game's icons, one entry per character the UI and engine texts use.

Drawn on a 24x24 grid, y down. Each value is a list of (colour, [contours]).
"""
from shapes import *  # noqa: F401,F403


def L(color, *contours):
    out = []
    for c in contours:
        if isinstance(c, list):
            out.extend(c)
        else:
            out.append(c)
    return (color, out)


def sword(x1, y1, x2, y2, blade=STEEL_L, hilt=BRASS, grip=WOOD_D):
    """Sword from pommel (x1,y1) to tip (x2,y2)."""
    import math
    dx, dy = x2 - x1, y2 - y1
    Ln = math.hypot(dx, dy)
    ux, uy = dx / Ln, dy / Ln
    nx, ny = -uy, ux
    gx, gy = x1 + ux * 4.5, y1 + uy * 4.5  # guard position
    tip_base = (x2 - ux * 3, y2 - uy * 3)
    blade_poly = poly(
        (gx + nx * 1.2, gy + ny * 1.2),
        (tip_base[0] + nx * 1.2, tip_base[1] + ny * 1.2),
        (x2, y2),
        (tip_base[0] - nx * 1.2, tip_base[1] - ny * 1.2),
        (gx - nx * 1.2, gy - ny * 1.2),
    )
    return [
        L(blade, blade_poly),
        L(grip, seg(x1 + ux * 1, y1 + uy * 1, gx, gy, 1.8)),
        L(hilt, seg(gx + nx * 3.6, gy + ny * 3.6, gx - nx * 3.6, gy - ny * 3.6, 1.8), circ(x1 + ux * 0.6, y1 + uy * 0.6, 1.4)),
    ]


def person(cx, top, body, head=SKIN, s=1.0):
    return [
        L(body, rect(cx - 4.5 * s, top + 7 * s, 9 * s, 8 * s, 3.5 * s)),
        L(head, circ(cx, top + 3.5 * s, 3.3 * s)),
    ]


def house(x, y, w, h, wall=PARCH_D, roof=RED_D, door=WOOD_D):
    return [
        L(wall, rect(x, y + h * 0.42, w, h * 0.58)),
        L(roof, poly((x - 1, y + h * 0.45), (x + w / 2, y), (x + w + 1, y + h * 0.45))),
        L(door, rect(x + w / 2 - w * 0.14, y + h * 0.68, w * 0.28, h * 0.32)),
    ]


ICONS = {}


def icon(*chars):
    def deco(fn):
        layers = []
        for item in fn():
            if isinstance(item, list):
                layers.extend(item)
            else:
                layers.append(item)
        for ch in chars:
            ICONS[ch] = layers
        return fn
    return deco


# ---------- war ----------
@icon('⚔')
def _():
    return [sword(4, 20, 20, 3), sword(20, 20, 4, 3)]


@icon('🗡')
def _():
    return [sword(5, 19, 19, 5)]


@icon('🛡')
def _():
    sh = 'M12,2 L20,5 L20,11 C20,16.5 16.5,20 12,22 C7.5,20 4,16.5 4,11 L4,5 Z'
    inner = 'M12,4.2 L18,6.4 L18,11 C18,15.3 15.3,18.2 12,19.8 Z'
    return [L(STEEL_D, sh), L(BRASS, inner), L(GOLD, rect(11, 4, 2, 16))]


@icon('🏹')
def _():
    return [
        L(WOOD, arcband(6, 12, 10, 1.8, -62, 62, 20)),
        L(STEEL_L, seg(10.7, 3.2, 10.7, 20.8, 0.6)),
        L(WOOD_D, seg(3, 12, 19, 12, 1.2)),
        L(STEEL_L, poly((22, 12), (18, 9.6), (18, 14.4))),
        L(RED, poly((3, 12), (1.5, 9.5), (5, 10.8)), poly((3, 12), (1.5, 14.5), (5, 13.2))),
    ]


@icon('🪖')
def _():
    return [
        L(STEEL, 'M3,15 C3,8 7,4 12,4 C17,4 21,8 21,15 Z'),
        L(STEEL_D, rect(2, 14.5, 20, 2.6, 1.3)),
        L(STEEL_L, 'M8,6.5 C9.5,5.5 11,5.2 12,5.2 L12,7 C10.5,7 9.5,7.5 8.6,8 Z'),
    ]


@icon('🐏')
def _():  # battering ram
    return [
        L(WOOD_D, rect(3, 7, 2, 12), rect(14, 7, 2, 12)),
        L(WOOD, rect(1, 11, 17, 4.2, 1)),
        L(STEEL, poly((18, 10), (23, 13.1), (18, 16.2))),
        L(STEEL_D, circ(5, 20, 2.2), circ(15, 20, 2.2)),
        L(BRASS, seg(2, 7, 17, 7, 1.4)),
    ]


@icon('🏰')
def _():
    return [
        L(STEEL_D, rect(3, 8, 18, 13)),
        L(STEEL, rect(2, 5, 5, 16), rect(17, 5, 5, 16)),
        L(STEEL, rect(2, 3.5, 1.5, 2), rect(5.5, 3.5, 1.5, 2), rect(17, 3.5, 1.5, 2), rect(20.5, 3.5, 1.5, 2)),
        L(INK, 'M9.5,21 L9.5,15.5 C9.5,13.5 14.5,13.5 14.5,15.5 L14.5,21 Z'),
        L(RED, poly((12, 1.5), (12, 7), (12.8, 7), (12.8, 1.5)), poly((12.8, 1.5), (17, 2.8), (12.8, 4.2))),
    ]


@icon('🎖')
def _():
    return [
        L(BLUE_D, poly((7, 2), (11, 2), (13, 10), (9, 10))),
        L(RED, poly((13, 2), (17, 2), (15, 10), (11, 10))),
        L(BRASS, circ(12, 15.5, 6)),
        L(GOLD, star(12, 15.5, 4.2, 1.8)),
    ]


@icon('🏴', '⚑')
def _():
    return [
        L(WOOD_D, rect(4, 2, 2, 20, 1)),
        L(STEEL_D, 'M6,3 C10,1.5 13,5 20,3 L20,13 C13,15 10,11.5 6,13 Z'),
        L(STEEL, 'M6,3 C10,1.5 13,5 20,3 L20,5 C13,7 10,3.5 6,5 Z'),
        L(WHITE, circ(12.5, 8, 1.6)),
    ]


@icon('⛺')
def _():
    return [
        L(BRASS, poly((2, 20), (12, 3), (22, 20))),
        L(WOOD_D, poly((12, 9), (8.5, 20), (15.5, 20))),
        L(WOOD_D, seg(1, 20.5, 23, 20.5, 1.4)),
        L(RED, poly((12, 3), (12, 0.5), (15, 1.8))),
    ]


@icon('💥')
def _():
    return [L(ORANGE, star(12, 12, 11, 5, 8, -90)), L(GOLD, star(12, 12, 6.5, 3, 8, -67))]


@icon('🪚')
def _():
    return [
        L(STEEL_L, poly((3, 9), (19, 13), (19, 17), (3, 17))),
        L(STEEL_D, *[poly((3 + i * 2, 17), (4 + i * 2, 19), (5 + i * 2, 17)) for i in range(8)]),
        L(WOOD, rect(17, 8, 5, 10, 2)),
        L(INK, rect(18.5, 10.5, 2, 5, 1)),
    ]


# ---------- tools & craft ----------
@icon('⚒')
def _():
    return [
        L(WOOD, seg(5, 20, 18, 5, 2), seg(19, 20, 6, 5, 2)),
        L(STEEL, poly((14, 2), (21, 6), (20, 8), (13, 4))),
        L(STEEL_L, 'M3,8 C5,3 9,2 12,3 L11,5 C8,4.5 6,6 4.5,9 Z'),
    ]


@icon('⛏')
def _():
    return [L(WOOD, seg(6, 20, 15, 7, 2.2)), L(STEEL, 'M4,9 C8,3 15,2 21,5 L20,7 C15,5 9,6 6,10.5 Z')]


@icon('🔨')
def _():
    return [L(WOOD, seg(5, 20, 14, 9, 2.4)), L(STEEL, poly((10, 4), (16, 2), (21, 8), (15, 13)))]


@icon('🔧')
def _():
    return [
        L(STEEL, seg(5, 19, 15, 9, 3.2), circ(5, 19, 1.6)),
        L(STEEL, 'M14,6 C14,3 17,1.5 20,2.5 L17,5.5 L18.5,7 L21.5,4 C22.5,7 21,10 18,10 C17,10 16,9.6 15.4,9 Z'),
    ]


@icon('⚙')
def _():
    return [L(STEEL, gear(12, 12, 10, 8, 2.4)), L(STEEL_D, circ(12, 12, 4)), L(INK, circ(12, 12, 2))]


@icon('⚗')
def _():
    return [
        L(STEEL_L, rect(10, 2, 4, 7)),
        L(GREEN, 'M10,8 L14,8 L20,19 C21,21 20,22 18,22 L6,22 C4,22 3,21 4,19 Z'),
        L(TEAL, 'M7,15 L17,15 L20,19 C21,21 20,22 18,22 L6,22 C4,22 3,21 4,19 Z'),
        L(WHITE, circ(10, 18, 1), circ(13.5, 19.5, 0.8)),
        L(BRASS, rect(9, 1.5, 6, 1.8, 0.8)),
    ]


@icon('🔬')
def _():  # drafting compass and plan: research
    return [
        L(PARCH, rect(2, 13, 20, 9, 1)),
        L(BLUE_D, seg(5, 17, 19, 17, 0.8), seg(5, 19.5, 14, 19.5, 0.8)),
        L(STEEL, seg(12, 4, 7, 17, 1.6), seg(12, 4, 17, 17, 1.6)),
        L(BRASS, circ(12, 4, 2.2)),
        L(STEEL_D, seg(8.6, 12, 15.4, 12, 1)),
    ]


@icon('🧵')
def _():
    return [
        L(WOOD, rect(6, 3, 12, 2.5, 1), rect(6, 18.5, 12, 2.5, 1)),
        L(RED, rect(7.5, 5.5, 9, 13)),
        L(RED_D, seg(7.5, 8, 16.5, 9, 0.8), seg(7.5, 11.5, 16.5, 12.5, 0.8), seg(7.5, 15, 16.5, 16, 0.8)),
    ]


@icon('🖋', '✍')
def _():
    return [
        L(BLUE_D, 'M15,2 L22,9 L12,19 L5,12 Z'),
        L(BRASS, 'M5,12 L12,19 L4,22 L2,20 Z'),
        L(INK, seg(2.5, 21.5, 6.5, 17.5, 0.8)),
        L(STEEL_D, seg(16, 4, 20, 8, 1.2)),
    ]


@icon('🪶')
def _():
    return [
        L(PARCH, 'M20,2 C12,3 6,9 5,18 L7,18 C12,16 18,10 20,2 Z'),
        L(PARCH_D, 'M20,2 C14,7 9,12 4,21 L3,21 C8,12 13,6 20,2 Z'),
    ]


@icon('🧭')
def _():
    return [
        L(BRASS, circ(12, 12, 10)),
        L(DARK, circ(12, 12, 8)),
        L(RED, poly((12, 5), (14.2, 12), (9.8, 12))),
        L(STEEL_L, poly((12, 19), (14.2, 12), (9.8, 12))),
    ]


@icon('🗝')
def _():
    return [
        L(BRASS, ring(6.5, 7, 4.5, 2), seg(9.5, 10, 20, 20.5, 2.2)),
        L(BRASS, seg(16, 16.5, 13.5, 19, 2), seg(19, 19.5, 16.5, 22, 2)),
    ]


@icon('🔒')
def _():
    return [L(STEEL, arcband(12, 10, 5, 2.2, 180, 360)), L(STEEL, rect(6.8, 9.5, 2.2, 2), rect(15, 9.5, 2.2, 2)), L(BRASS, rect(4, 10, 16, 12, 2)), L(INK, circ(12, 15, 1.6), rect(11.2, 15, 1.6, 3.5))]


@icon('🔓')
def _():
    return [L(STEEL, arcband(16, 7, 5, 2.2, 180, 360)), L(STEEL, rect(19.9, 7, 2.2, 3)), L(BRASS, rect(2, 10, 16, 12, 2)), L(INK, circ(10, 15, 1.6), rect(9.2, 15, 1.6, 3.5))]


@icon('⛓')
def _():
    return [
        L(STEEL, ring(7, 7, 4.5, 1.8)),
        L(STEEL_L, ring(12, 12, 4.5, 1.8)),
        L(STEEL, ring(17, 17, 4.5, 1.8)),
    ]


@icon('🎣')
def _():
    return [L(WOOD, seg(3, 21, 15, 4, 1.4)), L(STEEL_L, seg(15, 4, 20, 13, 0.5)), L(RED, circ(20, 14.5, 1.8))]


# ---------- trade & money ----------
@icon('💰')
def _():
    return [
        L(WOOD, 'M8,5 L16,5 L14,8 C19,10 21,14 21,17 C21,21 18,22 12,22 C6,22 3,21 3,17 C3,14 5,10 10,8 Z'),
        L(WOOD_D, rect(9, 7, 6, 2, 1)),
        L(GOLD, circ(12, 16, 3.6)),
        L(WOOD_D, rect(11.3, 13.8, 1.4, 4.4)),
    ]


@icon('🏦')
def _():
    return [
        L(STEEL, poly((2, 8), (12, 2), (22, 8))),
        L(PARCH_D, rect(4, 9, 2.5, 9), rect(8.5, 9, 2.5, 9), rect(13, 9, 2.5, 9), rect(17.5, 9, 2.5, 9)),
        L(STEEL, rect(2, 18, 20, 3.5)),
        L(GOLD, circ(12, 5.8, 1.5)),
    ]


@icon('🛒')
def _():
    return [
        L(STEEL, stroke([(1.5, 4), (5, 4), (7.5, 15), (19, 15)], 1.6)),
        L(BRASS, poly((6, 6.5), (21.5, 6.5), (19.5, 13), (7.3, 13))),
        L(STEEL_D, circ(9, 19, 2), circ(17, 19, 2)),
    ]


@icon('📦')
def _():
    return [
        L(WOOD, rect(3, 5, 18, 16, 1)),
        L(WOOD_D, rect(3, 5, 18, 3), seg(3, 8, 21, 21, 1.4), seg(21, 8, 3, 21, 1.4)),
        L(BRASS, rect(3, 5, 2, 16), rect(19, 5, 2, 16)),
    ]


@icon('🧺')
def _():
    return [
        L(WOOD_D, arcband(12, 11, 7, 1.6, 180, 360)),
        L(WOOD, 'M2,10 L22,10 L19,21 L5,21 Z'),
        L(WOOD_D, seg(4, 13.5, 20, 13.5, 0.9), seg(4.7, 17, 19.3, 17, 0.9), seg(9, 10, 9.6, 21, 0.9), seg(15, 10, 14.4, 21, 0.9)),
    ]


@icon('🧳')
def _():
    return [L(WOOD_D, rect(8, 3, 8, 4, 1.5)), L(DARK, rect(9.6, 4.6, 4.8, 2.4)), L(WOOD, rect(2, 7, 20, 14, 2)), L(BRASS, rect(6, 7, 2, 14), rect(16, 7, 2, 14))]


@icon('🎁')
def _():
    return [
        L(RED, rect(3, 10, 18, 11, 1)),
        L(RED_D, rect(2, 7, 20, 4, 1)),
        L(GOLD, rect(10.8, 7, 2.4, 14)),
        L(GOLD, 'M12,7 C9,2 5,3 6.5,6 C7.5,7.5 10,7 12,7 Z', 'M12,7 C15,2 19,3 17.5,6 C16.5,7.5 14,7 12,7 Z'),
    ]


@icon('🎲')
def _():
    return [
        L(WHITE, rect(3, 3, 18, 18, 4)),
        L(RED_D, circ(7.7, 7.7, 1.7), circ(16.3, 7.7, 1.7), circ(12, 12, 1.7), circ(7.7, 16.3, 1.7), circ(16.3, 16.3, 1.7)),
    ]


@icon('🎪')
def _():  # market stall
    return [
        L(WOOD_D, rect(4, 10, 2, 11), rect(18, 10, 2, 11)),
        L(WOOD, rect(3, 15, 18, 3)),
        L(RED, poly((2, 10), (5, 3), (19, 3), (22, 10))),
        L(PARCH, poly((7.5, 10), (9.5, 3), (12, 3), (11.8, 10)), poly((16.5, 10), (14.5, 3), (17, 3), (20.5, 10))),
        L(GOLD, circ(8, 14, 1.3), circ(12, 14, 1.3), circ(16, 14, 1.3)),
    ]


@icon('🍺')
def _():
    return [L(BRASS, rect(4, 6, 12, 16, 2)), L(BRASS, ring(17, 13, 4, 1.8)), L(PARCH, 'M3,7 C3,3 7,2 9,4 C11,2 15,2 17,5 C18,7 17,9 16,9 L4,9 C3.4,9 3,8 3,7 Z'), L(WOOD_D, rect(7, 11, 1.5, 8), rect(11.5, 11, 1.5, 8))]


@icon('🍞')
def _():
    return [L(BRASS, 'M3,14 C3,7 8,4 12,4 C16,4 21,7 21,14 C21,18 18,20 12,20 C6,20 3,18 3,14 Z'), L(WOOD, seg(8, 9, 10, 13, 1.2), seg(12, 8.5, 14, 12.5, 1.2), seg(16, 9, 17.5, 12.5, 1.2))]


# ---------- town & buildings ----------
@icon('🏘')
def _():
    return [house(2, 7, 9, 14, PARCH_D, RED_D), house(12, 3, 10, 18, PARCH, BRASS)]


@icon('🏚')
def _():
    return [house(3, 3, 18, 18, STEEL, WOOD_D), L(INK, rect(6, 12, 3, 3), rect(15, 12, 3, 3))]


@icon('🏭')
def _():
    return [
        L(STEEL_D, rect(15, 2, 4, 10)),
        L(STEEL, poly((2, 22), (2, 10), (8, 14), (8, 10), (14, 14), (14, 10), (22, 14), (22, 22))),
        L(GOLD, rect(5, 17, 3, 2.5), rect(10.5, 17, 3, 2.5), rect(16, 17, 3, 2.5)),
        L(STEEL_L, circ(17, 1.5, 1.4)),
    ]


@icon('🏗')
def _():
    return [
        L(BRASS, seg(6, 22, 6, 3, 2)),
        L(BRASS, seg(6, 4, 21, 4, 1.8)),
        L(BRASS, seg(6, 9, 10, 4, 1.2)),
        L(STEEL, seg(18, 4, 18, 12, 0.6)),
        L(WOOD, rect(15.5, 12, 5, 4)),
        L(STEEL_D, rect(2, 20.5, 9, 2)),
    ]


@icon('🗑')
def _():
    return [L(STEEL, rect(3, 5, 18, 2.5, 1)), L(STEEL, rect(9, 2.5, 6, 3, 1)), L(STEEL_D, 'M5,8 L19,8 L17.5,22 L6.5,22 Z'), L(STEEL, rect(9, 10, 1.4, 9), rect(13.6, 10, 1.4, 9))]


# ---------- paper & knowledge ----------
@icon('📜')
def _():
    return [
        L(PARCH, rect(5, 4, 14, 16)),
        L(PARCH_D, rect(3, 2, 18, 4, 2), rect(3, 18, 18, 4, 2)),
        L(WOOD_D, seg(8, 9, 16, 9, 1), seg(8, 12, 16, 12, 1), seg(8, 15, 13, 15, 1)),
    ]


@icon('📖')
def _():
    return [
        L(BRASS, 'M2,5 C6,3.5 9,4 12,6 C15,4 18,3.5 22,5 L22,20 C18,18.5 15,19 12,21 C9,19 6,18.5 2,20 Z'),
        L(PARCH, 'M3.5,6 C6.5,5 9,5.4 11.3,7 L11.3,19 C9,17.7 6.5,17.4 3.5,18.3 Z', 'M20.5,6 C17.5,5 15,5.4 12.7,7 L12.7,19 C15,17.7 17.5,17.4 20.5,18.3 Z'),
        L(PARCH_D, seg(5, 9.5, 9.6, 10.2, 0.7), seg(5, 12.5, 9.6, 13.2, 0.7), seg(14.4, 10.2, 19, 9.5, 0.7), seg(14.4, 13.2, 19, 12.5, 0.7)),
    ]


@icon('📰')
def _():
    return [
        L(PARCH, rect(2, 3, 20, 18, 1.5)),
        L(INK, rect(4, 5.5, 16, 3)),
        L(STEEL_D, rect(4, 10.5, 7, 7), seg(13, 11, 20, 11, 1), seg(13, 14, 20, 14, 1), seg(13, 17, 20, 17, 1)),
    ]


@icon('🗂')
def _():
    return [L(BRASS, 'M2,6 L9,6 L11,8 L22,8 L22,21 L2,21 Z'), L(GOLD, 'M2,11 L22,11 L22,21 L2,21 Z'), L(WOOD_D, rect(9, 14, 6, 1.6, 0.8))]


@icon('🗺')
def _():
    return [
        L(PARCH, poly((2, 5), (8, 3), (16, 5), (22, 3), (22, 19), (16, 21), (8, 19), (2, 21))),
        L(PARCH_D, poly((8, 3), (16, 5), (16, 21), (8, 19))),
        L(RED, stroke([(5, 15), (9, 11), (13, 13), (18, 8)], 1.1)),
        L(RED, seg(17, 6, 20, 9, 1), seg(20, 6, 17, 9, 1)),
    ]


@icon('📍')
def _():
    return [L(RED, 'M12,22 C8,16 5,12.5 5,9 C5,5 8,2 12,2 C16,2 19,5 19,9 C19,12.5 16,16 12,22 Z'), L(WHITE, circ(12, 9, 2.8))]


@icon('💾')
def _():
    return [L(BLUE_D, rect(3, 3, 18, 18, 2)), L(STEEL_L, rect(7, 3, 9, 6)), L(PARCH, rect(6, 13, 12, 8)), L(DARK, rect(13, 4, 2, 4))]


@icon('💡')
def _():
    return [L(GOLD, 'M12,2 C16.5,2 19,5.5 19,9 C19,12 17,13.5 15.5,15 L15.5,17 L8.5,17 L8.5,15 C7,13.5 5,12 5,9 C5,5.5 7.5,2 12,2 Z'), L(STEEL, rect(8.5, 17.5, 7, 2), rect(9.5, 20, 5, 2, 1)), L(WHITE, 'M9,6 C10,4.6 11.4,4.2 12.5,4.2 L12.5,5.8 C11.4,5.8 10.6,6.3 10,7 Z')]


@icon('🔍')
def _():
    return [L(WOOD_D, seg(14.5, 14.5, 21, 21, 3)), L(BRASS, ring(10, 10, 7.5, 2.2)), L(BLUE, circ(10, 10, 5.3)), L(WHITE, circ(8, 8, 1.4))]


@icon('👁')
def _():
    return [L(WHITE, 'M1.5,12 C5,6 9,4.5 12,4.5 C15,4.5 19,6 22.5,12 C19,18 15,19.5 12,19.5 C9,19.5 5,18 1.5,12 Z'), L(BLUE_D, circ(12, 12, 5)), L(INK, circ(12, 12, 2.4)), L(WHITE, circ(10.6, 10.6, 1))]


@icon('⌨')
def _():
    return [L(STEEL_D, rect(1, 6, 22, 13, 2)), L(STEEL_L, *[rect(3 + i * 3.6, 8.5, 2.6, 2.4, 0.5) for i in range(5)], *[rect(4.5 + i * 3.6, 12, 2.6, 2.4, 0.5) for i in range(4)], rect(6, 15.5, 12, 2, 0.5))]


# ---------- people ----------
@icon('👷')
def _():
    return [person(12, 3, BLUE_D), L(GOLD, 'M6.5,7 C6.5,3 9,1.5 12,1.5 C15,1.5 17.5,3 17.5,7 Z'), L(BRASS, rect(5.5, 6.2, 13, 1.6, 0.8))]


@icon('👥')
def _():
    return [person(15.5, 5, STEEL, SKIN, 0.95), person(8.5, 3, BRASS, SKIN, 1.05)]


@icon('🤝')
def _():
    return [
        L(BLUE_D, rect(1, 9, 6, 6, 1)),
        L(GREEN_D, rect(17, 9, 6, 6, 1)),
        L(SKIN, 'M6,9.5 L11,7.5 L17,10 L17,14.5 L13,17.5 C12,18 11,18 10.3,17.4 L6,14.5 Z'),
        L(WOOD, seg(9.5, 11, 13.5, 13.5, 0.8), seg(9.2, 13.5, 12.5, 15.8, 0.8)),
    ]


@icon('✊')
def _():
    return [L(SKIN, rect(6, 4, 12, 11, 3)), L(WOOD, seg(9, 5, 9, 9, 0.8), seg(12, 5, 12, 9, 0.8), seg(15, 5, 15, 9, 0.8)), L(SKIN, rect(8, 14, 8, 8, 1.5))]


@icon('🤥')
def _():
    return [L(SKIN, circ(10, 12, 8)), L(BRASS, seg(14, 13, 23, 13, 2.2)), L(INK, circ(8, 9.5, 1.2), circ(13, 9.5, 1.2)), L(WOOD_D, seg(7, 17, 12, 17, 1))]


@icon('🤒')
def _():
    return [L(GREEN, circ(12, 12, 9.5)), L(INK, seg(7, 10, 10, 10, 1.2), seg(14, 10, 17, 10, 1.2), seg(9, 16, 15, 16, 1.2)), L(WHITE, seg(14, 17, 20, 13, 1.5)), L(RED, circ(20, 13, 1))]


@icon('🎭')
def _():
    return [
        L(PARCH, 'M2,4 L13,4 L13,11 C13,16 10,18.5 7.5,18.5 C5,18.5 2,16 2,11 Z'),
        L(INK, ell(5, 9, 1.3, 1), ell(10, 9, 1.3, 1), arcband(7.5, 13, 2.6, 1, 20, 160)),
        L(PURPLE, 'M11,8 L22,8 L22,15 C22,20 19,22.5 16.5,22.5 C14,22.5 11,20 11,15 Z'),
        L(INK, ell(14, 13, 1.3, 1), ell(19, 13, 1.3, 1), arcband(16.5, 20.5, 2.6, 1, 200, 340)),
    ]


@icon('👑')
def _():
    return [L(GOLD, poly((2, 19), (3, 7), (8, 12), (12, 4), (16, 12), (21, 7), (22, 19))), L(BRASS, rect(2, 18, 20, 3.5, 1)), L(RED, circ(12, 14, 1.8)), L(BLUE, circ(6.5, 15, 1.2), circ(17.5, 15, 1.2))]


@icon('🏆')
def _():
    return [L(GOLD, 'M6,3 L18,3 L18,9 C18,13 15,15 12,15 C9,15 6,13 6,9 Z'), L(GOLD, ring(5, 8, 3.5, 1.4), ring(19, 8, 3.5, 1.4)), L(BRASS, rect(10.8, 14, 2.4, 4), rect(7, 18, 10, 3.5, 1))]


@icon('✝')
def _():
    return [L(STEEL_L, rect(10.5, 2, 3, 20), rect(5, 7, 14, 3))]


# ---------- animals ----------
@icon('🕊')
def _():
    return [
        L(WHITE, 'M3,13 C7,10 11,11 14,12 C17,9 19,8 21,8.5 L19,10 C20,12 19,15 16,16.5 C12,18.5 7,18 3,13 Z'),
        L(STEEL_L, 'M8,12 C9,6 12,3 16,2 C15,6 13,10 11,12 Z'),
        L(BRASS, poly((21, 8.5), (23, 9), (21, 10))),
        L(INK, circ(18.5, 9.8, 0.6)),
    ]


@icon('🐂')
def _():
    return [
        L(PARCH, arcband(12, 6, 8, 1.8, 190, 350)),
        L(WOOD, 'M6,7 L18,7 L17,16 C16,20 14,21 12,21 C10,21 8,20 7,16 Z'),
        L(WOOD_D, ell(12, 17.5, 3.5, 2.5)),
        L(INK, circ(9, 11, 1), circ(15, 11, 1)),
    ]


# ---------- nature & weather ----------
@icon('🔥')
def _():
    return [
        L(ORANGE, 'M12,2 C14,6 19,9 19,15 C19,19 16,22 12,22 C8,22 5,19 5,15 C5,11 8,9 9,6 C10,8 11,9 12,9 C12,6 11,4 12,2 Z'),
        L(GOLD, 'M12,11 C13,13 16,15 16,17.5 C16,20 14,21.5 12,21.5 C10,21.5 8,20 8,17.5 C8,15.5 10,14 10.5,12.5 C11,13.5 11.5,14 12,14 Z'),
    ]


@icon('☀')
def _():
    return [L(GOLD, star(12, 12, 11, 7, 12, -90)), L(GOLD, circ(12, 12, 6)), L(BRASS, circ(12, 12, 4))]


@icon('🌙')
def _():
    return [L(GOLD, 'M15,2.5 C9,3.5 5.5,8 5.5,13 C5.5,18.5 10,22 15,22 C18,22 20.5,20.5 21.5,19 C14.5,19.5 10,15.5 10,10.5 C10,7 12,4 15,2.5 Z')]


@icon('🌑')
def _():
    return [L(STEEL_D, circ(12, 12, 10)), L(DARK, circ(12, 12, 8.4)), L(STEEL_D, circ(9, 9, 1.6), circ(15, 14, 2.2))]


@icon('❄')
def _():
    out = []
    import math
    for a in (0, 60, 120):
        r = math.radians(a)
        out.append(seg(12 - 10 * math.cos(r), 12 - 10 * math.sin(r), 12 + 10 * math.cos(r), 12 + 10 * math.sin(r), 1.8))
        for sgn in (1, -1):
            cx, cy = 12 + sgn * 6.5 * math.cos(r), 12 + sgn * 6.5 * math.sin(r)
            for b in (a + 45 * sgn + 180 - 180 * (sgn < 0), a - 45 * sgn + 180 - 180 * (sgn < 0)):
                rb = math.radians(b)
                out.append(seg(cx, cy, cx + 3.2 * math.cos(rb), cy + 3.2 * math.sin(rb), 1.4))
    return [L(BLUE, *out), L(WHITE, circ(12, 12, 2))]


@icon('🌧')
def _():
    return [L(STEEL, 'M6,15 C3,15 2,13 2,11.5 C2,9 4,8 6,8 C6.5,5 9,3 12,3 C15.5,3 17.5,5.5 18,8 C20.5,8 22,10 22,11.5 C22,13.5 20.5,15 18,15 Z'), L(BLUE, seg(7, 17, 5.5, 21, 1.4), seg(12, 17, 10.5, 21, 1.4), seg(17, 17, 15.5, 21, 1.4))]


@icon('💨')
def _():
    return [L(STEEL_L, *stroke([(2, 8), (14, 8)], 1.8), arcband(14, 5.5, 2.5, 1.8, -90, 90), *stroke([(2, 13), (19, 13)], 1.8), arcband(19, 10.5, 2.5, 1.8, -90, 90), *stroke([(4, 18), (12, 18)], 1.8), arcband(12, 20.5, 2.5, 1.8, -90, 90))]


@icon('⚡')
def _():
    return [L(GOLD, poly((14, 1.5), (4, 13.5), (11, 13.5), (9, 22.5), (20, 9.5), (13, 9.5)))]


@icon('☂')
def _():
    return [L(BLUE_D, 'M2,12 C2,6 6.5,3 12,3 C17.5,3 22,6 22,12 C20.5,10.5 18.7,10.5 17,12 C15.5,10.5 13.6,10.5 12,12 C10.4,10.5 8.5,10.5 7,12 C5.3,10.5 3.5,10.5 2,12 Z'), L(WOOD_D, seg(12, 11, 12, 19, 1.4)), L(WOOD_D, arcband(14, 19, 2, 1.4, 0, 180))]


@icon('⛵')
def _():
    return [L(WOOD_D, rect(11, 2, 1.6, 15)), L(PARCH, poly((12.6, 3), (20, 15), (12.6, 15))), L(PARCH_D, poly((11, 5), (11, 15), (5, 15))), L(WOOD, 'M2,16.5 L22,16.5 L19,21 L5,21 Z'), L(BLUE, seg(1, 22.3, 23, 22.3, 1))]


@icon('⚓')
def _():
    return [L(STEEL, ring(12, 4.5, 2.5, 1.4), rect(11, 7, 2, 13.5), rect(7, 9, 10, 2, 1), arcband(12, 13, 8, 2, 20, 160)), L(STEEL, poly((3.5, 14), (6.5, 14), (4, 18)), poly((20.5, 14), (17.5, 14), (20, 18)))]


# ---------- items / misc ----------
@icon('🧥')
def _():
    return [L(BLUE_D, 'M8,3 L16,3 L21,7 L20,21 L4,21 L3,7 Z'), L(STEEL_L, poly((8, 3), (12, 8), (16, 3), (14, 3), (12, 5.5), (10, 3))), L(BRASS, circ(12, 12, 0.9), circ(12, 15.5, 0.9), circ(12, 19, 0.9)), L(BLUE, seg(12, 8, 12, 21, 0.6))]


@icon('⚕')
def _():
    return [L(WHITE, circ(12, 12, 10)), L(RED, rect(10, 5, 4, 14, 0.6), rect(5, 10, 14, 4, 0.6))]


@icon('⏳')
def _():
    return [L(WOOD, rect(4, 2, 16, 2.5, 1), rect(4, 19.5, 16, 2.5, 1)), L(STEEL_L, 'M6,4.5 L18,4.5 C18,9 14,10.5 13,12 C14,13.5 18,15 18,19.5 L6,19.5 C6,15 10,13.5 11,12 C10,10.5 6,9 6,4.5 Z'), L(GOLD, poly((8.5, 7), (15.5, 7), (12, 11)), poly((12, 15), (16.5, 19.5), (7.5, 19.5)))]


@icon('⛔')
def _():
    return [L(RED, circ(12, 12, 10)), L(WHITE, rect(5, 10.3, 14, 3.4, 1))]


@icon('⚠')
def _():
    return [L(ORANGE, 'M12,2 C12.8,2 13.4,2.4 13.8,3.1 L22.6,19.2 C23.4,20.6 22.4,22 21,22 L3,22 C1.6,22 0.6,20.6 1.4,19.2 L10.2,3.1 C10.6,2.4 11.2,2 12,2 Z'), L(INK, rect(10.8, 8, 2.4, 7.5, 1.2), circ(12, 18.3, 1.4))]


@icon('☠')
def _():
    return [
        L(PARCH, seg(3, 17, 21, 23, 2.2), seg(21, 17, 3, 23, 2.2)),
        L(WHITE, 'M12,1.5 C17,1.5 20,5 20,9 C20,11.5 18.5,13 17,13.8 L17,16.5 L7,16.5 L7,13.8 C5.5,13 4,11.5 4,9 C4,5 7,1.5 12,1.5 Z'),
        L(INK, circ(8.8, 9, 2.1), circ(15.2, 9, 2.1), poly((12, 11), (13.2, 13.2), (10.8, 13.2))),
    ]


@icon('✅')
def _():
    return [L(GREEN_D, rect(2, 2, 20, 20, 4)), L(WHITE, *stroke([(6.5, 12.5), (10.5, 16.5), (17.5, 7.5)], 2.6))]


@icon('🎯')
def _():
    return [L(RED, circ(12, 12, 10)), L(WHITE, circ(12, 12, 7.2)), L(RED, circ(12, 12, 4.6)), L(WHITE, circ(12, 12, 2)), L(WOOD_D, seg(12, 12, 21, 3, 1.4)), L(BRASS, poly((21, 3), (23, 1), (23, 4), (20, 4)))]


@icon('✨')
def _():
    return [L(GOLD, star(10, 13, 9, 2.2, 4, -90)), L(PARCH, star(19, 5, 4.5, 1.2, 4, -90)), L(BRASS, star(19, 19, 3.2, 0.9, 4, -90))]


@icon('💤')
def _():
    return [L(BLUE, *stroke([(9, 10), (17, 10), (9, 20), (17, 20)], 2)), L(STEEL_L, *stroke([(15, 3), (21, 3), (15, 9), (21, 9)], 1.4))]


@icon('🕯')
def _():
    return [L(PARCH, rect(8, 9, 8, 12, 1)), L(BRASS, rect(5, 20, 14, 2.5, 1.2)), L(INK, rect(11.5, 7, 1, 2.5)), L(ORANGE, 'M12,1.5 C13.5,3.5 14.5,5 14.5,6.2 C14.5,7.6 13.4,8.5 12,8.5 C10.6,8.5 9.5,7.6 9.5,6.2 C9.5,5 10.5,3.5 12,1.5 Z'), L(GOLD, ell(12, 6.6, 1, 1.5))]


@icon('⚖')
def _():
    return [
        L(BRASS, rect(11, 3, 2, 17), rect(7, 19.5, 10, 2.5, 1), rect(3, 5, 18, 1.8, 0.9)),
        L(STEEL, seg(4.5, 6, 1.5, 13, 0.7), seg(4.5, 6, 7.5, 13, 0.7), seg(19.5, 6, 16.5, 13, 0.7), seg(19.5, 6, 22.5, 13, 0.7)),
        L(GOLD, 'M1,13 L8,13 C8,15.5 6,16.5 4.5,16.5 C3,16.5 1,15.5 1,13 Z', 'M16,13 L23,13 C23,15.5 21,16.5 19.5,16.5 C18,16.5 16,15.5 16,13 Z'),
        L(GOLD, circ(12, 3, 1.6)),
    ]


@icon('❤')
def _():
    return [L(RED, heart(12, 12.5, 1.25))]


@icon('🎚')
def _():
    return [L(STEEL_D, rect(5, 3, 2, 18, 1), rect(11, 3, 2, 18, 1), rect(17, 3, 2, 18, 1)), L(BRASS, rect(3.5, 13, 5, 3, 1), rect(9.5, 6, 5, 3, 1), rect(15.5, 10, 5, 3, 1))]


@icon('🔊', '🔉')
def _():
    return [L(STEEL_L, poly((2, 9), (7, 9), (13, 3.5), (13, 20.5), (7, 15), (2, 15))), L(BRASS, arcband(13, 12, 4.5, 1.6, -50, 50, 10), arcband(13, 12, 8.5, 1.6, -50, 50, 12))]


@icon('🎵')
def _():
    return [L(PARCH, ell(7, 18, 3.5, 2.8), rect(9, 4, 2, 14)), L(PARCH, poly((9, 4), (19, 2), (19, 6), (11, 8)))]


@icon('📳')
def _():
    return [L(STEEL_D, rect(7, 2, 10, 20, 2)), L(BLUE, rect(8.5, 4, 7, 14)), L(STEEL_L, seg(3, 8, 3, 16, 1.2), seg(21, 8, 21, 16, 1.2))]


@icon('📯')
def _():
    return [L(BRASS, arcband(11, 12, 6, 2.2, 30, 330, 24)), L(GOLD, poly((15.5, 8), (22, 3), (22, 13), (17, 11))), L(BRASS, rect(1.5, 10.5, 4, 3, 1))]


@icon('🎻')
def _():
    return [L(WOOD, 'M12,6 C15.5,6 17,8 16,10.5 C15.3,12 15.3,13 16.5,14.5 C18.5,17.5 16.5,22 12,22 C7.5,22 5.5,17.5 7.5,14.5 C8.7,13 8.7,12 8,10.5 C7,8 8.5,6 12,6 Z'), L(WOOD_D, rect(11, 1.5, 2, 11)), L(INK, rect(10, 16, 4, 1.5)), L(PARCH_D, seg(11.6, 2, 11.6, 16, 0.3), seg(12.4, 2, 12.4, 16, 0.3))]
