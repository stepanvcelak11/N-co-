import { useEffect, useState } from 'react';
import { sound } from '../audio/soundEngine';
import { DIFFICULTY } from '../engine/difficulty';
import { canGoEndless, ENDING_INFO, ENDLESS_DAYS, TRIAL_DAYS } from '../engine/simulation';
import type { DifficultyId, StartPackId } from '../engine/types';
import { PackPicker } from './PackShowcase';
import { Emblem } from '../art/scenes';
import { PATHS } from '../engine/skills';
import { useGame } from '../store/gameStore';
import { DifficultyPicker, HallOfFame } from './Overlays';
import { AchievementWall } from './Legacy';
import { fmt } from './ui';
import { achProgress, dailyStreak, readDaily, todayKey } from '../store/meta';
import { cx } from './ui';
import { TIPS } from './tips';
import { LangSwitch } from './LangSwitch';
import { L, dayN } from '../i18n';
import { UI_SCALES, setUiScale, uiScale } from '../uiScale';

type Panel = 'menu' | 'new' | 'hall' | 'settings';

/** A menu entry styled like the game's left rail: icon tile, label, one-line note. */
function MenuButton({ children, sub, onClick, color, icon, big }: { children: React.ReactNode; sub?: string; onClick: () => void; color: string; icon: string; big?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => {
        sound.play('click');
        onClick();
      }}
      className={cx('group flex w-full flex-1 items-center gap-2.5 rounded-md border px-2.5 text-left transition-colors hover:brightness-110 tab:gap-3', big ? 'min-h-[54px] py-2 tab:max-h-[130px] tab:min-h-[80px]' : 'min-h-[44px] py-1.5 tab:max-h-[100px] tab:min-h-[60px]')}
      style={{ borderColor: `${color}88`, background: `linear-gradient(90deg, ${color}${big ? '3a' : '1e'}, #1a100800 85%), linear-gradient(180deg, #3a2814, #1e1309)`, boxShadow: `inset 4px 0 0 ${color}, inset 0 1px 0 rgba(255,230,180,.12), 0 3px 8px -4px #000` }}
    >
      <span className={cx('medal grid shrink-0 place-items-center', big ? 'h-10 w-10 text-xl tab:h-14 tab:w-14 tab:text-2xl' : 'h-8 w-8 text-base tab:h-11 tab:w-11 tab:text-lg')} style={{ ['--sc' as string]: color }} aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx('block font-display leading-tight', big ? 'text-base tab:text-xl' : 'text-sm tab:text-base')} style={{ color }}>
          {children}
        </span>
        {sub && <span className="block truncate text-[10px] leading-tight text-parchment/80 tab:text-[11px]">{sub}</span>}
      </span>
      <span className="shrink-0 text-lg opacity-50 transition-opacity group-hover:opacity-100" style={{ color }} aria-hidden>
        ›
      </span>
    </button>
  );
}

/** Dusk over the front: the Empire's citadel in the north-west, the Alliance harbour in the
 *  south-east, the river between them and Ironford's forge glowing on the bridge. */
