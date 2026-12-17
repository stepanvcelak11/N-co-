import { useState } from 'react';
import { sound } from '../audio/soundEngine';
import { DIFFICULTY } from '../engine/difficulty';
import { ENDING_INFO, TRIAL_DAYS } from '../engine/simulation';
import type { DifficultyId, StartPackId } from '../engine/types';
import { PackPicker } from './PackShowcase';
import { Emblem, TitleBackdrop } from '../art/scenes';
import { useGame } from '../store/gameStore';
import { DifficultyPicker, HallOfFame } from './Overlays';
import { cx } from './ui';
import { TIPS } from './tips';
import { LangSwitch } from './LangSwitch';
import { L, dayN } from '../i18n';

type Panel = 'menu' | 'new' | 'hall' | 'settings';

function MenuButton({ children, sub, onClick, primary, accent }: { children: React.ReactNode; sub?: string; onClick: () => void; primary?: boolean; accent?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => {
        sound.play('click');
        onClick();
      }}
      className={cx(
        'group flex min-h-[44px] w-full flex-col items-start justify-center rounded-md border px-3 py-1.5 text-left transition-colors',
        primary
          ? 'border-brass bg-brass text-coal hover:bg-[#e2b46a]'
          : accent
            ? 'border-alliance/70 bg-alliance/15 text-parchment hover:bg-alliance/25'
            : 'border-slate-edge bg-coal/70 text-parchment hover:border-brass/60 hover:bg-brass/10',
      )}
    >
      <span className="font-display text-sm leading-tight tab:text-base">{children}</span>
      {sub && <span className={cx('text-[10px] leading-tight tab:text-[11px]', primary ? 'text-coal/75' : 'text-ash')}>{sub}</span>}
    </button>
  );
}

