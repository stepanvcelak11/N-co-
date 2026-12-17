import { memo, useEffect, useMemo, useRef, useState } from 'react';
// Válečný stůl: the campaign as a parchment war map on the general's table.
// Seven provinces along the front, washed in the colour of whoever holds them,
// each with its coat of arms; the front is a toothed line with a great attack
// arrow, the armies are counters like on a board game. The same drawing serves
// upright (tablet/desktop: Impérium north) and lying (phones: Impérium west).
import { BATTLE, CAPITAL, FACTION_INFO, NODES } from '../engine/campaign';
import type { Faction, GameState, ItemId, Terrain } from '../engine/types';
import { L, isEn } from '../i18n';
import { ItemIcon } from './icons';

const INK = '#3a2a18';
const INK_SOFT = '#6b5638';
const PAPER = '#efe3c4';
const PAPER_D = '#dccb9f';
const RIVER = '#6f9bb0';
const TINT: Record<Faction, string> = { EMPIRE: '#c8402f', ALLIANCE: '#1f8a64' };
const FONT = "'BoI Icons', Georgia, 'Times New Roman', serif";
const MONO = "'BoI Icons', ui-monospace, monospace";

/** One-word names for tight spots. */
export const SHORT = isEn ? ['Citadel', 'Mines', 'Fortress', 'Bridge', 'Marsh', 'Basins', 'Harbour'] : ['Citadela', 'Doly', 'Pevnost', 'Most', 'Bažiny', 'Pánve', 'Přístav'];

/** Along-the-front length of the map in viewBox units. */
const A = 1000;
const N = NODES.length;
/** Cross position of each province's seat (0..1 across the map). */
const SEAT_S = [0.5, 0.34, 0.63, 0.46, 0.3, 0.62, 0.44];
const seatT = (i: number) => (i + 0.5) / N;
/** Wavy border between province i and i+1, as t for a given s. */
const borderT = (i: number, s: number) => (i + 1) / N + 0.011 * Math.sin(s * 7.3 + i * 1.9) + 0.007 * Math.sin(s * 15 + i * 0.7);

type Orient = 'portrait' | 'landscape';

interface Frame {
  /** (t along the front 0..1, s across 0..1) → viewBox point. */
  P: (t: number, s: number) => [number, number];
}

function pathOf(pts: [number, number][], close = true) {
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + (close ? 'Z' : '');
}