function HeroScene() {
  const embers = [
    [612, 300, 0], [640, 310, 1.2], [596, 318, 2.1], [628, 296, 3.4], [655, 320, 0.7], [604, 305, 4.3], [622, 312, 5.1],
  ];
  return (
    <svg viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="h-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#120a1c" />
          <stop offset="0.45" stopColor="#3a1f2c" />
          <stop offset="0.72" stopColor="#8a3f24" />
          <stop offset="0.86" stopColor="#e08a3a" />
        </linearGradient>
        <radialGradient id="h-sun" cx="0.52" cy="0.78" r="0.35">
          <stop offset="0" stopColor="#ffd27a" stopOpacity="0.85" />
          <stop offset="0.4" stopColor="#ff8f3a" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ff8f3a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="h-forge" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffcf6a" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="#ff7a2a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="h-river" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2c4a66" />
          <stop offset="0.5" stopColor="#e9a35a" />
          <stop offset="1" stopColor="#2c4a66" />
        </linearGradient>
        <radialGradient id="h-vig" cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.75" />
        </radialGradient>
      </defs>
      <rect width="1200" height="600" fill="url(#h-sky)" />
      <rect width="1200" height="600" fill="url(#h-sun)" />
      {/* stars */}
      {[[90, 40], [210, 90], [330, 30], [470, 70], [760, 50], [880, 100], [1010, 35], [1120, 80], [560, 25], [960, 140]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 ? 1.2 : 1.8} fill="#ffe9c0" opacity={0.5 + (i % 4) * 0.12} />
      ))}
      {/* far mountains */}
      <path d="M0 400 L90 330 L170 372 L260 300 L360 368 L450 320 L540 380 L640 340 L720 372 L820 310 L930 366 L1030 322 L1120 360 L1200 330 L1200 600 L0 600 Z" fill="#4a2633" opacity="0.85" />
      <path d="M0 440 L120 392 L230 428 L330 390 L460 436 L600 404 L740 440 L860 398 L990 438 L1100 404 L1200 430 L1200 600 L0 600 Z" fill="#2e1820" />
      {/* Empire citadel, north-west */}
      <g fill="#1a0d12">
        <rect x="120" y="300" width="150" height="140" />
        <rect x="104" y="262" width="40" height="178" />
        <rect x="246" y="262" width="40" height="178" />
        <rect x="170" y="230" width="50" height="210" />
        {[104, 116, 128, 246, 258, 270].map((x) => <rect key={x} x={x} y="252" width="8" height="12" />)}
        {[170, 182, 194, 206].map((x) => <rect key={x} x={x} y="220" width="8" height="12" />)}
        <path d="M195 230 L195 170" stroke="#1a0d12" strokeWidth="3" />
      </g>
      <path d="M196 172 L240 182 L196 194 Z" fill="#e0533f" />
      <path d="M124 264 L124 236 M266 264 L266 236" stroke="#1a0d12" strokeWidth="2.5" />
      <path d="M125 238 L148 244 L125 250 Z M267 238 L290 244 L267 250 Z" fill="#c8402f" />
      {[[150, 330], [190, 290], [228, 330], [190, 360]].map(([x, y], i) => <rect key={i} x={x} y={y} width="8" height="12" rx="4" fill="#ffb54a" opacity="0.8" />)}
      {/* Alliance harbour, south-east */}
      <g transform="translate(-300 0)">
      <g fill="#0f1a16">
        <rect x="930" y="330" width="170" height="110" />
        <rect x="1060" y="280" width="46" height="160" />
        <path d="M930 330 L1015 268 L1100 330 Z" />
        {[1060, 1072, 1084, 1096].map((x) => <rect key={x} x={x} y="270" width="8" height="12" />)}
        <path d="M1083 280 L1083 216" stroke="#0f1a16" strokeWidth="3" />
      </g>
      <path d="M1084 218 L1128 228 L1084 240 Z" fill="#34c08f" />
      {[[960, 360], [1000, 380], [1040, 360], [1076, 320]].map(([x, y], i) => <rect key={i} x={x} y={y} width="8" height="12" rx="4" fill="#ffd27a" opacity="0.75" />)}
      </g>
      {/* river */}
      <path d="M0 470 C200 440 360 500 600 468 S980 440 1200 472 L1200 500 C980 470 820 520 600 494 S200 470 0 500 Z" fill="url(#h-river)" opacity="0.9" />
      <path d="M0 600 L0 488 C200 470 380 520 600 492 S1000 470 1200 498 L1200 600 Z" fill="#150c08" />
      {/* Ironford: bridge and forge */}
      <g transform="translate(-140 0)">
      <path d="M520 478 Q600 440 680 478" fill="none" stroke="#120806" strokeWidth="9" />
      <g fill="#120806">
        <rect x="560" y="400" width="80" height="62" />
        <path d="M552 404 L600 366 L648 404 Z" />
        <rect x="620" y="356" width="16" height="50" />
      </g>
      <circle cx="600" cy="436" r="60" fill="url(#h-forge)" />
      <rect x="590" y="430" width="20" height="26" rx="2" fill="#ffcf6a" />
      <g className="hero-smoke">
        <circle cx="628" cy="340" r="10" fill="#6a4a3a" opacity="0.35" />
        <circle cx="636" cy="318" r="14" fill="#6a4a3a" opacity="0.25" />
        <circle cx="646" cy="290" r="18" fill="#6a4a3a" opacity="0.15" />
      </g>
      {embers.map(([x, y, d], i) => (
        <circle key={i} cx={x} cy={y} r="2" fill="#ffcf6a" className="hero-ember" style={{ animationDelay: `${d}s` }} />
      ))}
      </g>
      <rect width="1200" height="600" fill="url(#h-vig)" />
    </svg>
  );
}

