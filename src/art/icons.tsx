// Hand-drawn SVG icon set. Duotone engraving style: a filled body in "metal" tones
// with a brass outline, so items read at 16px in lists and at 48px in cards.
import type { ItemId, Resource, Weather, WorkshopId } from '../engine/types';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const STEEL = '#9aa3b2';
const DARK = '#3a404c';
const WOOD = '#8a5a34';
const FIRE = '#e0782f';
const BRASS = '#e8b04a';
const CLOTH = '#5b6b55';

function Svg({ size, className, children, title }: { size: number; className?: string; children: React.ReactNode; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

const ITEM_ART: Record<ItemId, React.ReactNode> = {
  light_blades: (
    <g>
      <path d="M7 25L22 6l3 1-15 21z" fill={STEEL} stroke={DARK} strokeWidth="0.8" />
      <path d="M8.5 24.5L23 7" stroke="#e6ebf2" strokeWidth="0.8" />
      <path d="M5 23l5 5" stroke={BRASS} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M4 28l3-3" stroke={WOOD} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M17 24l9-9 2 1-9 10z" fill={STEEL} stroke={DARK} strokeWidth="0.8" opacity="0.85" />
      <path d="M15 22l4 4" stroke={BRASS} strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  heavy_plate: (
    <g>
      <path d="M8 6h16l2 6-2 14H8L6 12z" fill={STEEL} stroke={DARK} strokeWidth="1" />
      <path d="M16 6v20" stroke={DARK} strokeWidth="1" />
      <path d="M9 12h14M9.5 17h13" stroke="#e6ebf2" strokeWidth="0.9" opacity="0.8" />
      <path d="M6 12l-3 2v5l3 1M26 12l3 2v5l-3 1" fill={STEEL} stroke={DARK} strokeWidth="1" />
      <circle cx="12" cy="9" r="0.9" fill={BRASS} />
      <circle cx="20" cy="9" r="0.9" fill={BRASS} />
    </g>
  ),
  halberds: (
    <g>
      <path d="M10 29L22 5" stroke={WOOD} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M19 6c4-1 7 2 7 6l-5-2z" fill={STEEL} stroke={DARK} strokeWidth="0.8" />
      <path d="M20 10l-5-3 2-3z" fill={STEEL} stroke={DARK} strokeWidth="0.8" />
      <path d="M22 5l2-4" stroke={STEEL} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12 25l3 1.5" stroke={BRASS} strokeWidth="1.6" />
    </g>
  ),
  heavy_crossbows: (
    <g>
      <path d="M5 11c6-6 16-6 22 0" fill="none" stroke={WOOD} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M6 11l10 6 10-6" fill="none" stroke="#d9d2c2" strokeWidth="0.8" />
      <rect x="14.5" y="8" width="3" height="20" rx="1" fill={WOOD} stroke={DARK} strokeWidth="0.6" />
      <path d="M16 3v14" stroke={STEEL} strokeWidth="1.4" />
      <path d="M14 5l2-3 2 3z" fill={STEEL} />
      <circle cx="16" cy="22" r="2.2" fill={STEEL} stroke={DARK} strokeWidth="0.6" />
    </g>
  ),
  siege_ram: (
    <g>
      <path d="M4 14l20-1v5L4 19z" fill={WOOD} stroke={DARK} strokeWidth="0.8" />
      <path d="M24 12c3 0 5 1.5 5 3.5S27 19 24 19z" fill={STEEL} stroke={DARK} strokeWidth="0.8" />
      <path d="M26 12c1-3 3-3 4-2M26 19c1 3 3 3 4 2" stroke={STEEL} strokeWidth="1.3" fill="none" />
      <path d="M6 9l6 5M18 9l-6 5" stroke={WOOD} strokeWidth="1.2" />
      <path d="M5 9h15" stroke={WOOD} strokeWidth="1.6" />
      <circle cx="8" cy="24" r="3" fill={DARK} stroke={WOOD} strokeWidth="1.4" />
      <circle cx="19" cy="24" r="3" fill={DARK} stroke={WOOD} strokeWidth="1.4" />
      <path d="M9 14v5M14 14v5M19 13.5v5" stroke={BRASS} strokeWidth="0.9" />
    </g>
  ),
  trebuchet: (
    <g>
      <path d="M8 28l6-16 6 16" fill="none" stroke={WOOD} strokeWidth="2" />
      <path d="M5 28h22" stroke={WOOD} strokeWidth="2" strokeLinecap="round" />
      <path d="M4 6l22 10" stroke={WOOD} strokeWidth="1.8" strokeLinecap="round" />
      <rect x="22" y="15" width="6" height="6" rx="1" fill={DARK} stroke={STEEL} strokeWidth="0.8" />
      <path d="M4 6l1 7" stroke="#d9d2c2" strokeWidth="0.7" />
      <circle cx="5" cy="14" r="2" fill={STEEL} stroke={DARK} strokeWidth="0.6" />
      <circle cx="14" cy="12" r="1.3" fill={BRASS} />
    </g>
  ),
  greek_fire: (
    <g>
      <path d="M10 13h12l2 4v8a3 3 0 01-3 3H11a3 3 0 01-3-3v-8z" fill="#7a4b2a" stroke={DARK} strokeWidth="0.8" />
      <path d="M13 9h6v4h-6z" fill="#7a4b2a" stroke={DARK} strokeWidth="0.8" />
      <path d="M8 19h16" stroke={BRASS} strokeWidth="1" />
      <path d="M16 9c-3-3 0-5-1-8 4 2 5 5 3 8" fill={FIRE} />
      <path d="M16 9c-1-2 0-3 0-4 1.5 1 2 2.5 1 4" fill="#ffd27a" />
    </g>
  ),
  field_medicine: (
    <g>
      <rect x="5" y="9" width="22" height="17" rx="2.5" fill="#d9d2c2" stroke={DARK} strokeWidth="0.8" />
      <path d="M12 9V6h8v3" fill="none" stroke={WOOD} strokeWidth="1.6" />
      <path d="M14 13h4v3.5h3.5v4H18V24h-4v-3.5h-3.5v-4H14z" fill="#dc4a3b" />
    </g>
  ),
  smoke_bombs: (
    <g>
      <circle cx="13" cy="21" r="7" fill={DARK} stroke={STEEL} strokeWidth="1" />
      <path d="M17 15l3-3" stroke={WOOD} strokeWidth="1.6" />
      <circle cx="21" cy="10" r="3" fill="#9ba4b8" opacity="0.8" />
      <circle cx="25" cy="7" r="3.5" fill="#a7adb8" opacity="0.7" />
      <circle cx="27" cy="12" r="2.5" fill="#9ba4b8" opacity="0.6" />
      <path d="M10 18a4 4 0 013-2" stroke="#e6ebf2" strokeWidth="0.9" fill="none" opacity="0.6" />
    </g>
  ),
  pontoons: (
    <g>
      <path d="M3 17h26l-3 6H6z" fill={WOOD} stroke={DARK} strokeWidth="0.8" />
      <path d="M5 13h22v4H5z" fill="#a8774a" stroke={DARK} strokeWidth="0.6" />
      <path d="M9 13v4M14 13v4M19 13v4M24 13v4" stroke={DARK} strokeWidth="0.6" />
      <path d="M2 27c3-2 5 2 8 0s5 2 8 0 5 2 8 0 3 1 4 0" fill="none" stroke="#4f8fb0" strokeWidth="1.4" />
    </g>
  ),
  winter_gear: (
    <g>
      <path d="M11 5h10l6 5-3 4-2-1v14H10V13l-2 1-3-4z" fill={CLOTH} stroke={DARK} strokeWidth="0.8" />
      <path d="M11 5c1 3 9 3 10 0" fill="#e8e2d4" stroke={DARK} strokeWidth="0.6" />
      <path d="M10 22h12" stroke="#e8e2d4" strokeWidth="2" />
      <path d="M16 9v18" stroke={DARK} strokeWidth="0.7" />
      <circle cx="16" cy="13" r="0.9" fill={BRASS} />
      <circle cx="16" cy="17" r="0.9" fill={BRASS} />
    </g>
  ),
  cipher_wheels: (
    <g>
      <circle cx="16" cy="16" r="11" fill={BRASS} stroke={DARK} strokeWidth="0.8" />
      <circle cx="16" cy="16" r="7.5" fill="#a77d3f" stroke={DARK} strokeWidth="0.6" />
      <circle cx="16" cy="16" r="3.5" fill={DARK} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return <path key={i} d={`M${16 + Math.cos(a) * 8.5} ${16 + Math.sin(a) * 8.5}L${16 + Math.cos(a) * 10.5} ${16 + Math.sin(a) * 10.5}`} stroke={DARK} strokeWidth="0.9" />;
      })}
      <path d="M16 16l4-6" stroke="#f5e3bd" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  ),
};

