import { memo, useEffect, useRef, useState } from 'react';
// Upright campaign map for tablets and desktops: Impérium in the north (top),
// Aliance in the south (bottom), the Red River across the middle under the bridge.
// Drawn for this format, not a rotated copy of the landscape map.
import { BATTLE, CAPITAL, FACTION_INFO, NODES } from '../engine/campaign';
import type { Faction, GameState } from '../engine/types';
import { L } from '../i18n';
import { Army, Banner, Building, Crown, Forest, MapHud, Mountain, OWN, Reeds, SHORT, WeatherLayer, type Geo } from './map';

/** Land height in viewBox units; the width follows the box the map is given. */
const PH = 900;
/** HUD strip above the land. */
const BAND = 112;
/** Node positions: x as a share of the width, y in units. West→east of the war runs top→bottom. */
const SPOTS: [number, number][] = [
  [0.5, 86],
  [0.27, 212],
  [0.71, 334],
  [0.43, 462],
  [0.25, 596],
  [0.69, 716],
  [0.45, 838],
];
const RIVER_Y = 470;
const FONT = "'BoI Icons', Georgia, serif";

function riverPath(w: number) {
  const y = RIVER_Y;
  return `M-10 ${y - 30} C${w * 0.15} ${y - 60} ${w * 0.28} ${y + 10} ${w * 0.43} ${y - 4} S ${w * 0.72} ${y - 50} ${w * 0.85} ${y + 6} S ${w + 10} ${y + 40} ${w + 10} ${y + 20}`;
}

/** Static landscape for one width; rendered once per size. */
const Land = memo(function Land({ w }: { w: number }) {
  const X = (f: number) => f * w;
  return (
    <>
      {/* northern ridge */}
      {[
        [0.08, 70, 1.2],
        [0.2, 40, 0.8],
        [0.82, 60, 1.25],
        [0.94, 120, 0.9],
        [0.08, 190, 0.9],
        [0.5, 228, 0.7],
        [0.88, 250, 0.8],
      ].map(([f, y, sc], i) => (
        <Mountain key={i} x={X(f)} y={y} s={sc} />
      ))}
      {/* forests */}
      <Forest x={X(0.85)} y={190} n={7} seed={2} />
      <Forest x={X(0.12)} y={345} n={7} seed={5} />
      <Forest x={X(0.9)} y={420} n={5} seed={7} />
      <Forest x={X(0.88)} y={575} n={7} seed={3} />
      <Forest x={X(0.1)} y={720} n={6} seed={6} />
      <Forest x={X(0.88)} y={808} n={5} seed={4} />
      {/* fields along the road */}
      {[
        [0.55, 400, 0.12],
        [0.2, 520, 0.1],
        [0.5, 640, 0.14],
      ].map(([f, y, ww], i) => (
        <g key={i} opacity="0.5">
          <rect x={X(f)} y={y} width={ww * w} height="34" fill="#2a2a1c" transform={`rotate(-8 ${X(f)} ${y})`} />
          {[0, 1, 2, 3].map((k) => (
            <path key={k} d={`M${X(f) + 4} ${y + 6 + k * 8}h${ww * w - 8}`} stroke="#3c3a24" strokeWidth="2" transform={`rotate(-8 ${X(f)} ${y})`} />
          ))}
        </g>
      ))}
      {/* the marsh */}
      <ellipse cx={X(0.25)} cy={600} rx={Math.min(150, w * 0.22)} ry="58" fill="#1b3236" opacity="0.85" />
      <Reeds x={X(0.25) - 40} y={610} />
      <Reeds x={X(0.25) + 70} y={585} />
      {/* coal basins: spoil heaps and smoke */}
      {[
        [0.82, 735, 40],
        [0.58, 760, 30],
      ].map(([f, y, r], i) => (
        <g key={i}>
          <ellipse cx={X(f)} cy={y} rx={r} ry={r * 0.45} fill="#14161b" />
          <path d={`M${X(f) - r * 0.6} ${y}q${r * 0.6} ${-r * 0.7} ${r * 1.2} 0z`} fill="#22252c" />
        </g>
      ))}
      {/* the Red River */}
      <path d={riverPath(w)} fill="none" stroke="#1d4459" strokeWidth="30" strokeLinecap="round" />
      <path d={riverPath(w)} fill="none" stroke="#2b6a86" strokeWidth="14" strokeLinecap="round" opacity="0.6" />
      <path d={riverPath(w)} fill="none" stroke="#7fb6d3" strokeWidth="2" strokeDasharray="5 20" className="animate-[dash_3s_linear_infinite]" opacity="0.7" />
      <text x={X(0.7)} y={RIVER_Y + 46} fill="#5d93ae" fontSize="15" fontStyle="italic" fontFamily={FONT}>
        {L('Rudá řeka', 'Red River')}
      </text>
      {/* the sea in the south */}
      <path d={`M0 ${PH - 26} C${w * 0.2} ${PH - 46} ${w * 0.35} ${PH - 12} ${w * 0.55} ${PH - 30} S ${w * 0.85} ${PH - 50} ${w} ${PH - 34} V${PH} H0 Z`} fill="#16323f" />
      {[0.15, 0.4, 0.75].map((f, i) => (
        <path key={i} d={`M${X(f)} ${PH - 12}q7-5 14 0q7 5 14 0`} stroke="#2f5a6e" strokeWidth="1.8" fill="none" />
      ))}
      {/* roads between neighbouring nodes */}
      {SPOTS.slice(1).map(([f, y], i) => {
        const [f0, y0] = SPOTS[i];
        const mx = (X(f0) + X(f)) / 2 + (i % 2 ? 30 : -30);
        return <path key={i} d={`M${X(f0)} ${y0}Q${mx} ${(y0 + y) / 2} ${X(f)} ${y}`} stroke="#4a3e2a" strokeWidth="7" strokeLinecap="round" fill="none" strokeDasharray="1 11" />;
      })}
    </>
  );
});

