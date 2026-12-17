import { useEffect, useState } from 'react';
import { sound } from '../audio/soundEngine';
import { DIFFICULTY } from '../engine/difficulty';
import { ENDING_INFO, TRIAL_DAYS } from '../engine/simulation';
import type { DifficultyId, StartPackId } from '../engine/types';
import { PackPicker } from './PackShowcase';
import { Emblem } from '../art/scenes';
import { PATHS } from '../engine/skills';
import { useGame } from '../store/gameStore';
import { DifficultyPicker, HallOfFame } from './Overlays';
import { cx } from './ui';
import { TIPS } from './tips';
import { LangSwitch } from './LangSwitch';
import { L, dayN } from '../i18n';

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
      style={{ borderColor: `${color}99`, background: big ? `linear-gradient(90deg, ${color}40, ${color}14)` : `${color}14`, boxShadow: `inset 4px 0 0 ${color}` }}
    >
      <span className={cx('grid shrink-0 place-items-center rounded-md', big ? 'h-10 w-10 text-xl tab:h-12 tab:w-12 tab:text-2xl' : 'h-8 w-8 text-base tab:h-10 tab:w-10 tab:text-lg')} style={{ background: `${color}33`, boxShadow: `0 0 10px ${color}44` }} aria-hidden>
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

/** The front as on the game map: the Empire in the north, the Alliance in the south, Ironford on the river. */
function MiniMap() {
  const route = [
    [200, 28],
    [120, 62],
    [250, 80],
    [200, 112],
    [130, 140],
    [270, 160],
    [200, 194],
  ];
  return (
    <svg viewBox="0 0 400 222" className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <defs>
        <clipPath id="mm-clip">
          <rect x="4" y="4" width="392" height="214" rx="10" />
        </clipPath>
      </defs>
      <g clipPath="url(#mm-clip)">
        <rect x="0" y="0" width="400" height="112" fill="#ee5f4c" opacity="0.22" />
        <rect x="0" y="112" width="400" height="112" fill="#34b98b" opacity="0.22" />
        <path d="M0 108 C70 92 120 128 200 110 S330 92 400 112" fill="none" stroke="#5a8fc0" strokeWidth="10" opacity="0.75" />
        <path d="M0 108 C70 92 120 128 200 110 S330 92 400 112" fill="none" stroke="#a8d0ee" strokeWidth="3" />
        {[[40, 30], [70, 50], [330, 40], [355, 26]].map(([x, y], i) => (
          <path key={i} d={`M${x - 14} ${y + 10} L${x} ${y - 8} L${x + 14} ${y + 10} Z`} fill="#8a6a3a" opacity="0.45" />
        ))}
        {[[60, 180], [90, 196], [330, 186], [350, 200]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="7" fill="#3c7a4a" opacity="0.4" />
        ))}
      </g>
      <rect x="4" y="4" width="392" height="214" rx="10" fill="none" stroke="#8a6a3a" strokeWidth="2" />
      <polyline points={route.map((p) => p.join(',')).join(' ')} fill="none" stroke="#6b4a22" strokeWidth="2" strokeDasharray="5 5" opacity="0.7" />
      {route.map(([x, y], i) => {
        const cap = i === 0 || i === route.length - 1;
        const mid = i === 3;
        const c = i < 3 ? '#c8402f' : i > 3 ? '#1f8a64' : '#e8b04a';
        return <circle key={i} cx={x} cy={y} r={cap ? 13 : mid ? 15 : 7} fill={mid ? '#2a1c10' : '#f5ead0'} stroke={c} strokeWidth={cap || mid ? 4 : 3} />;
      })}
      <text x="200" y="33" textAnchor="middle" fontSize="13" fill="#c8402f">♛</text>
      <text x="200" y="199" textAnchor="middle" fontSize="13" fill="#1f8a64">♛</text>
      <text x="200" y="117" textAnchor="middle" fontSize="15" fill="#e8b04a">⚖</text>
      <g fontFamily="Georgia, 'Times New Roman', serif" fontWeight="600">
        <text x="222" y="24" fontSize="13" fill="#c8402f">{L('Severní impérium', 'Northern Empire')}</text>
        <text x="222" y="38" fontSize="9" fill="#6b4a22">{L('Severní Citadela', 'Northern Citadel')}</text>
        <text x="222" y="196" fontSize="13" fill="#1f8a64">{L('Svobodná aliance', 'Free Alliance')}</text>
        <text x="222" y="209" fontSize="9" fill="#6b4a22">{L('Svobodný přístav', 'Free Harbour')}</text>
        <text x="222" y="104" fontSize="11" fill="#3a2a18">{L('Železný Brod — vy', 'Ironford — you')}</text>
      </g>
    </svg>
  );
}

