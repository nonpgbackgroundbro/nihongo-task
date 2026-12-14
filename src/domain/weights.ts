/** 練習抽題權重：w = 1 + 3 × errRate + (從未作答 ? 0.5 : 0) */

export interface AttemptStat {
  itemType: 'word' | 'counter';
  itemId: string;
  total: number;
  wrong: number;
}

export interface WeightInput {
  itemType: 'word' | 'counter';
  itemId: string;
}

export function computeWeight(stat: AttemptStat | undefined): number {
  if (!stat || stat.total === 0) return 1 + 0.5;
  const errRate = stat.wrong / stat.total;
  return 1 + 3 * errRate;
}

/** 以 itemKey（`word:ID` / `counter:ID`）統計作答。 */
export function buildAttemptStats(
  attempts: { itemType: 'word' | 'counter'; itemId: string; correct: boolean }[],
): Map<string, AttemptStat> {
  const map = new Map<string, AttemptStat>();
  for (const attempt of attempts) {
    const key = itemKey(attempt.itemType, attempt.itemId);
    const stat = map.get(key) ?? { itemType: attempt.itemType, itemId: attempt.itemId, total: 0, wrong: 0 };
    stat.total += 1;
    if (!attempt.correct) stat.wrong += 1;
    map.set(key, stat);
  }
  return map;
}

export function itemKey(itemType: 'word' | 'counter', itemId: string): string {
  return `${itemType}:${itemId}`;
}

export function weightsFor(items: readonly WeightInput[], stats: Map<string, AttemptStat>): number[] {
  return items.map((item) => computeWeight(stats.get(itemKey(item.itemType, item.itemId))));
}