export function PortraitMap({ game, selected, onSelect, power, hud }: { game: GameState; selected: number; onSelect: (n: number) => void; power?: Record<Faction, number>; hud?: { title: string; sub?: string } }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 1000 });
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => el.clientHeight > 0 && setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Fill the box: the land gets as wide as the box allows (within reason).
  const w = Math.round(Math.max(520, Math.min(1000, (size.w / size.h) * (PH + BAND))));
  const unit = (PH + BAND) / Math.max(1, size.h); // viewBox units per CSS pixel
  const X = (f: number) => f * w;
  const pos = (id: number): [number, number] => [X(SPOTS[id][0]), SPOTS[id][1]];
  const op = game.operation;
  const [fx, fy] = pos(op.nodeId);
  const fighting = op.regroupDays === 0;
  const attacker = op.attacker;
  const defender: Faction = attacker === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
  // Attacker comes from the neighbouring node on its own side.
  const dirId = CAPITAL[attacker] < op.nodeId ? -1 : 1;
  const fromId = Math.max(0, Math.min(6, op.nodeId + dirId));
  const oy = pos(fromId)[1];
  const progress = Math.max(-100, Math.min(100, op.progress));
  // Front line: starts at the border between the two nodes and moves into the defender's node as the attack gains.
  const borderY = (oy + fy) / 2;
  const lineY = borderY + (fy - borderY) * Math.max(-0.4, Math.min(0.95, progress / 100));
  const fontPx = 13;
  const fs = Math.max(14, fontPx * unit);
  const armyScale = Math.max(1, Math.min(1.6, unit * 0.95));
  // Both armies face each other across the front line, on the side of the map with more room.
  // Each army stands on the side away from the neighbouring node behind it, so labels stay readable.
  const backId = Math.max(0, Math.min(6, op.nodeId - dirId));
  const awayFrom = (id: number) => Math.max(110, Math.min(w - 110, (SPOTS[id][0] < 0.5 ? 0.76 : 0.24) * w));
  const attX = awayFrom(fromId);
  const defX = backId === op.nodeId ? awayFrom(fromId) : awayFrom(backId);
  const side = attX > fx ? 1 : -1;
  const attackerBelow = oy > fy;
  const upperY = lineY - 16;
  const lowerY = lineY + 40;
  const attY = attackerBelow ? lowerY : upperY;
  const defY = attackerBelow ? upperY : lowerY;
  const totalPower = power ? Math.max(1, power.EMPIRE + power.ALLIANCE) : 1;
  const geo: Geo = { portrait: true, k: 1, w, h: PH, p: (x, y) => [x, y] };
  const hudK = Math.max(1.1, Math.min(1.7, unit * 0.95));
  const band = Math.round(94 * hudK + 8);
  // Territory: horizontal bands between node midpoints.
  const bands = NODES.map((n, i) => {
    const y0 = i === 0 ? 0 : (SPOTS[i - 1][1] + SPOTS[i][1]) / 2;
    const y1 = i === NODES.length - 1 ? PH : (SPOTS[i + 1][1] + SPOTS[i][1]) / 2;
    return { id: n.id, y0, y1 };
  });
  const borders = bands.slice(1).filter((b) => game.nodeOwner[b.id] !== game.nodeOwner[b.id - 1]);
  return (
    <div ref={box} className="h-full w-full">
      <svg viewBox={`0 ${-band} ${w} ${PH + band}`} className="block h-full w-full" role="img" aria-label={L('Taktická mapa', 'Tactical map')}>
        <defs>
          <linearGradient id="pland" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1c2027" />
            <stop offset="1" stopColor="#14171c" />
          </linearGradient>
          <radialGradient id="pglow">
            <stop offset="0%" stopColor="#ff8f3a" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ff8f3a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="pvig" cx="50%" cy="50%" r="80%">
            <stop offset="65%" stopColor="#000" stopOpacity="0" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.5" />
          </radialGradient>
          <linearGradient id="ptE" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#dc4a3b" stopOpacity="0.28" />
            <stop offset="0.5" stopColor="#dc4a3b" stopOpacity="0.12" />
            <stop offset="1" stopColor="#dc4a3b" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id="ptA" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#2ea67d" stopOpacity="0.28" />
            <stop offset="0.5" stopColor="#2ea67d" stopOpacity="0.12" />
            <stop offset="1" stopColor="#2ea67d" stopOpacity="0.28" />
          </linearGradient>
        </defs>
        <rect y={-band} width={w} height={band} fill="#0a0d13" />
        <rect width={w} height={PH} fill="url(#pland)" />
        {/* territory */}
        {bands.map((b) => {
          const o = game.nodeOwner[b.id];
          if (!o) return null;
          return <rect key={b.id} x="0" y={b.y0} width={w} height={b.y1 - b.y0} fill={o === 'EMPIRE' ? 'url(#ptE)' : 'url(#ptA)'} />;
        })}
        {/* borders between owners */}
        {borders.map((b) => (
          <path key={b.id} d={`M0 ${b.y0}h${w}`} stroke="#f2e8cf" strokeOpacity="0.18" strokeWidth="2" strokeDasharray="10 8" />
        ))}
        <Land w={w} />
        {/* supply lines from each capital to the front */}
        {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => {
          const cap = CAPITAL[f];
          const ids = cap < op.nodeId ? NODES.slice(cap, op.nodeId + 1).map((n) => n.id) : NODES.slice(op.nodeId, cap + 1).map((n) => n.id).reverse();
          const d = ids.map((id, i) => `${i ? 'L' : 'M'}${pos(id).join(',')}`).join(' ');
          return <path key={f} d={d} fill="none" stroke={FACTION_INFO[f].color} strokeWidth="3" strokeDasharray="6 10" className="animate-[dash_1.6s_linear_infinite]" opacity="0.75" />;
        })}
        {/* the front line */}
        <g className="pointer-events-none">
          <circle cx={fx} cy={(lineY + fy) / 2} r="120" fill="url(#pglow)" className={fighting ? 'animate-pulse' : ''} opacity={fighting ? 1 : 0.35} />
          <path d={`M0 ${lineY}` + Array.from({ length: Math.ceil(w / 24) }, (_, i) => `L${(i + 0.5) * 24} ${lineY + (i % 2 ? -6 : 6)}`).join('') + `L${w} ${lineY}`} fill="none" stroke="#ff8f3a" strokeWidth="3" opacity={fighting ? 0.95 : 0.4} strokeDasharray={fighting ? undefined : '6 8'} />
          <text x="10" y={lineY - 10} fontSize={fs * 0.8} fill="#ffae3d" fontFamily={FONT} fontWeight="700">
            {L('fronta', 'front')}
          </text>
          {/* capture / repel marks: where the line must reach */}
          {[-BATTLE.winThreshold, BATTLE.winThreshold].map((t) => {
            const yy = borderY + (fy - borderY) * (t / 100);
            return <path key={t} d={`M${w - 26} ${yy}h20`} stroke="#e8b04a" strokeWidth="3" />;
          })}
        </g>
        {/* nodes */}
        {NODES.map((n) => {
          const owner = game.nodeOwner[n.id];
          const isFront = n.id === op.nodeId;
          const [nx, ny] = pos(n.id);
          const label = n.name.length * fs * 0.6 + fs * 2 > w * 0.6 ? SHORT[n.id] ?? n.name : n.name;
          const half = label.length * fs * 0.29 + fs * 0.9;
          const dx = Math.max(6 + half - nx, Math.min(0, w - 6 - half - nx));
          return (
            <g key={n.id} onClick={() => onSelect(n.id)} className="cursor-pointer" transform={`translate(${nx} ${ny + 14})`}>
              <ellipse cx="0" cy="2" rx="52" ry="12" fill="#000" opacity="0.4" />
              {selected === n.id && <ellipse cx="0" cy="2" rx="62" ry="16" fill="none" stroke="#e8b04a" strokeWidth="2.5" strokeDasharray="5 6" className="animate-[dash_2s_linear_infinite]" />}
              <g transform="scale(1.1)">
                <Building terrain={n.terrain} color={OWN(owner)} />
                <g transform="translate(30 -40)">
                  <Banner color={OWN(owner)} front={isFront} />
                </g>
                {(n.id === CAPITAL.EMPIRE || n.id === CAPITAL.ALLIANCE) && (
                  <g transform="translate(-2 -54) scale(1.3)">
                    <Crown color={FACTION_INFO[n.id === CAPITAL.EMPIRE ? 'EMPIRE' : 'ALLIANCE'].color} />
                  </g>
                )}
              </g>
              <g transform={`translate(${dx} ${24 + fs * 0.6})`}>
                <rect x={-half} y={-fs * 0.95} width={half * 2} height={fs * 1.35} rx={fs * 0.3} fill="#0a0d13" opacity="0.85" stroke={isFront ? '#e8b04a' : OWN(owner)} strokeOpacity={isFront ? 1 : 0.7} strokeWidth="1.5" />
                <circle cx={-half + fs * 0.55} cy={-fs * 0.3} r={fs * 0.25} fill={OWN(owner)} />
                <text x={fs * 0.3} textAnchor="middle" fontSize={fs} fill={isFront ? '#e8b04a' : '#e9dfc7'} fontWeight={isFront ? 700 : 400} fontFamily={FONT}>
                  {label}
                </text>
              </g>
            </g>
          );
        })}
        {/* attack arrow from the attacker's camp to the front */}
        {fighting && (
          <path
            d={`M${attX} ${attackerBelow ? lineY + 60 : lineY - 60}L${attX} ${lineY}`}
            stroke={FACTION_INFO[attacker].color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray="2 10"
            className="pointer-events-none animate-[dash_1s_linear_infinite]"
            opacity="0.9"
          />
        )}
        <Army game={game} f={defender} x={defX} y={defY} power={power?.[defender]} share={(power?.[defender] ?? 0) / totalPower} attack={false} scale={armyScale} flip={false} stack={attackerBelow ? 'up' : 'down'} />
        <Army game={game} f={attacker} x={attX} y={attY} power={power?.[attacker]} share={(power?.[attacker] ?? 0) / totalPower} attack={fighting} scale={armyScale} flip={false} stack={attackerBelow ? 'down' : 'up'} />
        {fighting && (
          <g transform={`translate(${(attX + defX) / 2 + (attX === defX ? side * 90 : 0)} ${lineY})`} className="pointer-events-none animate-[clash_0.9s_ease-in-out_infinite]">
            <path d="M-14 14L14 -14M14 14L-14 -14" stroke="#f5e3bd" strokeWidth="5" strokeLinecap="round" />
            <path d="M-16 7l9 9M7 16l9-9" stroke="#e8b04a" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        )}
        <WeatherLayer weather={game.weather} w={w} h={PH} />
        <rect width={w} height={PH} fill="url(#pvig)" className="pointer-events-none" />
        <MapHud game={game} power={power} hud={hud} scale={1} top={-band} geo={geo} k={hudK} />
        {/* compass: north is up */}
        <g transform={`translate(${w - 30} 34)`} opacity="0.55" className="pointer-events-none">
          <circle r="16" fill="none" stroke="#e8b04a" />
          <path d="M0 -14l4 14-4-3-4 3z" fill="#e8b04a" />
        </g>
      </svg>
    </div>
  );
}
