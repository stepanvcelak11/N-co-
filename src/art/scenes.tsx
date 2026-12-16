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
        {(mood === 'dawn' || (mood === 'calm' && weather === 'CLEAR')) && <circle cx="770" cy="88" r="26" fill="#f2c14e" opacity="0.8" />}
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
        <g fill="#0d0f12">
          <path d="M0 120V96h30V80l14-12 14 12v16h20V72h12V60h6v12h12v24h24V84l18-16 18 16v12h22V66l10-14 10 14v30h30V88h16V74l16-10 16 10v22h28V78h8v-8h6v8h8v18h34V86l12-10 12 10v10h26V70l18-14 18 14v26h30V84h20v12h26V76l14-12 14 12v20h20v24z" />
          {/* bridge */}
          <path d="M0 104h600v6H0z" />
          {[40, 120, 200, 280, 360, 440, 520].map((x) => (
            <path key={x} d={`M${x - 30} 120a30 14 0 0160 0z`} fill="#161a20" />
          ))}
        </g>
        {/* lit windows */}
        <g fill="#f2c14e" opacity="0.75">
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
