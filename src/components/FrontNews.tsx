// Short, readable front-line bulletin built from the engine's frontNews().
import { frontNews } from '../engine/news';
import { FACTION_INFO } from '../engine/campaign';
import type { GameState } from '../engine/types';
import { STATUS } from '../theme';
import { cx } from './ui';
import { L } from '../i18n';
import { DeedLetters } from './Legacy';

const TONE: Record<string, string> = { good: STATUS.good, bad: STATUS.bad, warn: STATUS.warn, info: '#9fb4c8' };

export function FrontNews({ game, compact }: { game: GameState; compact?: boolean }) {
  const lines = frontNews(game).slice(0, compact ? 3 : 6);
  return (
    <div data-tut="news" className="rounded border border-[#6fa8d6]/40 bg-[#6fa8d6]/[0.06] p-1.5">
      <div className="mb-1 empty:hidden">
        <DeedLetters game={game} />
      </div>
      <div className="mb-1 flex items-center gap-1.5 font-display text-[11px] uppercase tracking-[0.15em] text-[#8cc4ef] tab:text-xs">
        <span aria-hidden>📰</span> {L(' Zpravodaj z fronty', " Front news")}
      </div>
      <ul className={cx('space-y-1 leading-snug', compact ? 'text-[11px]' : 'text-[11px] tab:text-xs')}>
        {lines.map((l, i) => (
          <li key={i} className="flex gap-1.5 border-l-2 pl-1.5" style={{ borderColor: l.side ? FACTION_INFO[l.side].color : TONE[l.tone] }}>
            <span aria-hidden className="shrink-0">
              {l.icon}
            </span>
            <span style={{ color: l.tone === 'info' ? '#f2e8cf' : TONE[l.tone] }}>{l.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