export function TitleScreen() {
  const game = useGame((s) => s.game);
  const setScreen = useGame((s) => s.setScreen);
  const newGame = useGame((s) => s.newGame);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const music = useGame((s) => s.music);
  const toggleMusic = useGame((s) => s.toggleMusic);
  const lowFx = useGame((s) => s.lowFx);
  const toggleLowFx = useGame((s) => s.toggleLowFx);
  const [panel, setPanel] = useState<Panel>('menu');
  const [d, setD] = useState<DifficultyId>(game.difficulty === 'APPRENTICE' && game.tutorial ? 'MASTER' : game.difficulty);
  const [pack, setPack] = useState<StartPackId | undefined>(undefined);
  const canContinue = !game.ending && (game.day > 1 || game.stats.batchesDelivered > 0 || Object.values(game.workshops).some((w) => w.queue.length > 0));
  const firstTime = !canContinue && game.day === 1 && !game.tutorial;

  return (
    <div className="relative h-full w-full overflow-hidden bg-coal">
      <TitleBackdrop still={lowFx} />
      <LangSwitch className="absolute right-2 top-2 z-20" />
      <div className="relative z-10 flex h-full w-full items-stretch gap-3 p-3 tab:gap-6 tab:p-8">
        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <div className="flex items-center gap-3 tab:gap-5">
            <span className="h-14 w-14 shrink-0 tab:h-24 tab:w-24">
              <Emblem />
            </span>
            <div>
              <h1 className="font-display text-3xl leading-none text-brass drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] tab:text-6xl">Balance of Iron</h1>
              <p className="mt-1 font-display text-[13px] italic text-parchment/90 drop-shadow tab:mt-2 tab:text-lg">{L('Kujte zbraně oběma stranám. Nedovolte nikomu vyhrát.', 'Forge weapons for both sides. Let no one win.')}</p>
            </div>
          </div>
          <p className="mt-3 hidden max-w-xl text-sm leading-relaxed text-parchment/95 drop-shadow tab:block">
            {L('Železný Brod stojí na mostě mezi Severním impériem a Svobodnou aliancí. Vaše manufaktura U Kovadliny živí obě armády. Válka však nikdy nezačíná vyrovnaně: jedna strana má navrch, a pokud padne hlavní město, padne i vaše neutralita.', 'Ironford stands on the bridge between the Northern Empire and the Free Alliance. Your Anvil manufactory feeds both armies. But the war never starts even: one side has the upper hand, and if a capital falls, your neutrality falls with it.')}
          </p>
        </div>

        <div className="flex w-[min(46vw,360px)] shrink-0 flex-col justify-center tab:w-[380px]">
          <div className="max-h-full overflow-y-auto wood rounded border-2 border-[#8a6a3a] p-2 shadow-2xl shadow-black tab:p-3">
            {panel === 'menu' && (
              <div className="space-y-1.5">
                {canContinue && (
                  <MenuButton
                    primary
                    onClick={() => setScreen('game')}
                    sub={`${game.tutorial ? L('Zkušební hra', 'Trial game') : DIFFICULTY[game.difficulty].name} · ${L('den', 'day')} ${game.day}/${game.maxDays}${game.scenario ? ` · ${game.scenario.title}` : ''}`}
                  >
                    {L('Pokračovat', 'Continue')}
                  </MenuButton>
                )}
                <MenuButton primary={!canContinue && !firstTime} onClick={() => setPanel('new')} sub={L('45 dní, čtyři obtížnosti', '45 days, four difficulty levels')}>
                  {L('Nová válka', 'New war')}
                </MenuButton>
                <MenuButton accent={firstTime} primary={false} onClick={() => newGame(undefined, 'APPRENTICE', { tutorial: true })} sub={L(`Zrychlená hra na ${TRIAL_DAYS} dní, průvodce vás provede vším${firstTime ? ' · doporučeno pro první hru' : ''}`, `A quick ${TRIAL_DAYS}-day game, the guide walks you through everything${firstTime ? ' · recommended for your first game' : ''}`)}>
                  {L('Zkušební hra s průvodcem', 'Trial game with a guide')}
                </MenuButton>
                <div className="grid grid-cols-2 gap-1.5">
                  <MenuButton onClick={() => setPanel('hall')}>{L('Síň slávy', 'Hall of fame')}</MenuButton>
                  <MenuButton onClick={() => setPanel('settings')}>{L('Nastavení', 'Settings')}</MenuButton>
                </div>
                <TipCard />
                {game.ending && (
                  <p className="pt-1 text-center text-[10px] text-ash">
                    {L('Poslední hra', 'Last game')}: {ENDING_INFO[game.ending].title}, {dayN(Math.min(game.day, game.maxDays))}
                  </p>
                )}
              </div>
            )}

            {panel === 'new' && (
              <div className="space-y-2">
                <h2 className="font-display text-base text-brass">{L('Nová válka · obtížnost', 'New war · difficulty')}</h2>
                <DifficultyPicker value={d} onChange={setD} columns={2} />
                <p className="text-[10px] leading-snug text-ash">
                  {L('Čím vyšší obtížnost, tím víc má jedna armáda navrch už na začátku. Na Cechmistrovi a Železné pěsti stojí fronta rovnou u bran.', 'The higher the difficulty, the bigger one army’s edge at the start. On Guildmaster and Iron Fist the front starts right at the gates.')}
                </p>
                <h3 className="text-[10px] uppercase tracking-wide text-ash">{L('Čím začnete', 'Your start')}</h3>
                <PackPicker value={pack} onChange={setPack} />
                <p className="text-[10px] leading-snug text-ash">{L('Každá válka má jinou mapu, velitele, trh i tajnou zakázku.', 'Every war has its own map, commanders, market and a secret commission.')}</p>
                <div className="sticky -bottom-2 -mx-2 flex gap-1.5 bg-[#2a1c10]/95 px-2 pb-2 pt-1.5 tab:-bottom-3 tab:-mx-3 tab:px-3 tab:pb-3">
                  <button type="button" className="min-h-[44px] rounded-md border border-slate-edge px-3 text-sm text-ash hover:text-parchment" onClick={() => setPanel('menu')}>
                    {L('Zpět', 'Back')}
                  </button>
                  <button
                    type="button"
                    className="min-h-[44px] flex-1 rounded-md border border-brass bg-brass font-display text-coal hover:bg-[#e2b46a]"
                    onClick={() => newGame(undefined, d, { pack })}
                  >
                    {L('Do války', 'To war')} · {DIFFICULTY[d].name}
                  </button>
                </div>
              </div>
            )}

            {panel === 'hall' && (
              <div className="space-y-2">
                <h2 className="font-display text-base text-brass">{L('Síň slávy', 'Hall of fame')}</h2>
                <HallOfFame max={12} />
                <button type="button" className="min-h-[44px] w-full rounded-md border border-slate-edge text-sm text-ash hover:text-parchment" onClick={() => setPanel('menu')}>
                  {L('Zpět', 'Back')}
                </button>
              </div>
            )}

            {panel === 'settings' && (
              <div className="space-y-1.5">
                <h2 className="font-display text-base text-brass">{L('Nastavení', 'Settings')}</h2>
                <div className="flex min-h-[44px] items-center justify-between gap-2 rounded-md border border-slate-edge px-2">
                  <span>
                    <span className="block text-sm text-parchment">{L('Jazyk', 'Language')}</span>
                    <span className="block text-[10px] text-ash">{L('Čeština nebo angličtina. Hra se znovu načte.', 'Czech or English. The game reloads.')}</span>
                  </span>
                  <LangSwitch />
                </div>
                {[
                  [L('Zvuk', 'Sound'), !muted, toggleMute, L('Údery kladiv, mince, bubny.', 'Hammer blows, coins, drums.')],
                  [L('Hudba', 'Music'), music, toggleMusic, L('Generovaná hudba výhně, sílí s napětím války.', 'Generated forge music that swells with the tension of war.')],
                  [L('Úsporné efekty', 'Low effects'), lowFx, toggleLowFx, L('Vypne animace. Pomůže, pokud se obraz na tabletu trhá nebo hra seká.', 'Turns off animations. Helps if the picture tears on a tablet or the game stutters.')],
                ].map(([label, on, fn, hint]) => (
                  <button
                    key={label as string}
                    type="button"
                    onClick={fn as () => void}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-md border border-slate-edge px-2 text-left hover:border-brass/50"
                  >
                    <span className={cx('relative h-5 w-9 shrink-0 rounded-full', on ? 'bg-brass' : 'bg-slate-edge')}>
                      <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-coal', on ? 'left-[18px]' : 'left-0.5')} />
                    </span>
                    <span>
                      <span className="block text-sm text-parchment">{label as string}</span>
                      <span className="block text-[10px] text-ash">{hint as string}</span>
                    </span>
                  </button>
                ))}
                <button type="button" className="min-h-[44px] w-full rounded-md border border-slate-edge text-sm text-ash hover:text-parchment" onClick={() => setPanel('menu')}>
                  {L('Zpět', 'Back')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function TipCard() {
  const [i, setI] = useState(() => Math.floor(Math.random() * TIPS.length));
  const tip = TIPS[i % TIPS.length];
  return (
    <button
      type="button"
      onClick={() => setI((x) => x + 1)}
      className="flex w-full items-start gap-2 rounded border px-2 py-1.5 text-left"
      style={{ borderColor: `${tip.color}55`, background: `${tip.color}10`, boxShadow: `inset 3px 0 0 ${tip.color}` }}
      title={L('Další rada', 'Next tip')}
    >
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded text-sm" style={{ background: `${tip.color}26`, color: tip.color }} aria-hidden>
        {tip.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: tip.color }}>
          {L('Rada', 'Tip')} · {(i % TIPS.length) + 1}/{TIPS.length} <span className="font-normal normal-case text-ash">— {L('klepněte pro další', 'tap for the next one')}</span>
        </span>
        <span className="block text-[11px] leading-snug text-parchment/90 tab:text-xs">{tip.text}</span>
      </span>
    </button>
  );
}
