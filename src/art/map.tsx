import { memo, useEffect, useRef, useState } from 'react';
// Illustrated campaign map: territory tint, hand-drawn terrain, node buildings
// with owner banners, the marching army and a live weather layer.
import { BATTLE, CAPITAL, FACTION_INFO, NODES } from '../engine/campaign';
import type { Faction, GameState, ItemId, NodeDef, Terrain } from '../engine/types';
import { ItemIcon } from './icons';
import { L, isEn } from '../i18n';

export const OWN = (o: Faction | null) => (o === 'EMPIRE' ? '#dc4a3b' : o === 'ALLIANCE' ? '#2ea67d' : '#9ba4b8');
const W = 1000;
/** One-word names used when the map is drawn small (phones). */
export const SHORT = isEn ? ['Citadel', 'Mines', 'Fortress', 'Bridge', 'Marsh', 'Basins', 'Harbour'] : ['Citadela', 'Doly', 'Pevnost', 'Most', 'Bažiny', 'Pánve', 'Přístav'];
/** Smallest on-screen label size in CSS px. */
const MIN_LABEL_PX = 11;
const H = 360;
/** Map geometry: size and a projection from campaign coordinates. */
export interface Geo {
  portrait: boolean;
  k: number;
  w: number;
  h: number;
  p: (x: number, y: number) => [number, number];
}
const LAND_GEO: Geo = { portrait: false, k: 1, w: W, h: H, p: (x, y) => [x, y] };

export function Mountain({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-34 0L-8 -44 6 -24 14 -34 38 0z" fill="#2b303a" />
      <path d="M-8 -44L6 -24 -2 -22 -8 -30 -14 -22z" fill="#c9cfd8" opacity="0.8" />
      <path d="M14 -34l8 12-6 0z" fill="#c9cfd8" opacity="0.6" />
      <path d="M-8 -44L-34 0h10z" fill="#232730" />
    </g>
  );
}

export function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 -22L-9 -4h18z" fill="#1f3a2e" />
      <path d="M0 -30L-7 -14h14z" fill="#24443a" />
      <rect x="-1.5" y="-4" width="3" height="5" fill="#3b2a1e" />
    </g>
  );
}

export function Forest({ x, y, n = 6, seed = 1 }: { x: number; y: number; n?: number; seed?: number }) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const dx = ((i * 37 + seed * 13) % 60) - 30;
        const dy = ((i * 23 + seed * 7) % 26) - 13;
        return <Tree key={i} x={x + dx} y={y + dy} s={0.8 + ((i * 7) % 5) / 10} />;
      })}
    </g>
  );
}

export function Reeds({ x, y }: { x: number; y: number }) {
  return (
    <g stroke="#3e6b55" strokeWidth="1.5" strokeLinecap="round">
      {Array.from({ length: 14 }, (_, i) => {
        const px = x + (i % 7) * 14 - 45;
        const py = y + Math.floor(i / 7) * 18;
        return (
          <g key={i}>
            <path d={`M${px} ${py}v-10M${px + 3} ${py}l2-8M${px - 3} ${py}l-2-7`} />
            <path d={`M${px - 6} ${py + 2}h14`} stroke="#2a4c5c" strokeWidth="2" />
          </g>
        );
      })}
    </g>
  );
}

