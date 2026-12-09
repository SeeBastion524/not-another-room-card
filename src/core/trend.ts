// Regulation over a time window (concept §9.3): instead of one snapshot, how did the room temperature behave
// against the setpoint lately? Pure logic, unit-tested.

export interface TrendPoint {
  t: number;
  v: number;
}

export interface Trend {
  /** share of the window outside ±band around the setpoint (0 … 1) */
  outShare: number;
  /** temperature change in K per hour (least squares over the window) */
  slope: number;
}

/** window and "does not rise" threshold by heating system: radiators react in minutes, floor heating in hours */
export const HEATING_SYSTEMS = {
  radiator: { windowMs: 3_600_000, minSlope: 0.2 },
  floor: { windowMs: 3 * 3_600_000, minSlope: 0.1 },
} as const;
export type HeatingSystem = keyof typeof HEATING_SYSTEMS;

/** "90min", "2h", "1.5h", 2 (hours) → ms; undefined if not understood */
export function parseWindow(raw: unknown): number | undefined {
  if (typeof raw === 'number' && raw > 0 && raw <= 24) return raw * 3_600_000;
  if (typeof raw !== 'string') return undefined;
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(h|min|m)\s*$/i.exec(raw);
  if (!m) return undefined;
  const n = Number(m[1].replace(',', '.'));
  const ms = m[2].toLowerCase() === 'h' ? n * 3_600_000 : n * 60_000;
  return ms >= 10 * 60_000 && ms <= 24 * 3_600_000 ? ms : undefined;
}

/**
 * How the temperature behaved in [now − window, now]: time share outside the band and the slope.
 * Needs at least two points or one point with a duration; undefined otherwise.
 */
export function trendOf(pts: TrendPoint[], target: number, band: number, now: number, windowMs: number): Trend | undefined {
  const t0 = now - windowMs;
  const sorted = pts.filter((p) => Number.isFinite(p.v)).sort((a, b) => a.t - b.t);
  if (!sorted.length) return undefined;
  // value in force at t0 (last point before), then everything inside the window
  const before = [...sorted].reverse().find((p) => p.t <= t0);
  const inside = sorted.filter((p) => p.t > t0);
  const seq = [...(before ? [{ t: t0, v: before.v }] : []), ...inside];
  if (!seq.length) return undefined;
  let out = 0;
  let total = 0;
  for (let i = 0; i < seq.length; i++) {
    const to = i + 1 < seq.length ? seq[i + 1].t : now;
    const d = Math.max(0, to - seq[i].t);
    total += d;
    if (Math.abs(seq[i].v - target) > band) out += d;
  }
  if (total < windowMs * 0.5) return undefined; // too little data to judge
  // slope from a step-wise sample every 5 minutes (sensors report on change only)
  const step = 5 * 60_000;
  const xs: number[] = [];
  const ys: number[] = [];
  let k = 0;
  for (let t = seq[0].t; t <= now; t += step) {
    while (k + 1 < seq.length && seq[k + 1].t <= t) k++;
    xs.push((t - t0) / 3_600_000);
    ys.push(seq[k].v);
  }
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return { outShare: total ? out / total : 0, slope: den ? num / den : 0 };
}
