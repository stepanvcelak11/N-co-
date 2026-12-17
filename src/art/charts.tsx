// Small, purpose-built charts. Faction data marks use a CVD-checked pair
// (validated against the panel surface): crimson #ef5a44 vs teal #1fc4ae.
import { useState } from 'react';
import { L, GOLD, dayN, num } from '../i18n';
import { CATALOG } from '../engine/catalog';
import { FACTION_INFO } from '../engine/campaign';
import type { BattleReport, Faction, ForcePart, LedgerDay } from '../engine/types';
import { ItemIcon } from './icons';

export const CHART: Record<Faction, string> = { EMPIRE: '#ef5a44', ALLIANCE: '#1fc4ae' };
export const CHART_TROOPS: Record<Faction, string> = { EMPIRE: '#7d3a31', ALLIANCE: '#1f6660' };
const fmt = num;
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

function partLabel(p: ForcePart): string {
  if (p.kind === 'TROOPS') return L('Vojsko, morálka a opevnění', 'Troops, morale and fortifications');
  return CATALOG[p.kind].name;
}

/** Two stacked bars comparing what each side brought to today's fight. */
export function ForceBars({ report, compact = false }: { report: BattleReport; compact?: boolean }) {
  const [hover, setHover] = useState<string | null>(null);
  if (!report.forces) return null;
  const att = report.attacker;
  const def: Faction = att === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
  const max = Math.max(report.powerAttacker, report.powerDefender, 1);
  const rows: { f: Faction; role: string; total: number }[] = [
    { f: att, role: L('útok', 'attack'), total: report.powerAttacker },
    { f: def, role: L('obrana', 'defence'), total: report.powerDefender },
  ];
  const h = compact ? 18 : 24;
  return (
    <div className="space-y-1.5">
      {rows.map(({ f, role, total }) => {
        const parts = report.forces![f];
        const sum = parts.reduce((a, p) => a + p.power, 0) || 1;
        const widthPct = (total / max) * 100;
        const mine = parts.reduce((a, p) => a + p.power * p.player, 0);
        return (
          <div key={f}>
            <div className="mb-0.5 flex items-baseline gap-1.5 text-[10px]">
              <span className="font-semibold uppercase tracking-wide text-parchment">
                <span className="mr-1 inline-block h-2 w-2 rounded-sm align-middle" style={{ background: CHART[f] }} />
                {FACTION_INFO[f].short} · {role}
              </span>
              <span className="font-mono text-parchment">{fmt(total)}</span>
              {mine > 0 && <span className="text-ash">· {L('vaše zboží', 'your goods')} {Math.round((mine / sum) * 100)} %</span>}
              {report.losses && <span className="ml-auto text-ash">{L('ztráty', 'losses')} −{report.losses[f]} %</span>}
            </div>
            <div className="flex w-full" style={{ height: h }}>
              <div className="flex h-full gap-[2px]" style={{ width: `${widthPct}%` }}>
                {parts.map((p, i) => {
                  const w = (p.power / sum) * 100;
                  const key = `${f}-${i}`;
                  const isTroops = p.kind === 'TROOPS';
                  const fill = isTroops ? CHART_TROOPS[f] : CHART[f];
                  if (p.shattered && p.power <= 0)
                    return (
                      <div key={key} className="relative grid h-full w-[18px] shrink-0 place-items-center rounded border border-dashed border-[#ff6a4d]/80" title={`${partLabel(p)} — ${L('rozpadlo se', 'fell apart')}`} onMouseEnter={() => setHover(key)} onMouseLeave={() => setHover(null)}>
                        {p.kind !== 'TROOPS' && <ItemIcon id={p.kind} size={14} broken />}
                      </div>
                    );
                  return (
                    <div
                      key={key}
                      className="relative h-full min-w-[3px] overflow-hidden first:rounded-l last:rounded-r"
                      style={{ width: `${w}%`, background: fill, opacity: hover && hover !== key ? 0.55 : 1 }}
                      onMouseEnter={() => setHover(key)}
                      onMouseLeave={() => setHover(null)}
                      title={`${partLabel(p)}: ${fmt(p.power)}${p.player > 0 ? ` · ${L('od vás', 'from you')} ${Math.round(p.player * 100)} %` : ''}${p.sabotaged ? L(' · SABOTOVÁNO', ' · SABOTAGED') : ''}`}
                    >
                      {p.sabotaged && <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,#f0a040_0_3px,transparent_3px_7px)] opacity-80" />}
                      {p.player > 0 && !p.sabotaged && <div className="absolute inset-x-0 bottom-0 h-[3px] bg-brass" />}
                      {!isTroops && w > 7 && (
                        <span className="absolute inset-0 grid place-items-center">
                          <ItemIcon id={p.kind as Exclude<ForcePart['kind'], 'TROOPS'>} size={h - 6} />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })}
      {hover && (
        <p className="text-[10px] text-parchment/90">
          {(() => {
            const [f, i] = hover.split('-');
            const p = report.forces![f as Faction][Number(i)];
            return `${partLabel(p)}: ${fmt(p.power)} ${L('síly', 'power')}${p.player > 0 ? ` · ${Math.round(p.player * 100)} % ${L('z vaší manufaktury', 'from your manufactory')}` : ''}${p.sabotaged ? L(' · vaše sabotáž', ' · your sabotage') : ''}${p.shattered ? L(' · rozpadlo se v boji', ' · fell apart in battle') : ''}`;
          })()}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-ash">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-3 rounded-sm" style={{ background: CHART_TROOPS[att] }} /> {L('vojsko', 'troops')}
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-3 rounded-sm" style={{ background: CHART[att] }} /> {L('výzbroj', 'arms')}
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-3 rounded-sm border-b-[3px] border-brass bg-slate-edge" /> {L('od vás', 'from you')}
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-3 rounded-sm bg-[repeating-linear-gradient(135deg,#f0a040_0_2px,transparent_2px_4px)]" /> {L('sabotáž', 'sabotage')}
        </span>
      </div>
    </div>
  );
}

/** Daily income (up) vs expenses (down), last N days, with hover readout. */
export function LedgerChart({ ledger, days = 14, height = 110 }: { ledger: LedgerDay[]; days?: number; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const data = ledger.slice(-days);
  if (!data.length) return <p className="text-[11px] italic text-ash">{L('Účetní kniha je zatím prázdná.', 'The ledger is empty so far.')}</p>;
  const max = Math.max(1, ...data.map((d) => Math.max(d.income, d.expenses)));
  const W = 560;
  const PAD = 30; // room for the axis labels on the left
  const mid = height / 2;
  // Fixed slots so a young ledger does not draw a few huge bars; newest day on the right.
  const slots = Math.max(days, data.length);
  const bw = (W - PAD) / slots;
  const off = slots - data.length;
  const h = hover !== null ? data[hover] : data[data.length - 1];
  const net = h.income - h.expenses;
  const y = (v: number) => mid - (v / max) * (mid - 6);
  const netPts = data.map((d, i) => `${PAD + (off + i) * bw + bw / 2},${y(d.income - d.expenses)}`).join(' ');
  const short = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`);
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline gap-2 text-[10px] text-ash">
        <span className="rounded-full bg-slate-raised px-1.5 font-semibold text-parchment">{dayN(h.day)}</span>
        <span className="font-mono text-[#3fd68f]">+{fmt(h.income)}</span>
        <span className="font-mono text-[#ff5f4f]">−{fmt(h.expenses)}</span>
        <span className={cx('rounded px-1 font-mono font-semibold', net >= 0 ? 'bg-[#3fd68f22] text-[#3fd68f]' : 'bg-[#ff5f4f22] text-[#f0a69c]')}>
          = {net >= 0 ? '+' : ''}
          {fmt(net)} {GOLD}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" onMouseLeave={() => setHover(null)}>
        <rect x={PAD} y="0" width={W - PAD} height={mid} fill="#3fd68f" opacity="0.04" />
        <rect x={PAD} y={mid} width={W - PAD} height={mid} fill="#ff5f4f" opacity="0.04" />
        <text x={PAD - 3} y="9" textAnchor="end" fontSize="10" fill="#3fd68f">+{short(max)}</text>
        <text x={PAD - 3} y={mid + 3} textAnchor="end" fontSize="10" fill="#d2be96">0</text>
        <text x={PAD - 3} y={height - 2} textAnchor="end" fontSize="10" fill="#ff5f4f">−{short(max)}</text>
        {data.map((d, i) => {
          const x = PAD + (off + i) * bw + 1.5;
          const w = Math.max(2, bw - 3);
          const hi = (d.income / max) * (mid - 6);
          const he = (d.expenses / max) * (mid - 6);
          const dim = hover !== null && hover !== i;
          return (
            <g key={d.day} opacity={dim ? 0.4 : 1}>
              {hi > 0 && <rect x={x} y={mid - hi} width={w} height={hi} rx="1.5" fill="#3fd68f" />}
              {he > 0 && <rect x={x} y={mid} width={w} height={he} rx="1.5" fill="#ff5f4f" />}
              <rect x={PAD + (off + i) * bw} y="0" width={bw} height={height} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
            </g>
          );
        })}
        <line x1={PAD} x2={W} y1={mid} y2={mid} stroke="#d2be96" strokeWidth="1" />
        {data.length > 1 && <polyline points={netPts} fill="none" stroke="#ffcc4d" strokeWidth="1.5" strokeLinejoin="round" pointerEvents="none" />}
        {data.map((d, i) => (
          <circle key={d.day} cx={PAD + (off + i) * bw + bw / 2} cy={y(d.income - d.expenses)} r={hover === i ? 3 : 2} fill="#ffcc4d" stroke="#120b06" strokeWidth="0.8" pointerEvents="none" />
        ))}
      </svg>
      <div className="flex justify-between text-[10px] text-ash">
        <span>{dayN(data[0].day)}</span>
        <span className="flex gap-2">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-sm bg-[#3fd68f]" /> {L('příjmy', 'income')}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-sm bg-[#ff5f4f]" /> {L('výdaje', 'expenses')}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-0.5 w-3 bg-[#ffcc4d]" /> {L('zisk dne', 'daily profit')}
          </span>
        </span>
        <span>{dayN(data[data.length - 1].day)}</span>
      </div>
    </div>
  );
}

/** Semicircle dial, used for trust & suspicion. */
export function Dial({ value, color, label, size = 64, danger }: { value: number; color: string; label: string; size?: number; danger?: boolean }) {
  const v = Math.max(0, Math.min(100, value));
  const r = 22;
  const c = Math.PI * r;
  const a = Math.PI * (1 - v / 100);
  const nx = 27 + Math.cos(a) * (r - 4);
  const ny = 28 - Math.sin(a) * (r - 4);
  return (
    <div className="flex flex-col items-center" style={{ width: size }}>
      <svg viewBox="0 0 54 32" width={size} height={(size * 32) / 54} aria-label={`${label} ${Math.round(v)}`}>
        <path d="M5 28a22 22 0 0144 0" fill="none" stroke="#4a3420" strokeWidth="5" strokeLinecap="round" />
        <path d="M5 28a22 22 0 0144 0" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} className="transition-[stroke-dasharray] duration-700" />
        <line x1="27" y1="28" x2={nx} y2={ny} stroke="#e8e2d4" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="27" cy="28" r="2.2" fill="#e8e2d4" />
      </svg>
      <div className={`-mt-0.5 font-mono text-[11px] leading-none ${danger ? 'animate-pulse text-[#f0a69c]' : 'text-parchment'}`}>{Math.round(v)}</div>
      <div className="text-[10px] uppercase tracking-wide text-ash">{label}</div>
    </div>
  );
}

/** Circular progress ring with content in the middle. */
export function Ring({ value, max, size = 44, color = '#e8b04a', children }: { value: number; max: number; size?: number; color?: string; children?: React.ReactNode }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const p = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 44 44" width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="#4a3420" strokeWidth="3.5" />
        <circle cx="22" cy="22" r={r} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${p * c} ${c}`} className="transition-[stroke-dasharray] duration-500" />
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}

/** Gold over the whole campaign, rebuilt backwards from today's purse and the ledger. */
export function GoldJourney({ ledger, today, gold, height = 120 }: { ledger: LedgerDay[]; today: LedgerDay; gold: number; height?: number }) {
  const days = [...ledger];
  if (today.items.length > 0 && !days.some((d) => d.day === today.day)) days.push(today);
  if (days.length < 2) return null;
  const pts: { day: number; g: number }[] = [];
  let g = gold;
  for (let i = days.length - 1; i >= 0; i--) {
    pts.unshift({ day: days[i].day, g });
    g -= days[i].income - days[i].expenses;
  }
  pts.unshift({ day: days[0].day - 1, g });
  const W = 560;
  const PAD = 30;
  const H = height;
  const max = Math.max(1, ...pts.map((p) => p.g));
  const min = Math.min(0, ...pts.map((p) => p.g));
  const x = (i: number) => PAD + (i / (pts.length - 1)) * (W - PAD - 8);
  const y = (v: number) => 8 + (1 - (v - min) / (max - min)) * (H - 22);
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.g).toFixed(1)}`).join(' ');
  const area = `${x(0)},${y(Math.max(min, 0))} ${line} ${x(pts.length - 1)},${y(Math.max(min, 0))}`;
  const peak = pts.reduce((b, p, i) => (p.g > pts[b].g ? i : b), 0);
  const first = pts[0].g;
  const up = gold >= first;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={L(`Vývoj zlata od ${fmt(first)} do ${fmt(gold)}`, `Gold from ${fmt(first)} to ${fmt(gold)}`)}>
      <defs>
        <linearGradient id="gj-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffcc4d" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffcc4d" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={PAD} x2={W - 8} y1={y(min + (max - min) * f)} y2={y(min + (max - min) * f)} stroke="#6b4e2c" strokeDasharray="2 4" />
          <text x={PAD - 4} y={y(min + (max - min) * f) + 3} textAnchor="end" fontSize="10" fill="#d2be96">
            {fmt(min + (max - min) * f)}
          </text>
        </g>
      ))}
      <polygon points={area} fill="url(#gj-fill)" />
      <polyline points={line} fill="none" stroke="#ffcc4d" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx={x(peak)} cy={y(pts[peak].g)} r="4" fill="#ffcc4d" stroke="#151b28" strokeWidth="1.5" />
      <text x={Math.min(x(peak), W - 70)} y={Math.max(12, y(pts[peak].g) - 7)} fontSize="10" fill="#ffcc4d">
        ★ {fmt(pts[peak].g)}
      </text>
      <circle cx={x(pts.length - 1)} cy={y(gold)} r="3.5" fill={up ? '#3fd68f' : '#ff5f4f'} />
      <text x={PAD} y={H - 2} fontSize="10" fill="#d2be96">{dayN(pts[0].day + 1)}</text>
      <text x={W - 8} y={H - 2} fontSize="10" fill="#d2be96" textAnchor="end">{dayN(pts[pts.length - 1].day)}</text>
    </svg>
  );
}

/** Final front line: one segment per node, coloured by its owner. */
export function FrontStrip({ owners, names }: { owners: (Faction | null)[]; names: string[] }) {
  const count = (f: Faction | null) => owners.filter((o) => o === f).length;
  return (
    <div>
      <div className="flex h-5 overflow-hidden rounded border border-slate-edge">
        {owners.map((o, i) => (
          <div
            key={i}
            title={`${names[i] ?? i + 1}: ${o ? FACTION_INFO[o].short : L('neutrální', 'neutral')}`}
            className="flex-1 border-r border-coal/60 last:border-r-0"
            style={{ background: o ? CHART[o] : '#3a3f4b' }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px]">
        <span style={{ color: CHART.EMPIRE }}>■ {FACTION_INFO.EMPIRE.short} {count('EMPIRE')}</span>
        {count(null) > 0 && <span className="text-ash">■ {L('neutrální', 'neutral')} {count(null)}</span>}
        <span style={{ color: CHART.ALLIANCE }}>{FACTION_INFO.ALLIANCE.short} {count('ALLIANCE')} ■</span>
      </div>
    </div>
  );
}
