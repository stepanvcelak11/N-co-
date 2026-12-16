// Small, purpose-built charts. Faction data marks use a CVD-checked pair
// (validated against the panel surface): crimson #cf4f3c vs teal #24a89a.
import { useState } from 'react';
import { CATALOG } from '../engine/catalog';
import { FACTION_INFO } from '../engine/campaign';
import type { BattleReport, Faction, ForcePart, LedgerDay } from '../engine/types';
import { ItemIcon } from './icons';

export const CHART: Record<Faction, string> = { EMPIRE: '#cf4f3c', ALLIANCE: '#24a89a' };
export const CHART_TROOPS: Record<Faction, string> = { EMPIRE: '#7d3a31', ALLIANCE: '#1f6660' };
const fmt = (n: number) => Math.round(n).toLocaleString('cs-CZ');
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

function partLabel(p: ForcePart): string {
  if (p.kind === 'TROOPS') return 'Vojsko, morálka a opevnění';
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
    { f: att, role: 'útok', total: report.powerAttacker },
    { f: def, role: 'obrana', total: report.powerDefender },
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
              {mine > 0 && <span className="text-ash">· vaše zboží {Math.round((mine / sum) * 100)} %</span>}
              {report.losses && <span className="ml-auto text-ash">ztráty −{report.losses[f]} %</span>}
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
                      <div key={key} className="relative grid h-full w-[18px] shrink-0 place-items-center rounded border border-dashed border-[#ff6a4d]/80" title={`${partLabel(p)} — rozpadlo se`} onMouseEnter={() => setHover(key)} onMouseLeave={() => setHover(null)}>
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
                      title={`${partLabel(p)}: ${fmt(p.power)}${p.player > 0 ? ` · od vás ${Math.round(p.player * 100)} %` : ''}${p.sabotaged ? ' · SABOTOVÁNO' : ''}`}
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
            return `${partLabel(p)}: ${fmt(p.power)} síly${p.player > 0 ? ` · ${Math.round(p.player * 100)} % z vaší manufaktury` : ''}${p.sabotaged ? ' · vaše sabotáž' : ''}${p.shattered ? ' · rozpadlo se v boji' : ''}`;
          })()}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[9px] text-ash">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-3 rounded-sm" style={{ background: CHART_TROOPS[att] }} /> vojsko
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-3 rounded-sm" style={{ background: CHART[att] }} /> výzbroj
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-3 rounded-sm border-b-[3px] border-brass bg-slate-edge" /> od vás
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-3 rounded-sm bg-[repeating-linear-gradient(135deg,#f0a040_0_2px,transparent_2px_4px)]" /> sabotáž
        </span>
      </div>
    </div>
  );
}

/** Daily income (up) vs expenses (down), last N days, with hover readout. */
export function LedgerChart({ ledger, days = 14, height = 110 }: { ledger: LedgerDay[]; days?: number; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const data = ledger.slice(-days);
  if (!data.length) return <p className="text-[11px] italic text-ash">Účetní kniha je zatím prázdná.</p>;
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
        <span className="rounded-full bg-slate-raised px-1.5 font-semibold text-parchment">{h.day}. den</span>
        <span className="font-mono text-[#4cc38a]">+{fmt(h.income)}</span>
        <span className="font-mono text-[#e5584a]">−{fmt(h.expenses)}</span>
        <span className={cx('rounded px-1 font-mono font-semibold', net >= 0 ? 'bg-[#4cc38a22] text-[#4cc38a]' : 'bg-[#e5584a22] text-[#f0a69c]')}>
          = {net >= 0 ? '+' : ''}
          {fmt(net)} zl.
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" onMouseLeave={() => setHover(null)}>
        <rect x={PAD} y="0" width={W - PAD} height={mid} fill="#4cc38a" opacity="0.04" />
        <rect x={PAD} y={mid} width={W - PAD} height={mid} fill="#e5584a" opacity="0.04" />
        <text x={PAD - 3} y="9" textAnchor="end" fontSize="10" fill="#4cc38a">+{short(max)}</text>
        <text x={PAD - 3} y={mid + 3} textAnchor="end" fontSize="10" fill="#8b909c">0</text>
        <text x={PAD - 3} y={height - 2} textAnchor="end" fontSize="10" fill="#e5584a">−{short(max)}</text>
        {data.map((d, i) => {
          const x = PAD + (off + i) * bw + 1.5;
          const w = Math.max(2, bw - 3);
          const hi = (d.income / max) * (mid - 6);
          const he = (d.expenses / max) * (mid - 6);
          const dim = hover !== null && hover !== i;
          return (
            <g key={d.day} opacity={dim ? 0.4 : 1}>
              {hi > 0 && <rect x={x} y={mid - hi} width={w} height={hi} rx="1.5" fill="#4cc38a" />}
              {he > 0 && <rect x={x} y={mid} width={w} height={he} rx="1.5" fill="#e5584a" />}
              <rect x={PAD + (off + i) * bw} y="0" width={bw} height={height} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
            </g>
          );
        })}
        <line x1={PAD} x2={W} y1={mid} y2={mid} stroke="#8b909c" strokeWidth="1" />
        {data.length > 1 && <polyline points={netPts} fill="none" stroke="#f2c14e" strokeWidth="1.5" strokeLinejoin="round" pointerEvents="none" />}
        {data.map((d, i) => (
          <circle key={d.day} cx={PAD + (off + i) * bw + bw / 2} cy={y(d.income - d.expenses)} r={hover === i ? 3 : 2} fill="#f2c14e" stroke="#0d0f12" strokeWidth="0.8" pointerEvents="none" />
        ))}
      </svg>
      <div className="flex justify-between text-[9px] text-ash">
        <span>{data[0].day}. den</span>
        <span className="flex gap-2">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-sm bg-[#4cc38a]" /> příjmy
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-sm bg-[#e5584a]" /> výdaje
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-0.5 w-3 bg-[#f2c14e]" /> zisk dne
          </span>
        </span>
        <span>{data[data.length - 1].day}. den</span>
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
        <path d="M5 28a22 22 0 0144 0" fill="none" stroke="#2a2f3a" strokeWidth="5" strokeLinecap="round" />
        <path d="M5 28a22 22 0 0144 0" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} className="transition-[stroke-dasharray] duration-700" />
        <line x1="27" y1="28" x2={nx} y2={ny} stroke="#e8e2d4" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="27" cy="28" r="2.2" fill="#e8e2d4" />
      </svg>
      <div className={`-mt-0.5 font-mono text-[11px] leading-none ${danger ? 'animate-pulse text-[#f0a69c]' : 'text-parchment'}`}>{Math.round(v)}</div>
      <div className="text-[9px] uppercase tracking-wide text-ash">{label}</div>
    </div>
  );
}

/** Circular progress ring with content in the middle. */
export function Ring({ value, max, size = 44, color = '#d4a359', children }: { value: number; max: number; size?: number; color?: string; children?: React.ReactNode }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const p = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 44 44" width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="#2a2f3a" strokeWidth="3.5" />
        <circle cx="22" cy="22" r={r} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${p * c} ${c}`} className="transition-[stroke-dasharray] duration-500" />
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}