/** Building glyph for a node; ~56px tall, origin at the ground centre. */
export function Building({ terrain, color }: { terrain: Terrain; color: string }) {
  const stone = '#4a505c';
  const dark = '#2a2f3a';
  switch (terrain) {
    case 'CITADEL':
      return (
        <g>
          <path d="M-30 0v-30h8v6h6v-6h8v6h6v-6h8v6h6v-6h8V0z" fill={stone} stroke={dark} />
          <path d="M-10 0v-52h20V0z" fill="#585f6c" stroke={dark} />
          <path d="M-12 -52h24l-12-14z" fill={color} />
          <path d="M-4 0v-10a4 4 0 018 0V0z" fill="#14161b" />
          <rect x="-3" y="-42" width="6" height="8" rx="3" fill="#ffcc4d" opacity="0.8" />
        </g>
      );
    case 'MINES':
      return (
        <g>
          <path d="M-34 0l20-34 14 14 10-12 24 32z" fill="#3a404c" stroke={dark} />
          <path d="M-10 0v-14h20V0z" fill="#14161b" stroke="#6b4a2e" strokeWidth="3" />
          <path d="M-14 -14h28" stroke="#6b4a2e" strokeWidth="4" />
          <path d="M16 0l8-8 4 4" stroke="#8a8f99" strokeWidth="2" fill="none" />
        </g>
      );
    case 'FORTRESS':
      return (
        <g>
          <path d="M-34 0v-22h6v-5h6v5h6v-5h6v5h6v-5h6v5h6v-5h6v5h6v-5h6v5h6V0z" fill={stone} stroke={dark} />
          <path d="M-38 0v-36h12V0zM26 0v-36h12V0z" fill="#585f6c" stroke={dark} />
          <path d="M-40 -36h16l-8-10zM24 -36h16l-8-10z" fill={color} />
          <path d="M-6 0v-12a6 6 0 0112 0V0z" fill="#14161b" />
        </g>
      );
    case 'BRIDGE':
      return (
        <g>
          <path d="M-46 -8h92v-6h-92z" fill="#5a606c" stroke={dark} />
          <path d="M-46 -8v8h8a8 8 0 0116 0h12a8 8 0 0116 0h12a8 8 0 0116 0h12v-8z" fill={stone} stroke={dark} />
          <path d="M-30 -14v-8M0 -14v-8M30 -14v-8" stroke={dark} strokeWidth="3" />
          {/* Iron Ford — your town on the bridge */}
          <g transform="translate(-8 -14)">
            <path d="M-14 0v-14l7-7 7 7V0z" fill="#6b4a2e" />
            <path d="M0 0v-18l8-8 8 8V0z" fill="#7a5a3e" />
            <rect x="5" y="-12" width="4" height="5" fill="#ffcc4d" />
            <path d="M18 0v-10h6v10" fill="#5a3a22" />
            <path d="M20 -10v-8" stroke="#3a404c" strokeWidth="3" />
            <circle cx="21" cy="-22" r="3" fill="#6b6f78" opacity="0.6" className="animate-[smoke_3s_ease-out_infinite]" />
          </g>
        </g>
      );
    case 'SWAMP':
      return (
        <g>
          <ellipse cx="0" cy="0" rx="34" ry="7" fill="#1e3a3e" />
          <path d="M-14 -4v-18h28v18" fill="#4a3a2a" stroke={dark} />
          <path d="M-18 -22l18-12 18 12z" fill="#5a6b4a" stroke={dark} />
          <path d="M-14 -4h28" stroke="#6b4a2e" strokeWidth="3" />
          <path d="M-20 -4v6M20 -4v6" stroke="#6b4a2e" strokeWidth="3" />
          <rect x="-4" y="-16" width="6" height="6" fill="#9fd6bf" opacity="0.7" />
        </g>
      );
    case 'COALFIELDS':
      return (
        <g>
          <path d="M-36 0q10-22 22-22t20 22z" fill="#1d2026" stroke="#3a404c" />
          <path d="M2 0q10-16 18-16t16 16z" fill="#262a31" stroke="#3a404c" />
          <path d="M14 -16v-24h8v24" fill="#5a606c" stroke={dark} />
          <circle cx="18" cy="-46" r="5" fill="#555" opacity="0.5" className="animate-[smoke_3.6s_ease-out_infinite]" />
          <circle cx="-14" cy="-8" r="2" fill="#e0782f" opacity="0.8" />
        </g>
      );
    case 'PORT':
      return (
        <g>
          <path d="M-36 0v-24h20v24zM-12 0v-32h18v32z" fill={stone} stroke={dark} />
          <path d="M-12 -32h18l-9-10z" fill={color} />
          <path d="M14 0h30l-5 8H18z" fill="#6b4a2e" />
          <path d="M28 0v-34" stroke="#8a6a4a" strokeWidth="2" />
          <path d="M28 -34l14 14H28z" fill="#e8e2d4" opacity="0.9" />
          <rect x="-30" y="-18" width="6" height="6" fill="#ffcc4d" opacity="0.7" />
        </g>
      );
  }
}

