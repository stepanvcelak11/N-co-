// Play styles whose path is not open in this war stay out of sight: small controls are
// simply not rendered, whole sections are boarded up with planks. When the path opens,
// the planks fall away once.
import { useEffect, useState, type ReactNode } from 'react';
import { PATH_BY_ID, pathOpen, type PathId } from '../engine/skills';
import type { GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import { L } from '../i18n';
import { cx } from './ui';

export function isLocked(game: GameState, p: PathId): boolean {
  return !pathOpen(game, p);
}

// Plank tones: slightly different so the wall reads as separate boards.
const TONES = ['#7a5230', '#6e4a2b', '#835a35', '#704c2c', '#7d5532', '#694628'];
const PLANK = 40;

function Planks({ n, falling }: { n: number; falling?: boolean }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          className={cx('wood-plank absolute inset-x-0', falling && 'plank-fall')}
          style={{
            top: i * PLANK,
            height: PLANK - 3,
            background: TONES[i % TONES.length],
            ['--rot' as string]: `${(i % 2 ? 1 : -1) * (6 + ((i * 7) % 11))}deg`,
            animationDelay: falling ? `${(n - i) * 45}ms` : undefined,
          }}
        >
          <span className="wood-nail left-2" />
          <span className="wood-nail right-2" />
        </div>
      ))}
    </>
  );
}

/** A boarded-up section: planks, two braces and a small plaque naming the path. */
export function WoodCover({ path, title, className, minH = 120 }: { path: PathId; title: string; className?: string; minH?: number }) {
  const setView = useGame((s) => s.setView);
  const p = PATH_BY_ID[path];
  return (
    <button
      type="button"
      data-boarded={path}
      onClick={() => setView('skills')}
      className={cx('wood-cover relative block w-full overflow-hidden rounded-md text-left', className)}
      style={{ minHeight: minH }}
      title={L(`Zabedněno: ${title}. Otevře cesta ${p.name} (Dovednosti).`, `Boarded up: ${title}. The ${p.name} path opens it (Skills).`)}
      aria-label={L(`${title} — zabedněno, otevře cesta ${p.name}`, `${title} — boarded up, opened by the ${p.name} path`)}
    >
      <Planks n={30} />
      <span className="wood-brace" style={{ transform: 'rotate(-14deg)' }} />
      <span className="wood-brace" style={{ transform: 'rotate(14deg)' }} />
      <span className="absolute inset-0 grid place-items-center p-2">
        <span className="wood-plaque flex max-w-[90%] items-center gap-2 rounded px-3 py-1.5">
          <span className="text-xl" aria-hidden>
            {p.icon}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block font-display text-[14px] text-[#2a1a0c]">{title}</span>
            <span className="block text-[10px] text-[#5b3a1f]">{L(`otevře cesta ${p.name}`, `opened by the ${p.name} path`)}</span>
          </span>
        </span>
      </span>
    </button>
  );
}

const revealed = new Set<string>();

/**
 * Children when the path is open, planks when it is not. On the day the path opened,
 * the first time the section is seen the planks fall away.
 */
export function Boarded({ path, title, game, children, className, minH }: { path: PathId; title: string; game: GameState; children: ReactNode; className?: string; minH?: number }) {
  const open = pathOpen(game, path);
  const key = `${path}:${game.seed}`;
  const fresh = open && !!game.skills?.gated && game.flags[`opened_${path}`] === game.day && !revealed.has(key);
  const [falling, setFalling] = useState(fresh);
  useEffect(() => {
    if (!fresh) return;
    revealed.add(key);
    setFalling(true);
    const t = setTimeout(() => setFalling(false), 1400);
    return () => clearTimeout(t);
  }, [fresh, key]);
  if (!open) return <WoodCover path={path} title={title} className={className} minH={minH} />;
  if (!falling) return <>{children}</>;
  return (
    <div className={cx('relative flex flex-col', className)}>
      {children}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-md" aria-hidden>
        <Planks n={30} falling />
      </div>
    </div>
  );
}
