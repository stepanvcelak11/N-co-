import { useState, type ReactNode } from 'react';
import { L, num } from '../i18n';
import { STATUS, useAccent, type StatusKind } from '../theme';

export const fmt = num;

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function Panel({ title, right, children, className, bodyClass, accent, icon }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; accent?: string; icon?: ReactNode }) {
  const section = useAccent();
  const a = accent ?? section ?? '#e8b04a';
  return (
    <section className={cx('frame flex min-h-0 flex-col rounded-md', className)} style={{ ['--acc' as string]: a }}>
      {title !== undefined && (
        <header className="plaque z-[2] flex shrink-0 items-center justify-between gap-2 rounded-t-md px-2 py-1 tab:px-3 tab:py-1.5" style={{ ['--acc-glow' as string]: `${a}77` }}>
          <h2 className="plaque-title flex min-w-0 items-center gap-1.5 truncate font-display text-[13px] font-bold tab:text-[16px]">
            <span className="gem" aria-hidden />
            {icon && <span className="shrink-0 text-sm leading-none">{icon}</span>}
            <span className="truncate">{title}</span>
          </h2>
          {right}
        </header>
      )}
      <div className={cx('frame-body min-h-0 flex-1', title !== undefined && 'pt-1', bodyClass ?? 'p-2 tab:p-3')}>{children}</div>
    </section>
  );
}

type BtnVariant = 'brass' | 'ghost' | 'danger' | 'empire' | 'alliance' | 'warn';
const btnStyles: Record<BtnVariant, string> = {
  brass: 'btn-brass font-semibold',
  ghost: 'btn-ghost',
  danger: 'btn-bevel bg-empire/20 text-[#f0a69c] hover:bg-empire/35 border-empire/60',
  empire: 'btn-bevel bg-empire/25 text-[#f3c0b8] hover:bg-empire/40 border-empire/70',
  alliance: 'btn-bevel bg-alliance/25 text-[#b5e6d1] hover:bg-alliance/40 border-alliance/70',
  warn: 'btn-bevel bg-warn/20 text-[#f5c08f] hover:bg-warn/35 border-warn/60',
};

