// Wide illustrated banners: the town of Iron Ford under today's sky.
import type { Weather } from '../engine/types';

const SKY: Record<Weather, [string, string]> = {
  CLEAR: ['#2d3f5c', '#c9874a'],
  RAIN: ['#1c2430', '#3c4a5a'],
  FOG: ['#3a3f47', '#6b7078'],
  FROST: ['#25344a', '#8fb0c9'],
  STORM: ['#12161d', '#2c3340'],
};

export type SceneMood = 'calm' | 'war' | 'fire' | 'dawn' | 'night';

/** Town skyline on the bridge with smoking chimneys; mood changes the sky and adds effects. */
export function TownScene({ weather = 'CLEAR', mood = 'calm', height = 96, children }: { weather?: Weather; mood?: SceneMood; height?: number; children?: React.ReactNode }) {
  const [top, bottom] = mood === 'fire' ? ['#2a0f0c', '#b8482a'] : mood === 'dawn' ? ['#3a3350', '#e6a45c'] : mood === 'night' ? ['#0b0e14', '#1d2433'] : SKY[weather];
  const id = `sky-${weather}-${mood}`;
  return (
    <div className="relative w-full overflow-hidden" style={{ height }}>
      <svg viewBox="0 0 1200 120" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={top} />
            <stop offset="1" stopColor={bottom} />
          </linearGradient>
        </defs>
        <rect width="1200" height="120" fill={`url(#${id})`} />
        {(mood === 'dawn' || (mood === 'calm' && weather === 'CLEAR')) && <circle cx="770" cy="88" r="26" fill="#ffcc4d" opacity="0.8" />}
        {mood === 'night' && (
          <g fill="#e8e2d4">
            <circle cx="780" cy="26" r="10" opacity="0.85" />
            {[40, 120, 210, 300, 380, 540].map((x, i) => (
              <circle key={x} cx={x} cy={14 + (i % 3) * 12} r="1" opacity="0.7" />
            ))}
          </g>
        )}
        {[0, 600].map((ox) => (
          <g key={ox} transform={`translate(${ox} 0)`}>
        {/* far hills */}
        <path d="M0 90q60-30 120-12t130-20 140 18 110-14 100 10V120H0z" fill="#000" opacity="0.25" />
        {/* war smoke on the horizon */}
        {(mood === 'war' || mood === 'fire') &&
          [80, 160, 520].map((x, i) => (
            <g key={x}>
              <circle cx={x} cy={70 - i * 4} r={14 + i * 3} fill="#1a1a1a" opacity="0.45" className="animate-[smoke_4s_ease-out_infinite]" style={{ animationDelay: `${i * 0.8}s` }} />
              <circle cx={x} cy="84" r="5" fill="#e0782f" opacity="0.6" className="animate-pulse" />
            </g>
          ))}
        {/* town silhouette */}
        <g fill="#0a0d13">
          <path d="M0 120V96h30V80l14-12 14 12v16h20V72h12V60h6v12h12v24h24V84l18-16 18 16v12h22V66l10-14 10 14v30h30V88h16V74l16-10 16 10v22h28V78h8v-8h6v8h8v18h34V86l12-10 12 10v10h26V70l18-14 18 14v26h30V84h20v12h26V76l14-12 14 12v20h20v24z" />
          {/* bridge */}
          <path d="M0 104h600v6H0z" />
          {[40, 120, 200, 280, 360, 440, 520].map((x) => (
            <path key={x} d={`M${x - 30} 120a30 14 0 0160 0z`} fill="#161a20" />
          ))}
        </g>
        {/* lit windows */}
        <g fill="#ffcc4d" opacity="0.75">
          {[
            [36, 88],
            [96, 80],
            [150, 90],
            [212, 74],
            [268, 82],
            [330, 84],
            [398, 88],
            [452, 80],
            [520, 86],
          ].map(([x, y]) => (
            <rect key={`${x}`} x={x} y={y} width="3" height="4" />
          ))}
        </g>
        {/* chimney smoke */}
        {[96, 330, 452].map((x, i) => (
          <circle key={x} cx={x + 4} cy="54" r="5" fill="#6b6f78" opacity="0.5" className="animate-[smoke_3.2s_ease-out_infinite]" style={{ animationDelay: `${i * 1.1}s` }} />
        ))}
          </g>
        ))}
        {/* weather */}
        {(weather === 'RAIN' || weather === 'STORM') && (
          <g className="animate-[rain_0.6s_linear_infinite]" opacity="0.45">
            {Array.from({ length: 80 }, (_, i) => (
              <path key={i} d={`M${(i * 31) % 1200} ${((i * 37) % 160) - 60}l-5 14`} stroke="#9cc3e0" strokeWidth="1" />
            ))}
          </g>
        )}
        {weather === 'STORM' && <rect width="1200" height="120" fill="#e8f0ff" opacity="0" className="animate-[lightning_5s_linear_infinite]" />}
        {weather === 'FROST' && (
          <g className="animate-[snow_5s_linear_infinite]">
            {Array.from({ length: 70 }, (_, i) => (
              <circle key={i} cx={(i * 71) % 1200} cy={((i * 29) % 140) - 30} r="1.2" fill="#fff" opacity="0.8" />
            ))}
          </g>
        )}
        {weather === 'FOG' && <rect y="60" width="1200" height="60" fill="#a7adb8" opacity="0.25" />}
      </svg>
      <div className="absolute inset-0 bg-gradient-to-t from-[#161920] via-transparent to-transparent" />
      {children && <div className="absolute inset-0">{children}</div>}
    </div>
  );
}

