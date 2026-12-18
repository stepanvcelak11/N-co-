// Rýsovna — the recipe tree. Rows are tiers, every node is a recipe coloured by
// its workshop; requirement chips show what has to be developed first.
import { CATALOG, STAGE_INFO, WORKSHOP_INFO } from '../engine/catalog';
import { PathLock, isLocked } from './PathLock';
import { startResearch } from '../engine/simulation';
import { TECH, TECH_BY_ITEM, isKnown, researchCost, researchDays, techState, workshopOpen, type TechState } from '../engine/tech';
import type { GameState, ItemId, OperationStage, WorkshopId } from '../engine/types';
import { ItemIcon, Coin } from '../art/icons';
import { Ring } from '../art/charts';
import { TECH_MOD_INFO, techMod } from '../engine/mods';
import { useGame } from '../store/gameStore';
import { STATUS, WORKSHOP_COLOR } from '../theme';
import { Btn, Pill, cx, fmt } from './ui';
import { L, isEn } from '../i18n';

const TIER_NAME = [L('Základ', "Basics"), L('I. Řemeslo', "I. Craft"), L('II. Mistrovství', "II. Mastery"), L('III. Válečné stroje', "III. War machines")];
const STATE_LOOK: Record<TechState, { label: string; color: string }> = {
  known: { label: L('✓ Umíte', "✓ Known"), color: STATUS.good },
  researching: { label: L('🔬 Ve vývoji', "🔬 Researching"), color: STATUS.info },
  available: { label: L('Lze vyvinout', "Can be developed"), color: '#ffcc4d' },
  locked: { label: L('🔒 Zamčeno', "🔒 Locked"), color: STATUS.muted },
  banned: { label: L('⛔ V téhle válce ne', '⛔ Not in this war'), color: STATUS.bad },
};

const dayWord = (n: number) => (isEn ? (n === 1 ? 'day' : 'days') : n === 1 ? 'den' : n < 5 ? 'dny' : 'dní');

function bestStages(id: ItemId): string[] {
  return (Object.entries(CATALOG[id].phaseMultipliers) as [OperationStage, number][])
    .filter(([, m]) => m >= 1.2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([st]) => STAGE_INFO[st].name);
}