export function Banner({ color, front }: { color: string; front: boolean }) {
  return (
    <g className={front ? 'animate-[flag_1.4s_ease-in-out_infinite]' : undefined} style={{ transformOrigin: '0px 0px' }}>
      <path d="M0 0v-26" stroke="#c9c0aa" strokeWidth="1.6" />
      <path d="M0 -26h18l-5 5 5 5H0z" fill={color} />
    </g>
  );
}

export function WeatherLayer({ weather, w: W, h: H }: { weather: GameState['weather']; w: number; h: number }) {
  if (weather === 'RAIN' || weather === 'STORM')
    return (
      <g className="pointer-events-none" opacity={weather === 'STORM' ? 0.55 : 0.35}>
        <g className="animate-[rain_0.7s_linear_infinite]">
          {Array.from({ length: 70 }, (_, i) => {
            const x = (i * 149) % W;
            const y = ((i * 83) % (H + 60)) - 60;
            return <path key={i} d={`M${x} ${y}l-8 22`} stroke="#8fb8d6" strokeWidth="1.3" />;
          })}
        </g>
        {weather === 'STORM' && <rect width={W} height={H} fill="#e8f0ff" className="animate-[lightning_6s_linear_infinite]" opacity="0" />}
      </g>
    );
  if (weather === 'FOG')
    return (
      <g className="pointer-events-none">
        {[60, 150, 240, 310].map((y, i) => (
          <ellipse key={y} cx={300 + i * 140} cy={y} rx="420" ry="34" fill="#a7adb8" opacity="0.12" className="animate-[drift_14s_ease-in-out_infinite_alternate]" />
        ))}
      </g>
    );
  if (weather === 'FROST')
    return (
      <g className="pointer-events-none">
        <rect width={W} height={H} fill="#bfe3ff" opacity="0.05" />
        <g className="animate-[snow_6s_linear_infinite]">
          {Array.from({ length: 50 }, (_, i) => (
            <circle key={i} cx={(i * 97) % W} cy={((i * 61) % (H + 40)) - 40} r={1 + (i % 3) * 0.6} fill="#e8f4ff" opacity="0.7" />
          ))}
        </g>
      </g>
    );
  return null;
}

/** Static landscape: never depends on game state, so it renders once per orientation. */
const Scenery = memo(function Scenery({ geo }: { geo: Geo }) {
  const P = geo.p;
  const at = (x: number, y: number) => {
    const [px, py] = P(x, y);
    return { x: px, y: py };
  };
  const [sx, sy] = P(660, 170);
  const [rx, ry] = P(534, 318);
  return (
    <>
      <g>
        {/* sea on the east */}
        <path d={`M${W} 0V${H}H${W - 40}c20-60-30-120 0-180s-10-120 10-180z`} fill="#16323f" />
        <g stroke="#2f5a6e" strokeWidth="1.5" fill="none" opacity="0.8">
          <path d={`M${W - 30} 60q6-4 12 0`} />
          <path d={`M${W - 22} 200q6-4 12 0`} />
          <path d={`M${W - 28} 300q6-4 12 0`} />
        </g>
        {/* the Red River, with shimmer */}
        <path d="M470 0 C520 80 440 150 520 220 S 470 300 540 360" fill="none" stroke="#1d4459" strokeWidth="22" strokeLinecap="round" />
        <path d="M470 0 C520 80 440 150 520 220 S 470 300 540 360" fill="none" stroke="#5e95b3" strokeWidth="2" strokeDasharray="4 18" className="animate-[dash_3s_linear_infinite]" opacity="0.6" />
      </g>
      {/* northern mountains and the mine range */}
      <Mountain {...at(150, 70)} s={1.1} />
      <Mountain {...at(230, 60)} s={0.8} />
      <Mountain {...at(150, 310)} s={1.2} />
      <Mountain {...at(270, 330)} s={0.9} />
      <Mountain {...at(290, 60)} s={0.6} />
      {/* forests */}
      <Forest {...at(420, 60)} n={7} seed={2} />
      <Forest {...at(280, 190)} n={6} seed={5} />
      <Forest {...at(570, 320)} n={6} seed={3} />
      <Forest {...at(860, 330)} n={5} seed={4} />
      <Forest {...at(60, 300)} n={5} seed={6} />
      {/* swamp */}
      <ellipse cx={sx} cy={sy} rx={90} ry={26} fill="#1b3236" opacity="0.8" />
      <Reeds x={sx} y={sy - 5} />
      <text x={rx} y={ry} fill="#4f7f97" fontSize="13" fontStyle="italic" fontFamily="'BoI Icons', Georgia, serif">
        {L('Rudá řeka', 'Red River')}
      </text>
      {/* roads */}
      {NODES.slice(1).map((n, i) => {
        const [x0, y0] = P(NODES[i].x, NODES[i].y);
        const [x1, y1] = P(n.x, n.y);
        return <path key={n.id} d={`M${x0} ${y0}L${x1} ${y1}`} stroke="#3a3326" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 10" />;
      })}
    </>
  );
});