export function Btn({ children, onClick, variant = 'ghost', disabled, className, title, small }: { children: ReactNode; onClick?: () => void; variant?: BtnVariant; disabled?: boolean; className?: string; title?: string; small?: boolean }) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'inline-flex select-none items-center justify-center gap-1 rounded border transition-colors active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55',
        small ? 'min-h-[30px] px-2 text-[11px] tab:min-h-[30px]' : 'min-h-[40px] px-2.5 text-xs tab:min-h-[36px] tab:text-[13px]',
        btnStyles[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Meter({ value, max = 100, color, label, right, thin }: { value: number; max?: number; color: string; label?: ReactNode; right?: ReactNode; thin?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="w-full">
      {(label || right) && (
        <div className="mb-0.5 flex justify-between text-[10px] text-ash tab:text-[11px]">
          <span>{label}</span>
          <span className="font-mono text-parchment">{right}</span>
        </div>
      )}
      <div className={cx('w-full overflow-hidden rounded-sm bg-[#0f0905] ring-1 ring-slate-edge', thin ? 'h-1' : 'h-1.5 tab:h-2')}>
        <div className="h-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function Tag({ children, color = '#d2be96', title }: { children: ReactNode; color?: string; title?: string }) {
  return (
    <span title={title} className="inline-flex items-center whitespace-nowrap rounded-sm border px-1 py-px text-[10px] uppercase leading-tight tracking-wide tab:text-[10px]" style={{ color, borderColor: `${color}66`, background: `${color}14` }}>
      {children}
    </span>
  );
}

export function Seg<T extends string>({ value, options, onChange, className }: { value: T; options: { value: T; label: ReactNode; color?: string }[]; onChange: (v: T) => void; className?: string }) {
  const section = useAccent() ?? '#e8b04a';
  return (
    <div role="group" className={cx('flex w-full overflow-hidden rounded-md border border-[#0d0804] bg-[#1a1009] p-0.5 shadow-[inset_0_2px_4px_#000a,0_0_0_1px_#6b4e2c88]', className)}>
      {options.map((o) => (
        <button
          type="button"
          aria-pressed={value === o.value}
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx('min-h-[32px] flex-1 whitespace-nowrap rounded px-1.5 text-[10px] transition-colors tab:text-xs', value === o.value ? 'font-bold' : 'text-ash hover:bg-[#ffffff0d] hover:text-parchment')}
          style={
            value === o.value
              ? {
                  color: '#fff6dd',
                  background: `linear-gradient(180deg, color-mix(in srgb, ${o.color ?? section} 55%, #3a2614), color-mix(in srgb, ${o.color ?? section} 25%, #1a1009))`,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,.2), 0 0 10px -2px ${o.color ?? section}, 0 0 0 1px ${o.color ?? section}`,
                  textShadow: '0 1px 0 #000',
                }
              : o.color
                ? { color: `${o.color}cc` }
                : undefined
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Sparkline({ data, width = 80, height = 22, color = '#e8b04a' }: { data: number[]; width?: number; height?: number; color?: string }) {
  if (data.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * (width - 4) + 2, height - 3 - ((v - min) / span) * (height - 6)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  const rising = data[data.length - 1] >= data[data.length - 2];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible" aria-hidden>
      <path d={`${d} L${last[0]},${height} L2,${height} Z`} fill={color} opacity={0.08} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.4} strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={2.2} fill={rising ? '#f08a24' : '#34b98b'} />
    </svg>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-3 text-center text-[11px] italic text-ash tab:text-xs">{children}</p>;
}

export function Modal({ children, onClose, wide, z = 'z-40' }: { children: ReactNode; onClose?: () => void; wide?: boolean; z?: string }) {
  return (
    <div className={cx('modal-backdrop safe-fixed fixed inset-0 flex items-center justify-center p-2 tab:p-6', z)} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={cx('frame modal-in flex max-h-full w-full flex-col overflow-hidden rounded-lg', wide ? 'max-w-4xl' : 'max-w-2xl')}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

/** Small coloured status label: reads at a glance instead of by text. */
export function Pill({ kind = 'info', color, children, title, solid }: { kind?: StatusKind; color?: string; children: ReactNode; title?: string; solid?: boolean }) {
  const c = color ?? STATUS[kind];
  return (
    <span
      title={title}
      className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-px font-mono text-[10px] font-semibold leading-tight tab:text-[11px]"
      style={solid ? { background: c, color: '#120b06' } : { color: c, background: `${c}22`, boxShadow: `inset 0 0 0 1px ${c}55` }}
    >
      {children}
    </span>
  );
}

/** Deadline pill: green → amber → red as the day approaches. */
export function DeadlinePill({ days }: { days: number }) {
  const kind: StatusKind = days <= 1 ? 'bad' : days <= 2 ? 'warn' : 'good';
  return (
    <Pill kind={kind} solid={days <= 1} title={L('Zbývající dny do termínu', 'Days left until the deadline')}>
      ⏳ {days <= 0 ? L('dnes', 'today') : `${days} d`}
    </Pill>
  );
}

/** Small ⓘ toggle that hides an explanation until it is asked for. */
export function InfoTip({ children, label, className }: { children: ReactNode; label?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={cx('inline', className)}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        aria-expanded={open}
        title={L('Vysvětlení', 'Explanation')}
        className={cx('ml-1 inline-flex h-4 min-w-4 items-center justify-center gap-0.5 rounded-full px-1 align-middle text-[10px] font-semibold leading-none', open ? 'bg-brass text-coal' : 'text-brass ring-1 ring-brass/50 hover:bg-brass/15')}
      >
        ⓘ{label && <span className="font-normal">{label}</span>}
      </button>
      {open && <span className="mt-1 block rounded border border-slate-edge bg-[#1a1009] px-1.5 py-1 text-[10px] leading-snug text-ash tab:text-[11px]">{children}</span>}
    </span>
  );
}
