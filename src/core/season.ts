// Heating season (concept §9.3): is it the time of year in which a heating that does not heat is a fault?
// Pure logic, unit-tested. Sources: heating limit = daily mean outdoor temperature below which heating starts –
// VDI 3807 / VDI 2067 standard value 15 °C; unrenovated old buildings 15–17 °C, low-energy 11–14 °C (co2online);
// smoothing as running mean of daily means with α = 0.8 (EN 15251 / EN 16798-1); hysteresis ±1 K.

/** heating limit (daily mean outdoor temperature) by building state */
export const HEATING_LIMIT = { old: 16, standard: 15, insulated: 12 } as const;
/** half width of the transition band around the heating limit */
export const SEASON_BAND = 1;
/** weight of each older day in the running mean (EN 16798-1 recommends 0.8) */
export const SEASON_ALPHA = 0.8;
export const SEASON_DAYS = 7;

export type Season = 'heating' | 'transition' | 'summer';
export type SeasonSetting = 'auto' | Exclude<Season, 'transition'>;

export interface TempPoint {
  t: number;
  v: number;
}

/**
 * Time-weighted daily means of the outdoor temperature for the last `days` complete local days,
 * most recent first (yesterday at index 0). Days without data are left out.
 */
export function dailyMeans(pts: TempPoint[], now: number, days = SEASON_DAYS): number[] {
  const startOfDay = (t: number): number => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const today = startOfDay(now);
  const out: number[] = [];
  const sorted = pts.filter((p) => Number.isFinite(p.v)).sort((a, b) => a.t - b.t);
  for (let i = 1; i <= days; i++) {
    // noon of that day, back to its midnight – safe across daylight-saving changes
    const d0 = startOfDay(today - i * 86_400_000 + 43_200_000);
    const d1 = startOfDay(today - (i - 1) * 86_400_000 + 43_200_000);
    let sum = 0;
    let dur = 0;
    for (let k = 0; k < sorted.length; k++) {
      const from = Math.max(d0, sorted[k].t);
      const to = Math.min(d1, k + 1 < sorted.length ? sorted[k + 1].t : now);
      if (to > from) {
        sum += sorted[k].v * (to - from);
        dur += to - from;
      }
    }
    if (dur > 6 * 3_600_000) out.push(sum / dur); // at least 6 h of data for a day
  }
  return out;
}

/** running mean, recent days weigh most: Σ αⁱ·Tᵢ / Σ αⁱ */
export function runningMean(means: number[], alpha = SEASON_ALPHA): number | undefined {
  if (!means.length) return undefined;
  let num = 0;
  let den = 0;
  means.forEach((m, i) => {
    const w = alpha ** i;
    num += w * m;
    den += w;
  });
  return num / den;
}

/** season from the running mean and the heating limit, with a transition band of ±band */
export function seasonOf(mean: number | undefined, limit: number, band = SEASON_BAND): Season | undefined {
  if (mean === undefined) return undefined;
  if (mean < limit - band) return 'heating';
  if (mean > limit + band) return 'summer';
  return 'transition';
}