/** What a side has on the field: soldiers scale with manpower, the plate shows
 *  tomorrow's strength, morale and the weapons in its arsenal. */
function armyInfo(game: GameState, f: Faction) {
  const lots = game.arsenal.filter((a) => a.owner === f && a.fqty > 0.05);
  const total = lots.reduce((a, l) => a + l.fqty, 0);
  const mine = lots.filter((l) => l.fromPlayer).reduce((a, l) => a + l.fqty, 0);
  const by = new Map<ItemId, number>();
  for (const l of lots) by.set(l.itemId, (by.get(l.itemId) ?? 0) + l.fqty);
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
  return { total, mine, top };
}

export function Soldier({ color, attack }: { color: string; attack: boolean }) {
  return (
    <g>
      <path d="M0 0v-17" stroke="#c9c0aa" strokeWidth="1.4" transform={attack ? 'rotate(14)' : undefined} />
      <path d="M0 -17l-2 -5 2 -2 2 2z" fill="#d8d0bb" transform={attack ? 'rotate(14)' : undefined} />
      <circle cx="0" cy="-10" r="3.2" fill="#e9dcc2" stroke="#0a0d13" strokeWidth="0.8" />
      <rect x="-4.5" y="-7" width="9" height="9" rx="2" fill={color} stroke="#0a0d13" strokeWidth="0.8" />
    </g>
  );
}

/** stack: where the plate and the weapons go. Default: plate above, weapons below the soldiers;
 *  'up' puts both above, 'down' both below (used by the upright map, where armies face a front line). */
