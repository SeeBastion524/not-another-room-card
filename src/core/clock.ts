// One clock for everything the card says (#234). Normally it shows the real time. The incident card replays the past
// with the same rules: inside `atMoment()` the clock stands at that moment, and what the rules read from the history
// comes from data loaded beforehand – nothing is requested, no cache is touched.
// Real time (`Date.now()`) stays where it is meant: age of caches, timers, charts up to now.
import type { RawEntry } from './history.js';

/** the loaded history of an entity, oldest first; undefined = not loaded (the rules treat it like "still loading") */
export type PastHistory = (entity: string) => RawEntry[] | undefined;

let moment: { t: number; history: PastHistory } | undefined;

/** the time the rules judge by (ms) */
export const clock = (): number => moment?.t ?? Date.now();

/** replaying the past? Then only `pastEntries()` may answer – no requests, no live caches */
export const inPast = (): boolean => moment !== undefined;

/** runs `fn` as if it were `t`. Synchronous on purpose: nothing else can run while the clock is turned back. */
export function atMoment<T>(t: number, history: PastHistory, fn: () => T): T {
  const outer = moment;
  moment = { t, history };
  try {
    return fn();
  } finally {
    moment = outer;
  }
}

/** everything loaded for an entity (replay only) */
export const pastHistory = (entity: string): RawEntry[] | undefined => moment?.history(entity);

const timeOf = (e: RawEntry): number => (e.lu ?? e.lc ?? 0) * 1000;

/** index of the last entry at or before `t`, -1 = none (binary search – called for every moment of a replay) */
export function lastIndexAt(entries: RawEntry[], t: number): number {
  let lo = 0;
  let hi = entries.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (timeOf(entries[mid]) <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/**
 * The history an entity had in the `windowMs` before the moment – what the recorder would have answered then: the
 * state at the start of the window first (with its attributes, which entries leave out while they stay the same).
 */
export function pastEntries(entity: string, windowMs: number): RawEntry[] | undefined {
  const all = pastHistory(entity);
  if (!moment || !all) return undefined;
  const end = lastIndexAt(all, moment.t);
  const start = Math.max(0, lastIndexAt(all, moment.t - windowMs));
  if (end < start) return [];
  const out = all.slice(start, end + 1);
  if (out[0].a === undefined) {
    let i = start;
    while (i >= 0 && all[i].a === undefined) i--;
    if (i >= 0) out[0] = { ...out[0], a: all[i].a };
  }
  return out;
}
