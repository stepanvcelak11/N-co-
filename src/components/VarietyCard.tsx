import type { GameState } from '../engine/types';
import { SECRET_INFO, SECRET_REWARD, TWIST_INFO, secretProgress, twistText } from '../engine/variety';
import { L, GOLD } from '../i18n';
import { fmt } from './ui';

/** The turn of the war while it lasts, and the player's secret commission with its progress. */
export function VarietyCard({ game }: { game: GameState }) {
  const t = game.twist;
  const g = game.secretGoal;
  const p = secretProgress(game);
  if (!g && !t?.active) return null;
  return (
    <div className="space-y-1">
      {t?.active && (
        <div className="flex items-start gap-2 rounded border border-[#f0a040]/60 bg-[#f0a040]/10 px-2 py-1 text-[11px] leading-snug" role="status">
          <span className="text-base text-[#f0a040]" aria-hidden>
            {TWIST_INFO[t.id].icon}
          </span>
          <span className="min-w-0">
            <b className="font-display text-[#f6c26b]">{TWIST_INFO[t.id].title}</b> <span className="text-parchment/95">{twistText(game)}</span>
          </span>
        </div>
      )}
      {g && p && (
        <div
          className="flex items-center gap-2 rounded border border-[#c08cff]/50 bg-[#c08cff]/10 px-2 py-1 text-[11px] leading-snug"
          title={`${SECRET_INFO[g.id].text(g)} ${L(`Odměna na konci války: ${SECRET_REWARD} zl.`, `Reward at the end of the war: ${SECRET_REWARD} g.`)}`}
        >
          <span className="text-base text-[#c08cff]" aria-hidden>
            {SECRET_INFO[g.id].icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] uppercase tracking-wide text-[#d9b8ff]">{L('Tajná zakázka', 'Secret commission')} · +{fmt(SECRET_REWARD)} {GOLD}</span>
            <span className="line-clamp-2 block text-parchment/95">
              <b className="font-display text-parchment">{SECRET_INFO[g.id].title}:</b> {SECRET_INFO[g.id].text(g)}
            </span>
          </span>
          <span className={p.ok ? 'shrink-0 font-mono text-[#34b98b]' : 'shrink-0 font-mono text-[#d9b8ff]'}>
            {p.ok ? '✓' : p.target > 1 ? `${fmt(p.v)}/${fmt(p.target)}` : '—'}
          </span>
        </div>
      )}
    </div>
  );
}
