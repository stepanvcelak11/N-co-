import { useGame } from '../store/gameStore';
import { SECTION } from '../theme';
import { Modal } from './ui';
import { L } from '../i18n';

const GROUPS: { title: string; color: string; keys: [string, string][] }[] = [
  {
    title: L('Sekce', "Sections"),
    color: '#6fa8d6',
    keys: [
      ['1', `${SECTION.map.name}`],
      ['2', `${SECTION.workshop.name}`],
      ['3', `${SECTION.diplomacy.name}`],
      ['4', `${SECTION.management.name}`],
      ['5', `${SECTION.town.name}`],
    ],
  },
  {
    title: L('Den', 'Day'),
    color: '#e8b04a',
    keys: [
      ['Enter', L('Ukončit den / zavřít ranní hlášení', "End day / close the morning report")],
      ['1–4', L('V okně události vybere volbu', "Picks an option in the event window")],
      ['Esc', L('Zavřít okno', "Close window")],
    ],
  },
  {
    title: L('Ostatní', "Other"),
    color: '#46d690',
    keys: [
      ['J', L('Zápisník', "Journal")],
      ['M', L('Ztlumit / zapnout zvuk', 'Mute / unmute sound')],
      ['?', L('Tento přehled', "This overview")],
    ],
  },
];

export function KeyHelp() {
  const show = useGame((s) => s.showKeys);
  const setShow = useGame((s) => s.setShowKeys);
  if (!show) return null;
  return (
    <Modal onClose={() => setShow(false)} z="z-[70]">
      <div className="flex items-center border-b border-slate-edge bg-[#22160c] px-3 py-2">
        <span className="flex-1 font-display text-brass">{L('⌨ Klávesové zkratky', "⌨ Keyboard shortcuts")}</span>
        <button type="button" className="grid h-8 w-8 place-items-center text-ash hover:text-parchment" onClick={() => setShow(false)} title={L("Zavřít (Esc)", "Close (Esc)")} aria-label={L("Zavřít", "Close")}>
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
                  <span className="text-parchment/95">{d}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="border-t border-slate-edge px-3 py-2 text-[10px] text-ash">{L('Zkratky nefungují při psaní do políček. Na dotykových zařízeních vše ovládáte klepnutím.', "Shortcuts don't work while typing in fields. On touch devices you control everything by tapping.")}</p>
    </Modal>
  );
}
