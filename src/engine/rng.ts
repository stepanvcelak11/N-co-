// Deterministic seeded RNG (mulberry32). The RNG state lives inside GameState,
// so every simulation step is a pure function of its input state.

export interface RngHost {
  rng: number;
}

export function nextRandom(host: RngHost): number {
  let t = (host.rng = (host.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randRange(host: RngHost, min: number, max: number): number {
  return min + nextRandom(host) * (max - min);
}

export function randInt(host: RngHost, min: number, maxInclusive: number): number {
  return Math.floor(randRange(host, min, maxInclusive + 1));
}

export function chance(host: RngHost, p: number): boolean {
  return nextRandom(host) < p;
}

export function pick<T>(host: RngHost, arr: readonly T[]): T {
  return arr[Math.floor(nextRandom(host) * arr.length) % arr.length];
}

export function weightedPick<T>(host: RngHost, items: readonly { item: T; weight: number }[]): T | null {
  const total = items.reduce((s, i) => s + Math.max(0, i.weight), 0);
  if (total <= 0) return null;
  let r = nextRandom(host) * total;
  for (const i of items) {
    r -= Math.max(0, i.weight);
    if (r <= 0) return i.item;
  }
  return items[items.length - 1].item;
}