/** Left half: the title over the dusk scene, and the eight ways to play as medallions. */
function WarTable() {
  return (
    <div className="relative flex h-full min-h-0 flex-col justify-between p-3 tab:p-8">
      <div className="relative flex items-center gap-3 tab:gap-6">
        <span className="h-16 w-16 shrink-0 drop-shadow-[0_0_18px_rgba(255,190,90,0.55)] tab:h-28 tab:w-28">
          <Emblem />
        </span>
        <div className="min-w-0">
          <h1 className="hero-title font-display text-4xl leading-none tab:text-7xl">Balance of Iron</h1>
          <p className="mt-1 font-display text-[13px] italic text-[#ffe2b0] drop-shadow-[0_2px_3px_#000] tab:mt-3 tab:text-xl">{L('Kujte zbraně oběma stranám. Nedovolte nikomu vyhrát.', 'Forge weapons for both sides. Let no one win.')}</p>
        </div>
      </div>
      <div className="relative -mx-3 -mb-3 bg-gradient-to-t from-black/80 via-black/55 to-transparent px-3 pb-3 pt-8 tab:-mx-8 tab:-mb-8 tab:px-8 tab:pb-8">
        <p className="mb-2 hidden max-w-[640px] text-[12px] leading-snug text-[#f3e3c3] drop-shadow-[0_1px_2px_#000] tab:block tab:text-sm">
          {L('Vaše manufaktura v Železném Brodě živí obě armády. Válka nikdy nezačíná vyrovnaně, a když padne jedno hlavní město, padne i vaše neutralita.', 'Your manufactory in Ironford feeds both armies. The war never starts even, and if a capital falls, your neutrality falls with it.')}
        </p>
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#f6d68a] drop-shadow-[0_1px_2px_#000]">{L('Osm cest, jak hrát', 'Eight ways to play')} <span className="normal-case tracking-normal font-normal text-parchment/80">· {L('každá válka jen 4: Zbrojíř + 2 hlavní + 1 vedlejší', 'each war only 4: Armourer + 2 main + 1 side')}</span></div>
        <div className="grid grid-cols-8 gap-1.5 tab:gap-3">
          {PATHS.map((p) => (
            <div key={p.id} className="flex flex-col items-center gap-1 text-center" title={`${p.name} — ${p.style}`}>
              <span className="medal grid h-9 w-9 place-items-center text-base tab:h-14 tab:w-14 tab:text-2xl" style={{ ['--sc' as string]: p.color }} aria-hidden>
                {p.icon}
              </span>
              <span className="w-full truncate text-[9px] font-semibold drop-shadow-[0_1px_2px_#000] tab:text-[11px]" style={{ color: p.color }}>
                {p.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Sub-line of the daily challenge button: today's result and the streak. */
function dailySub(): string {
  const k = todayKey();
  const r = readDaily()[k];
  const streak = dailyStreak();
  const base = r ? L(`dnes: ${r.title}, ${fmt(r.worth)} zl. · zkusit znovu`, `today: ${r.title}, ${fmt(r.worth)} g · try again`) : L('stejná válka pro všechny, každý den jiná', 'the same war for everyone, a new one every day');
  return streak > 1 ? `${base} · 🔥 ${streak} ${L('dní v řadě', 'days in a row')}` : base;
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
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#120a1c]">
      <HeroScene />
      <header className="relative flex shrink-0 items-center gap-2 bg-gradient-to-b from-black/60 to-transparent px-3 py-1.5 tab:px-4">
        <span className="h-6 w-6 shrink-0">
          <Emblem />
        </span>
        <span className="font-display text-sm text-brass tab:text-base">Balance of Iron</span>
        <span className="hidden text-[11px] text-ash tab:inline">· {L('Manufaktura U Kovadliny, Železný Brod', 'The Anvil Manufactory, Ironford')}</span>
        <LangSwitch className="ml-auto" />
      </header>
      <div className="relative flex min-h-0 flex-1 items-stretch gap-2 p-2 tab:gap-4 tab:p-4">
        <div className="hidden min-w-0 flex-1 sm:block">
          <WarTable />
        </div>

        <div className="flex min-h-0 w-full shrink-0 flex-col sm:w-[min(calc(var(--app-w,100vw)*0.46),380px)] tab:w-[420px]">
          <div className="frame flex min-h-0 flex-1 flex-col overflow-y-auto rounded-md p-2 tab:p-4" style={{ backgroundColor: '#1d130aee' }}>
            {panel === 'menu' && (
              <div className="flex min-h-full flex-col gap-1.5 tab:gap-2">
                <div className="flex items-center gap-2 sm:hidden">
                  <span className="h-10 w-10 shrink-0">
                    <Emblem />
                  </span>
                  <span className="font-display text-xl text-brass">Balance of Iron</span>
                </div>
                {canContinue && (
                  <MenuButton
                    big
                    color="#e8b04a"
                    icon="⚒"
                    onClick={() => setScreen('game')}
                    sub={`${game.tutorial ? L('Zkušební hra', 'Trial game') : DIFFICULTY[game.difficulty].name} · ${L('den', 'day')} ${game.day}/${game.maxDays}${game.scenario ? ` · ${game.scenario.title}` : ''}`}
                  >
                    {L('Pokračovat', 'Continue')}
                  </MenuButton>
                )}
                {canGoEndless(game) && (
                  <MenuButton big color="#ffcc4d" icon="∞" onClick={() => setScreen('game')} sub={L(`Vyhráno: ${ENDING_INFO[game.ending!].title} · hrajte dál do ${ENDLESS_DAYS}. dne`, `Won: ${ENDING_INFO[game.ending!].title} · play on to day ${ENDLESS_DAYS}`)}>
                    {L('Nekonečná válka', 'Endless war')}
                  </MenuButton>
                )}
                <MenuButton big={!canContinue && !canGoEndless(game)} color="#ff8f3a" icon="⚔" onClick={() => setPanel('new')} sub={L('25 dní k vítězství · pak třeba nekonečná', '25 days to win · then endless if you like')}>
                  {L('Nová válka', 'New war')}
                </MenuButton>
                <MenuButton color="#6fa8d6" icon="☀" onClick={() => newGame(undefined, 'MASTER', { daily: true })} sub={dailySub()}>
                  {L('Výzva dne', 'Daily challenge')}
                </MenuButton>
                <MenuButton color="#46d690" icon="🧭" onClick={() => newGame(undefined, 'APPRENTICE', { tutorial: true })} sub={L(`${TRIAL_DAYS} dní s průvodcem${firstTime ? ' · doporučeno pro první hru' : ''}`, `${TRIAL_DAYS} days with a guide${firstTime ? ' · recommended for your first game' : ''}`)}>
                  {L('Zkušební hra', 'Trial game')}
                </MenuButton>
                <MenuButton color="#c08cff" icon="🏆" onClick={() => setPanel('hall')} sub={L(`Dokončené války · úspěchy ${achProgress().got}/${achProgress().total}`, `Finished wars · achievements ${achProgress().got}/${achProgress().total}`)}>
                  {L('Síň slávy', 'Hall of fame')}
                </MenuButton>
                <MenuButton color="#2fd4bf" icon="⚙" onClick={() => setPanel('settings')} sub={L('Jazyk, zvuk, hudba, efekty', 'Language, sound, music, effects')}>
                  {L('Nastavení', 'Settings')}
                </MenuButton>
                <div className="pt-1">
                  <TipCard />
                  <PcCard />
                </div>
                {game.ending && (
                  <p className="text-center text-[10px] text-ash">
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
                <div className="sticky -bottom-2 -mx-2 flex gap-1.5 bg-[#1d130a]/95 px-2 pb-2 pt-1.5 tab:-bottom-3 tab:-mx-3 tab:px-3 tab:pb-3">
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
                <AchievementWall />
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
                  [L('Hudba', 'Music'), music, toggleMusic, L('Středověká kapela: loutna, flétna, niněra a buben. S napětím války zrychlí.', 'A medieval band: lute, recorder, hurdy-gurdy and drum. Speeds up as the war grows tense.')],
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
                <UiSizeSetting />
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

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

/** Get the game onto a computer: install it as an app where the browser offers it,
 *  otherwise download one HTML file that plays offline from disk. */
function PcCard() {
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  if (location.protocol === 'file:') return null;
  const color = '#c9a35a';
  return (
    <div className="flex w-full items-center gap-2 rounded border px-2 py-1.5" style={{ borderColor: `${color}55`, background: `${color}10`, boxShadow: `inset 3px 0 0 ${color}` }} data-pc>
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded text-sm" style={{ background: `${color}26`, color }} aria-hidden>
        💾
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>
          {L('Hra do počítače', 'Game for your PC')}
        </span>
        <span className="block text-[11px] leading-snug text-parchment/80">{L('Jeden soubor, hraje se offline dvojklikem.', 'One file, plays offline with a double-click.')}</span>
      </span>
      {install && (
        <button type="button" className="btn-ghost rounded px-2 py-1 text-[11px]" onClick={() => void install.prompt().then(() => setInstall(null))}>
          {L('Nainstalovat', 'Install')}
        </button>
      )}
      <a className="btn-brass rounded px-2 py-1 text-[11px] font-semibold" href="balance-of-iron.html" download="balance-of-iron.html" target="_blank" rel="noopener" data-pc-download>
        {L('Stáhnout', 'Download')}
      </a>
    </div>
  );
}

/** Size of the whole interface (on big screens it already grows with the window). */
function UiSizeSetting() {
  const [v, setV] = useState(uiScale);
  const labels = [L('Menší', 'Smaller'), L('Běžná', 'Normal'), L('Větší', 'Larger'), L('Největší', 'Largest')];
  return (
    <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 rounded-md border border-slate-edge px-2 py-1.5" data-uiscale>
      <span>
        <span className="block text-sm text-parchment">{L('Velikost rozhraní', 'Interface size')}</span>
        <span className="block text-[10px] text-ash">{L('Na velké obrazovce se hra zvětší sama; tady ji doladíte.', 'On a big screen the game grows by itself; fine-tune it here.')}</span>
      </span>
      <span className="flex gap-1">
        {UI_SCALES.map((x, i) => (
          <button
            key={x}
            type="button"
            className={cx('min-h-[36px] rounded px-2 text-[11px]', v === x ? 'btn-brass font-semibold' : 'btn-ghost')}
            onClick={() => {
              setUiScale(x);
              setV(x);
            }}
          >
            {labels[i]}
          </button>
        ))}
      </span>
    </div>
  );
}