/** Left half: the war table — a parchment sheet with the two sides, the scale and the eight paths. */
function WarTable() {
  return (
    <div className="paper relative flex h-full min-h-0 flex-col overflow-hidden rounded-md border-2 border-[#8a6a3a] p-3 shadow-2xl shadow-black/70 tab:p-6">
      <div className="relative flex items-center gap-3 tab:gap-5">
        <span className="h-14 w-14 shrink-0 drop-shadow-[0_3px_4px_rgba(0,0,0,0.4)] tab:h-24 tab:w-24">
          <Emblem />
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-3xl leading-none text-[#3a2a18] tab:text-6xl">Balance of Iron</h1>
          <p className="mt-1 font-display text-[13px] italic text-[#6b4a22] tab:mt-2 tab:text-lg">{L('Kujte zbraně oběma stranám. Nedovolte nikomu vyhrát.', 'Forge weapons for both sides. Let no one win.')}</p>
        </div>
      </div>
      <div className="relative mt-2 min-h-0 flex-1 tab:mt-3">
        <MiniMap />
      </div>
      <p className="relative mt-1 hidden text-center text-[12px] leading-snug text-[#3a2a18] tab:block">
        {L('Vaše manufaktura živí obě armády. Válka nikdy nezačíná vyrovnaně, a když padne jedno hlavní město, padne i vaše neutralita.', 'Your manufactory feeds both armies. The war never starts even, and if a capital falls, your neutrality falls with it.')}
      </p>
      <div className="relative pt-2">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#6b4a22]">{L('Osm cest, jak hrát', 'Eight ways to play')}</div>
        <div className="grid grid-cols-4 gap-1 tab:grid-cols-8">
          {PATHS.map((p) => (
            <div key={p.id} className="flex flex-col items-center gap-0.5 rounded border bg-[#2a1c10] px-0.5 py-1 text-center" style={{ borderColor: `${p.color}99` }} title={p.style}>
              <span className="text-base tab:text-xl" aria-hidden>
                {p.icon}
              </span>
              <span className="w-full truncate text-[9px] font-semibold tab:text-[10px]" style={{ color: p.color }}>
                {p.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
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
    <div className="relative flex h-full w-full flex-col overflow-hidden wood">
      <header className="wood-band flex shrink-0 items-center gap-2 px-3 py-1.5 tab:px-4">
        <span className="h-6 w-6 shrink-0">
          <Emblem />
        </span>
        <span className="font-display text-sm text-brass tab:text-base">Balance of Iron</span>
        <span className="hidden text-[11px] text-ash tab:inline">· {L('Manufaktura U Kovadliny, Železný Brod', 'The Anvil Manufactory, Ironford')}</span>
        <LangSwitch className="ml-auto" />
      </header>
      <div className="flex min-h-0 flex-1 items-stretch gap-2 p-2 tab:gap-4 tab:p-4">
        <div className="hidden min-w-0 flex-1 sm:block">
          <WarTable />
        </div>

        <div className="flex min-h-0 w-full shrink-0 flex-col sm:w-[min(46vw,380px)] tab:w-[420px]">
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-md border-2 border-[#8a6a3a] bg-[#1d130a]/80 p-2 shadow-2xl shadow-black tab:p-3">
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
                <MenuButton big={!canContinue} color="#ff8f3a" icon="⚔" onClick={() => setPanel('new')} sub={L('45 dní · obtížnost a start podle vás', '45 days · your difficulty and start')}>
                  {L('Nová válka', 'New war')}
                </MenuButton>
                <MenuButton color="#46d690" icon="🧭" onClick={() => newGame(undefined, 'APPRENTICE', { tutorial: true })} sub={L(`${TRIAL_DAYS} dní s průvodcem${firstTime ? ' · doporučeno pro první hru' : ''}`, `${TRIAL_DAYS} days with a guide${firstTime ? ' · recommended for your first game' : ''}`)}>
                  {L('Zkušební hra', 'Trial game')}
                </MenuButton>
                <MenuButton color="#c08cff" icon="🏆" onClick={() => setPanel('hall')} sub={L('Vaše dokončené války', 'Your finished wars')}>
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