/** Round brass medallion for an event's emblem. */
export function Medallion({ children, size = 56 }: { children: React.ReactNode; size?: number }) {
  return (
    <div
      className="grid shrink-0 place-items-center rounded-full border-2 border-brass bg-[radial-gradient(circle_at_35%_30%,#3a3326,#14161b)] shadow-[0_0_18px_rgba(212,163,89,0.35)]"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
    >
      {children}
    </div>
  );
}

/** Full-screen title backdrop: dusk over the Red River, Iron Ford's forges glowing
 *  on the bridge, the two armies' banners on the hills to either side. */
export function TitleBackdrop({ still = false }: { still?: boolean }) {
  const embers = Array.from({ length: 26 }, (_, i) => ({ x: 640 + ((i * 53) % 320), d: 3 + (i % 5), delay: (i * 0.37) % 4 }));
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="tb-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b0e16" />
          <stop offset="0.45" stopColor="#2a2238" />
          <stop offset="0.72" stopColor="#8a4a2e" />
          <stop offset="1" stopColor="#d48a42" />
        </linearGradient>
        <radialGradient id="tb-forge" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffb347" stopOpacity="0.9" />
          <stop offset="1" stopColor="#e0782f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tb-river" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a4a30" />
          <stop offset="1" stopColor="#14202a" />
        </linearGradient>
        <linearGradient id="tb-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.6" stopColor="#0a0d13" stopOpacity="0" />
          <stop offset="1" stopColor="#0a0d13" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#tb-sky)" />
      {/* stars */}
      <g fill="#e8e2d4">
        {Array.from({ length: 60 }, (_, i) => (
          <circle key={i} cx={(i * 263) % 1600} cy={(i * 97) % 300} r={i % 7 === 0 ? 1.8 : 1} opacity={0.3 + ((i * 13) % 7) / 10} />
        ))}
      </g>
      <circle cx="1220" cy="170" r="46" fill="#efe6cf" opacity="0.92" />
      <circle cx="1238" cy="160" r="44" fill="#2a2238" opacity="0.55" />
      {/* far mountains */}
      <path d="M0 560L120 430 220 500 340 380 470 520 560 460 640 560H0z" fill="#241e2c" />
      <path d="M960 560l110-140 90 80 130-150 120 120 90-60 100 150H960z" fill="#241e2c" />
      <path d="M340 380l-30 40 22-6 8 14zM1290 370l-26 36 20-4 6 12z" fill="#cfc8d8" opacity="0.5" />
      {/* hills with armies */}
      <path d="M0 640Q200 540 420 600T760 640V900H0z" fill="#17141c" />
      <path d="M840 640Q1060 560 1260 600T1600 620V900H840z" fill="#17141c" />
      {[90, 170, 250, 330].map((x, i) => (
        <g key={`e${x}`} transform={`translate(${x} ${600 - i * 10})`}>
          <path d="M0 0v-70" stroke="#3a3326" strokeWidth="4" />
          <path d="M2 -70h46l-12 12 12 12H2z" fill="#dc4a3b">
            {!still && <animate attributeName="d" values="M2 -70h46l-12 12 12 12H2z;M2 -70h44l-14 13 14 11H2z;M2 -70h46l-12 12 12 12H2z" dur={`${1.6 + i * 0.2}s`} repeatCount="indefinite" />}
          </path>
          {[-18, -6, 6, 18].map((dx) => (
            <path key={dx} d={`M${dx} 0v-26`} stroke="#5a5048" strokeWidth="2" />
          ))}
        </g>
      ))}
      {[1270, 1350, 1430, 1510].map((x, i) => (
        <g key={`a${x}`} transform={`translate(${x} ${590 + i * 8})`}>
          <path d="M0 0v-70" stroke="#3a3326" strokeWidth="4" />
          <path d="M-2 -70h-46l12 12-12 12h46z" fill="#2ea67d">
            {!still && <animate attributeName="d" values="M-2 -70h-46l12 12-12 12h46z;M-2 -70h-44l14 13-14 11h44z;M-2 -70h-46l12 12-12 12h46z" dur={`${1.7 + i * 0.2}s`} repeatCount="indefinite" />}
          </path>
          {[-18, -6, 6, 18].map((dx) => (
            <path key={dx} d={`M${dx} 0v-26`} stroke="#5a5048" strokeWidth="2" />
          ))}
        </g>
      ))}
      {/* river */}
      <path d="M700 900C740 780 860 760 800 660 780 620 820 590 800 560H860C880 600 850 630 880 670 940 760 860 800 900 900z" fill="url(#tb-river)" />
      {/* bridge and town */}
      <g transform="translate(560 660)">
        <path d="M0 0h480v18H0z" fill="#2c2620" />
        {[40, 120, 200, 280, 360, 440].map((x) => (
          <path key={x} d={`M${x - 34} 18h68v50a34 34 0 00-68 0z`} fill="#2c2620" />
        ))}
        <g fill="#1d1a18">
          <path d="M20 0v-60l30-30 30 30V0zM90 0v-90h20v-30h14v30h20V0zM160 0v-70l40-34 40 34V0zM250 0v-120l22-30 22 30V0zM310 0v-64l34-28 34 28V0zM390 0v-80h50V0z" />
        </g>
        <g fill="#ffcf73">
          {[
            [40, -40],
            [100, -60],
            [118, -100],
            [190, -46],
            [214, -46],
            [266, -90],
            [266, -50],
            [334, -40],
            [404, -56],
            [424, -56],
          ].map(([x, y]) => (
            <rect key={`${x}${y}`} x={x} y={y} width="8" height="12" opacity="0.85" />
          ))}
        </g>
        {/* the forge glow */}
        <ellipse cx="415" cy="-10" rx="90" ry="60" fill="url(#tb-forge)">
          {!still && <animate attributeName="opacity" values="0.6;1;0.75;0.95;0.6" dur="1.6s" repeatCount="indefinite" />}
        </ellipse>
        <path d="M420 -80v-40h14v40" fill="#1d1a18" />
        {!still &&
          embers.map((e, i) => (
            <circle key={i} cx={e.x - 560 + (i % 3) * 4} cy="-120" r="2" fill="#ffb347">
              <animate attributeName="cy" values="-110;-330" dur={`${e.d}s`} begin={`${e.delay}s`} repeatCount="indefinite" />
              <animate attributeName="opacity" values="1;0" dur={`${e.d}s`} begin={`${e.delay}s`} repeatCount="indefinite" />
            </circle>
          ))}
      </g>
      <rect width="1600" height="900" fill="url(#tb-fade)" />
    </svg>
  );
}

