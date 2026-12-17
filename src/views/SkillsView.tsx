// Strom dovedností: eight play styles, four steps each. Pick a focus (free first
// step, cheaper and faster path), then learn steps one at a time for gold and days.
import { Ring } from '../art/charts';
import { chooseFocus, startSkill } from '../engine/simulation';
import { PATHS, REFOCUS_COST, SKILLS, SKILL_BY_ID, pathSteps, skillCost, skillDays, skillState, type PathInfo, type SkillId } from '../engine/skills';
import type { GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import { STATUS } from '../theme';
import { Btn, InfoTip, cx, fmt } from '../components/ui';
import { Coin } from '../art/icons';
import { GOLD, L, days } from '../i18n';

function Step({ id, game, color }: { id: SkillId; game: GameState; color: string }) {
  const run = useGame((s) => s.run);
  const sk = SKILL_BY_ID[id];
  const st = skillState(game, id);
  const cost = skillCost(game, id);
  const d = skillDays(game, id);
  const busy = !!game.skills?.training;
  const tr = game.skills?.training;
  const can = st === 'available' && !busy && game.gold >= cost;
  const why = st === 'locked' ? L('Nejdřív předchozí krok', 'Previous step first') : busy && st === 'available' ? L('Už se něco učíte', 'Already learning') : game.gold < cost ? L('Málo zlata', 'Not enough gold') : '';
  return (
    <li
      data-skill={id}
      className={cx('relative flex min-h-[44px] items-center gap-1.5 rounded border tab:min-h-0 tab:flex-1 px-1.5 py-1 tab:gap-2 tab:px-2', st === 'locked' && 'opacity-45')}
      style={{
        borderColor: st === 'known' ? `${color}cc` : st === 'training' ? `${STATUS.info}cc` : st === 'available' ? `${color}66` : '#6b4e2c',
        background: st === 'known' ? `${color}2e` : st === 'training' ? `${STATUS.info}1c` : '#1a1009',
      }}
      title={`${sk.name}: ${sk.effect}. ${L('Kde', 'Where')}: ${sk.where}`}
    >
      {st === 'training' && tr ? (
        <Ring value={tr.daysTotal - tr.daysLeft} max={tr.daysTotal} size={34} color={STATUS.info}>
          <span className="font-mono text-[10px] font-bold text-parchment">{tr.daysLeft}d</span>
        </Ring>
      ) : (
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-base tab:h-9 tab:w-9 tab:text-lg"
          style={{ background: st === 'known' ? color : `${color}22`, boxShadow: st === 'known' ? `0 0 10px ${color}88` : undefined, filter: st === 'locked' ? 'grayscale(1)' : undefined }}
          aria-hidden
        >
          {sk.icon}
        </span>
      )}
      <div className="min-w-0 flex-1 leading-tight">
        <div className="flex items-center gap-1">
          <span className="truncate text-[11px] font-semibold tab:text-[13px]" style={{ color: st === 'locked' ? '#d2be96' : color }}>
            {sk.name}
          </span>
          {st === 'known' && <span className="text-[11px] font-bold" style={{ color: STATUS.good }}>✓</span>}
        </div>
        <div className="line-clamp-2 text-[10px] text-parchment/90 tab:text-[11px]">{sk.effect}</div>
      </div>
      {st === 'available' && (
        <Btn small variant={can ? 'brass' : 'ghost'} disabled={!can} title={why || L(`Naučit za ${cost} ${GOLD}, ${days(d)}`, `Learn for ${cost} ${GOLD}, ${days(d)}`)} onClick={() => run((s) => startSkill(s, id), 'paper')} className="shrink-0 !px-1.5">
          <span className="flex flex-col items-center leading-none">
            <span className="flex items-center gap-0.5 font-mono text-[11px]">
              <Coin size={10} />
              {fmt(cost)}
            </span>
            <span className="mt-0.5 text-[9px] opacity-80">⧗ {days(d)}</span>
          </span>
        </Btn>
      )}
      {st === 'locked' && <span className="shrink-0 text-xs" aria-label={L('zamčeno', 'locked')}>🔒</span>}
    </li>
  );
}

function PathCard({ p, game }: { p: PathInfo; game: GameState }) {
  const run = useGame((s) => s.run);
  const focus = game.skills?.focus ?? null;
  const isFocus = focus === p.id;
  const n = pathSteps(game, p.id);
  return (
    <section
      data-path={p.id}
      className="flex flex-col rounded-md border p-1.5 tab:min-h-0 tab:p-2"
      style={{ borderColor: isFocus ? p.color : `${p.color}55`, background: `linear-gradient(180deg, ${p.color}${isFocus ? '2a' : '14'}, #160d07 60%)`, boxShadow: isFocus ? `0 0 0 1px ${p.color}, 0 0 18px ${p.color}44` : undefined }}
    >
      <header className="mb-1 flex items-center gap-1.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-xl tab:h-10 tab:w-10" style={{ background: `${p.color}33`, boxShadow: `inset 0 0 0 1px ${p.color}88` }} aria-hidden>
          {p.icon}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-center gap-1">
            <span className="truncate font-display text-sm tab:text-base" style={{ color: p.color }}>
              {p.name}
            </span>
            {isFocus && (
              <span className="rounded px-1 text-[9px] font-bold uppercase tracking-wider text-coal" style={{ background: p.color }}>
                ★ {L('zaměření', 'focus')}
              </span>
            )}
          </div>
          <div className="truncate text-[10px] text-ash tab:text-[11px]">{p.style}</div>
        </div>
        <span className="flex shrink-0 gap-0.5" aria-label={`${n}/4`}>
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className="h-2.5 w-1.5 rounded-sm" style={{ background: i <= n ? p.color : `${p.color}2a` }} />
          ))}
        </span>
      </header>
      <ol className="relative flex flex-col gap-1 tab:flex-1">
        {SKILLS.filter((s) => s.path === p.id).map((s) => (
          <Step key={s.id} id={s.id} game={game} color={p.color} />
        ))}
      </ol>
      {!isFocus && (
        <button
          type="button"
          data-focus={p.id}
          className="mt-1 min-h-[30px] rounded border border-dashed px-2 text-[10px] font-semibold hover:bg-slate-raised disabled:opacity-40 tab:text-[11px]"
          style={{ borderColor: `${p.color}88`, color: p.color }}
          disabled={!!focus && game.gold < REFOCUS_COST}
          onClick={() => run((s) => chooseFocus(s, p.id), 'gong')}
        >
          {focus ? L(`★ Přejít na tuto cestu · ${REFOCUS_COST} ${GOLD}`, `★ Switch to this path · ${REFOCUS_COST} ${GOLD}`) : L('★ Zvolit jako zaměření (zdarma)', '★ Choose as focus (free)')}
        </button>
      )}
    </section>
  );
}