export function Army({ game, f, x, y, power, share, attack, scale, flip, stack }: { game: GameState; f: Faction; x: number; y: number; power?: number; share: number; attack: boolean; scale: number; flip: boolean; stack?: 'up' | 'down' }) {
  const fsx = game.factions[f];
  const color = FACTION_INFO[f].color;
  const n = Math.max(2, Math.min(12, Math.round(fsx.troops / 9)));
  const perRow = n > 8 ? 6 : n > 4 ? 4 : n;
  const rows = Math.ceil(n / perRow);
  const info = armyInfo(game, f);
  const plateW = 116;
  const lowMorale = fsx.morale < 40;
  const hasChip = info.total > 0.5;
  const top = -rows * 9 - 34; // default plate centre
  const plateY = stack === 'down' ? (hasChip ? 44 : 22) : top;
  const chipY = stack === 'up' ? top - 38 : stack === 'down' ? 6 : 12;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} className="pointer-events-none">
      <ellipse cx="0" cy="4" rx={perRow * 7 + 10} ry="7" fill={color} opacity="0.22" />
      <g className={attack ? 'animate-[march_1s_ease-in-out_infinite_alternate]' : undefined} opacity={lowMorale ? 0.75 : 1}>
        {Array.from({ length: n }, (_, i) => {
          const r = Math.floor(i / perRow);
          const c = i % perRow;
          const inRow = Math.min(perRow, n - r * perRow);
          const sx = (c - (inRow - 1) / 2) * 13 + (r % 2 ? 4 : 0);
          const sy = -(rows - 1 - r) * 9;
          return (
            <g key={i} transform={`translate(${sx} ${sy})${flip ? ' scale(-1 1)' : ''}`}>
              <Soldier color={color} attack={attack} />
            </g>
          );
        })}
      </g>
      {/* plate */}
      <g transform={`translate(0 ${plateY})`}>
        <rect x={-plateW / 2} y="-14" width={plateW} height="27" rx="5" fill="#0a0d13" opacity="0.88" stroke={color} strokeWidth="1.5" />
        <text x={-plateW / 2 + 6} y="-1" fontSize="12" fontWeight="700" fill={color} fontFamily="'BoI Icons', Georgia, serif">
          {attack ? '⚔' : '🛡'} {FACTION_INFO[f].short}
        </text>
        <text x={plateW / 2 - 6} y="-1" fontSize="12" textAnchor="end" fill="#f2e8cf" fontFamily="'BoI Icons', ui-monospace, monospace" fontWeight="700">
          {power !== undefined ? `${Math.round(share * 100)} %` : `${Math.round(fsx.troops)}`}
        </text>
        {/* morale bar */}
        <rect x={-plateW / 2 + 6} y="4" width={plateW - 12} height="4" rx="2" fill="#1e2739" />
        <rect x={-plateW / 2 + 6} y="4" width={((plateW - 12) * Math.max(0, Math.min(100, fsx.morale))) / 100} height="4" rx="2" fill={lowMorale ? '#ff5f4f' : fsx.morale < 65 ? '#ffae3d' : '#3fd68f'} />
      </g>
      {/* weapons carried */}
      {hasChip && (
        <g transform={`translate(0 ${chipY})`}>
          <rect x={-(info.top.length * 9 + 22)} y="-1" width={info.top.length * 18 + 44} height="18" rx="9" fill="#0a0d13" opacity="0.8" />
          {info.top.map((id, i) => (
            <g key={id} transform={`translate(${-(info.top.length * 9 + 18) + i * 18} 0)`}>
              <ItemIcon id={id} size={17} />
            </g>
          ))}
          <text x={info.top.length * 9 + 18} y="12" textAnchor="end" fontSize="11" fill="#e8b04a" fontFamily="'BoI Icons', ui-monospace, monospace">
            {Math.round(info.total)}
          </text>
          {info.mine > 0.5 && <circle cx={info.top.length * 9 + 20} cy="1" r="3.5" fill="#ffcc4d" stroke="#0a0d13" />}
        </g>
      )}
    </g>
  );
}

export function Crown({ color }: { color: string }) {
  return (
    <g>
      <path d="M-11 0l-2-12 7 6 6-10 6 10 7-6-2 12z" fill="#ffcc4d" stroke="#0a0d13" strokeWidth="1.2" />
      <circle cx="0" cy="-4" r="2.4" fill={color} />
    </g>
  );
}

