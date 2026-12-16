import { useGame } from '../store/gameStore';
import { SECTION } from '../theme';
import { Modal } from './ui';

const GROUPS: { title: string; color: string; keys: [string, string][] }[] = [
  {
    title: 'Sekce',
    color: '#5aa9e6',
    keys: [
      ['1', `${SECTION.map.name}`],
      ['2', `${SECTION.workshop.name}`],
      ['3', `${SECTION.diplomacy.name}`],
      ['4', `${SECTION.management.name}`],
    ],
  },
  {
    title: 'Den',
    color: '#d4a359',
    keys: [
      ['Enter', 'Ukončit den / zavřít ranní hlášení'],
      ['1–4', 'V okně události vybere volbu'],
      ['Esc', 'Zavřít okno'],
    ],
  },
  {
    title: 'Ostatní',
    color: '#56c28a',
    keys: [
      ['J', 'Zápisník'],
      ['M', 'Ztlumit / zapnout zvuk'],
      ['?', 'Tento přehled'],
    ],
  },
];

export function KeyHelp() {
  const show = useGame((s) => s.showKeys);
  const setShow = useGame((s) => s.setShowKeys);
  if (!show) return null;
  return (
    <Modal onClose={() => setShow(false)} z="z-[70]">
      <div className="flex items-center border-b border-slate-edge bg-[#12151b] px-3 py-2">
        <span className="flex-1 font-display text-brass">⌨ Klávesové zkratky</span>
        <button type="button" className="grid h-8 w-8 place-items-center text-ash hover:text-parchment" onClick={() => setShow(false)} title="Zavřít (Esc)" aria-label="Zavřít">
          ✕
        </button>
      </div>
      <div className="grid gap-3 overflow-y-auto p-3 sm:grid-cols-3">
        {GROUPS.map((g) => (
          <section key={g.title}>
            <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: g.color }}>
              {g.title}
            </h3>
            <ul className="space-y-1 text-[11px]">
              {g.keys.map(([k, d]) => (
                <li key={k + d} className="flex items-center gap-2">
                  <kbd className="min-w-[28px] rounded border border-b-2 px-1.5 py-0.5 text-center font-mono text-[10px] text-parchment" style={{ borderColor: `${g.color}88`, background: `${g.color}14` }}>
                    {k}
                  </kbd>
                  <span className="text-parchment/85">{d}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="border-t border-slate-edge px-3 py-2 text-[10px] text-ash">Zkratky nefungují při psaní do políček. Na dotykových zařízeních vše ovládáte klepnutím.</p>
    </Modal>
  );
}