function Node({ id, game, onOpen }: { id: ItemId; game: GameState; onOpen: (ws: WorkshopId) => void }) {
  const run = useGame((s) => s.run);
  const node = TECH_BY_ITEM[id];
  const def = CATALOG[id];
  const st = techState(game, id);
  const look = STATE_LOOK[st];
  const wc = WORKSHOP_COLOR[def.workshop];
  const cost = researchCost(game, id);
  const days = researchDays(game, id);
  const busy = !!game.tech?.researching;
  const opensWorkshop = st !== 'known' && !workshopOpen(game, def.workshop);
  const r = game.tech?.researching;
  const best = bestStages(id);
  const mod = techMod(game, id);
  return (
    <div
      className={cx('flex flex-col rounded border p-1.5 text-[10px] tab:text-[11px]', (st === 'locked' || st === 'banned') && 'opacity-55')}
      title={st === 'banned' ? TECH_MOD_INFO.banned.desc : undefined}
      style={{
        borderColor: st === 'researching' ? `${STATUS.info}aa` : st === 'available' ? `${wc}88` : '#6b4e2c',
        background: st === 'known' ? `${wc}12` : st === 'researching' ? `${STATUS.info}14` : '#22160c',
        boxShadow: `inset 3px 0 0 ${wc}`,
      }}
    >
      <div className="flex items-center gap-1.5">
        {st === 'researching' && r ? (
          <Ring value={r.daysTotal - r.daysLeft} max={r.daysTotal} size={34} color={STATUS.info}>
            <ItemIcon id={id} size={18} />
          </Ring>
        ) : (
          <span className={cx('grid h-[34px] w-[34px] shrink-0 place-items-center rounded border border-slate-edge bg-[#1a1009]', (st === 'locked' || st === 'banned') && 'grayscale')}>
            <ItemIcon id={id} size={24} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-parchment" title={def.name}>
            {def.short}
          </div>
          <div className="truncate" style={{ color: wc }}>
            {WORKSHOP_INFO[def.workshop].name}
          </div>
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <Pill color={look.color}>{st === 'researching' && r ? `🔬 ${r.daysLeft} ${dayWord(r.daysLeft)}` : look.label}</Pill>
        {opensWorkshop && st !== 'banned' && <Pill color={wc}>{L('🔓 otevře dílnu', "🔓 opens a workshop")}</Pill>}
        {mod && mod !== 'banned' && st !== 'known' && (
          <Pill color={mod === 'cheap' ? STATUS.good : STATUS.warn} title={TECH_MOD_INFO[mod].desc}>
            {TECH_MOD_INFO[mod].icon} {TECH_MOD_INFO[mod].name}
          </Pill>
        )}
      </div>
      {best.length > 0 && <div className="mt-0.5 truncate text-ash" title={L("Kde se nejvíc hodí", "Where it suits best")}>⚔ {best.join(', ')}</div>}
      {node.requires.length > 0 && st !== 'known' && (
        <div className="mt-0.5 flex flex-wrap gap-0.5">
          {node.requires.map((req) => (
            <span key={req} className="rounded px-1" style={isKnown(game, req) ? { color: STATUS.good, background: `${STATUS.good}1a` } : { color: '#f0a69c', background: '#ff5f4f1a' }}>
              {isKnown(game, req) ? '✓' : '✗'} {CATALOG[req].short}
            </span>
          ))}
        </div>
      )}
      <div className="mt-auto pt-1">
        {st === 'available' && node.tier >= 2 && isLocked(game, 'INVENTOR') && <PathLock path="INVENTOR" compact what={L('Pokročilý recept', 'Advanced recipe')} />}
        {st === 'available' && !(node.tier >= 2 && isLocked(game, 'INVENTOR')) && (
          <Btn
            small
            variant="brass"
            className="w-full"
            disabled={busy || game.gold < cost}
            title={busy ? L('Rýsovna už na něčem pracuje', "The drafting room is already working on something") : L(`Vyvinout za ${cost} zl. a ${days} ${dayWord(days)}`, `Develop for ${cost} g and ${days} ${dayWord(days)}`)}
            onClick={() => run((s) => startResearch(s, id), 'hammer')}
          >
            <span className="flex w-full items-center justify-between gap-1">
              <span>{L('🔬 Vyvinout', "🔬 Develop")}</span>
              <span className="flex items-center gap-0.5 font-mono">
                <Coin size={10} />
                {fmt(cost)} · {days} d
              </span>
            </span>
          </Btn>
        )}
        {st === 'known' && (
          <button type="button" className="w-full rounded py-0.5 text-[10px] text-ash hover:text-parchment" onClick={() => onOpen(def.workshop)}>
            {L('⚒ Vyrábět →', "⚒ Produce →")}
          </button>
        )}
      </div>
    </div>
  );
}

export function TechTree({ game, onOpen }: { game: GameState; onOpen: (ws: WorkshopId) => void }) {
  if (!game.tech) {
    return <p className="py-3 text-center text-[11px] italic text-ash">{L('Tato rozehraná hra pochází ze starší verze — všechny recepty už znáte.', "This game in progress comes from an older version — you already know all recipes.")}</p>;
  }
  const r = game.tech.researching;
  const known = game.tech.known.length;
  const total = TECH.length;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 rounded border border-slate-edge bg-[#1a1009] p-1.5 text-[10px] text-ash tab:text-[11px]">
        <Ring value={known} max={total} size={38} color="#ffcc4d">
          <span className="font-mono text-[10px] text-parchment">
            {known}/{total}
          </span>
        </Ring>
        <div className="min-w-0 flex-1">
          {r ? (
            <p>
              {L('Rýsovna vyvíjí', 'The drafting room is developing')} <span className="font-semibold text-parchment">{CATALOG[r.item].name}</span> — {L('hotovo za', 'ready in')}{' '}
              <span style={{ color: STATUS.info }}>
                {r.daysLeft} {dayWord(r.daysLeft)}
              </span>
              .
            </p>
          ) : (
            <p>
              <span className="font-semibold" style={{ color: '#ffcc4d' }}>
                {L('Rýsovna stojí.', "The drafting room is idle.")}
              </span>{' '}
              {L('Vyberte další recept.', "Pick the next recipe.")}
            </p>
          )}
          <p className="opacity-80">{L('Vývoj běží souběžně s výrobou, vždy jen jeden. Zkrátit a zlevnit ho umí cesta Vynálezce ve Stromu dovedností.', "Research runs alongside production, one at a time. The Inventor path in the Skill tree makes it shorter and cheaper.")}</p>
        </div>
      </div>
      {[0, 1, 2, 3].map((tier) => (
        <div key={tier}>
          <div className="mb-0.5 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-ash">
            <span>{TIER_NAME[tier]}</span>
            <span className="h-px flex-1 bg-slate-edge" />
          </div>
          <div className="grid grid-cols-2 gap-1 desk:grid-cols-4">
            {TECH.filter((n) => n.tier === tier).map((n) => (
              <Node key={n.item} id={n.item} game={game} onOpen={onOpen} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
