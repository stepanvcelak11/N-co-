// Strom dovedností: one big shared tree. Your workshop sits in the middle and the
// eight paths grow out of it like spokes, each in its own uneven shape. Pan and zoom
// (wheel, pinch, drag, buttons); node names appear when zoomed in. Up to three focus
// paths at once; skill points grow with the days — a whole war opens about a third.
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Ring } from '../art/charts';
import { chooseFocus, chooseSide, startSkill } from '../engine/simulation';
import {
  MAX_FOCUS,
  OPEN_COST,
  PATHS,
  PATH_UNLOCKS,
  PATH_WHERE,
  SIDE_COST,
  canOpenSide,
  isGated,
  pathOpen,
  PATH_BY_ID,
  SKILLS,
  SKILL_BY_ID,
  COMBOS,
  activeCombos,
  focusNeed,
  isFocus,
  nextFocusCost,
  pathSteps,
  pointCost,
  pointsForWar,
  pointsLeft,
  pointsTotal,
  skillCost,
  skillDays,
  skillState,
  slots,
  type PathId,
  type PathInfo,
  type SkillId,
} from '../engine/skills';
import type { GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import { STATUS } from '../theme';
import { Btn, InfoTip, cx, fmt } from '../components/ui';
import { Coin } from '../art/icons';
import { GOLD, L, days } from '../i18n';

// ---- geometry of the shared tree (world units)
const WORLD = 1300;
const C0 = WORLD / 2;
const RING = [0, 140, 225, 310, 395, 480];
const SECTOR = 360 / PATHS.length;
const pathAngle = (p: PathId) => -90 + PATHS.findIndex((x) => x.id === p) * SECTOR;
const ringR = (r: number) => RING[Math.floor(r)] + (r % 1) * (RING[Math.min(5, Math.floor(r) + 1)] - RING[Math.floor(r)] || 85);
const polar = (deg: number, r: number) => ({ x: C0 + Math.cos((deg * Math.PI) / 180) * r, y: C0 + Math.sin((deg * Math.PI) / 180) * r });
const pos = (id: SkillId) => {
  const s = SKILL_BY_ID[id];
  return polar(pathAngle(s.path) + s.ang, ringR(s.ring));
};

function branchName(id: SkillId): string {
  const sk = SKILL_BY_ID[id];
  const p = PATH_BY_ID[sk.path];
  if (sk.key === 'R') return L('kořen', 'root');
  if (sk.key === 'C') return L('vrchol', 'capstone');
  const reqs = sk.requires.map((r) => SKILL_BY_ID[r].key[0]);
  if (sk.key === 'M') return reqs.includes('A') && reqs.includes('B') ? L('spojka větví', 'bridge') : L('odbočka', 'side twig');
  return sk.key.startsWith('A') ? p.branches[0] : p.branches[1];
}

/** Why a node cannot be learned right now ('' = it can). */
function blocker(game: GameState, id: SkillId): string {
  const st = skillState(game, id);
  if (st === 'known') return L('Už umíte', 'Already known');
  if (st === 'training') return L('Právě se učíte', 'Learning now');
  if (st === 'locked' && isGated(game) && !isFocus(game, SKILL_BY_ID[id].path))
    return game.skills?.side === SKILL_BY_ID[id].path ? L('Vedlejší cesta se dál nevylepšuje', 'A side path grows no further') : L('Cesta není otevřená', 'This path is not open');
  if (st === 'locked') return L('Nejdřív uzly, ze kterých vede čára', 'First the nodes its lines come from');
  if (pointsLeft(game) < pointCost(id)) return L('Chybí body (nový každý 2. den)', 'No points (a new one every 2nd day)');
  if ((game.skills?.training.length ?? 0) >= slots(game)) return L('Učební místa jsou plná', 'Learning slots are full');
  if (game.gold < skillCost(game, id)) return L('Málo zlata', 'Not enough gold');
  return '';
}

function Node({ id, game, color, selected, names, onPick }: { id: SkillId; game: GameState; color: string; selected: boolean; names: boolean; onPick: (id: SkillId) => void }) {
  const sk = SKILL_BY_ID[id];
  const st = skillState(game, id);
  const ready = st === 'available' && !blocker(game, id);
  const tr = game.skills?.training.find((t) => t.id === id);
  const { x, y } = pos(id);
  const size = sk.key === 'C' ? 64 : sk.key === 'R' ? 58 : 48;
  return (
    <button
      type="button"
      data-skill={id}
      data-state={st}
      onClick={() => onPick(id)}
      title={`${sk.name}: ${sk.effect}`}
      className={cx('absolute grid place-items-center rounded-full', ready && 'skill-ready')}
      style={{
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        fontSize: size * 0.46,
        background: st === 'known' ? color : st === 'training' ? `${STATUS.info}33` : st === 'available' ? `${color}2e` : '#1a1009',
        border: `3px ${st === 'available' ? 'dashed' : 'solid'} ${st === 'known' ? '#fff6dd' : st === 'training' ? STATUS.info : st === 'available' ? color : '#6b4e2c'}`,
        boxShadow: selected ? `0 0 0 5px #fff6dd, 0 0 26px ${color}` : st === 'known' ? `0 0 18px ${color}aa` : undefined,
        filter: st === 'locked' ? 'grayscale(1) brightness(0.75)' : undefined,
        opacity: st !== 'known' && isGated(game) && !isFocus(game, sk.path) ? 0.35 : undefined,
      }}
      aria-label={`${sk.name} (${st})`}
    >
      {tr ? (
        <Ring value={tr.daysTotal - tr.daysLeft} max={tr.daysTotal} size={size - 6} color={STATUS.info}>
          <span className="font-mono text-[14px] font-bold text-parchment">{tr.daysLeft}d</span>
        </Ring>
      ) : (
        <span aria-hidden>{sk.icon}</span>
      )}
      {sk.key === 'C' && <span className="absolute -right-1 -top-1 rounded-full bg-coal px-1 font-mono text-[11px] font-bold text-brass">2●</span>}
      {names && (
        <span
          className="pointer-events-none absolute left-1/2 top-full mt-0.5 w-[120px] -translate-x-1/2 text-center text-[12px] font-semibold leading-tight"
          style={{ color: st === 'locked' ? '#b8a27a' : '#fff6dd', textShadow: '0 1px 3px #000, 0 0 6px #000' }}
        >
          {sk.name}
        </span>
      )}
    </button>
  );
}

function PathLabel({ p, game }: { p: PathInfo; game: GameState }) {
  const run = useGame((s) => s.run);
  const focus = isFocus(game, p.id);
  const fc = nextFocusCost(game);
  const { x, y } = polar(pathAngle(p.id), 598);
  return (
    <div className="absolute flex w-[170px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 text-center" style={{ left: x, top: y }}>
      <div className="flex items-center gap-1.5 rounded-full px-2.5 py-1" style={{ background: `${p.color}${focus ? '55' : '26'}`, boxShadow: focus ? `0 0 0 2px ${p.color}, 0 0 20px ${p.color}66` : `inset 0 0 0 1px ${p.color}77` }}>
        <span className="text-[22px]" aria-hidden>
          {p.icon}
        </span>
        <span className="font-display text-[19px] leading-none" style={{ color: focus ? '#fff6dd' : p.color }}>
          {p.name}
        </span>
        <span className="font-mono text-[13px] text-parchment">{pathSteps(game, p.id)}/9</span>
      </div>
      {focus ? (
        <span className="rounded px-1.5 text-[12px] font-bold uppercase text-coal" style={{ background: p.color }}>
          ★ {isGated(game) ? L('hlavní cesta', 'main path') : L('zaměření', 'focus')}
        </span>
      ) : isGated(game) ? (
        <OpenButtons p={p} game={game} small />
      ) : (
        fc !== null && (
          <button
            type="button"
            data-focus={p.id}
            className="rounded border-2 border-dashed px-2 py-0.5 text-[13px] font-semibold hover:brightness-125 disabled:opacity-40"
            style={{ borderColor: p.color, color: p.color, background: '#160d07cc' }}
            disabled={game.gold < fc || focusNeed(game) > 0}
            title={L('Zaměření: kořen zdarma, uzly −35 % a o den rychleji, +1 učební místo', 'Focus: free root, nodes −35 % and a day faster, +1 learning slot')}
            onClick={() => run((s) => chooseFocus(s, p.id), 'gong')}
          >
            {focusNeed(game) > 0 ? `🔒 ★ ${L(`ještě ${focusNeed(game)} uzl.`, `${focusNeed(game)} more nodes`)}` : `★ ${L('Zaměřit', 'Focus')} · ${fc ? `${fmt(fc)} ${GOLD}` : L('zdarma', 'free')}`}
          </button>
        )
      )}
    </div>
  );
}

/** Gated war: open this path as a main (growing) path or as the side path. */
function OpenButtons({ p, game, small }: { p: PathInfo; game: GameState; small?: boolean }) {
  const run = useGame((s) => s.run);
  const sk = game.skills;
  if (!sk) return null;
  if (sk.side === p.id)
    return (
      <span className="rounded border px-1.5 text-[12px] font-bold uppercase" style={{ borderColor: p.color, color: p.color, background: '#160d07cc' }}>
        ◐ {L('vedlejší', 'side')}
      </span>
    );
  const fc = nextFocusCost(game);
  const need = focusNeed(game);
  const side = canOpenSide(game);
  if (fc === null && !side)
    return (
      <span className="rounded px-1.5 text-[12px] font-semibold text-ash" style={{ background: '#160d07cc' }}>
        🔒 {L('zamčeno', 'locked')}
      </span>
    );
  const cls = cx('rounded border-2 border-dashed font-semibold hover:brightness-125 disabled:opacity-40', small ? 'px-2 py-0.5 text-[13px]' : 'w-full px-2 py-1 text-left text-xs');
  return (
    <div className={cx('flex gap-1', small ? 'flex-wrap justify-center' : 'flex-col')}>
      {fc !== null && (
        <button
          type="button"
          data-focus={p.id}
          className={cls}
          style={{ borderColor: p.color, color: p.color, background: '#160d07cc' }}
          disabled={game.gold < fc || need > 0}
          title={L('Hlavní cesta: otevře styl hry, kořen zdarma, uzly −35 % a rychleji, +1 učební místo', 'Main path: opens the play style, free root, nodes −35 % and faster, +1 learning slot')}
          onClick={() => run((s) => chooseFocus(s, p.id), 'gong')}
        >
          {need > 0 ? `🔒 ★ ${L(`ještě ${need} uzl.`, `${need} more nodes`)}` : `★ ${L('Otevřít', 'Open')} · ${fc ? `${fmt(fc)} ${GOLD}` : L('zdarma', 'free')}`}
          {!small && <span className="block text-[10px] font-normal text-ash">{L('hlavní cesta: celá se dá vylepšovat', 'main path: grows all the way')}</span>}
        </button>
      )}
      {side && (
        <button
          type="button"
          data-side={p.id}
          className={cls}
          style={{ borderColor: `${p.color}99`, color: p.color, background: '#160d07cc' }}
          disabled={game.gold < SIDE_COST}
          title={L('Vedlejší cesta: jen styl hry a kořen, dál se nevylepšuje', 'Side path: only the play style and root, it grows no further')}
          onClick={() => run((s) => chooseSide(s, p.id), 'gong')}
        >
          ◐ {L('Vedlejší', 'Side')} · {fmt(SIDE_COST)} {GOLD}
          {!small && <span className="block text-[10px] font-normal text-ash">{L('jen styl hry a kořen, bez vylepšování', 'play style and root only, no upgrades')}</span>}
        </button>
      )}
    </div>
  );
}

/** Gated war: the four path slots — Armourer, two main paths and one side path. */
function PathSlots({ game, onJump }: { game: GameState; onJump: (p: PathId) => void }) {
  const sk = game.skills;
  if (!sk?.gated) return null;
  const slotsArr: { p: PathId | null; label: string; kind: 'main' | 'side' }[] = [
    { p: sk.focus[0] ?? 'ARMS', label: L('základ', 'base'), kind: 'main' },
    { p: sk.focus[1] ?? null, label: L('2. cesta · zdarma', '2nd path · free'), kind: 'main' },
    { p: sk.focus[2] ?? null, label: focusNeed(game) > 0 && sk.focus.length === 2 ? L(`3. cesta · po ${focusNeed(game)} uzl.`, `3rd path · ${focusNeed(game)} more nodes`) : L(`3. cesta · ${fmt(OPEN_COST[2])} zl.`, `3rd path · ${fmt(OPEN_COST[2])} g`), kind: 'main' },
    { p: sk.side ?? null, label: sk.focus.length < 2 ? L('vedlejší · po 2. cestě', 'side · after 2nd path') : L(`vedlejší · ${SIDE_COST} zl.`, `side · ${SIDE_COST} g`), kind: 'side' },
  ];
  if (game.endless || sk.focus[3])
    slotsArr.push({
      p: sk.focus[3] ?? null,
      label: sk.focus.length < 3 ? L('∞ 4. cesta · po 3. cestě', '∞ 4th path · after the 3rd') : focusNeed(game) > 0 ? L(`∞ 4. cesta · po ${focusNeed(game)} uzl.`, `∞ 4th path · ${focusNeed(game)} more nodes`) : L(`∞ 4. cesta · ${fmt(OPEN_COST[3])} zl.`, `∞ 4th path · ${fmt(OPEN_COST[3])} g`),
      kind: 'main',
    });
  return (
    <div data-path-slots className="flex shrink-0 flex-wrap items-stretch gap-1.5">
      {slotsArr.map((sl, i) => {
        const info = sl.p ? PATH_BY_ID[sl.p] : null;
        return info ? (
          <button
            key={i}
            type="button"
            onClick={() => onJump(info.id)}
            title={`${PATH_UNLOCKS[info.id]} — ${PATH_WHERE[info.id]}`}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md border-2 px-2 py-1 text-left"
            style={{ borderColor: sl.kind === 'side' ? `${info.color}88` : info.color, background: `${info.color}${sl.kind === 'side' ? '14' : '24'}`, borderStyle: sl.kind === 'side' ? 'dashed' : 'solid' }}
          >
            <span className="text-2xl" aria-hidden>
              {info.icon}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block font-display text-[15px]" style={{ color: info.color }}>
                {sl.kind === 'side' ? '◐' : '★'} {info.name}
              </span>
              <span className="block truncate text-[11px] text-parchment/80">📍 {PATH_WHERE[info.id]}</span>
            </span>
            <span className="ml-auto shrink-0 font-mono text-[12px] text-ash">{sl.kind === 'side' ? L('bez vylepšení', 'no upgrades') : `${pathSteps(game, info.id)}/9`}</span>
          </button>
        ) : (
          <div key={i} className="flex min-w-0 flex-1 items-center gap-2 rounded-md border-2 border-dashed border-slate-edge px-2 py-1 text-ash">
            <span className="text-2xl opacity-60" aria-hidden>
              {sl.kind === 'side' ? '◐' : '🔒'}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-[13px] font-semibold text-parchment/80">{sl.kind === 'side' ? L('Vedlejší cesta', 'Side path') : L('Volné místo pro cestu', 'Free path slot')}</span>
              <span className="block text-[11px]">{sl.label}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

// Memoised: panning and zooming only move the wrapper, the 72 nodes are not re-rendered.
const noop = () => {};

const TreeWorld = memo(function TreeWorld({ game, sel, names, onPick }: { game: GameState; sel: SkillId | null; names: boolean; onPick: (id: SkillId) => void }) {
  const left = pointsLeft(game);
  // the selected node and everything it needs, back to the workshop
  const chain = new Set<SkillId>();
  const walk = (id: SkillId) => {
    if (chain.has(id)) return;
    chain.add(id);
    SKILL_BY_ID[id].requires.forEach(walk);
  };
  if (sel) walk(sel);
  return (
    <div className="absolute left-0 top-0" style={{ width: WORLD, height: WORLD }}>
      <svg viewBox={`0 0 ${WORLD} ${WORLD}`} width={WORLD} height={WORLD} className="absolute inset-0" aria-hidden>
        <defs>
          <radialGradient id="sk-glow">
            <stop offset="0" stopColor="#e8b04a" stopOpacity="0.35" />
            <stop offset="1" stopColor="#e8b04a" stopOpacity="0" />
          </radialGradient>
        </defs>
        {PATHS.map((p) => {
          const a0 = pathAngle(p.id) - SECTOR / 2;
          const a1 = a0 + SECTOR;
          const r0 = 70;
          const r1 = 530;
          const P = (a: number, r: number) => polar(a, r);
          const [q0, q1, q2, q3] = [P(a0, r0), P(a0, r1), P(a1, r1), P(a1, r0)];
          const focus = isFocus(game, p.id);
          return (
            <path
              key={p.id}
              d={`M${q0.x},${q0.y} L${q1.x},${q1.y} A${r1},${r1} 0 0 1 ${q2.x},${q2.y} L${q3.x},${q3.y} A${r0},${r0} 0 0 0 ${q0.x},${q0.y}Z`}
              fill={p.color}
              fillOpacity={focus ? 0.14 : 0.05}
              stroke={p.color}
              strokeOpacity={0.18}
            />
          );
        })}
        {[1, 2, 3, 4, 5].map((r) => (
          <circle key={r} cx={C0} cy={C0} r={RING[r]} fill="none" stroke="#6b4e2c" strokeOpacity={0.35} strokeDasharray="2 8" />
        ))}
        <circle cx={C0} cy={C0} r={150} fill="url(#sk-glow)" />
        {PATHS.map((p) => {
          const a = polar(pathAngle(p.id), 46);
          const b = pos(`${p.id}_R` as SkillId);
          const on = skillState(game, `${p.id}_R` as SkillId) === 'known';
          const lit = chain.has(`${p.id}_R` as SkillId);
          return <line key={p.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={lit && !on ? '#fff6dd' : on ? p.color : '#6b4e2c'} strokeWidth={lit ? 7 : on ? 6 : 3} strokeDasharray={on || lit ? undefined : '6 6'} />;
        })}
        {activeCombos(game).map((cb) => {
          const a = pos(`${cb.paths[0]}_R` as SkillId);
          const b = pos(`${cb.paths[1]}_R` as SkillId);
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          // bow inward, around the workshop, so it never crosses other paths
          const cx = C0 + (mx - C0) * 0.3;
          const cy = C0 + (my - C0) * 0.3;
          return (
            <g key={cb.id}>
              <path d={`M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}`} fill="none" stroke="#ffd27a" strokeWidth={5} strokeDasharray="2 10" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 6px #ffd27a)' }} />
              <text x={(a.x + 2 * cx + b.x) / 4} y={(a.y + 2 * cy + b.y) / 4} textAnchor="middle" fontSize="22">
                {cb.icon}
              </text>
            </g>
          );
        })}
        {SKILLS.flatMap((s) =>
          s.requires.map((r) => {
            const a = pos(r);
            const b = pos(s.id);
            const color = PATH_BY_ID[s.path].color;
            const on = skillState(game, s.id) === 'known';
            const open = skillState(game, r) === 'known';
            const mx = (a.x + b.x) / 2 + (C0 - (a.x + b.x) / 2) * -0.04;
            const my = (a.y + b.y) / 2 + (C0 - (a.y + b.y) / 2) * -0.04;
            const lit = chain.has(s.id) && chain.has(r);
            return (
              <path
                key={`${r}-${s.id}`}
                style={lit ? { filter: 'drop-shadow(0 0 6px #fff6dd)' } : undefined}
                d={`M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`}
                fill="none"
                stroke={lit && !on ? '#fff6dd' : on ? color : open ? `${color}aa` : '#6b4e2c'}
                strokeWidth={lit ? 7 : on ? 6 : 3}
                strokeDasharray={on || lit ? undefined : '7 6'}
                strokeLinecap="round"
              />
            );
          }),
        )}
      </svg>
      <div className="absolute grid h-[92px] w-[92px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-brass bg-[#2a1a0d] text-center" style={{ left: C0, top: C0, boxShadow: '0 0 30px #e8b04a66' }}>
        <div className="leading-tight">
          <div className="text-[26px]" aria-hidden>
            ⚒
          </div>
          <div className="font-mono text-[15px] font-bold text-brass">● {left}</div>
        </div>
      </div>
      {PATHS.map((p) => (
        <PathLabel key={p.id} p={p} game={game} />
      ))}
      {SKILLS.map((s) => (
        <Node key={s.id} id={s.id} game={game} color={PATH_BY_ID[s.path].color} selected={sel === s.id} names={names} onPick={onPick} />
      ))}
    </div>
  );
});

interface View {
  s: number;
  x: number;
  y: number;
}

/** Pan & zoom viewport: wheel, pinch, drag, buttons. Taps on nodes still work. */
function ZoomPane({ game, sel, onPick, focusOn }: { game: GameState; sel: SkillId | null; onPick: (id: SkillId) => void; focusOn: { id: SkillId | PathId; n: number } | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [v, setV] = useState<View>({ s: 0.5, x: 0, y: 0 });
  const vr = useRef(v);
  vr.current = v;
  const fitScale = useRef(0.5);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  const fit = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const s = Math.min(w, h) / (WORLD * 0.98);
    fitScale.current = s;
    setV({ s, x: (w - WORLD * s) / 2, y: (h - WORLD * s) / 2 });
  }, []);

  /** Starting view: the whole tree, or closer around the workshop on small phones. */
  const home = useCallback(() => {
    fit();
    const el = box.current;
    if (el && el.clientHeight < 420) {
      const s = Math.max(fitScale.current, 0.4);
      setV({ s, x: el.clientWidth / 2 - C0 * s, y: el.clientHeight / 2 - C0 * s });
    }
  }, [fit]);

  useEffect(() => {
    home();
    const el = box.current;
    if (!el) return;
    let lw = el.clientWidth;
    let lh = el.clientHeight;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w === lw && h === lh) return;
      // Keep the player's zoom (the detail panel opening narrows the box): shift so the
      // same point stays in the middle, and only refit the zoom floor.
      const dx = (w - lw) / 2;
      const dy = (h - lh) / 2;
      lw = w;
      lh = h;
      fitScale.current = Math.min(w, h) / (WORLD * 0.98);
      setV((o) => ({ ...o, x: o.x + dx, y: o.y + dy }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [home]);

  const zoomAt = useCallback((k: number, px: number, py: number) => {
    setV((o) => {
      const s = Math.max(fitScale.current * 0.8, Math.min(2.2, o.s * k));
      const r = s / o.s;
      return { s, x: px - (px - o.x) * r, y: py - (py - o.y) * r };
    });
  }, []);

  const centerOn = useCallback((wx: number, wy: number, s: number) => {
    const el = box.current;
    if (!el) return;
    setV({ s, x: el.clientWidth / 2 - wx * s, y: el.clientHeight / 2 - wy * s });
  }, []);

  useEffect(() => {
    if (!focusOn) return;
    const id = focusOn.id;
    const p = id in PATH_BY_ID ? polar(pathAngle(id as PathId), 330) : pos(id as SkillId);
    centerOn(p.x, p.y, Math.max(vr.current.s, 1.05));
  }, [focusOn, centerOn]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = localRef.current(e);
      // trackpad pinch arrives as ctrl + wheel with small deltas: make it as lively as a wheel
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.x, p.y);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const local = (e: { clientX: number; clientY: number }) => {
    const el = box.current!;
    const r = el.getBoundingClientRect();
    // CSS zoom of the UI on big screens: client coordinates are visual pixels.
    const k = r.width ? el.clientWidth / r.width : 1;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  };
  const localRef = useRef(local);
  localRef.current = local;
  const onDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, local(e));
    if (pointers.current.size === 1) moved.current = 0;
  };
  const onMove = (e: React.PointerEvent) => {
    const map = pointers.current;
    const prev = map.get(e.pointerId);
    if (!prev) return;
    const cur = local(e);
    if (map.size === 1) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 6) {
        if (!box.current!.hasPointerCapture(e.pointerId)) box.current!.setPointerCapture(e.pointerId);
        setV((o) => ({ ...o, x: o.x + dx, y: o.y + dy }));
      }
    } else if (map.size === 2) {
      const other = [...map.entries()].find(([k]) => k !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(cur.x - other.x, cur.y - other.y);
      moved.current += 100;
      if (d0 > 0) zoomAt(d1 / d0, (cur.x + other.x) / 2, (cur.y + other.y) / 2);
      setV((o) => ({ ...o, x: o.x + (cur.x - prev.x) / 2, y: o.y + (cur.y - prev.y) / 2 }));
    }
    map.set(e.pointerId, cur);
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };
  const btn = (k: number) => {
    const el = box.current!;
    zoomAt(k, el.clientWidth / 2, el.clientHeight / 2);
  };
  const names = v.s >= 0.78;
  return (
    <div
      ref={box}
      data-skillmap
      className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden rounded-md border border-slate-edge active:cursor-grabbing"
      style={{ background: 'radial-gradient(circle at 50% 50%, #2a1a0d, #120b06 75%)' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onClickCapture={(e) => {
        if (moved.current > 6) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
      onDoubleClick={(e) => {
        const p = local(e);
        zoomAt(1.6, p.x, p.y);
      }}
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.s})`, willChange: 'transform' }}>
        <TreeWorld game={game} sel={sel} names={names} onPick={onPick} />
      </div>
      <div className="absolute bottom-2 right-2 flex flex-col gap-1" onPointerDown={(e) => {
          e.stopPropagation();
          moved.current = 0;
        }}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        {[
          ['+', () => btn(1.35), L('Přiblížit', 'Zoom in')],
          ['−', () => btn(1 / 1.35), L('Oddálit', 'Zoom out')],
          ['⤢', fit, L('Celý strom', 'Whole tree')],
        ].map(([t, f, label]) => (
          <button
            key={t as string}
            type="button"
            data-zoom={t as string}
            onClick={f as () => void}
            title={label as string}
            aria-label={label as string}
            className="grid h-10 w-10 place-items-center rounded-md border border-brass/70 bg-[#1a1009]/90 font-mono text-xl font-bold text-brass shadow-lg hover:bg-slate-raised"
          >
            {t as string}
          </button>
        ))}
      </div>
      <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-[#120b06]/80 px-1.5 py-0.5 font-mono text-[10px] text-ash">
        {Math.round((v.s / fitScale.current) * 100)} %<span className="hidden tab:inline"> · {L('kolečko / prsty = zoom, tažení = posun', 'wheel / fingers = zoom, drag = pan')}</span>
      </div>
    </div>
  );
}

function Detail({ id, game, onClose }: { id: SkillId | null; game: GameState; onClose: () => void }) {
  const run = useGame((s) => s.run);
  if (!id) {
    return (
      <div className="flex h-full flex-col gap-2 text-[11px] leading-snug text-parchment/90 tab:text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-sm text-brass">{L('Jak strom funguje', 'How the tree works')}</span>
          <button type="button" onClick={onClose} className="grid h-7 w-7 place-items-center rounded border border-slate-edge text-ash hover:text-parchment" aria-label={L('Zavřít', 'Close')}>
            ✕
          </button>
        </div>
        {isGated(game) && (
          <Rule
            icon="🔒"
            text={L(
              `Každá válka je jiná: hrát smíte jen styly otevřených cest. Zbrojíř je otevřený vždy, k němu si otevřete 2 hlavní cesty (druhá zdarma, třetí za ${fmt(OPEN_COST[2])} zl. po 3 uzlech) a 1 vedlejší (${SIDE_COST} zl.) — z ní máte jen styl hry a kořen, nevylepšuje se.`,
              `Every war is different: you may only play the styles of open paths. The Armourer is always open; add 2 main paths (the 2nd free, the 3rd for ${fmt(OPEN_COST[2])} g after 3 nodes) and 1 side path (${SIDE_COST} g) — it gives only its play style and root, it does not grow.`,
            )}
          />
        )}
        {isGated(game) && game.endless && <Rule icon="∞" text={L(`Nekonečná válka: můžete otevřít ještě jednu, 4. hlavní cestu (${fmt(OPEN_COST[3])} zl. po 6 naučených uzlech).`, `Endless war: you may open one more, a 4th main path (${fmt(OPEN_COST[3])} g after 6 learned nodes).`)} />}
        {!isGated(game) && <Rule icon="★" text={L(`Zaměření (až ${MAX_FOCUS}): kořen cesty hned, její uzly o 35 % levnější a o den rychlejší, +1 učební místo. Druhé se otevře po 3 naučených uzlech, třetí po 6.`, `Focus (up to ${MAX_FOCUS}): the path's root at once, its nodes 35 % cheaper and a day faster, +1 learning slot. The 2nd opens after 3 learned nodes, the 3rd after 6.`)} />}
        <Rule icon="↗" text={L('Každý naučený uzel zdraží další o 5 % — specializace se vyplácí víc než sbírání všeho.', 'Every node you learn makes the next 5 % dearer — specialising pays more than collecting everything.')} />
        <Rule icon="●" text={L('Každý uzel stojí bod (vrchol 2). Za každé 3 dny přibudou 2 body — za 25 dní zhruba polovinu otevřených cest.', 'Every node costs a point (capstone 2). Every 3 days bring 2 points — in 25 days about half of your open paths.')} />
        <Rule icon="⑂" text={L('Každá cesta se větví jinak. Uzel se otevře, až umíte všechny uzly, ze kterých k němu vede čára.', 'Every path branches differently. A node opens once you know every node a line leads to it from.')} />
        <Rule icon="🔍" text={L('Kolečkem nebo dvěma prsty přibližujte, tažením posouvejte. Při přiblížení uvidíte jména uzlů.', 'Zoom with the wheel or two fingers, drag to pan. Zoomed in you see node names.')} />
        <Rule icon="⧗" text={L('Učení stojí zlato a dny; odpočet běží každou noc.', 'Learning costs gold and days; the countdown runs every night.')} />
        <Combos game={game} />
      </div>
    );
  }
  const sk = SKILL_BY_ID[id];
  const p = PATH_BY_ID[sk.path];
  const st = skillState(game, id);
  const why = blocker(game, id);
  const cost = skillCost(game, id);
  const d = skillDays(game, id);
  const branch = branchName(id);
  const tr = game.skills?.training.find((t) => t.id === id);
  return (
    <div data-detail={id} className="flex flex-col gap-1.5 text-[11px] tab:text-xs">
      <div className="flex items-center gap-2">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-2xl" style={{ background: st === 'known' ? p.color : `${p.color}2a`, boxShadow: `0 0 0 2px ${p.color}` }} aria-hidden>
          {sk.icon}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-display text-base" style={{ color: p.color }}>
            {sk.name}
          </div>
          <div className="text-[10px] text-ash">
            {p.icon} {p.name} · {branch}
          </div>
        </div>
        <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded text-ash hover:bg-slate-raised" aria-label={L('Zavřít', 'Close')}>
          ✕
        </button>
      </div>
      <div className="rounded border px-2 py-1.5 font-semibold text-parchment" style={{ borderColor: `${p.color}66`, background: `${p.color}14` }}>
        {sk.effect}
      </div>
      <div className="text-ash">
        📍 {L('Kde se projeví', 'Where it shows')}: <span className="text-parchment">{sk.where}</span>
      </div>
      {st === 'locked' && (() => {
        const miss = new Set<SkillId>();
        const walk = (x: SkillId) => {
          if (miss.has(x) || skillState(game, x) === 'known' || skillState(game, x) === 'training') return;
          miss.add(x);
          SKILL_BY_ID[x].requires.forEach(walk);
        };
        walk(id);
        const pts = [...miss].reduce((a, x) => a + (isFocus(game, SKILL_BY_ID[x].path) && SKILL_BY_ID[x].key === 'R' ? 0 : pointCost(x)), 0);
        return (
          <div className="rounded bg-[#fff6dd12] px-2 py-1 text-ash">
            ⟶ {L(`Cesta sem (zvýrazněná): ${miss.size} uzlů, ${pts} bodů`, `Path here (highlighted): ${miss.size} nodes, ${pts} points`)}
          </div>
        );
      })()}
      {sk.requires.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-ash">
          {L('Potřebuje', 'Needs')}:
          {sk.requires.map((r) => {
            const ok = skillState(game, r) === 'known';
            return (
              <span key={r} className="rounded px-1" style={{ background: ok ? `${STATUS.good}26` : '#ee5f4c22', color: ok ? STATUS.good : '#ff8a7a' }}>
                {ok ? '✓' : '✗'} {SKILL_BY_ID[r].name}
              </span>
            );
          })}
        </div>
      )}
      {isGated(game) && !isFocus(game, sk.path) && (
        <div className="flex flex-col gap-1 rounded border px-2 py-1.5" style={{ borderColor: `${p.color}55`, background: '#160d07' }}>
          <span className="text-ash">
            {pathOpen(game, sk.path) ? '◐' : '🔒'} {L('Styl hry této cesty', "This path's play style")}: <span className="text-parchment">{PATH_UNLOCKS[sk.path]}</span>
          </span>
          <span className="text-ash">
            📍 {L('Ve hře', 'In the game')}: <span className="text-parchment">{PATH_WHERE[sk.path]}</span>
          </span>
          <OpenButtons p={p} game={game} />
        </div>
      )}
      {!isGated(game) && !isFocus(game, sk.path) && nextFocusCost(game) !== null && (
        <button
          type="button"
          data-focus-detail={sk.path}
          disabled={game.gold < (nextFocusCost(game) ?? 0) || focusNeed(game) > 0}
          onClick={() => run((s) => chooseFocus(s, sk.path), 'gong')}
          className="rounded border-2 border-dashed px-2 py-1 text-left font-semibold hover:brightness-125 disabled:opacity-40"
          style={{ borderColor: p.color, color: p.color }}
        >
          {focusNeed(game) > 0 ? '🔒 ' : '★ '}
          {L(`Zaměřit cestu ${p.name}`, `Focus the ${p.name} path`)} · {focusNeed(game) > 0 ? L(`otevře se po ${focusNeed(game)} dalších uzlech`, `opens after ${focusNeed(game)} more nodes`) : nextFocusCost(game) ? `${fmt(nextFocusCost(game)!)} ${GOLD}` : L('zdarma', 'free')}
          <span className="block text-[10px] font-normal text-ash">{L('kořen zdarma, uzly −35 % a o den rychleji, +1 učební místo', 'free root, nodes −35 % and a day faster, +1 learning slot')}</span>
          {COMBOS.filter((c) => c.paths.includes(sk.path) && c.paths.some((q) => q !== sk.path && isFocus(game, q))).map((c) => (
            <span key={c.id} className="block text-[10px] font-semibold" style={{ color: '#ffd27a' }}>
              ✦ {L('+ spojení', '+ combo')} {c.icon} {c.name}: {c.effect}
            </span>
          ))}
        </button>
      )}
      {st === 'known' ? (
        <div className="font-semibold" style={{ color: STATUS.good }}>
          ✓ {L('Umíte — účinek platí.', 'Known — the effect applies.')}
        </div>
      ) : tr ? (
        <div className="font-semibold" style={{ color: STATUS.info }}>
          ⧗ {L('Učíte se', 'Learning')}: {days(tr.daysLeft)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1 text-center">
            <Stat
              label={GOLD}
              value={
                <>
                  <Coin size={10} /> {fmt(cost)}
                </>
              }
              bad={game.gold < cost}
            />
            <Stat label={L('čas', 'time')} value={`⧗ ${days(d)}`} />
            <Stat label={L('body', 'points')} value={`● ${pointCost(id)}`} bad={pointsLeft(game) < pointCost(id)} />
          </div>
          <Btn variant={why ? 'ghost' : 'brass'} disabled={!!why} onClick={() => run((s) => startSkill(s, id), 'paper')} className="w-full">
            {why || L('Naučit se', 'Learn it')}
          </Btn>
        </>
      )}
    </div>
  );
}

function Combos({ game }: { game: GameState }) {
  const on = new Set(activeCombos(game).map((c) => c.id));
  return (
    <div data-combos className="flex flex-col gap-1">
      <div className="font-display text-sm text-brass">{L('Spojení zaměření', 'Focus combos')}</div>
      <div className="text-[10px] text-ash">{L('Dvě zaměřené cesty, které se k sobě hodí, dají bonus navíc.', 'Two focus paths that fit together give an extra bonus.')}</div>
      {COMBOS.map((c) => {
        const act = on.has(c.id);
        const [a, b] = c.paths.map((p) => PATH_BY_ID[p]);
        const half = !act && (isFocus(game, a.id) || isFocus(game, b.id));
        return (
          <div
            key={c.id}
            data-combo={c.id}
            data-active={act || undefined}
            className="flex items-center gap-1.5 rounded border px-1.5 py-1"
            style={{ borderColor: act ? '#ffd27a' : half ? '#ffd27a55' : '#6b4e2c', background: act ? '#ffd27a1c' : 'transparent', opacity: act || half ? 1 : 0.6 }}
          >
            <span className="flex shrink-0 text-[13px]" aria-hidden>
              <span style={{ filter: isFocus(game, a.id) ? undefined : 'grayscale(1)' }}>{a.icon}</span>+<span style={{ filter: isFocus(game, b.id) ? undefined : 'grayscale(1)' }}>{b.icon}</span>
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[11px] font-semibold" style={{ color: act ? '#ffd27a' : '#e9dcc0' }}>
                {act ? '✦ ' : ''}
                {c.name}
              </span>
              <span className="block text-[10px] text-ash">{c.effect}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Rule({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="flex gap-1.5">
      <span className="w-4 shrink-0 text-center font-bold text-brass">{icon}</span>
      <span>{text}</span>
    </div>
  );
}

function Stat({ label, value, bad }: { label: string; value: React.ReactNode; bad?: boolean }) {
  return (
    <div className="rounded border border-slate-edge bg-[#1a1009] py-1">
      <div className="flex items-center justify-center gap-0.5 font-mono text-[12px] font-bold" style={{ color: bad ? '#ff8a7a' : '#fff6dd' }}>
        {value}
      </div>
      <div className="text-[9px] uppercase text-ash">{label}</div>
    </div>
  );
}

export function SkillsView() {
  const game = useGame((s) => s.game);
  const [sel, setSel] = useState<SkillId | null>(null);
  const [help, setHelp] = useState(false);
  const pick = useCallback((id: SkillId) => {
    setSel(id);
    setHelp(false);
  }, []);
  const close = useCallback(() => {
    setSel(null);
    setHelp(false);
  }, []);
  const [focusOn, setFocusOn] = useState<{ id: SkillId | PathId; n: number } | null>(null);
  const jump = (id: SkillId | PathId) => setFocusOn((o) => ({ id, n: (o?.n ?? 0) + 1 }));
  const sk = game.skills;
  const left = pointsLeft(game);
  const total = pointsTotal(game);
  const war = pointsForWar(game);
  const nSlots = slots(game);
  const training = sk?.training ?? [];
  return (
    <div data-tut="skills" className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden p-1.5 tab:gap-2 tab:p-2">
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-slate-edge wood-band px-2 py-1">
        <span className="font-display text-base text-brass tab:text-lg">{L('Strom dovedností', 'Skill tree')}</span>
        <InfoTip>
          {L(
            'Jeden velký strom: uprostřed vaše dílna, z ní vyrůstá osm cest, každá se větví jinak. Zvolte si až tři zaměření — můžete stavět víc stylů najednou. Body dovedností přibývají (2 za každé 3 dny), takže za válku otevřete jen část stromu: vybírejte, co se vám hodí.',
            'One big tree: your workshop in the middle, eight paths growing out of it, each branching differently. Pick up to three focuses — you can build several styles at once. Skill points keep coming (2 every 3 days), so a war opens only part of the tree: choose what suits you.',
          )}
        </InfoTip>
        <button
          type="button"
          data-skill-help
          onClick={() => {
            setSel(null);
            setHelp((h) => !h);
          }}
          className={cx('rounded px-2 py-0.5 text-[11px]', help ? 'btn-brass font-semibold' : 'btn-ghost')}
        >
          📖 {L('Pravidla a komba', 'Rules & combos')}
        </button>
        <span
          data-points
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px]"
          style={{ background: left ? '#e8b04a2a' : '#6b4e2c44', color: left ? '#ffd27a' : '#d2be96' }}
          title={L(`Získáno ${total} z ${war} bodů za celou válku`, `${total} of ${war} points earned for the whole war`)}
        >
          ● <b className="font-mono text-sm">{left}</b> {L('volné body', 'free points')}
          <span className="text-ash">
            · {total}/{war} {L('za válku', 'per war')}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-1 text-[11px]">
          {PATHS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => jump(p.id)}
              title={p.name}
              className="rounded px-1 py-0.5 font-semibold hover:brightness-125"
              style={{ background: `${p.color}${isFocus(game, p.id) ? '40' : '14'}`, color: p.color, boxShadow: isFocus(game, p.id) ? `inset 0 0 0 1px ${p.color}` : undefined }}
            >
              {isFocus(game, p.id) && '★ '}
              {p.icon}
              {isFocus(game, p.id) && <span className="hidden tab:inline"> {p.name}</span>}
            </button>
          ))}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-1 text-[11px]">
          <span className="text-ash">{L('Učení', 'Learning')}:</span>
          {Array.from({ length: nSlots }, (_, i) => {
            const t = training[i];
            return t ? (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setSel(t.id);
                  jump(t.id);
                }}
                className="flex items-center gap-1 rounded border px-1 py-0.5"
                style={{ borderColor: `${STATUS.info}88`, color: STATUS.info }}
              >
                <Ring value={t.daysTotal - t.daysLeft} max={t.daysTotal} size={20} color={STATUS.info} />
                <span className="max-w-[90px] truncate text-parchment">{SKILL_BY_ID[t.id].name}</span>
                <span className="font-mono">{t.daysLeft}d</span>
              </button>
            ) : (
              <span key={i} className="rounded border border-dashed px-1.5 py-0.5" style={{ borderColor: '#f0a24a88', color: '#ffc06a' }}>
                {L('volné místo', 'free slot')}
              </span>
            );
          })}
        </span>
      </div>
      <PathSlots game={game} onJump={jump} />
      <div className="flex min-h-0 flex-1 gap-2">
        <ZoomPane game={game} sel={sel} onPick={pick} focusOn={focusOn} />
        {(sel || help) && (
          <aside className="hidden w-[240px] shrink-0 flex-col overflow-y-auto rounded-md border border-slate-edge bg-[#1a1009] p-2 tab:flex desk:w-[290px]">
            <Detail id={sel} game={game} onClose={close} />
          </aside>
        )}
      </div>
      {(sel || help) && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-40 max-h-[calc(var(--app-h,100vh)*0.58)] overflow-y-auto rounded-t-lg border-t-2 border-brass bg-[#1a1009] p-2 shadow-2xl tab:hidden">
          <Detail id={sel} game={game} onClose={close} />
        </div>
      )}
    </div>
  );
}

/** Non-interactive thumbnail of the whole tree (Management card). */
export function SkillTreeMini({ game }: { game: GameState }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const upd = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const s = Math.min(size.w, size.h) / (WORLD * 0.96);
  return (
    <div ref={box} className="pointer-events-none relative min-h-[140px] flex-1 overflow-hidden" aria-hidden>
      {s > 0 && (
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${(size.w - WORLD * s) / 2}px, ${(size.h - WORLD * s) / 2}px) scale(${s})` }}>
          <TreeWorld game={game} sel={null} names={false} onPick={noop} />
        </div>
      )}
    </div>
  );
}
