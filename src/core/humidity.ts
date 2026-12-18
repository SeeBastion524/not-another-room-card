// Absolute humidity (concept §9.3 room climate): relative humidity drops when a room heats up although the
// amount of water in the air stays the same. Absolute humidity (g/m³) only changes by airing, cooking,
// showering, breathing – the more honest value for "did airing help?".
import type { Point } from './history.js';

/** saturation vapour pressure over water in hPa (Magnus) – the one formula for dew point, walls, airing */
export function saturationPressure(tempC: number): number {
  return 6.112 * Math.exp((17.67 * tempC) / (tempC + 243.5));
}

/** Absolute humidity in g/m³ from temperature (°C) and relative humidity (%) – Magnus formula (−45 … 60 °C). */
export function absoluteHumidity(tempC: number, rh: number): number | undefined {
  if (!Number.isFinite(tempC) || !Number.isFinite(rh) || rh < 0 || rh > 100 || tempC <= -45 || tempC >= 60) return undefined;
  return (saturationPressure(tempC) * rh * 2.1674) / (273.15 + tempC);
}

/**
 * Combine two step series into one: at every change point of either series, the value is fn(a, b)
 * with both sides carried forward. Gaps (NaN) in either side give a gap. Linear in the input size.
 */
export function combineSeries(a: Point[], b: Point[], fn: (va: number, vb: number) => number | undefined): Point[] {
  const out: Point[] = [];
  let i = 0;
  let j = 0;
  let va: number | undefined;
  let vb: number | undefined;
  while (i < a.length || j < b.length) {
    const ta = i < a.length ? a[i].t : Infinity;
    const tb = j < b.length ? b[j].t : Infinity;
    const t = Math.min(ta, tb);
    while (i < a.length && a[i].t === t) va = a[i++].v;
    while (j < b.length && b[j].t === t) vb = b[j++].v;
    if (va === undefined || vb === undefined) continue;
    const v = Number.isNaN(va) || Number.isNaN(vb) ? NaN : (fn(va, vb) ?? NaN);
    out.push({ t, v });
  }
  return out;
}

/** Factor that turns an absolute-humidity sensor's unit into g/m³ (mg/m³ ÷ 1000, kg/m³ × 1000); unknown units stay as they are. */
export function absHumidityFactor(unit: unknown): number {
  const u = String(unit ?? '').replace(/\s/g, '').toLowerCase().replace('m3', 'm³');
  if (u === 'mg/m³') return 0.001;
  if (u === 'kg/m³') return 1000;
  return 1;
}
