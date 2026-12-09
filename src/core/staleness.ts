// Learned reporting interval (concept §14.5 "sleeping battery devices"): a device that usually is quiet
// for long stretches should not be flagged after the default limit. Pure logic, unit-tested.

export const LEARN_DAYS = 7;
/** at least this many reports in the window to trust the learned gap */
export const LEARN_MIN_POINTS = 6;
/** never wait longer than this */
export const LEARN_CAP_MS = 7 * 24 * 3600_000;

/** largest gap between consecutive timestamps (ms), undefined with fewer than two */
export function maxGap(ts: number[]): number | undefined {
  if (ts.length < 2) return undefined;
  const s = [...ts].sort((a, b) => a - b);
  let g = 0;
  for (let i = 1; i < s.length; i++) g = Math.max(g, s[i] - s[i - 1]);
  return g;
}

/**
 * Silence limit for one device from its report times of the last days. Only ever longer than the base
 * (fewer false alarms), never shorter; few data points → the base (a device that died stays visible).
 */
export function learnedLimit(ts: number[], baseMs: number): number {
  if (ts.length < LEARN_MIN_POINTS) return baseMs;
  const gap = maxGap(ts);
  if (gap === undefined) return baseMs;
  return Math.min(LEARN_CAP_MS, Math.max(baseMs, 2 * gap));
}
