// A small strip "what your skills do here", shown in the views where they act.
import { perks, type PerkArea } from '../engine/skills';
import type { GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import { L } from '../i18n';

export function SkillPerks({ game, area, className }: { game: GameState; area: PerkArea; className?: string }) {
  const setView = useGame((s) => s.setView);
  const list = perks(game, area);
  if (!list.length) return null;
  return (
    <button
      type="button"
      data-perks={area}
      onClick={() => setView('skills')}
      title={L('Účinky vašich dovedností — otevřít Strom dovedností', 'Your skill effects — open the Skill tree')}
      className={`flex w-full flex-wrap items-center gap-1 rounded border border-[#f27ad066] bg-[#f27ad012] px-1.5 py-1 text-left text-[10px] hover:bg-[#f27ad022] tab:text-[11px] ${className ?? ''}`}
    >
      <span className="font-semibold text-[#f27ad0]">✦ {L('Dovednosti', 'Skills')}:</span>
      {list.map((p) => (
        <span key={p.text} className="whitespace-nowrap rounded bg-[#120b06aa] px-1 text-parchment">
          {p.icon} {p.text}
        </span>
      ))}
    </button>
  );
}
