// Pollen in the summer hint line (#137 part B). Neutral facts: which pollen with which level – everyone judges for
// themselves. Only from the "warn" level on (DWD scale 0–3: 2 = medium → amber, 3 = high → red), and only the kinds
// with the highest level. Pure logic, unit-tested; no knowledge of a particular integration beyond the defaults.

/** DWD scale 0 … 3 in half steps: from 2 (medium) amber, 3 (high) red */
export const POLLEN_LEVELS: readonly [number, number] = [2, 3];

/** level of the next 24 h: the higher of today (state) and tomorrow (attribute, e.g. `state_tomorrow`) */
export function pollenLevel(state: unknown, tomorrow: unknown): number | undefined {
  const vals = [state, tomorrow].map((v) => (v === null || v === undefined || v === '' ? NaN : Number(v))).filter(Number.isFinite);
  return vals.length ? Math.max(...vals) : undefined;
}

export interface PollenTop {
  level: number;
  tone: 'warn' | 'crit';
  /** the kinds with that level, in configuration order */
  entities: string[];
}

/** the highest level and all kinds that reach it – undefined while it stays below the warn level */
export function pollenTop(levels: Array<{ entity: string; level?: number }>, [warn, crit] = POLLEN_LEVELS): PollenTop | undefined {
  const known = levels.filter((l): l is { entity: string; level: number } => l.level !== undefined);
  if (!known.length) return undefined;
  const max = Math.max(...known.map((l) => l.level));
  if (max < warn) return undefined;
  return { level: max, tone: max >= crit ? 'crit' : 'warn', entities: known.filter((l) => l.level === max).map((l) => l.entity) };
}

/** short names from a list: words all names share at the start and at the end are dropped ("Pollenflug Gräser 50" → "Gräser") */
export function stripAffixes(names: string[]): string[] {
  if (names.length < 2) return names;
  const words = names.map((n) => n.split(' ').filter(Boolean));
  const min = Math.min(...words.map((w) => w.length));
  let head = 0;
  while (head < min - 1 && words.every((w) => w[head] === words[0][head])) head++;
  let tail = 0;
  while (tail < min - head - 1 && words.every((w) => w[w.length - 1 - tail] === words[0][words[0].length - 1 - tail])) tail++;
  return words.map((w) => w.slice(head, w.length - tail).join(' '));
}
