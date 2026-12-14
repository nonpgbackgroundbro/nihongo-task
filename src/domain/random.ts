/** 可重現的亂數（mulberry32）。所有抽樣都必須透過注入的 Rng，測試才能固定種子。 */

export interface Rng {
  seed: number;
  next(): number;
  int(maxExclusive: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  sample<T>(items: readonly T[], count: number): T[];
  weightedSample<T>(items: readonly T[], weights: readonly number[], count: number): T[];
}

export function hashSeed(input: string | number): number {
  if (typeof input === 'number') return input >>> 0;
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed: string | number): Rng {
  let state = hashSeed(seed);
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (maxExclusive: number) => Math.floor(next() * maxExclusive);

  const shuffle = <T,>(items: readonly T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = int(i + 1);
      const tmp = out[i]!;
      out[i] = out[j]!;
      out[j] = tmp;
    }
    return out;
  };

  const sample = <T,>(items: readonly T[], count: number): T[] => {
    if (count >= items.length) return shuffle(items);
    return shuffle(items).slice(0, count);
  };

  const weightedSample = <T,>(items: readonly T[], weights: readonly number[], count: number): T[] => {
    const pool = items.map((item, index) => ({ item, weight: Math.max(0, weights[index] ?? 0) }));
    const out: T[] = [];
    const wanted = Math.min(count, pool.length);
    for (let n = 0; n < wanted; n += 1) {
      const total = pool.reduce((sum, entry) => sum + entry.weight, 0);
      if (total <= 0) {
        const index = int(pool.length);
        out.push(pool[index]!.item);
        pool.splice(index, 1);
        continue;
      }
      let target = next() * total;
      let chosen = pool.length - 1;
      for (let i = 0; i < pool.length; i += 1) {
        target -= pool[i]!.weight;
        if (target <= 0) {
          chosen = i;
          break;
        }
      }
      out.push(pool[chosen]!.item);
      pool.splice(chosen, 1);
    }
    return out;
  };

  return { seed: hashSeed(seed), next, int, pick: (items) => items[int(items.length)]!, shuffle, sample, weightedSample };
}
