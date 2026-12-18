// A play style whose path is not open in this war: shows which path opens it and
// jumps to the skill tree.
import { PATH_BY_ID, PATH_UNLOCKS, pathOpen, type PathId } from '../engine/skills';
import type { GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import { L } from '../i18n';
import { cx } from './ui';

export function isLocked(game: GameState, p: PathId): boolean {
  return !pathOpen(game, p);
}

export function PathLock({ path, compact, className, what }: { path: PathId; compact?: boolean; className?: string; what?: string }) {
  const setView = useGame((s) => s.setView);
  const p = PATH_BY_ID[path];
  return (
    <button
      type="button"
      data-path-lock={path}
      onClick={() => setView('skills')}
      className={cx('flex w-full items-center gap-2 rounded-md border-2 border-dashed text-left hover:brightness-125', compact ? 'px-2 py-1' : 'px-3 py-2', className)}
      style={{ borderColor: `${p.color}88`, background: `${p.color}12` }}
      title={L('Otevřít Dovednosti', 'Open Skills')}
    >
      <span className={cx('shrink-0', compact ? 'text-lg' : 'text-2xl')} aria-hidden>
        🔒
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className={cx('block font-semibold', compact ? 'text-[12px]' : 'text-sm')} style={{ color: p.color }}>
          {p.icon} {what ?? L(`Cesta ${p.name}`, `${p.name} path`)}
        </span>
        <span className={cx('block text-parchment/75', compact ? 'text-[10px]' : 'text-[11px]')}>
          {compact ? L(`otevřete cestu ${p.name} v Dovednostech`, `open the ${p.name} path in Skills`) : L(`${PATH_UNLOCKS[path]}. Otevřete cestu ${p.name} v Dovednostech.`, `${PATH_UNLOCKS[path]}. Open the ${p.name} path in Skills.`)}
        </span>
      </span>
      <span className="shrink-0 text-[11px] font-semibold text-brass">→</span>
    </button>
  );
}