export function ItemIcon({ id, size = 20, className, broken }: { id: ItemId; size?: number; className?: string; broken?: boolean }) {
  return (
    <Svg size={size} className={className}>
      {ITEM_ART[id]}
      {broken && <path d="M9 4l5 8-3 3 6 7-2 6" fill="none" stroke="#ff6a4d" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />}
    </Svg>
  );
}

const RES_ART: Record<Resource, React.ReactNode> = {
  iron: (
    <g>
      <path d="M4 20l5-7h16l3 7z" fill="#6e7784" stroke={DARK} strokeWidth="0.8" />
      <path d="M7 15l4-5h12l2 5z" fill="#8f98a6" stroke={DARK} strokeWidth="0.8" />
      <path d="M11 10h12" stroke="#d6dde8" strokeWidth="0.9" />
      <path d="M5 26h22" stroke="#4a515c" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  coal: (
    <g>
      <path d="M6 22l3-8 6-3 5 3 2 8-7 4z" fill="#2c3038" stroke="#a3acbb" strokeWidth="1.1" />
      <path d="M17 24l4-6 6 2 0 6z" fill="#363b45" stroke="#a3acbb" strokeWidth="1.1" />
      <path d="M11 15l3 3M15 13l2 4" stroke="#c9d0db" strokeWidth="0.9" />
      <circle cx="21" cy="11" r="2" fill={FIRE} opacity="0.7" />
    </g>
  ),
  wood: (
    <g>
      <rect x="4" y="9" width="24" height="7" rx="3.5" fill={WOOD} stroke={DARK} strokeWidth="0.8" />
      <rect x="4" y="17" width="24" height="7" rx="3.5" fill="#9b6a3f" stroke={DARK} strokeWidth="0.8" />
      <ellipse cx="25" cy="12.5" rx="2.4" ry="3.2" fill="#d8b07a" stroke={DARK} strokeWidth="0.6" />
      <ellipse cx="25" cy="20.5" rx="2.4" ry="3.2" fill="#d8b07a" stroke={DARK} strokeWidth="0.6" />
      <circle cx="25" cy="12.5" r="1" fill="none" stroke={WOOD} strokeWidth="0.5" />
    </g>
  ),
  sulfur: (
    <g>
      <path d="M8 24l3-12 5-5 5 5 3 12z" fill="#d6c03a" stroke="#6f6320" strokeWidth="0.9" />
      <path d="M16 7v17M11 12l10 0" stroke="#f3e68a" strokeWidth="0.8" opacity="0.7" />
      <path d="M6 26h20" stroke="#6f6320" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  ),
  leather: (
    <g>
      <path d="M7 6c3 2 15 2 18 0l1 6-2 3 2 4-1 7c-3-2-15-2-18 0l-1-7 2-4-2-3z" fill="#8a5a3a" stroke={DARK} strokeWidth="0.8" />
      <path d="M9 10c3 1 11 1 14 0M9 22c3-1 11-1 14 0" stroke="#c48b5e" strokeWidth="0.8" strokeDasharray="1.5 1.2" fill="none" />
    </g>
  ),
};

export function ResourceIcon({ id, size = 16, className }: { id: Resource; size?: number; className?: string }) {
  return (
    <Svg size={size} className={className}>
      {RES_ART[id]}
    </Svg>
  );
}

export function WorkshopIcon({ id, size = 20, className }: { id: WorkshopId; size?: number; className?: string }) {
  return (
    <Svg size={size} className={className}>
      {id === 'FORGE' && (
        <g>
          <path d="M4 13h18c0 3-3 4-6 4h-6c-2 0-4-1-6-4z" fill="#59606c" stroke={DARK} strokeWidth="0.8" />
          <path d="M22 13l6-1-6 3z" fill="#59606c" />
          <path d="M11 17h6l2 7h-10z" fill="#3a404c" stroke="#59606c" strokeWidth="0.8" />
          <path d="M7 27h14" stroke="#59606c" strokeWidth="2" strokeLinecap="round" />
          <path d="M20 4l6 6" stroke={WOOD} strokeWidth="2" strokeLinecap="round" />
          <rect x="15" y="2" width="7" height="4" rx="1" transform="rotate(45 18.5 4)" fill={STEEL} />
        </g>
      )}
      {id === 'CARPENTRY' && (
        <g>
          <path d="M4 22l18-14 3 3-18 14z" fill="#b5844f" stroke={DARK} strokeWidth="0.8" />
          <path d="M6 24l-2 4 4-2" fill={STEEL} />
          <path d="M18 24h10M23 19v10" stroke={WOOD} strokeWidth="2" strokeLinecap="round" />
          <circle cx="23" cy="24" r="2.5" fill={STEEL} stroke={DARK} strokeWidth="0.6" />
        </g>
      )}
      {id === 'ALCHEMY' && (
        <g>
          <path d="M13 4h6v8l6 12a2 2 0 01-2 3H9a2 2 0 01-2-3l6-12z" fill="#2c4a44" stroke={STEEL} strokeWidth="0.9" />
          <path d="M9 21h14l2 3a2 2 0 01-2 3H9a2 2 0 01-2-3z" fill="#5fbf96" opacity="0.85" />
          <circle cx="14" cy="18" r="1" fill="#9fe8c8" />
          <circle cx="18" cy="15" r="0.8" fill="#9fe8c8" />
          <path d="M12 4h8" stroke={BRASS} strokeWidth="1.4" strokeLinecap="round" />
        </g>
      )}
      {id === 'LOGISTICS' && (
        <g>
          <path d="M4 12h17v9H4z" fill="#b5844f" stroke={DARK} strokeWidth="0.8" />
          <path d="M21 15h4l3 3v3h-7z" fill={STEEL} stroke={DARK} strokeWidth="0.8" />
          <path d="M4 12c2-5 15-5 17 0" fill="#d9d2c2" stroke={DARK} strokeWidth="0.8" />
          <circle cx="9" cy="23" r="3" fill={DARK} stroke={WOOD} strokeWidth="1.3" />
          <circle cx="23" cy="23" r="3" fill={DARK} stroke={WOOD} strokeWidth="1.3" />
        </g>
      )}
    </Svg>
  );
}

export function WeatherIcon({ id, size = 18, className }: { id: Weather; size?: number; className?: string }) {
  return (
    <Svg size={size} className={className}>
      {id === 'CLEAR' && (
        <g>
          <circle cx="16" cy="16" r="6" fill="#ffcc4d" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return <path key={i} d={`M${16 + Math.cos(a) * 9} ${16 + Math.sin(a) * 9}L${16 + Math.cos(a) * 12} ${16 + Math.sin(a) * 12}`} stroke="#ffcc4d" strokeWidth="1.8" strokeLinecap="round" />;
          })}
        </g>
      )}
      {id !== 'CLEAR' && <path d="M8 19a5 5 0 01.5-10 7 7 0 0113 1.5A4.3 4.3 0 0123 19z" fill={id === 'STORM' ? '#5d6472' : '#9ba4b8'} />}
      {id === 'RAIN' && <path d="M10 22l-1.5 4M16 22l-1.5 4M22 22l-1.5 4" {...S} stroke="#6fa8d6" />}
      {id === 'FOG' && <path d="M5 23h20M8 27h18" {...S} stroke="#a7adb8" />}
      {id === 'FROST' && <path d="M16 21v9M12 23l8 5M20 23l-8 5" {...S} stroke="#bfe3ff" />}
      {id === 'STORM' && <path d="M17 19l-4 6h4l-2 6 6-8h-4l2-4z" fill="#ffcc4d" />}
    </Svg>
  );
}

/** Small coin used next to gold amounts. */
export function Coin({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} className={className} aria-hidden>
      <circle cx="8" cy="8" r="7" fill="#e8b04a" stroke="#8a6a32" strokeWidth="1" />
      <circle cx="8" cy="8" r="4.5" fill="none" stroke="#f3d79c" strokeWidth="0.8" />
      <path d="M8 5v6" stroke="#8a6a32" strokeWidth="1.2" />
    </svg>
  );
}