/** Emblem: anvil inside a brass cog, split crimson/verdigris. */
export function Emblem({ size, className = 'h-full w-full' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={size ? undefined : className} aria-hidden>
      <defs>
        <clipPath id="em-l">
          <rect width="50" height="100" />
        </clipPath>
        <clipPath id="em-r">
          <rect x="50" width="50" height="100" />
        </clipPath>
      </defs>
      <g fill="#e8b04a">
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x="45" y="2" width="10" height="14" rx="2" transform={`rotate(${i * 30} 50 50)`} />
        ))}
      </g>
      <circle cx="50" cy="50" r="38" fill="#e8b04a" />
      <circle cx="50" cy="50" r="32" fill="#dc4a3b" clipPath="url(#em-l)" />
      <circle cx="50" cy="50" r="32" fill="#2ea67d" clipPath="url(#em-r)" />
      <path d="M24 46h44c0 7-6 10-13 10H43c-6 0-12-3-19-10z" fill="#1d1a18" />
      <path d="M68 46l12-2-12 6z" fill="#1d1a18" />
      <path d="M42 56h14l4 14H38z" fill="#1d1a18" />
      <path d="M32 74h36" stroke="#1d1a18" strokeWidth="5" strokeLinecap="round" />
      <path d="M50 18v14" stroke="#f3d79c" strokeWidth="2" />
    </svg>
  );
}