export function SkillsView() {
  const game = useGame((s) => s.game);
  const sk = game.skills;
  const tr = sk?.training;
  const known = sk?.known.length ?? 0;
  const focus = sk?.focus ? PATHS.find((p) => p.id === sk.focus) : null;
  return (
    <div data-tut="skills" className="flex h-full min-h-0 flex-col gap-1.5 overflow-y-auto p-1.5 tab:gap-2 tab:overflow-hidden tab:p-2">
      <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-md border border-slate-edge wood-band px-2 py-1.5">
        <span className="font-display text-base text-brass tab:text-lg">{L('Strom dovedností', 'Skill tree')}</span>
        <InfoTip>
          {L(
            'Tady si určujete, jakým stylem hrajete. Zvolte jednu cestu jako zaměření: její první krok dostanete hned a další kroky jsou o třetinu levnější a o den rychlejší. Kroky se učí po jednom, stojí zlato a pár dní (odpočet běží každou noc). Každá cesta má 4 kroky, další se odemkne až po předchozím. Učit se můžete i z jiných cest.',
            'This is where you decide how you play. Pick one path as your focus: you get its first step at once and further steps are a third cheaper and a day faster. Steps are learned one at a time for gold and a few days (the countdown runs every night). Each path has 4 steps; the next unlocks after the previous one. You can learn from other paths too.',
          )}
        </InfoTip>
        <span className="rounded px-1.5 py-0.5 text-[11px]" style={{ background: focus ? `${focus.color}26` : '#ee5f4c26', color: focus ? focus.color : '#ff8a7a' }}>
          {focus ? `★ ${focus.icon} ${focus.name}` : L('★ Zatím bez zaměření — vyberte si cestu níže', '★ No focus yet — pick a path below')}
        </span>
        <span className="ml-auto flex items-center gap-2 text-[11px] text-ash">
          {tr ? (
            <span className="flex items-center gap-1.5 rounded border px-1.5 py-0.5" style={{ borderColor: `${STATUS.info}88`, color: STATUS.info }}>
              <Ring value={tr.daysTotal - tr.daysLeft} max={tr.daysTotal} size={24} color={STATUS.info} />
              {L('Učíte se', 'Learning')}: <b className="text-parchment">{SKILL_BY_ID[tr.id].name}</b> · {days(tr.daysLeft)}
            </span>
          ) : (
            <span className="rounded border border-dashed px-1.5 py-0.5" style={{ borderColor: '#f0a24a88', color: '#ffc06a' }}>
              {L('Nic se neučíte', 'Learning nothing')}
            </span>
          )}
          <span className="font-mono text-parchment">
            {known}/{SKILLS.length}
          </span>
        </span>
      </div>
      <div className="grid shrink-0 grid-cols-[repeat(2,minmax(0,1fr))] tab:min-h-0 tab:flex-1 tab:shrink gap-1.5 tab:grid-cols-[repeat(4,minmax(0,1fr))] tab:grid-rows-2 tab:gap-2">
        {PATHS.map((p) => (
          <PathCard key={p.id} p={p} game={game} />
        ))}
      </div>
    </div>
  );
}