export function CampaignMap({ game, selected, onSelect, power, hud }: { game: GameState; selected: number; onSelect: (n: number) => void; power?: Record<Faction, number>; hud?: { title: string; sub?: string } }) {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWidth(el.getBoundingClientRect().width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const geo = LAND_GEO;
  const P = geo.p;
  const GW = geo.w;
  const GH = geo.h;
  const op = game.operation;
  const front = NODES[op.nodeId];
  const [fx, fy] = P(front.x, front.y);
  const fighting = op.regroupDays === 0;
  // Territory: each node owns a band between the midpoints to its neighbours (along the west→east axis).
  const bands = NODES.map((n, i) => {
    const x0 = i === 0 ? 0 : (NODES[i - 1].x + n.x) / 2;
    const x1 = i === NODES.length - 1 ? W : (NODES[i + 1].x + n.x) / 2;
    return { n, x0, x1 };
  });
  // The attacking army stands on the attacker's side of the front, the defender behind it.
  const dir = CAPITAL[op.attacker] < op.nodeId ? -1 : 1;
  const from: NodeDef = NODES[Math.max(0, Math.min(6, op.nodeId + dir))];
  const progress = (op.progress + 100) / 200; // 0..1, 1 = at the gates
  const t = 0.3 + progress * 0.4;
  const [ax, ay] = P(from.x + (front.x - from.x) * t, from.y + (front.y - from.y) * t);
  const defender: Faction = op.attacker === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
  const back = NODES[Math.max(0, Math.min(6, op.nodeId - dir))];
  const dx0 = back.id === op.nodeId ? -(from.x - front.x) : back.x - front.x;
  const dy0 = back.id === op.nodeId ? 0 : back.y - front.y;
  const [dX, dY] = P(front.x + dx0 * 0.42, front.y + dy0 * 0.42);
  // How many viewBox units one CSS pixel covers.
  const unit = GW / Math.max(1, width || GW);
  const minPx = MIN_LABEL_PX;
  const small = 15 / unit < minPx;
  const fs = small ? Math.min(34, minPx * unit) : 15;
  const ns = 1;
  const armyScale = small ? Math.min(2.1, Math.max(1, unit * 0.62)) : 1;
  const hudScale = small ? Math.min(1.7, Math.max(1, unit * 0.62)) : 1;
  const band = Math.round(50 * hudScale);
  const plateHalf = 60 * armyScale;
  const clampX = (x: number) => Math.max(plateHalf + 4, Math.min(GW - plateHalf - 4, x));
  const clampY = (y: number) => Math.max(110, Math.min(GH - 34, y));
  const armyPos = (x: number, y: number): [number, number] => [clampX(x), clampY(y + 26)];
  const [attX, attY] = armyPos(ax, ay);
  const [defX, defY] = armyPos(dX, dY);
  const totalPower = power ? Math.max(1, power.EMPIRE + power.ALLIANCE) : 1;
  return (
    <svg
      ref={ref}
      viewBox={`0 ${-band} ${GW} ${GH + band}`}
      className="block h-auto max-h-[78vh] w-full"
      style={{ aspectRatio: `${GW} / ${GH + band}` }}
      role="img"
      aria-label={L('Taktická mapa', 'Tactical map')}
    >
      <defs>
        <linearGradient id="land" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a1e24" />
          <stop offset="1" stopColor="#13161b" />
        </linearGradient>
        <radialGradient id="battleGlow">
          <stop offset="0%" stopColor="#e0782f" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#e0782f" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="vignette" cx="50%" cy="50%" r="75%">
          <stop offset="60%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
        <pattern id="hatchE" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0v10" stroke="#dc4a3b" strokeWidth="1.2" opacity="0.25" />
        </pattern>
        <pattern id="hatchA" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <path d="M0 0v10" stroke="#2ea67d" strokeWidth="1.2" opacity="0.25" />
        </pattern>
      </defs>
      <rect y={-band} width={GW} height={band} fill="#0a0d13" />
      <rect width={GW} height={GH} fill="url(#land)" />
      {/* territory */}
      {bands.map(({ n, x0, x1 }) => {
        const o = game.nodeOwner[n.id];
        if (!o) return null;
        const r = { x: x0, y: 0, width: x1 - x0, height: GH };
        return (
          <g key={n.id}>
            <rect {...r} fill={OWN(o)} opacity="0.16" />
            <rect {...r} fill={o === 'EMPIRE' ? 'url(#hatchE)' : 'url(#hatchA)'} />
          </g>
        );
      })}
      <Scenery geo={geo} />
      {/* supply lines */}
      {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => {
        const cap = CAPITAL[f];
        const ids = cap < op.nodeId ? NODES.slice(cap, op.nodeId + 1) : NODES.slice(op.nodeId, cap + 1).reverse();
        const d = ids.map((n, i) => `${i ? 'L' : 'M'}${P(n.x, n.y).join(',')}`).join(' ');
        return <path key={f} d={d} fill="none" stroke={FACTION_INFO[f].color} strokeWidth="2.5" strokeDasharray="6 10" className="animate-[dash_1.6s_linear_infinite]" opacity="0.8" />;
      })}
      {/* battle */}
      <circle cx={fx} cy={fy - 10} r="80" fill="url(#battleGlow)" className={fighting ? 'animate-pulse' : ''} opacity={fighting ? 1 : 0.4} />
      {/* nodes */}
      {NODES.map((n) => {
        const owner = game.nodeOwner[n.id];
        const isFront = n.id === op.nodeId;
        const [nx, ny] = P(n.x, n.y);
        const below = n.y > 200;
        return (
          <g key={n.id} onClick={() => onSelect(n.id)} className="cursor-pointer" transform={`translate(${nx} ${ny + 18})`}>
            <g transform={`scale(${ns})`}>
              <ellipse cx="0" cy="2" rx="48" ry="10" fill="#000" opacity="0.35" />
              {selected === n.id && <ellipse cx="0" cy="2" rx="56" ry="14" fill="none" stroke="#e8b04a" strokeWidth="2" strokeDasharray="4 5" className="animate-[dash_2s_linear_infinite]" />}
              <Building terrain={n.terrain} color={OWN(owner)} />
              <g transform="translate(30 -40)">
                <Banner color={OWN(owner)} front={isFront} />
              </g>
              {(n.id === CAPITAL.EMPIRE || n.id === CAPITAL.ALLIANCE) && (
                <g transform="translate(-2 -52) scale(1.2)">
                  <Crown color={FACTION_INFO[n.id === CAPITAL.EMPIRE ? 'EMPIRE' : 'ALLIANCE'].color} />
                </g>
              )}
            </g>
            <g transform={`translate(0 ${below ? 30 * ns + (fs - 15) * 0.6 : -78 - (fs - 15) * 0.9})`}>
              {(() => {
                const label = small ? SHORT[n.id] ?? n.name : n.name;
                const half = label.length * fs * 0.3 + fs * 0.9;
                // Keep the label inside the map on both edges.
                const dx = Math.max(6 + half - nx, Math.min(0, GW - 6 - half - nx));
                return (
                  <g transform={`translate(${dx} 0)`}>
                    <rect x={-half} y={-fs * 0.95} width={half * 2} height={fs * 1.35} rx={fs * 0.3} fill="#0a0d13" opacity="0.8" stroke={isFront ? '#e8b04a' : OWN(owner)} strokeOpacity={isFront ? 1 : 0.6} strokeWidth={small ? 2 : 1} />
                    <circle cx={-half + fs * 0.55} cy={-fs * 0.3} r={fs * 0.25} fill={OWN(owner)} />
                    <text x={fs * 0.3} textAnchor="middle" fontSize={fs} fill={isFront ? '#e8b04a' : '#e9dfc7'} fontWeight={isFront ? 700 : 400} fontFamily="'BoI Icons', Georgia, serif">
                      {label}
                    </text>
                  </g>
                );
              })()}
            </g>
          </g>
        );
      })}
      {/* armies: the defender holds behind the front, the attacker marches on it */}
      {fighting && <path d={`M${ax} ${ay}L${fx + (ax - fx) * 0.25} ${fy + (ay - fy) * 0.25}`} stroke={FACTION_INFO[op.attacker].color} strokeWidth="6" strokeLinecap="round" strokeDasharray="2 9" opacity="0.9" className="pointer-events-none animate-[dash_1s_linear_infinite]" />}
      <Army game={game} f={defender} x={defX} y={defY} power={power?.[defender]} share={(power?.[defender] ?? 0) / totalPower} attack={false} scale={armyScale} flip={dir > 0} />
      <Army game={game} f={op.attacker} x={attX} y={attY} power={power?.[op.attacker]} share={(power?.[op.attacker] ?? 0) / totalPower} attack={fighting} scale={armyScale} flip={dir < 0} />
      {fighting && (
        <g transform={`translate(${fx - 4} ${fy - 64})`} className="pointer-events-none animate-[clash_0.9s_ease-in-out_infinite]">
          <path d="M-12 12L12 -12M12 12L-12 -12" stroke="#f5e3bd" strokeWidth="4" strokeLinecap="round" />
          <path d="M-14 6l8 8M6 14l8-8" stroke="#e8b04a" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      <WeatherLayer weather={game.weather} w={GW} h={GH} />
      <rect width={GW} height={GH} fill="url(#vignette)" className="pointer-events-none" />
      {/* HUD: who is winning the operation, at a glance */}
      <MapHud game={game} power={power} hud={hud} scale={hudScale} top={-band} geo={geo} />
      {/* compass */}
      <g transform={`translate(${GW - 34} 40)`} opacity="0.5">
        <circle r="16" fill="none" stroke="#e8b04a" />
        <path d="M0 -14l4 14-4-3-4 3z" fill="#e8b04a" />
        <text y="-20" textAnchor="middle" fontSize="10" fill="#e8b04a">
          S
        </text>
      </g>
    </svg>
  );
}

/** Top-of-map strip: territory count per side, the operation's tug-of-war and today's phase. */
export function MapHud({ game, power, hud, scale, top, geo, k: kk }: { game: GameState; power?: Record<Faction, number>; hud?: { title: string; sub?: string }; scale: number; top: number; geo: Geo; k?: number }) {
  const W = geo.w;
  const op = game.operation;
  const E = FACTION_INFO.EMPIRE.color;
  const A = FACTION_INFO.ALLIANCE.color;
  const dirE = op.attacker === 'EMPIRE' ? 1 : -1;
  const pct = 50 + (dirE * op.progress) / 2; // share of the bar held by the Empire
  const k = kk ?? (geo.portrait ? 1.9 : 1);
  const w = geo.portrait ? W - 40 : 270;
  const boxW = geo.portrait ? (W - 18) / 2 : 162;
  const boxY = geo.portrait ? top + 50 * k + 4 : top + 4;
  const e = game.nodeOwner.filter((o) => o === 'EMPIRE').length;
  const a = game.nodeOwner.filter((o) => o === 'ALLIANCE').length;
  const income = (f: Faction) => NODES.reduce((s, n) => s + (game.nodeOwner[n.id] === f ? n.income : 0), 0);
  const tp = power ? Math.max(1, power.EMPIRE + power.ALLIANCE) : 0;
  return (
    <g className="pointer-events-none" fontFamily="'BoI Icons', Georgia, serif">
      <g transform={`translate(${W / 2} ${top + 2}) scale(${scale}) translate(${-w / 2} 0)`}>
        <text x={w / 2} y={15 * k} textAnchor="middle" fontSize={13 * k} fontWeight="700" fill="#e8b04a">
          {hud?.title}
        </text>
        <rect x="0" y={22 * k} width={w} height={10 * k} rx={5 * k} fill={A} />
        <rect x="0" y={22 * k} width={(w * pct) / 100} height={10 * k} rx={5 * k} fill={E} />
        <rect x={(w * pct) / 100 - 1.5} y={22 * k - 3} width="3" height={10 * k + 6} fill="#f2e8cf" />
        {[50 - BATTLE.winThreshold / 2, 50 + BATTLE.winThreshold / 2].map((p) => (
          <rect key={p} x={(w * p) / 100} y={22 * k} width="1.5" height={10 * k} fill="#e8b04a" opacity="0.8" />
        ))}
        {hud?.sub && (
          <text x={w / 2} y={46 * k} textAnchor="middle" fontSize={10.5 * k} fill="#9ba4b8">
            {hud.sub}
          </text>
        )}
      </g>
      {/* territory and income, one corner per side */}
      {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => {
        const left = f === 'EMPIRE';
        const c = left ? E : A;
        return (
          <g key={f} transform={`translate(${left ? 6 : W - 6} ${boxY}) scale(${scale})`}>
            <rect x={left ? 0 : -boxW} y="0" width={boxW} height={40 * k + 2} rx="6" fill={c} fillOpacity="0.12" stroke={c} strokeOpacity="0.7" />
            <text x={left ? 8 : -boxW + 8} y={16 * k} fontSize={12 * k} fontWeight="700" fill={c}>
              {FACTION_INFO[f].short} · {left ? e : a}/7
            </text>
            <text x={left ? 8 : -boxW + 8} y={33 * k} fontSize={geo.portrait ? 9.5 * k : 10.5} fill="#c9c0aa" fontFamily="'BoI Icons', ui-monospace, monospace">
              +{income(f)}{L(' zl./den', ' g/day')}{tp ? ` · ${geo.portrait ? '' : L('síla ', 'power ')}${Math.round(((power?.[f] ?? 0) / tp) * 100)}%` : ''}
            </text>
          </g>
        );
      })}
    </g>
  );
}
