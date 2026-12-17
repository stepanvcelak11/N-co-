import { useState } from 'react';
import { createPortal } from 'react-dom';
import { PACK_IDS, START_PACKS } from '../engine/variety';
import type { StartPackId } from '../engine/types';
import { L } from '../i18n';
import { Modal, cx } from './ui';

function Medal({ icon, color, size = 44 }: { icon: string; color: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.5,
        color,
        background: `radial-gradient(circle at 35% 30%, ${color}55, ${color}18 60%, #120b06 100%)`,
        boxShadow: `inset 0 0 0 2px ${color}aa, 0 2px 6px #000a`,
      }}
      aria-hidden
    >
      {icon}
    </span>
  );
}

/** Compact chooser: shows the chosen start and opens the showcase of all ten. */
export function PackPicker({ value, onChange }: { value?: StartPackId; onChange: (p?: StartPackId) => void }) {
  const [open, setOpen] = useState(false);
  const p = value ? START_PACKS[value] : null;
  return (
    <>
      <button
        type="button"
        data-pack-open
        onClick={() => setOpen(true)}
        className="flex min-h-[48px] w-full items-center gap-2 rounded border border-brass/60 bg-coal/50 px-2 py-1 text-left hover:border-brass"
      >
        {p ? (
          <>
            <Medal icon={p.icon} color={p.color} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-[13px] leading-tight text-brass">{p.name}</span>
              <span className="block truncate text-[10px] text-parchment/90">
                <span className="text-[#5fd39a]">+ {p.pros[0]}</span> · <span className="text-[#f08a7a]">− {p.cons[0]}</span>
              </span>
            </span>
          </>
        ) : (
          <>
            <span className="flex shrink-0 -space-x-2">
              {PACK_IDS.slice(0, 5).map((id) => (
                <Medal key={id} icon={START_PACKS[id].icon} color={START_PACKS[id].color} size={26} />
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[13px] leading-tight text-parchment">{L('Vyberte začátek', 'Choose your start')}</span>
              <span className="block text-[10px] text-ash">{L(`${PACK_IDS.length} možností · nepovinné`, `${PACK_IDS.length} options · optional`)}</span>
            </span>
          </>
        )}
        <span className="shrink-0 text-[11px] text-brass">{L('přehlídka ▸', 'showcase ▸')}</span>
      </button>
      {open && createPortal(<PackShowcase value={value} onPick={(v) => { onChange(v); setOpen(false); }} onClose={() => setOpen(false)} />, document.getElementById('root') ?? document.body)}
    </>
  );
}

/** All starting packages side by side, each with its story, gains and costs. */
export function PackShowcase({ value, onPick, onClose }: { value?: StartPackId; onPick: (p?: StartPackId) => void; onClose: () => void }) {
  return (
    <Modal onClose={onClose} wide z="z-[70]">
      <div className="wood-band flex items-center gap-2 border-b border-[#8a6a3a] px-3 py-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base leading-tight text-brass tab:text-xl">{L('Čím začnete', 'How you start')}</h2>
          <p className="text-[10px] text-parchment/90 tab:text-xs">{L('Každý začátek něco dá a něco vezme. Vyberte jeden, nebo začněte s čistým štítem.', 'Every start gives something and takes something. Pick one, or start with a clean slate.')}</p>
        </div>
        <button type="button" onClick={onClose} className="min-h-[40px] rounded border border-slate-edge px-3 text-sm text-ash hover:text-parchment" aria-label={L('Zavřít', 'Close')}>
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2 tab:p-3">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 desk:grid-cols-4">
          {PACK_IDS.map((id, i) => {
            const p = START_PACKS[id];
            const on = value === id;
            return (
              <li key={id} className="animate-[fadeIn_.3s_ease-out_both]" style={{ animationDelay: `${i * 35}ms` }}>
                <button
                  type="button"
                  data-pack={id}
                  aria-pressed={on}
                  onClick={() => onPick(id)}
                  className={cx(
                    'relative flex h-full w-full flex-col overflow-hidden rounded border text-left transition-transform hover:-translate-y-0.5',
                    on ? 'border-brass bg-brass/10' : 'border-slate-edge bg-coal/40 hover:border-brass/60',
                  )}
                  style={on ? { boxShadow: `0 0 0 2px #e8b04a, 0 0 18px ${p.color}55` } : undefined}
                >
                  <span className="flex items-center gap-2 px-2 pb-1 pt-2" style={{ background: `linear-gradient(180deg, ${p.color}30, transparent)` }}>
                    <Medal icon={p.icon} color={p.color} />
                    <span className="min-w-0">
                      <span className="block font-display text-[13px] leading-tight tab:text-[15px]" style={{ color: on ? '#e8b04a' : '#f3e6c8' }}>
                        {p.name}
                      </span>
                      <span className="block text-[10px] italic leading-snug text-ash">{p.story}</span>
                    </span>
                  </span>
                  <span className="flex flex-1 flex-col gap-0.5 px-2 pb-2 pt-1 text-[11px] leading-snug">
                    {p.pros.map((t) => (
                      <span key={t} className="flex gap-1 text-[#7fe0ae]">
                        <b className="w-3 shrink-0 text-center">+</b>
                        {t}
                      </span>
                    ))}
                    {p.cons.map((t) => (
                      <span key={t} className="flex gap-1 text-[#f39a8a]">
                        <b className="w-3 shrink-0 text-center">−</b>
                        {t}
                      </span>
                    ))}
                  </span>
                  {on && <span className="absolute right-1 top-1 rounded-full bg-brass px-1.5 text-[10px] font-semibold text-coal">✓ {L('vybráno', 'chosen')}</span>}
                </button>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-pressed={!value}
              onClick={() => onPick(undefined)}
              className={cx('flex h-full min-h-[96px] w-full flex-col items-center justify-center gap-1 rounded border border-dashed p-2 text-center', !value ? 'border-brass text-brass' : 'border-slate-edge text-ash hover:text-parchment')}
            >
              <span className="font-display text-[13px]">{L('Čistý štít', 'Clean slate')}</span>
              <span className="text-[10px] leading-snug">{L('Bez výhod i závazků', 'No perks, no strings')}</span>
            </button>
          </li>
        </ul>
      </div>
    </Modal>
  );
}