// ---------------------------------------------------------------- emblems
/** Ink coat of arms for a province, drawn in a ±14 box. */
function Emblem({ terrain }: { terrain: Terrain }) {
  const p = { fill: 'none', stroke: INK, strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (terrain) {
    case 'CITADEL':
      return (
        <g {...p}>
          <path d="M-12 12V-4h4v-4h4v4h8v-4h4v4h4v16z" fill={PAPER_D} />
          <path d="M-3 12v-7a3 3 0 0 1 6 0v7" />
          <path d="M0 -8v-6l6 2-6 2" fill={INK} />
        </g>
      );
    case 'MINES':
      return (
        <g {...p}>
          <path d="M-10 11L9 -8M10 11L-9 -8" strokeWidth="3" />
          <path d="M-14 -6q5 -7 12 -6M14 -6q-5 -7 -12 -6" />
        </g>
      );
    case 'FORTRESS':
      return (
        <g {...p}>
          <path d="M-8 12V-6h-3v-5h5v3h4v-3h4v3h4v-3h5v5h-3v18z" fill={PAPER_D} />
          <path d="M-2 12V5h4v7" />
        </g>
      );
    case 'BRIDGE':
      return (
        <g {...p}>
          <path d="M-14 -1h28M-14 -1v10M14 -1v10M-14 9q7 -10 14 0q7 -10 14 0" fill="none" />
          <path d="M-12 13q4 -2 8 0t8 0t8 0" stroke={RIVER} />
        </g>
      );
    case 'SWAMP':
      return (
        <g {...p}>
          <path d="M-6 8v-14M-2 8v-18M2 8v-12M7 8v-15" />
          <path d="M-2 -10q-2 -3 0 -5q2 2 0 5" fill={INK} />
          <path d="M-14 11q4 -2 8 0t8 0t8 0t6 0" stroke={RIVER} />
        </g>
      );
    case 'COALFIELDS':
      return (
        <g {...p}>
          <path d="M-14 12q6 -14 14 -8q6 -6 14 8z" fill={INK_SOFT} />
          <path d="M6 4v-12h4v10" fill={PAPER_D} />
          <path d="M8 -11q-3 -3 1 -5q4 -2 1 -5" strokeWidth="1.8" />
        </g>
      );
    case 'PORT':
    default:
      return (
        <g {...p}>
          <circle cx="0" cy="-10" r="3" />
          <path d="M0 -7v19M-6 -3h12M-12 3q2 9 12 9q10 0 12 -9" />
        </g>
      );
  }
}

// ---------------------------------------------------------------- landscape
const Landscape = memo(function Landscape({ f }: { f: Frame }) {
  const { P } = f;
  const mountain = (t: number, s: number, sc: number, k: number) => {
    const [x, y] = P(t, s);
    return (
      <g key={`m${k}`} transform={`translate(${x} ${y}) scale(${sc})`} stroke={INK} strokeWidth="1.6" strokeLinejoin="round">
        <path d="M-22 10L-4 -18L14 10z" fill={PAPER_D} />
        <path d="M-4 -18L-1 -6L4 -9L14 10" fill="none" />
        <path d="M-12 10l6 -10M-6 10l5 -9" fill="none" strokeWidth="1" />
        <path d="M6 10L18 -6L30 10" fill={PAPER_D} />
      </g>
    );
  };
  const trees = (t: number, s: number, n: number, k: number) => {
    const [x, y] = P(t, s);
    return (
      <g key={`t${k}`} stroke={INK} strokeWidth="1.3">
        {Array.from({ length: n }, (_, i) => {
          const dx = ((i * 37 + k * 11) % 46) - 23;
          const dy = ((i * 23 + k * 7) % 30) - 15;
          return (
            <g key={i} transform={`translate(${x + dx} ${y + dy})`}>
              <path d="M0 6v5" />
              <circle r="6.5" fill="#9fb07c" />
            </g>
          );
        })}
      </g>
    );
  };
  const tufts = (t: number, s: number, k: number) => {
    const [x, y] = P(t, s);
    return (
      <g key={`r${k}`} stroke={INK_SOFT} strokeWidth="1.4" strokeLinecap="round" fill="none">
        {[-30, -12, 8, 26].map((dx, i) => (
          <path key={i} d={`M${x + dx} ${y + (i % 2) * 10}l-3 -9M${x + dx} ${y + (i % 2) * 10}v-11M${x + dx} ${y + (i % 2) * 10}l3 -8M${x + dx - 8} ${y + 3 + (i % 2) * 10}h16`} />
        ))}
      </g>
    );
  };
  const heap = (t: number, s: number, k: number) => {
    const [x, y] = P(t, s);
    return <path key={`h${k}`} d={`M${x - 22} ${y + 8}q22 -26 44 0z`} fill={INK_SOFT} opacity="0.75" stroke={INK} strokeWidth="1.2" />;
  };
  // River across the bridge province, through the bridge seat.
  const river: [number, number][] = Array.from({ length: 25 }, (_, i) => {
    const s = i / 24;
    return P(seatT(3) + 0.045 * Math.sin(s * 5.2 + 0.4) + (s - SEAT_S[3]) * 0.02, s);
  });
  const riverD = pathOf(river, false);
  // Sea beyond the Alliance's harbour.
  const coast: [number, number][] = Array.from({ length: 25 }, (_, i) => {
    const s = i / 24;
    return P(0.955 + 0.018 * Math.sin(s * 9 + 1), s);
  });
  const sea = pathOf([...coast, P(1.02, 1.02), P(1.02, -0.02)]);
  // Roads linking the seats.
  const roads = NODES.slice(1).map((n, i) => {
    const [x0, y0] = P(seatT(i), SEAT_S[i]);
    const [x1, y1] = P(seatT(i + 1), SEAT_S[i + 1]);
    const [mx, my] = P((seatT(i) + seatT(i + 1)) / 2, (SEAT_S[i] + SEAT_S[i + 1]) / 2 + (i % 2 ? 0.06 : -0.06));
    return <path key={n.id} d={`M${x0} ${y0}Q${mx} ${my} ${x1} ${y1}`} fill="none" stroke={INK_SOFT} strokeWidth="2.2" strokeDasharray="7 6" />;
  });
  return (
    <g className="pointer-events-none">
      {mountain(0.05, 0.12, 1.2, 1)}
      {mountain(0.08, 0.85, 1.1, 2)}
      {mountain(0.17, 0.7, 0.9, 3)}
      {mountain(0.22, 0.1, 1.1, 4)}
      {mountain(0.28, 0.82, 0.8, 5)}
      {mountain(0.36, 0.08, 0.75, 6)}
      {trees(0.15, 0.55, 6, 1)}
      {trees(0.33, 0.25, 7, 2)}
      {trees(0.44, 0.84, 6, 3)}
      {trees(0.6, 0.62, 5, 4)}
      {trees(0.66, 0.88, 7, 5)}
      {trees(0.8, 0.15, 6, 6)}
      {trees(0.9, 0.85, 5, 7)}
      {tufts(0.58, 0.14, 1)}
      {tufts(0.64, 0.4, 2)}
      {tufts(0.55, 0.48, 3)}
      {heap(0.76, 0.85, 1)}
      {heap(0.8, 0.42, 2)}
      {heap(0.74, 0.3, 3)}
      <path d={riverD} fill="none" stroke={INK} strokeWidth="17" strokeLinecap="round" opacity="0.55" />
      <path d={riverD} fill="none" stroke={RIVER} strokeWidth="13" strokeLinecap="round" />
      <path d={riverD} fill="none" stroke="#a9c9d6" strokeWidth="2" strokeDasharray="8 16" />
      {roads}
      <path d={sea} fill="#7fa8b8" stroke={INK} strokeWidth="1.8" />
      {[0.2, 0.5, 0.8].map((s, i) => {
        const [x, y] = P(0.985, s);
        return <path key={i} d={`M${x - 12} ${y}q6 -5 12 0t12 0`} fill="none" stroke="#e8f1f4" strokeWidth="1.6" />;
      })}
    </g>
  );
});

// ---------------------------------------------------------------- tokens
function armyInfo(game: GameState, f: Faction) {
  const lots = game.arsenal.filter((a) => a.owner === f && a.fqty > 0.05);
  const total = lots.reduce((a, l) => a + l.fqty, 0);
  const mine = lots.filter((l) => l.fromPlayer).reduce((a, l) => a + l.fqty, 0);
  const by = new Map<ItemId, number>();
  for (const l of lots) by.set(l.itemId, (by.get(l.itemId) ?? 0) + l.fqty);
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
  return { total, mine, top };
}

/** Army counter: who, strength share for tomorrow, morale bar, manpower pips, weapons. */
function Token({ game, f, x, y, share, attack, k, chipUp }: { game: GameState; f: Faction; x: number; y: number; share: number | null; attack: boolean; k: number; chipUp: boolean }) {
  const fs = game.factions[f];
  const color = TINT[f];
  const morale = Math.max(0, Math.min(100, fs.morale));
  const pips = Math.max(1, Math.min(12, Math.round(fs.troops / 9)));
  const info = armyInfo(game, f);
  const mc = morale < 40 ? '#ff5f4f' : morale < 65 ? '#ffae3d' : '#3fd68f';
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`} className="pointer-events-none">
      <rect x="-66" y="-30" width="132" height="62" rx="9" fill="#000" opacity="0.25" transform="translate(3 4)" />
      <rect x="-66" y="-30" width="132" height="62" rx="9" fill={color} stroke={INK} strokeWidth="2.5" />
      <rect x="-62" y="-26" width="124" height="54" rx="6" fill="none" stroke={PAPER} strokeOpacity="0.55" strokeWidth="1.2" />
      <text x="-44" y="10" textAnchor="middle" fontSize="28" fontFamily={FONT}>
        {attack ? '⚔' : '🛡'}
      </text>
      <text x="-22" y="-11" fontSize="12.5" fontWeight="700" fill={PAPER} fontFamily={FONT}>
        {FACTION_INFO[f].short}
      </text>
      {share !== null && (
        <text x="58" y="9" textAnchor="end" fontSize="16" fontWeight="800" fill="#fff8e6" fontFamily={MONO}>
          {Math.round(share * 100)}%
        </text>
      )}
      <rect x="-22" y="0" width="40" height="6" rx="3" fill="#00000055" />
      <rect x="-22" y="0" width={0.4 * morale} height="6" rx="3" fill={mc} />
      {Array.from({ length: pips }, (_, i) => (
        <circle key={i} cx={-19 + i * 6.6} cy="17" r="2.4" fill={PAPER} opacity="0.9" />
      ))}
      {info.total > 0.5 && (
        <g transform={`translate(0 ${chipUp ? -46 : 46})`}>
          <rect x={-(info.top.length * 10 + 26)} y="-12" width={info.top.length * 20 + 52} height="24" rx="12" fill={PAPER} stroke={INK} strokeWidth="1.5" />
          {info.top.map((id, i) => (
            <g key={id} transform={`translate(${-(info.top.length * 10 + 20) + i * 20} -10)`}>
              <ItemIcon id={id} size={20} />
            </g>
          ))}
          <text x={info.top.length * 10 + 20} y="5" textAnchor="end" fontSize="13" fontWeight="700" fill={INK} fontFamily={MONO}>
            {Math.round(info.total)}
          </text>
          {info.mine > 0.5 && <circle cx={info.top.length * 10 + 26} cy="-10" r="5" fill="#ffcc4d" stroke={INK} strokeWidth="1.5" />}
        </g>
      )}
    </g>
  );
}

function Weather({ weather, w, h }: { weather: GameState['weather']; w: number; h: number }) {
  if (weather === 'RAIN' || weather === 'STORM')
    return (
      <g className="pointer-events-none" opacity={weather === 'STORM' ? 0.5 : 0.32}>
        <g className="animate-[rain_0.7s_linear_infinite]">
          {Array.from({ length: 60 }, (_, i) => {
            const x = (i * 149) % w;
            const y = ((i * 83) % (h + 60)) - 60;
            return <path key={i} d={`M${x} ${y}l-8 22`} stroke="#4f6f86" strokeWidth="1.4" />;
          })}
        </g>
        {weather === 'STORM' && <rect width={w} height={h} fill="#fff" className="animate-[lightning_6s_linear_infinite]" opacity="0" />}
      </g>
    );
  if (weather === 'FOG')
    return (
      <g className="pointer-events-none">
        {[0.15, 0.4, 0.65, 0.88].map((f, i) => (
          <ellipse key={f} cx={w * (0.3 + (i % 2) * 0.4)} cy={h * f} rx={w * 0.6} ry="40" fill="#f6f1e4" opacity="0.4" className="animate-[drift_14s_ease-in-out_infinite_alternate]" />
        ))}
      </g>
    );
  if (weather === 'FROST')
    return (
      <g className="pointer-events-none">
        <rect width={w} height={h} fill="#dff1ff" opacity="0.18" />
        <g className="animate-[snow_6s_linear_infinite]">
          {Array.from({ length: 45 }, (_, i) => (
            <circle key={i} cx={(i * 97) % w} cy={((i * 61) % (h + 40)) - 40} r={1.2 + (i % 3) * 0.7} fill="#fff" opacity="0.85" />
          ))}
        </g>
      </g>
    );
  return null;
}

// ---------------------------------------------------------------- the map
export function WarMap({
  game,
  selected,
  onSelect,
  power,
  hud,
  orient,
}: {
  game: GameState;
  selected: number;
  onSelect: (n: number) => void;
  power?: Record<Faction, number>;
  hud?: { title: string; sub?: string };
  orient: Orient;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const portrait = orient === 'portrait';
  // viewBox units per CSS pixel; the HUD band keeps a fixed pixel height.
  const narrow = portrait && size.w > 0 && size.w < 480;
  const bandPx = portrait ? (narrow ? 96 : 74) : 58;
  const unit = portrait ? A / Math.max(200, (size.h || 760) - bandPx) : A / Math.max(300, size.w || 800);
  const band = Math.round(bandPx * unit);
  // Upright, the map is as wide as the box allows; lying, it has a fixed depth.
  // Lying (phone): the map fills the screen below the top bar and the panel header.
  const vh = typeof window !== 'undefined' ? Math.round(window.visualViewport?.height ?? window.innerHeight) : 800;
  const C = portrait ? Math.round(Math.max(520, Math.min(1100, (size.w || 500) * unit))) : Math.round(Math.max(320, Math.min(560, (vh - 84) * unit - band)));
  const f: Frame = useMemo(() => ({ P: portrait ? (t: number, s: number) => [s * C, t * A] : (t: number, s: number) => [t * A, s * C] }), [portrait, C]);
  const W = portrait ? C : A;
  const H = portrait ? A : C;
  const { P } = f;
  const op = game.operation;
  const fid = op.nodeId;
  const fighting = op.regroupDays === 0;
  const attacker = op.attacker;
  const defender: Faction = attacker === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
  const dirId = CAPITAL[attacker] < fid ? -1 : 1; // where the attacker comes from
  const fromId = Math.max(0, Math.min(N - 1, fid + dirId));
  const tb = (Math.min(fromId, fid) + 1) / N; // border between the two provinces
  const progress = Math.max(-100, Math.min(100, op.progress));
  const tLine = fromId === fid ? seatT(fid) : tb + (seatT(fid) - tb) * Math.max(-0.4, Math.min(0.95, progress / 100));
  const toward = Math.sign(seatT(fid) - tb) || 1; // +t is toward the defender's side when 1
  const sArrow = SEAT_S[fid] < 0.5 ? (portrait ? 0.8 : 0.86) : portrait ? 0.2 : 0.14;
  const k = Math.max(0.9, Math.min(1.25, unit * 0.9)); // tokens and seats: readable size
  const fsz = Math.max(15, 12.5 * unit); // label size: at least 12.5 CSS px
  const total = power ? Math.max(1, power.EMPIRE + power.ALLIANCE) : 0;
  const shareOf = (x: Faction) => (power ? (power[x] ?? 0) / total : null);
  // Province polygons with wavy borders.
  const provinces = useMemo(
    () =>
      NODES.map((_, i) => {
        const S = 20;
        const left: [number, number][] = Array.from({ length: S + 1 }, (_, j) => {
          const s = j / S;
          return P(i === 0 ? -0.02 : borderT(i - 1, s), s === 0 ? -0.02 : s === 1 ? 1.02 : s);
        });
        const right: [number, number][] = Array.from({ length: S + 1 }, (_, j) => {
          const s = 1 - j / S;
          return P(i === N - 1 ? 1.02 : borderT(i, s), s === 0 ? -0.02 : s === 1 ? 1.02 : s);
        });
        return pathOf([...left, ...right]);
      }),
    [P],
  );
  const borderPath = (i: number) => pathOf(Array.from({ length: 21 }, (_, j) => P(borderT(i, j / 20), j / 20)), false);
  // Front line: a toothed line across the whole map.
  const frontPts: [number, number][] = Array.from({ length: 41 }, (_, j) => P(tLine + 0.006 * Math.sin(j * 1.3), j / 40));
  const teeth = Array.from({ length: 13 }, (_, j) => {
    const s = (j + 0.5) / 13;
    const t = tLine + 0.006 * Math.sin(s * 40 * 1.3);
    const a = P(t, s - 0.018);
    const b = P(t, s + 0.018);
    const c = P(t + toward * 0.022, s);
    return pathOf([a, c, b]);
  });
  // Attack arrow in the column of the attacked seat: it points at the node under attack.
  const sA = SEAT_S[fid];
  const tTail = tLine - toward * (portrait ? 0.1 : 0.08);
  const arrow = (() => {
    const w0 = portrait ? 0.03 : 0.045;
    const head = portrait ? 0.05 : 0.075;
    const tHeadBase = tLine - toward * 0.045;
    const pts: [number, number][] = [
      P(tTail, sA - w0 * 0.6),
      P(tHeadBase, sA - w0),
      P(tHeadBase, sA - head),
      P(tLine, sA),
      P(tHeadBase, sA + head),
      P(tHeadBase, sA + w0),
      P(tTail, sA + w0 * 0.6),
    ];
    return pathOf(pts);
  })();
  // The two armies face each other right across the front line, beside the seat.
  const gap = portrait ? (34 * k + 10) / A : (68 * k + 10) / A;
  const tAtt = Math.max(0.06, Math.min(0.94, tLine - toward * gap));
  const tDef = Math.max(0.06, Math.min(0.94, tLine + toward * gap));
  const clampY = (xy: [number, number]): [number, number] => (portrait ? xy : [xy[0], Math.max(36 * k, Math.min(H - 36 * k, xy[1]))]);
  const [attX, attY] = clampY(P(tAtt, sArrow));
  const [defX, defY] = clampY(P(tDef, sArrow));
  // Army counters must not cover a seat's name: such a name goes above its medallion.
  const hitsToken = (x0: number, x1: number, y0: number, y1: number) =>
    [
      [attX, attY],
      [defX, defY],
    ].some(([tx, ty]) => x1 > tx - 68 * k && x0 < tx + 68 * k && y1 > ty - 32 * k && y0 < ty + 34 * k) ||
    (fighting && (() => {
      // ...nor by the attack arrow.
      const [ax0, ay0] = P(tTail, sA - 0.08);
      const [ax1, ay1] = P(tLine, sA + 0.08);
      return x1 > Math.min(ax0, ax1) && x0 < Math.max(ax0, ax1) && y1 > Math.min(ay0, ay1) && y0 < Math.max(ay0, ay1);
    })());
  const [clX, clY] = P(tLine, sA);
  // Supply lines from each capital to the front.
  const supply = (['EMPIRE', 'ALLIANCE'] as Faction[]).map((x) => {
    const cap = CAPITAL[x];
    const ids = cap < fid ? NODES.slice(cap, fid + 1).map((n) => n.id) : NODES.slice(fid, cap + 1).map((n) => n.id).reverse();
    return { x, d: pathOf(ids.map((id) => P(seatT(id), SEAT_S[id])), false) };
  });
  // Territory counts and income for the HUD.
  const held = (x: Faction) => game.nodeOwner.filter((o) => o === x).length;
  const income = (x: Faction) => NODES.reduce((a, n) => a + (game.nodeOwner[n.id] === x ? n.income : 0), 0);
  const pctE = 50 + ((attacker === 'EMPIRE' ? 1 : -1) * op.progress) / 2;
  const hs = band / (narrow ? 96 : 74); // HUD scale
  // Narrow upright map: title, full-width bar, then stats in rows below.
  const R = narrow
    ? { title: 20, bar: 29, sub: 66, name: 56, inc: 72, pow: 88, bw: 0.92 }
    : { title: 22, bar: 31, sub: 62, name: 24, inc: 44, pow: 62, bw: 0.56 };
  return (
    <div ref={box} className={portrait ? 'h-full w-full' : 'w-full'}>
      <svg
        viewBox={`0 ${-band} ${W} ${H + band}`}
        className={portrait ? 'block h-full w-full' : 'block h-auto w-full'}
        style={portrait ? undefined : { aspectRatio: `${W} / ${H + band}` }}
        role="img"
        aria-label={L('Válečná mapa', 'War map')}
      >
        <defs>
          <radialGradient id="wm-paper" cx="50%" cy="45%" r="75%">
            <stop offset="0%" stopColor="#f5ead0" />
            <stop offset="70%" stopColor={PAPER} />
            <stop offset="100%" stopColor="#c9b07c" />
          </radialGradient>
          <radialGradient id="wm-burn" cx="50%" cy="50%" r="72%">
            <stop offset="78%" stopColor="#5a3c16" stopOpacity="0" />
            <stop offset="100%" stopColor="#5a3c16" stopOpacity="0.45" />
          </radialGradient>
          <clipPath id="wm-clip">
            <rect width={W} height={H} />
          </clipPath>
          <pattern id="wm-hE" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0v9" stroke={TINT.EMPIRE} strokeWidth="1.3" opacity="0.35" />
          </pattern>
          <pattern id="wm-hA" width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="4.5" cy="4.5" r="1.1" fill={TINT.ALLIANCE} opacity="0.4" />
          </pattern>
        </defs>
        {/* HUD band: the operation at a glance */}
        <g fontFamily={FONT}>
          <rect y={-band} width={W} height={band} fill="#24180d" />
          <rect y={-3 * hs} width={W} height={3 * hs} fill="#8a6a3a" />
          <text x={W / 2} y={-band + R.title * hs} textAnchor="middle" fontSize={Math.min(17 * hs, (W * 0.95) / Math.max(1, (hud?.title.length ?? 1) * 0.56))} fontWeight="700" fill="#f2c96b">
            {hud?.title}
          </text>
          {(() => {
            const bw = W * R.bw;
            const bx = (W - bw) / 2;
            const by = -band + R.bar * hs;
            const bh = 12 * hs;
            return (
              <g>
                <rect x={bx} y={by} width={bw} height={bh} rx={bh / 2} fill={TINT.ALLIANCE} />
                <rect x={bx} y={by} width={(bw * Math.max(0, Math.min(100, pctE))) / 100} height={bh} rx={bh / 2} fill={TINT.EMPIRE} />
                {[50 - BATTLE.winThreshold / 2, 50 + BATTLE.winThreshold / 2].map((p) => (
                  <rect key={p} x={bx + (bw * p) / 100 - 1} y={by} width="2.5" height={bh} fill="#f2c96b" />
                ))}
                <rect x={bx + (bw * pctE) / 100 - 2} y={by - 4 * hs} width="4" height={bh + 8 * hs} rx="2" fill="#fff8e6" />
              </g>
            );
          })()}
          {hud?.sub && (
            <text x={W / 2} y={-band + R.sub * hs} textAnchor="middle" fontSize={(narrow ? 11 : 12) * hs} fill="#cdb48a">
              {hud.sub}
            </text>
          )}
          {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((x) => {
            const left = x === 'EMPIRE';
            const tx = left ? 12 : W - 12;
            const anchor = left ? 'start' : 'end';
            return (
              <g key={x}>
                <text x={tx} y={-band + R.name * hs} textAnchor={anchor} fontSize={(narrow ? 13 : 15) * hs} fontWeight="700" fill={x === 'EMPIRE' ? '#ff8a76' : '#5fe0a8'}>
                  {FACTION_INFO[x].short} {held(x)}/7
                </text>
                <text x={tx} y={-band + R.inc * hs} textAnchor={anchor} fontSize={(narrow ? 11 : 12) * hs} fill="#cdb48a" fontFamily={MONO}>
                  +{income(x)}
                  {L(' zl./den', ' g/day')}
                </text>
                {power && (
                  <text x={tx} y={-band + R.pow * hs} textAnchor={anchor} fontSize={(narrow ? 11 : 12) * hs} fill="#cdb48a" fontFamily={MONO}>
                    {L('síla', 'power')} {Math.round((shareOf(x) ?? 0) * 100)}%
                  </text>
                )}
              </g>
            );
          })}
        </g>
        {/* paper */}
        <g clipPath="url(#wm-clip)">
        <rect width={W} height={H} fill="url(#wm-paper)" />
        {/* provinces washed in their holder's colour */}
        {provinces.map((d, i) => {
          const o = game.nodeOwner[i];
          if (!o) return <path key={i} d={d} fill="#8d8a80" opacity="0.18" />;
          return (
            <g key={i}>
              <path d={d} fill={TINT[o]} opacity={i === fid ? 0.3 : 0.22} />
              <path d={d} fill={o === 'EMPIRE' ? 'url(#wm-hE)' : 'url(#wm-hA)'} />
            </g>
          );
        })}
        <Landscape f={f} />
        {/* province borders: thick where the holder changes */}
        {NODES.slice(0, -1).map((_, i) => {
          const differ = game.nodeOwner[i] !== game.nodeOwner[i + 1];
          return <path key={i} d={borderPath(i)} fill="none" stroke={INK} strokeWidth={differ ? 3.2 : 1.4} strokeDasharray={differ ? undefined : '6 5'} opacity={differ ? 0.85 : 0.55} />;
        })}
        </g>
        {/* supply lines */}
        {supply.map(({ x, d }) => (
          <path key={x} d={d} fill="none" stroke={TINT[x]} strokeWidth="3.5" strokeDasharray="2 9" strokeLinecap="round" className="animate-[dash_1.6s_linear_infinite]" opacity="0.9" />
        ))}
        {/* the front */}
        <g className="pointer-events-none" opacity={fighting ? 1 : 0.55}>
          <path d={pathOf(frontPts, false)} fill="none" stroke="#a3241a" strokeWidth="4" strokeDasharray={fighting ? undefined : '10 8'} />
          {teeth.map((d, i) => (
            <path key={i} d={d} fill="#a3241a" />
          ))}
          {fighting && <path d={arrow} fill={TINT[attacker]} fillOpacity="0.85" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />}
          {/* capture / repel marks on the edge */}
          {fromId !== fid &&
            [-BATTLE.winThreshold, BATTLE.winThreshold].map((th) => {
              const t = tb + (seatT(fid) - tb) * (th / 100);
              const [x, y] = P(t, 0.985);
              return portrait ? <path key={th} d={`M${x - 14} ${y}h14`} stroke="#b07a1c" strokeWidth="4" /> : <path key={th} d={`M${x} ${y - 14}v14`} stroke="#b07a1c" strokeWidth="4" />;
            })}
        </g>
        {/* province seats */}
        {NODES.map((n) => {
          const o = game.nodeOwner[n.id];
          const [x, y] = P(seatT(n.id), SEAT_S[n.id]);
          const ring = o ? TINT[o] : '#8d8a80';
          const isFront = n.id === fid;
          const cap = n.id === CAPITAL.EMPIRE || n.id === CAPITAL.ALLIANCE;
          const r = 27;
          const name = fsz * n.name.length * 0.55 > (portrait ? C * 0.42 : A / N) * 1.25 ? SHORT[n.id] ?? n.name : n.name;
          const lw = fsz * 0.56 * (name.length + String(n.income).length + 2);
          const lx = Math.min(Math.max(x, lw / 2 + 8), W - lw / 2 - 8) - x;
          const below = r * k + fsz * 1.05;
          const up = hitsToken(x + lx - lw / 2, x + lx + lw / 2, y + below - fsz, y + below + 4);
          const ly = up ? -r * k - (cap ? 22 * k : 8) : below;
          return (
            <g key={n.id} transform={`translate(${x} ${y})`} onClick={() => onSelect(n.id)} className="cursor-pointer">
              <title>{n.name}</title>
              <g transform={`scale(${k})`}>
                {isFront && <circle r={r + 12} fill="none" stroke="#a3241a" strokeWidth="3" strokeDasharray="5 5" className={fighting ? 'animate-[dash_1.2s_linear_infinite]' : ''} />}
                {selected === n.id && <circle r={r + 7} fill="none" stroke="#b07a1c" strokeWidth="3" />}
                <circle r={r} fill="#000" opacity="0.22" transform="translate(2 3)" />
                <circle r={r} fill={PAPER} stroke={ring} strokeWidth="6" />
                <circle r={r - 6} fill="none" stroke={INK} strokeWidth="1" opacity="0.6" />
                <Emblem terrain={n.terrain} />
                {cap && (
                  <g transform={`translate(0 ${-r - 6})`}>
                    <path d="M-13 4l-2-13 8 7 7-11 7 11 8-7-2 13z" fill="#f2c14e" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
                  </g>
                )}
                {isFront && fighting && (
                  <g transform={`translate(${r * 0.8} ${-r * 0.8})`}>
                    <circle r="11" fill="#a3241a" stroke={INK} strokeWidth="1.5" />
                    <text y="5" textAnchor="middle" fontSize="14" fontFamily={FONT}>
                      ⚔
                    </text>
                  </g>
                )}
              </g>
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                fontSize={fsz}
                fontWeight={isFront ? 800 : 700}
                fill={isFront ? '#7d1a12' : INK}
                fontFamily={FONT}
                stroke={PAPER}
                strokeWidth={fsz * 0.28}
                paintOrder="stroke"
                strokeLinejoin="round"
              >
                {name}
                <tspan fontSize={fsz * 0.8} fill="#7a5a14" fontFamily={MONO}>
                  {' '}+{n.income}
                </tspan>
              </text>
            </g>
          );
        })}
        {/* armies */}
        <Token game={game} f={defender} x={defX} y={defY} share={shareOf(defender)} attack={false} k={k} chipUp={portrait && tDef < tLine} />
        <Token game={game} f={attacker} x={attX} y={attY} share={shareOf(attacker)} attack={fighting} k={k} chipUp={portrait && tAtt < tLine} />
        {fighting && (
          <g transform={`translate(${clX} ${clY}) scale(${k})`} className="pointer-events-none">
            <g className="animate-[clash_0.9s_ease-in-out_infinite]">
              <circle r="17" fill="#fff8e6" stroke="#a3241a" strokeWidth="3" />
              <text y="7" textAnchor="middle" fontSize="20" fontFamily={FONT}>
                💥
              </text>
            </g>
          </g>
        )}
        <Weather weather={game.weather} w={W} h={H} />
        <rect width={W} height={H} fill="url(#wm-burn)" className="pointer-events-none" />
        <rect x="3" y="3" width={W - 6} height={H - 6} fill="none" stroke={INK} strokeWidth="3" opacity="0.7" className="pointer-events-none" />
        <rect x="9" y="9" width={W - 18} height={H - 18} fill="none" stroke={INK} strokeWidth="1" opacity="0.5" className="pointer-events-none" />
        {/* compass rose */}
        <g transform={`translate(${W - 46} ${portrait ? 50 : H - 50})`} className="pointer-events-none" opacity="0.8">
          <circle r="22" fill="none" stroke={INK} strokeWidth="1.2" />
          <path d="M0 -24l5 19 -5 -3 -5 3z" fill="#a3241a" stroke={INK} strokeWidth="1" />
          <path d="M0 24l5 -19 -5 3 -5 -3z" fill={PAPER_D} stroke={INK} strokeWidth="1" />
          <path d="M-24 0l19 4 -2 -4 2 -4zM24 0l-19 4 2 -4 -2 -4z" fill={PAPER_D} stroke={INK} strokeWidth="1" />
          <text y="-28" textAnchor="middle" fontSize="12" fontWeight="700" fill={INK} fontFamily={FONT}>
            {isEn ? 'N' : 'S'}
          </text>
        </g>
      </svg>
    </div>
  );
}
